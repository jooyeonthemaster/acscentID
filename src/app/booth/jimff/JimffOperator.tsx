'use client'

// 「JIMFFLEX」 운영자 화면 — F2 또는 오른쪽 아래 길게 누르기(BoothAdminLayer → admin-bus)로 연다. Esc 로 닫는다.
// 첫 장(화면초안 4 운영자): 카메라 · 프린터 · 리모컨 상태 점 · 오늘 촬영 · 인화 남음 · [다시 찍기] [인화](한 장 더) [대기 화면].
// 설정 장: 컷 수 · 초 · 결과 화면 시간 · 포즈 목록 · AI 시상식(켬 · 시즌) · 인화 틀 · 인화 매수 · 인화 남음 · 라이브뷰 회전 · 리모컨 키(묶음 켜고 끄기 · 키 배우기).
// 설정은 이 기기에만 저장된다(src/lib/booth/jimff/settings.ts). 운영 모드 바꾸기 · 기기 설정은 [부스 관리자 창](비밀번호).

import { useEffect, useRef, useState } from 'react'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import {
  cleanPoses, FRAME_LABELS, frameNotice, JIMFF_LIMITS, useTodayShots, withCuts, withFrame, writeJimffSettings,
  type JimffFrame, type JimffRotation, type JimffSettings,
} from '@/lib/booth/jimff/settings'
import type { JimffAiModel, JimffSeasonSetting } from '@/lib/booth/jimff/awards'
import { keyLabel, learnRemoteKey, REMOTE_PRESETS, useRemoteLast, type RemotePreset } from '@/lib/booth/jimff/remote'
import type { StageCamera } from './use-stage-camera'

export interface JimffJob {
  id: number
  frame: JimffFrame
  copies: number
  /** 화면에 보일 인화본(QR 을 넣기 전엔 폰 저장본) */
  preview: string
  /** 프린터로 보낸 원판(QR 포함) */
  sheet: string | null
  /** 화면 QR(data URL) · 폰 저장 주소 */
  qr: string | null
  url: string | null
  /** preparing: 만드는 중 · sending: 보내는 중 · sent: 프린터로 보냄 · preview: 브라우저라 미리보기만 · failed */
  print: 'preparing' | 'sending' | 'sent' | 'preview' | 'failed'
  error: string | null
  shotId: string | null
}

type View = 'main' | 'settings' | 'sheet'
type Dot = 'ok' | 'bad' | 'wait'

const PRINT_TEXT: Record<JimffJob['print'], string> = {
  preparing: '인화본을 만드는 중',
  sending: '프린터로 보내는 중',
  sent: '프린터로 보냄',
  preview: '브라우저라 미리보기만(인쇄 앱 없음)',
  failed: '인화 실패',
}

/** 설정 「AI 화질」 설명 — 값 · 시간은 awards.ts 의 비교 시험(1달러 약 1,400원) */
const AI_MODEL_NOTE: Record<JimffAiModel, string> = {
  best: '얼굴 · 구도 좋음 · 컷당 약 300원 · 1분 남짓',
  mid: '기본 · 컷당 약 100원 · 50초',
  fast: '컷당 약 25원 · 20초 · 얼굴이 덜 닮음',
}

function usePrinterName() {
  const [state, setState] = useState<{ shell: boolean; name: string | null; checked: boolean }>(() => ({ shell: Boolean(getBoothShell()), name: null, checked: !getBoothShell() }))
  useEffect(() => {
    const shell = getBoothShell()
    if (!shell) return
    let alive = true
    shell.info().then((info) => { if (alive) setState({ shell: true, name: info.printerName, checked: true }) }).catch(() => { if (alive) setState({ shell: true, name: null, checked: true }) })
    return () => { alive = false }
  }, [])
  return state
}

function useSecondsAgo(at: number | null) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])
  return at === null ? null : Math.max(0, Math.round((now - at) / 1000))
}

export function JimffOperator({ settings, camera, job, demo, onClose, onRetake, onReprint, onIdle, onAdmin }: {
  settings: JimffSettings
  camera: StageCamera
  job: JimffJob | null
  demo: boolean
  onClose: () => void
  onRetake: () => void
  onReprint: () => void
  onIdle: () => void
  /** 부스 관리자 창(운영 모드 · 기기 설정) — 데모 주소에는 없다 */
  onAdmin?: () => void
}) {
  const [view, setView] = useState<View>('main')
  const today = useTodayShots()
  const printer = usePrinterName()
  const last = useRemoteLast()
  const ago = useSecondsAgo(last?.at ?? null)
  const learning = useRef<{ cancel: () => void } | null>(null)
  const [learnState, setLearnState] = useState<'off' | 'on'>('off')

  useEffect(() => () => learning.current?.cancel(), [])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || learning.current) return
      e.preventDefault()
      if (view === 'main') onClose()
      else setView('main')
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [view, onClose])

  const cam: [Dot, string, string] = camera.state === 'ready'
    ? ['ok', '연결됨', camera.source === 'dslr' ? `DSLR · ${camera.name ?? ''}` : `웹캠 미리보기 · ${camera.name ?? ''}`]
    : camera.state === 'starting' ? ['wait', '확인 중', 'DSLR 브리지 → 웹캠 순서로 찾는 중'] : ['bad', '안 됨', camera.error ?? '']
  const prn: [Dot, string, string] = !printer.checked ? ['wait', '확인 중', '']
    : printer.shell ? (printer.name ? ['ok', '연결됨', printer.name] : ['bad', '없음', '부스 앱에 프린터가 잡히지 않아요'])
      : ['wait', '미리보기', '브라우저 — 부스 앱에서 열면 바로 인화']
  const rem: [Dot, string, string] = last ? ['ok', '받음', `${keyLabel(last.key)} · ${ago ?? 0}초 전`] : ['wait', '기다림', '리모컨을 한 번 눌러 보세요']

  const learn = async () => {
    if (learning.current) { learning.current.cancel(); return }
    const handle = learnRemoteKey()
    learning.current = handle
    setLearnState('on')
    const id = await handle.promise
    learning.current = null
    setLearnState('off')
    if (id) writeJimffSettings((s) => ({ ...s, remote: { ...s.remote, learned: [...new Set([...s.remote.learned, id])] } }))
  }

  return (
    <div className="jc-op" role="dialog" aria-label="운영자 화면">
      <header className="jc-op-top">
        <p className="jc-brand jc-op-brand">JIMFFLEX</p>
        <nav className="jc-op-nav">
          <button type="button" data-on={view === 'main' || undefined} onClick={() => setView('main')}>운영</button>
          <button type="button" data-on={view === 'settings' || undefined} onClick={() => setView('settings')}>설정</button>
          <button type="button" data-on={view === 'sheet' || undefined} onClick={() => setView('sheet')} disabled={!job}>인화 미리보기</button>
          {onAdmin && <button type="button" onClick={onAdmin}>부스 관리자 창</button>}
          <button type="button" onClick={onClose}>닫기 <kbd>Esc</kbd></button>
        </nav>
      </header>

      {view === 'main' && (
        <section className="jc-op-main">
          <div className="jc-op-stats">
            <ul className="jc-op-status">
              {([['카메라', cam], ['프린터', prn], ['리모컨', rem]] as const).map(([name, [dot, state, detail]]) => (
                <li key={name}>
                  <i data-dot={dot} />
                  <b>{name}</b>
                  <span>{state}</span>
                  <small>{detail}</small>
                </li>
              ))}
            </ul>
            <div className="jc-op-num"><b>{today}</b><span>오늘 촬영</span></div>
            <div className="jc-op-num" data-low={settings.paperLeft <= 20 || undefined}><b>{settings.paperLeft}</b><span>인화 남음</span></div>
          </div>
          <div className="jc-op-actions">
            <button type="button" className="jc-btn" onClick={onRetake}>다시 찍기</button>
            <button type="button" className="jc-btn jc-btn--red" onClick={onReprint} disabled={!job?.sheet || job.print === 'sending'}>인화</button>
            <button type="button" className="jc-btn" onClick={onIdle}>대기 화면</button>
          </div>
          <p className="jc-op-foot">
            {job ? <>마지막 손님 · {FRAME_LABELS[job.frame]} · {job.copies}장 · {PRINT_TEXT[job.print]}{job.error ? ` — ${job.error}` : ''}</> : '아직 찍은 손님이 없어요'}
            {camera.state !== 'ready' && <button type="button" className="jc-link" onClick={camera.retry}>카메라 다시 연결</button>}
            {demo && <span className="jc-op-demo">데모 주소 — 통계 · 관리자 창 없음</span>}
          </p>
        </section>
      )}

      {view === 'settings' && <Settings settings={settings} learnState={learnState} onLearn={() => void learn()} />}

      {view === 'sheet' && job && (
        <section className="jc-op-sheet">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={job.sheet ?? job.preview} alt="인화 원판 4×6" />
          <div>
            <p>4×6 인화 원판 · 1200×1800</p>
            <p>{job.sheet ? '오른쪽 아래 QR 포함(폰 저장본에는 없음)' : 'QR 을 넣는 중'}</p>
            {job.url && <p className="jc-op-url">{job.url}</p>}
            <button type="button" className="jc-btn" onClick={() => window.print()} disabled={!job.sheet}>브라우저로 인쇄</button>
          </div>
        </section>
      )}
    </div>
  )
}

function Stepper({ value, min, max, unit, onChange }: { value: number; min: number; max: number; unit: string; onChange: (v: number) => void }) {
  return (
    <span className="jc-step">
      <button type="button" onClick={() => onChange(Math.max(min, value - 1))} disabled={value <= min} aria-label="줄이기">−</button>
      <b>{value}{unit}</b>
      <button type="button" onClick={() => onChange(Math.min(max, value + 1))} disabled={value >= max} aria-label="늘리기">+</button>
    </span>
  )
}

function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, string][]; onChange: (v: T) => void }) {
  return (
    <span className="jc-seg">
      {options.map(([v, label]) => <button key={String(v)} type="button" data-on={v === value || undefined} onClick={() => onChange(v)}>{label}</button>)}
    </span>
  )
}

function Settings({ settings: s, learnState, onLearn }: { settings: JimffSettings; learnState: 'off' | 'on'; onLearn: () => void }) {
  const set = (patch: Partial<JimffSettings>) => writeJimffSettings((prev) => ({ ...prev, ...patch }))
  const [poses, setPoses] = useState(s.poses.join('\n'))
  /** 인화 남음 — 고치는 동안만 따로 들고, 아니면 저장된 값 */
  const [paperDraft, setPaper] = useState<string | null>(null)
  const paper = paperDraft ?? String(s.paperLeft)
  const notice = frameNotice(s)
  const commitPaper = () => {
    const n = Number(paper)
    if (paper.trim() !== '' && Number.isFinite(n)) set({ paperLeft: n })
    setPaper(null)
  }

  return (
    <section className="jc-op-set">
      <div className="jc-op-col">
        <h2>촬영</h2>
        <div className="jc-row"><span>컷 수</span><Seg value={s.cuts} options={[[1, '1'], [2, '2'], [3, '3'], [4, '4']]} onChange={(v) => writeJimffSettings((p) => withCuts(p, v))} /></div>
        <div className="jc-row"><span>첫 컷 전</span><Stepper value={s.firstSec} min={JIMFF_LIMITS.firstSec[0]} max={JIMFF_LIMITS.firstSec[1]} unit="초" onChange={(v) => set({ firstSec: v })} /></div>
        <div className="jc-row"><span>컷 사이</span><Stepper value={s.gapSec} min={JIMFF_LIMITS.gapSec[0]} max={JIMFF_LIMITS.gapSec[1]} unit="초" onChange={(v) => set({ gapSec: v })} /></div>
        <div className="jc-row"><span>찍은 사진 확인<small>0초면 바로 합성으로</small></span><Stepper value={s.reviewSec} min={JIMFF_LIMITS.reviewSec[0]} max={JIMFF_LIMITS.reviewSec[1]} unit="초" onChange={(v) => set({ reviewSec: v })} /></div>
        <div className="jc-row"><span>결과 화면</span><Stepper value={s.resultSec} min={JIMFF_LIMITS.resultSec[0]} max={JIMFF_LIMITS.resultSec[1]} unit="초" onChange={(v) => set({ resultSec: v })} /></div>
        <label className="jc-row jc-op-poses">
          <span>포즈 안내<small>한 줄에 하나 · 컷마다 차례로</small></span>
          <textarea value={poses} rows={4} onChange={(e) => setPoses(e.target.value)} onBlur={() => { const next = cleanPoses(poses.split('\n')); if (next.length) set({ poses: next }); setPoses((next.length ? next : s.poses).join('\n')) }} />
        </label>
      </div>
      <div className="jc-op-col">
        <h2>인화</h2>
        <div className="jc-row"><span>인화 틀</span><Seg value={s.frame} options={[['A', 'A 한 컷'], ['B', 'B 네 컷'], ['C', 'C 검정']]} onChange={(v) => writeJimffSettings((p) => withFrame(p, v))} /></div>
        {notice && <p className="jc-op-warn">{notice}</p>}
        <div className="jc-row"><span>인화 매수</span><Stepper value={s.copies} min={JIMFF_LIMITS.copies[0]} max={JIMFF_LIMITS.copies[1]} unit="장" onChange={(v) => set({ copies: v })} /></div>
        <div className="jc-row">
          <span>인화 남음<small>인화지를 넣으면 장수를 적어요</small></span>
          <span className="jc-paper">
            <input type="number" inputMode="numeric" min={0} max={9999} value={paper} onChange={(e) => setPaper(e.target.value)} onBlur={commitPaper} onKeyDown={(e) => { if (e.key === 'Enter') commitPaper() }} />
            <button type="button" onClick={() => set({ paperLeft: s.paperLeft + 100 })}>+100</button>
          </span>
        </div>
        <h2>카메라</h2>
        <div className="jc-row"><span>라이브뷰 회전<small>원본도 같이 돌아요</small></span><Seg<JimffRotation> value={s.rotation} options={[[0, '그대로'], [90, '시계 90°'], [270, '반시계 90°']]} onChange={(v) => set({ rotation: v })} /></div>
        <div className="jc-row"><span>라이브뷰 좌우 반전<small>찍힌 사진은 뒤집지 않아요</small></span><Seg value={s.mirror ? 'on' : 'off'} options={[['off', '끔'], ['on', '켬']]} onChange={(v) => set({ mirror: v === 'on' })} /></div>
        <h2>AI 시상식</h2>
        <div className="jc-row"><span>레드카펫 사진 · 수상<small>끄면 찍은 그대로 인화</small></span><Seg value={s.ai ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onChange={(v) => set({ ai: v === 'on' })} /></div>
        <div className="jc-row"><span>AI 화질<small>{AI_MODEL_NOTE[s.aiModel]}</small></span><Seg<JimffAiModel> value={s.aiModel} options={[['best', '고급'], ['mid', '중간'], ['fast', '빠름']]} onChange={(v) => set({ aiModel: v })} /></div>
        <div className="jc-row"><span>시즌<small>자동: 1월 1일부터 신년</small></span><Seg<JimffSeasonSetting> value={s.season} options={[['auto', '자동'], ['xmas', '크리스마스'], ['newyear', '신년']]} onChange={(v) => set({ season: v })} /></div>
      </div>
      <div className="jc-op-col">
        <h2>리모컨 키</h2>
        {(Object.keys(REMOTE_PRESETS) as RemotePreset[]).map((p) => (
          <div className="jc-row" key={p}>
            <span>{REMOTE_PRESETS[p].label}<small>{REMOTE_PRESETS[p].note}</small></span>
            <Seg value={s.remote[p] ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onChange={(v) => set({ remote: { ...s.remote, [p]: v === 'on' } })} />
          </div>
        ))}
        <div className="jc-op-learn">
          <span>배운 키</span>
          <ul>
            {s.remote.learned.length === 0 && <li className="jc-muted">없음</li>}
            {s.remote.learned.map((k) => (
              <li key={k}><kbd>{keyLabel(k)}</kbd><button type="button" aria-label={`${keyLabel(k)} 지우기`} onClick={() => set({ remote: { ...s.remote, learned: s.remote.learned.filter((x) => x !== k) } })}>×</button></li>
            ))}
          </ul>
          <button type="button" className="jc-btn jc-btn--sm" data-on={learnState === 'on' || undefined} onClick={onLearn}>{learnState === 'on' ? '리모컨을 한 번 누르세요 · Esc 취소' : '키 배우기'}</button>
        </div>
        <p className="jc-muted">0.8초 안에 두 번 눌리면 한 번만 받아요.</p>
      </div>
    </section>
  )
}
