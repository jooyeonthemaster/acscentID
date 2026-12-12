'use client'

// 운세 뽑기(studio-fortune · LUCKY!) — 통을 흔들어 번호 막대를 뽑고, 막대가 펼쳐져 운세지가 되고, 그 운세지를 영수증으로 받는다. 1인 30초 안팎.
// 흐름: 첫 화면(통 + 「흔들어 보세요」, 올해 궁금한 것 고르기) → 흔들기 → 막대 잡기(미니게임, CatchGame.tsx — 관리자에서 끌 수 있음)
//       → 막대가 튀어나옴(「제 37번」, 빛, 잡기 솜씨 별) → 막대가 펼쳐지며 결과(흉이면 먹구름 걷기 — 액막이, CharmClouds.tsx)
//       → 인쇄하기(영수증 운세지 · QR) / 휴대폰으로 받기 → 처음으로.
// 흔드는 법 셋: ① 통을 문지르거나 톡톡 누르기 ② Enter · Space 한 키(실물 레버를 USB 키보드 인코더로 — 키 하나로 처음부터 끝까지)
//              ③ 웹캠 손 흔들기(관리자 설정, 기본 끔 — useHandWave.ts)
// 공용 부품은 그대로 쓴다: 무입력 · 처음으로 · 관리자 창(ExperienceApp), 영수증 · 휴대폰 받기 창(kx.tsx KxReceiptSheet · KxSaveSheet).
// 설명: docs/kiosk-fortune.md

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { Home, Printer, Smartphone, Hand } from 'lucide-react'
import { FORTUNE_AREA_IDS, FORTUNE_AREAS, FORTUNE_CATCH, FORTUNE_GRADES, FORTUNE_TOPIC_IDS, FORTUNE_TOPICS, type FortuneCatch, type FortuneStick, type FortuneTopic } from '@/lib/kiosk/expansion/fortune-data'
import { CHARM_STAMP, bonusLine, catchBonus, drawStick, needsCharm, isPrizeWin, localBlessing, prizeCode, stickByNo, stickLabel } from '@/lib/kiosk/expansion/fortune'
import { KxReceiptSheet, KxSaveSheet, useKx, useKxScreen } from '../../kx'
import type { KxShareFile } from '../../kx-share'
import { CatchGame } from './CatchGame'
import { CharmClouds } from './CharmClouds'
import { FortuneTong } from './FortuneTong'
import { fortuneSfx, unlockFortuneAudio } from './fortune-sound'
import { fortunePreview, getFortuneSettings, saveFortuneSettings, useFortuneSettings } from './fortune-settings'
import { fortuneCardBlob, fortuneReceipt, loadSlipFonts, type FortuneSlipInput } from './fortune-slip'
import { useHandWave } from './useHandWave'
import './fortune.css'

type Page = 'start' | 'catch' | 'pop' | 'result' | 'done'
interface Drawn { stick: FortuneStick; topic: FortuneTopic; prize: { code: string } | null }
/** 막대 잡기 솜씨 — 게임을 끄면 null */
type Caught = FortuneCatch | null

/** 문지르기 · 누르기 · 손 흔들기가 채우는 양 — 1 이 되면 막대가 나온다 */
const TAP_ENERGY = 0.13
const RUB_PX = 1000
/** Enter · 「통 흔들기」를 누르면 저절로 흔드는 시간 */
const AUTO_TICKS = 14
const AUTO_EVERY = 105
/** 막대가 튀어나온 뒤 펼쳐지기까지 */
const POP_MS = 1900
/** 덕담 — 이만큼 기다리고 미리 쓴 문장으로 */
const LINE_WAIT_MS = 3000
/** 다 끝난 화면 — 이만큼 뒤 처음으로 */
const DONE_S = 7

export default function FortuneMode() {
  const { home } = useKx()
  const settings = useFortuneSettings()
  const preview = useMemo(fortunePreview, [])
  const skin = preview.skin ?? settings.skin
  const waveOn = preview.wave ?? settings.wave

  const [page, setPage] = useState<Page>('start')
  const [topic, setTopic] = useState<FortuneTopic>('any')
  const [drawn, setDrawn] = useState<Drawn | null>(null)
  const [line, setLine] = useState<{ text: string; engine: 'ai' | 'local' } | null>(null)
  const [sheet, setSheet] = useState<'print' | 'save' | null>(null)
  const [printed, setPrinted] = useState(false)
  const [wantPrint, setWantPrint] = useState(false)
  const [meter, setMeter] = useState(0)
  const [auto, setAuto] = useState(false)
  const [left, setLeft] = useState(DONE_S)
  const [caught, setCaught] = useState<Caught>(null)
  const grabRef = useRef<(() => void) | null>(null)
  /** 흉 액막이 — 없음 · 먹구름이 낀 중 · 걷어 냄 */
  const [charm, setCharm] = useState<'none' | 'clouds' | 'done'>('none')
  const gustRef = useRef<(() => void) | null>(null)

  const energy = useRef(0)
  const tongRef = useRef<HTMLDivElement>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; y: number; id: number } | null>(null)
  const timers = useRef<number[]>([])
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  useKxScreen(page === 'start' ? (auto ? 'busy' : 'start') : page === 'pop' || page === 'catch' ? 'busy' : page === 'result' ? 120 : 30)

  // 흔들다 만 채로 6초가 지나면 비운다(다음 손님이 반쯤 찬 통을 받지 않게)
  useEffect(() => {
    if (page !== 'start' || auto || meter <= 0 || meter >= 1) return
    const t = window.setTimeout(() => { energy.current = 0; setMeter(0) }, 6000)
    return () => window.clearTimeout(t)
  }, [page, auto, meter])

  // 글꼴을 먼저 받아 둔다(운세지 그림 · 화면 같은 글꼴)
  useEffect(() => { void loadSlipFonts() }, [])

  /** 통이 한 번 툭 — 흔들림 · 달그락 · 진동 */
  const jolt = useCallback((strength = 1) => {
    const el = tongRef.current
    if (el) { el.classList.remove('is-jolt'); void el.offsetWidth; el.classList.add('is-jolt') }
    fortuneSfx.clack(strength)
    if (strength > 0.9 && rootRef.current) { const r = rootRef.current; r.classList.remove('is-quake'); void r.offsetWidth; r.classList.add('is-quake') }
    try { navigator.vibrate?.(18) } catch { /* 진동 없는 기기 */ }
  }, [])

  /** 막대가 튀어나옴 — 빛 · 종소리, 대길 · 경품 · PERFECT 면 팡파르 */
  const reveal = useCallback((rank: Caught, d: Drawn | null) => {
    setCaught(rank)
    if (d && needsCharm(getFortuneSettings(), d.stick.grade)) setCharm('clouds')
    setPage('pop')
    fortuneSfx.pop()
    later(() => { fortuneSfx.glow(); if (d && (d.stick.grade === 'daegil' || d.prize || rank === 'perfect')) later(() => fortuneSfx.fanfare(), 380) }, 260)
    try { navigator.vibrate?.([30, 40, 60]) } catch { /* 진동 없는 기기 */ }
    later(() => setPage((p) => (p === 'pop' ? 'result' : p)), POP_MS)
  }, [])

  // 막대 뽑기 — 등급 비율대로(관리자 설정), 경품 당첨이면 확인 코드와 남은 수
  const finished = useRef(false)
  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    const s = getFortuneSettings()
    const forced = !s.prize.on && preview.stick ? stickByNo(preview.stick) : undefined
    const stick = forced ?? drawStick(s)
    const win = isPrizeWin(s.prize, stick.grade)
    const prize = win ? { code: prizeCode(stick.no) } : null
    if (win) saveFortuneSettings((cur) => ({ ...cur, prize: { ...cur.prize, given: cur.prize.given + 1 } }))
    const made: Drawn = { stick, topic: s.askTopic ? topic : 'any', prize }
    setDrawn(made)
    setAuto(false)
    // 막대 잡기가 켜져 있으면 게임부터(잡으면 reveal), 아니면 바로 튀어나온다. 막대 번호는 여기서 이미 정해졌다
    if (preview.game ?? s.game) setPage('catch')
    else reveal(null, made)

    // 덕담 한 줄 — 막대가 정해지는 순간 부른다(잡기 · 튀어나오는 연출 동안 받는다). 3초 안에 안 오거나 실패하면 미리 쓴 문장
    const local = { text: localBlessing(stick, made.topic), engine: 'local' as const }
    if (!s.aiLine) { setLine(local); return }
    let settled = false
    const settle = (value: { text: string; engine: 'ai' | 'local' }) => { if (!settled) { settled = true; setLine(value) } }
    later(() => settle(local), LINE_WAIT_MS)
    fetch('/api/kiosk/experience/fortune', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ no: stick.no, topic: made.topic }), signal: AbortSignal.timeout(LINE_WAIT_MS) })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { line?: string; engine?: 'ai' | 'local' } | null) => settle(data?.line ? { text: data.line, engine: data.engine === 'ai' ? 'ai' : 'local' } : local))
      .catch(() => settle(local))
  }, [preview.stick, preview.game, topic, reveal])

  const add = useCallback((amount: number) => {
    if (finished.current) return
    energy.current = Math.min(1, energy.current + amount)
    setMeter(energy.current)
    if (energy.current >= 1) finish()
  }, [finish])

  /** 저절로 흔들기 — Enter · Space · 「통 흔들기」 */
  const startAuto = useCallback(() => {
    if (page !== 'start' || auto || drawn) return
    unlockFortuneAudio()
    setAuto(true)
    const step = (1 - energy.current) / AUTO_TICKS
    for (let i = 0; i < AUTO_TICKS; i++) later(() => { jolt(i % 3 === 0 ? 1.1 : 0.8); add(i === AUTO_TICKS - 1 ? 1 : step) }, i * AUTO_EVERY)
  }, [page, auto, drawn, jolt, add])

  // ① 통을 문지르기 · 누르기
  const onDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (page !== 'start' || auto) return
    unlockFortuneAudio()
    e.currentTarget.setPointerCapture?.(e.pointerId)
    drag.current = { x: e.clientX, y: e.clientY, id: e.pointerId }
    jolt(1)
    add(TAP_ENERGY)
  }
  const onMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || d.id !== e.pointerId || page !== 'start') return
    const dx = e.clientX - d.x, dy = e.clientY - d.y, dist = Math.hypot(dx, dy)
    const el = tongRef.current
    if (el) { el.style.setProperty('--tilt', `${Math.max(-16, Math.min(16, dx * 0.6))}deg`); el.style.setProperty('--shift', `${Math.max(-18, Math.min(18, dx * 0.5))}px`) }
    if (dist < 6) return
    drag.current = { ...d, x: e.clientX, y: e.clientY }
    fortuneSfx.clack(Math.min(1.2, dist / 30))
    add(dist / RUB_PX)
  }
  const onUp = () => {
    drag.current = null
    const el = tongRef.current
    if (el) { el.style.setProperty('--tilt', '0deg'); el.style.setProperty('--shift', '0px') }
  }

  // ③ 손 흔들기
  const wave = useHandWave(waveOn && page === 'start' && !drawn, useCallback((strength: number) => { jolt(strength); add(0.2 * Math.max(0.7, strength)) }, [jolt, add]))

  // 인쇄 — 덕담이 아직이면 오면 바로
  const requestPrint = useCallback(() => { if (line) setSheet('print'); else setWantPrint(true) }, [line])
  useEffect(() => { if (wantPrint && line) { setWantPrint(false); setSheet('print') } }, [wantPrint, line])

  const finishAll = useCallback(() => { setSheet(null); setPage('done') }, [])

  // ② 키 하나(Enter · Space) — 실물 레버. 첫 화면 흔들기 → 펼치기 → 인쇄 → 끝 → 처음으로
  const advance = useCallback(() => {
    unlockFortuneAudio()
    if (page === 'start') startAuto()
    else if (page === 'catch') grabRef.current?.()
    else if (page === 'pop') setPage('result')
    else if (page === 'result') {
      if (charm === 'clouds') gustRef.current?.()
      else if (sheet === 'print') finishAll()
      else if (sheet === 'save') setSheet(null)
      else if (printed) finishAll()
      else requestPrint()
    } else home()
  }, [page, sheet, printed, charm, startAuto, requestPrint, finishAll, home])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Enter' && e.key !== ' ' && e.code !== 'Space' && e.code !== 'NumpadEnter') return
      // 관리자 창 · 운영 안내가 떠 있거나 글을 치는 칸이면 건드리지 않는다
      if (document.querySelector('[class*="kadm-"]')) return
      const target = e.target as HTMLElement | null
      if (target?.closest?.('input, textarea, select, [contenteditable="true"]')) return
      e.preventDefault()
      if (e.repeat) return
      advance()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [advance])

  // 다 끝난 화면 — 몇 초 뒤 처음으로
  useEffect(() => {
    if (page !== 'done') return
    setLeft(DONE_S)
    const t = window.setInterval(() => setLeft((n) => { if (n <= 1) { window.clearInterval(t); home(); return 0 } return n - 1 }), 1000)
    return () => window.clearInterval(t)
  }, [page, home])

  const bonus = drawn && catchBonus(caught) ? bonusLine(drawn.stick) : null
  const slip: FortuneSlipInput | null = useMemo(() => drawn && line ? { stick: drawn.stick, skin, topic: drawn.topic, line: line.text, prize: drawn.prize, date: new Date(), caught, bonus, charm: charm === 'done' } : null, [drawn, line, skin, caught, bonus, charm])
  const cacheKey = slip ? `fortune:${slip.stick.no}:${skin}:${slip.topic}:${slip.line}:${slip.prize?.code ?? ''}:${caught ?? ''}:${charm}` : 'fortune:none'
  const build = useCallback(async (): Promise<KxShareFile[]> => {
    if (!slip) throw new Error('아직 운세가 없어요')
    return [{ name: 'fortune-slip.jpg', type: 'image/jpeg', label: `운세 뽑기 ${stickLabel(slip.stick.no)}`, blob: await fortuneCardBlob(slip) }]
  }, [slip])
  const receipt = useCallback(() => fortuneReceipt(slip!), [slip])

  const grade = drawn ? FORTUNE_GRADES[drawn.stick.grade] : null

  return <div ref={rootRef} className="ft-root" data-skin={skin} data-page={page} data-grade={drawn?.stick.grade}>
    {page === 'start' && <section className="ft-start">
      <header className="ft-bar"><span>{skin === 'retro' ? 'LUCKY! · 오늘의 운세 뽑기' : '산통 운세 · 오늘의 운세 뽑기'}</span></header>
      <div className="ft-title">
        {skin === 'retro' ? <><h1 className="ft-wordmark">LUCKY!</h1><p className="ft-sub">오늘의 운세 뽑기</p></> : <><h1 className="ft-wordmark">오늘의 운세</h1><p className="ft-sub">산통을 흔들어 산가지를 뽑아요</p></>}
      </div>
      <div className="ft-tong-zone" onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="button" aria-label="통을 문지르거나 눌러 흔들기" tabIndex={-1}>
        <div className="ft-glow-idle" aria-hidden="true" />
        <div ref={tongRef} className="ft-tong" data-auto={auto || undefined}><FortuneTong skin={skin} /></div>
      </div>
      <div className="ft-call">
        <h2>{meter > 0 || auto ? '달그락달그락…' : '흔들어 보세요'}</h2>
        <p>{meter > 0 || auto ? '조금만 더! 막대 하나가 곧 튀어나와요' : '통을 문지르거나 톡톡 두드려 주세요'}</p>
        <div className="ft-meter" aria-hidden="true">{Array.from({ length: 12 }, (_, i) => <i key={i} data-on={meter * 12 > i || undefined} />)}</div>
      </div>
      {settings.askTopic && <div className="ft-topics" role="radiogroup" aria-label="올해 가장 궁금한 것">
        <p>올해 가장 궁금한 것은?</p>
        <div>{FORTUNE_TOPIC_IDS.map((id) => <button key={id} type="button" role="radio" aria-checked={topic === id} data-on={topic === id || undefined} onClick={() => { unlockFortuneAudio(); fortuneSfx.tap(); setTopic(id) }} disabled={auto || meter > 0}>{FORTUNE_TOPICS[id].label}</button>)}</div>
      </div>}
      <button type="button" className="ft-cta" onClick={startAuto} disabled={auto}><span>통 흔들기</span></button>
      {waveOn && <div className="ft-wave" data-state={wave.state} data-seen={wave.seen || undefined}>
        <video ref={wave.attach} playsInline muted aria-hidden="true" />
        <span><Hand size={18} aria-hidden="true" />{wave.state === 'ready' ? (wave.seen ? '좋아요, 손을 좌우로 흔들어요' : '카메라에 손을 흔들어도 돼요') : wave.state === 'error' ? '카메라 없이 통을 눌러 주세요' : '손 흔들기 준비 중'}</span>
      </div>}
    </section>}

    {page === 'catch' && drawn && <CatchGame skin={skin} grabRef={grabRef} onDone={(rank) => reveal(rank, drawn)} />}

    {page === 'pop' && drawn && <section className="ft-pop" data-golden={catchBonus(caught) || undefined} onPointerDown={() => setPage('result')}>
      <div className="ft-burst" aria-hidden="true"><i /><i /><i /></div>
      <div className="ft-sparks" aria-hidden="true">{Array.from({ length: 14 }, (_, i) => <i key={i} style={{ '--a': `${i * (360 / 14)}deg`, '--d': `${(i % 4) * 60}ms` } as CSSProperties} />)}</div>
      <div className="ft-stick" aria-hidden="true"><span>{drawn.stick.no}</span></div>
      <div className="ft-pop-tong" aria-hidden="true"><FortuneTong skin={skin} /></div>
      <h2 className="ft-pop-no" role="status">{stickLabel(drawn.stick.no)}</h2>
      {caught && <div className="ft-pop-rank" data-rank={caught}><b>{FORTUNE_CATCH[caught].label}</b><span className="ft-stars">{'★'.repeat(FORTUNE_CATCH[caught].stars)}<em>{'★'.repeat(3 - FORTUNE_CATCH[caught].stars)}</em></span></div>}
    </section>}

    {page === 'result' && drawn && grade && <section className="ft-result">
      <header className="ft-bar ft-bar--result">
        <button type="button" className="ft-home" onClick={home}><Home size={18} aria-hidden="true" />처음으로</button>
        <span>{skin === 'retro' ? 'LUCKY!' : '산통 운세'}</span>
      </header>
      <article className="ft-slip" aria-label={`${stickLabel(drawn.stick.no)} ${grade.label}`}>
        <div className="ft-slip-head">
          <span className="ft-slip-no">{stickLabel(drawn.stick.no)}</span>
          {caught ? <span className="ft-slip-catch" data-rank={caught} title={FORTUNE_CATCH[caught].note}>막대 잡기 <b>{'★'.repeat(FORTUNE_CATCH[caught].stars)}<em>{'★'.repeat(3 - FORTUNE_CATCH[caught].stars)}</em></b></span> : <span className="ft-slip-note">{grade.note}</span>}
        </div>
        <div className="ft-grade"><b>{grade.label}</b>{skin === 'sangtong' && <i aria-hidden="true">{grade.hanja}</i>}</div>
        {charm === 'done' && <div className="ft-charm-seal" role="status" aria-label={CHARM_STAMP.title}><b>액땜</b><b>완료</b></div>}
        <p className="ft-summary">{drawn.stick.summary}</p>
        <dl className="ft-areas">{FORTUNE_AREA_IDS.map((a) => <div key={a}><dt>{FORTUNE_AREAS[a]}</dt><dd>{drawn.stick.lines[a]}</dd></div>)}</dl>
        <ul className="ft-lucky">
          <li><span>행운의 색</span><b>{drawn.stick.lucky.color}</b></li>
          <li><span>행운의 물건</span><b>{drawn.stick.lucky.item}</b></li>
          <li><span>행운의 숫자</span><b className="ft-num">{drawn.stick.lucky.number}</b></li>
        </ul>
        {bonus && <div className="ft-bonus"><span>금빛 막대 덤 행운</span><p>{bonus}</p></div>}
        <div className="ft-line" data-engine={line?.engine} aria-live="polite">
          <span>{drawn.topic !== 'any' ? `${FORTUNE_TOPICS[drawn.topic].label}에 건네는 덕담` : '오늘의 덕담'}</span>
          <p>{line ? line.text : <em className="ft-line-wait">덕담을 받고 있어요…</em>}</p>
        </div>
        {drawn.prize && <div className="ft-prize" role="status"><b>경품 당첨</b><span>직원에게 보여 주세요</span><code>{drawn.prize.code}</code></div>}
        {charm === 'done' && <p className="ft-charm-line">{CHARM_STAMP.line}</p>}
      </article>
      <footer className="ft-actions">
        <button type="button" className="ft-btn ft-btn--ghost" onClick={() => setSheet('save')} disabled={!line}><Smartphone size={21} aria-hidden="true" />휴대폰으로 받기</button>
        {printed
          ? <button type="button" className="ft-btn" onClick={finishAll}>다 됐어요 · 처음으로</button>
          : <button type="button" className="ft-btn" onClick={requestPrint} data-wait={wantPrint || undefined}><Printer size={22} aria-hidden="true" />{wantPrint ? '준비 중…' : '인쇄하기'}</button>}
      </footer>
      {charm === 'clouds' && <CharmClouds skin={skin} gustRef={gustRef} onDone={() => setCharm('done')} />}
      {slip && <KxSaveSheet open={sheet === 'save'} cacheKey={cacheKey} build={build} onClose={() => setSheet(null)} title="휴대폰으로 받기" desc="QR을 찍으면 이 운세지를 휴대폰에 저장할 수 있어요." />}
      {slip && <KxReceiptSheet open={sheet === 'print'} cacheKey={cacheKey} build={build} receipt={receipt} onClose={() => { setSheet(null); setPrinted(true) }} />}
    </section>}

    {page === 'done' && <section className="ft-done" onPointerDown={home}>
      <div className="ft-done-tong" aria-hidden="true"><FortuneTong skin={skin} /></div>
      <h2>운세지를 받아 가세요</h2>
      <p>좋은 일만 툭툭 튀어나오는 하루 되세요</p>
      <span className="ft-done-left">{left}초 뒤 처음 화면으로</span>
    </section>}
  </div>
}
