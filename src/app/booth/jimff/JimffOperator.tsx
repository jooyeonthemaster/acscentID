'use client'

// 「JIMFFLEX」 운영자 화면 — F2 또는 부스 관리자 창 홈의 「JIMFFLEX 운영자 화면」으로 연다. Esc 로 닫는다.
// 첫 장(화면초안 4 운영자): 카메라 · 프린터 · 리모컨 상태 점 · 오늘 촬영 · 인화 남음 · [다시 찍기] [인화](한 장 더) [대기 화면].
// 설정 장: 컷 수 · 초 · 결과 화면 시간 · 포즈 목록 · AI 시상식(켬 · 시즌) · 인화 틀 · 인화 매수 · 인화 남음 · 라이브뷰 회전 · 리모컨 키(묶음 켜고 끄기 · 키 배우기).
// 설정은 이 기기에만 저장된다(src/lib/booth/jimff/settings.ts). 운영 모드 바꾸기 · 기기 설정은 [부스 관리자 창](비밀번호).
// 2026-12-18 저녁(사용자 「관리자창이 텍스트 위주라 불편해. 아이콘 같은 걸」): 탭 · 상태 · 큰 단추 · 설정 묶음마다 아이콘(lucide-react).
//   설정에 카메라 모양(세로 · 가로) · 안내 소리(켬 · 크기 · 들어 보기) · 무대 방향(터치 화면 화살표)을 더했다.

import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  Camera, Gamepad2, House, Image as ImageIcon, KeyRound, LayoutGrid, MonitorSmartphone, Play, Printer, RectangleHorizontal, RectangleVertical,
  RefreshCw, RotateCcw, Settings2, Sparkles, TabletSmartphone, Timer, Volume2, VolumeX, Wrench, X, type LucideIcon,
} from 'lucide-react'
import { say } from './jimff-sound'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import {
  cleanPoses, frameNotice, JIMFF_LIMITS, useTodayShots, withCuts, withFrame, writeJimffSettings,
  type JimffDeskSide, type JimffOrientation, type JimffRotation, type JimffSettings, type JimffStageSide,
} from '@/lib/booth/jimff/settings'
import type { JimffAiModel, JimffSeasonSetting } from '@/lib/booth/jimff/awards'
import { keyLabel, learnRemoteKey, REMOTE_PRESETS, useRemoteLast, type RemotePreset } from '@/lib/booth/jimff/remote'
import { JIMFF_PROGRAMS, PROGRAM_INFO, type JimffProgram, type JimffTicket } from '@/lib/booth/jimff/link'
import { deskHello, KEEP_UNTIL_LABEL } from '@/lib/booth/jimff/desk'
import type { StageCamera } from './use-stage-camera'
import { UpdateCard, useJimffUpdate } from './JimffAppAdmin'

export interface JimffJob {
  id: number
  /** 무엇을 했나 — 「레드카펫 사진 · B 네 컷」 · 「사주」 */
  label: string
  /** 무엇을 했나(데스크 갤러리 분류) */
  program?: JimffProgram
  copies: number
  /** 화면에 보일 인화본(QR 을 넣기 전엔 폰 저장본) */
  preview: string
  /** 프린터로 보낸 원판(QR 포함) */
  sheet: string | null
  /** 화면 QR(data URL) · 폰 저장 주소 */
  qr: string | null
  url: string | null
  /** preparing: 만드는 중 · sending: 보내는 중 · sent: 프린터로 보냄 · preview: 브라우저라 미리보기만 · failed */
  print: 'preparing' | 'sending' | 'sent' | 'preview' | 'failed' | 'desk'
  error: string | null
  shotId: string | null
}

type View = 'main' | 'settings' | 'two' | 'sheet'
type Dot = 'ok' | 'bad' | 'wait'

const PRINT_TEXT: Record<JimffJob['print'], string> = {
  preparing: '인화본을 만드는 중',
  sending: '프린터로 보내는 중',
  sent: '프린터로 보냄',
  preview: '브라우저라 미리보기만(인쇄 앱 없음)',
  failed: '인화 실패',
  desk: '안내데스크에 인화 맡김',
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

export function JimffOperator({ settings, camera, job, demo, touchOn, next, onTouch = false, deskFails = 0, retakeLabel = '레드카펫 사진', onClose, onRetake, onRedCarpet, onCancelNext, onReprint, onIdle, onAdmin }: {
  settings: JimffSettings
  camera: StageCamera
  job: JimffJob | null
  demo: boolean
  /** 터치 화면(두 화면판)이 켜져 있나 · 터치 화면에서 고른 다음 팀 */
  touchOn: boolean
  next: JimffTicket | null
  /** 터치 화면에서 열었다(앱이면 이 화면이 터치 모니터에 와 있다) — 1분 동안 손대지 않으면 닫힌다 */
  onTouch?: boolean
  /** 데스크 갤러리에 넣지 못한 장수 */
  deskFails?: number
  /** [다시 찍기]가 찍을 것 — 마지막 손님이 한 프로그램 */
  retakeLabel?: string
  onClose: () => void
  onRetake: () => void
  /** 터치 화면에서 고르지 않고 레드카펫 바로 */
  onRedCarpet: () => void
  onCancelNext: () => void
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
    : camera.state === 'starting' ? ['wait', '확인 중', 'DSLR 브리지 → 웹캠 순서로 찾는 중'] : ['bad', '안 됨', `${camera.error ?? ''} 10초마다 저절로 다시 연결해요`]
  // 인화하는 곳 = 안내데스크면 이 부스엔 프린터가 없는 게 정상 — 빨간 「없음」 대신 어디서 뽑는지
  const prn: [Dot, string, string] = settings.printAt === 'desk' ? ['ok', '안내데스크', '데스크 PC 가 받아서 뽑아요 · 데스크 연결은 「두 화면 · 사주 · 관상」 탭'] : !printer.checked ? ['wait', '확인 중', '']
    : printer.shell ? (printer.name ? ['ok', '연결됨', printer.name] : ['bad', '없음', '부스 앱에 프린터가 잡히지 않아요'])
      : ['wait', '미리보기', '브라우저 — 부스 앱에서 열면 바로 인화']
  const rem: [Dot, string, string] = last ? ['ok', '받음', `${keyLabel(last.key)} · ${ago ?? 0}초 전`] : ['wait', '기다림', '리모컨을 한 번 눌러 보세요']

  const tch: [Dot, string, string] = touchOn ? ['ok', '연결됨', next ? `다음 팀 · ${PROGRAM_INFO[next.program].name}` : '고르기를 기다리는 중'] : ['wait', '없음', '없으면 리모컨으로 바로 레드카펫을 찍어요']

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

  const update = useJimffUpdate()
  return (
    <div className="jc-op" role="dialog" aria-label="운영자 화면">
      <header className="jc-op-top">
        <p className="jc-brand jc-op-brand">JIMFFLEX</p>
        <nav className="jc-op-nav">
          <button type="button" data-on={view === 'main' || undefined} onClick={() => setView('main')}><LayoutGrid aria-hidden="true" />운영</button>
          <button type="button" data-on={view === 'settings' || undefined} onClick={() => setView('settings')}><Settings2 aria-hidden="true" />설정</button>
          <button type="button" data-on={view === 'two' || undefined} onClick={() => setView('two')}><MonitorSmartphone aria-hidden="true" />두 화면 · 사주 · 관상</button>
          <button type="button" data-on={view === 'sheet' || undefined} onClick={() => setView('sheet')} disabled={!job}><ImageIcon aria-hidden="true" />인화 미리보기</button>
          {onAdmin && <button type="button" onClick={onAdmin}><Wrench aria-hidden="true" />부스 관리자 창</button>}
          <button type="button" onClick={onClose}><X aria-hidden="true" />닫기 <kbd>Esc</kbd></button>
        </nav>
      </header>

      {/* 앱 업데이트 — 운영자 화면을 열면 맨 위에 바로(2026-12-20 사용자 「관리자창에 들어가면 크게 업데이트 관련 버튼이 바로 보이게」). 설치한 앱에서만 */}
      {view === 'main' && update.jimff && <div className="jc-op-update"><UpdateCard u={update} /></div>}

      {view === 'main' && (
        <section className="jc-op-main">
          <div className="jc-op-stats">
            <ul className="jc-op-status">
              {([['카메라', Camera, cam], ['프린터', Printer, prn], ['리모컨', Gamepad2, rem], ['터치', TabletSmartphone, tch]] as const).map(([name, Icon, [dot, state, detail]]) => (
                <li key={name}>
                  <i data-dot={dot}><Icon aria-hidden="true" /></i>
                  <b>{name}</b>
                  <span>{state}</span>
                  <small>{detail}</small>
                </li>
              ))}
            </ul>
            <div className="jc-op-num"><Camera className="jc-op-num-icon" aria-hidden="true" /><b>{today}</b><span>오늘 촬영</span></div>
            {settings.printAt === 'desk'
              ? <div className="jc-op-num" data-word=""><Printer className="jc-op-num-icon" aria-hidden="true" /><b>데스크</b><span>인화하는 곳<small>안내데스크 PC 가 뽑아요 · 인화지도 거기서</small></span></div>
              : <div className="jc-op-num" data-low={settings.paperLeft <= 20 || undefined}><Printer className="jc-op-num-icon" aria-hidden="true" /><b>{settings.paperLeft}</b><span>인화 남음<small>인화지를 넣으면 「설정」에서 적어요</small></span></div>}
          </div>
          <div className="jc-op-actions">
            <button type="button" className="jc-btn jc-tile" onClick={onRetake}><RotateCcw aria-hidden="true" /><span>{retakeLabel} 다시 찍기</span></button>
            <button type="button" className="jc-btn jc-btn--red jc-tile" onClick={onReprint} disabled={!job?.sheet || job.print === 'sending'}><Printer aria-hidden="true" /><span>{settings.printAt === 'desk' ? '1장 더 — 데스크에서' : '마지막 손님 1장 더'}</span></button>
            <button type="button" className="jc-btn jc-tile" onClick={onIdle}><House aria-hidden="true" /><span>대기 화면</span></button>
            {/* 카메라 다시 연결 — 늘 보인다(화면이 멈춰도 「연결됨」으로 남던 때가 있어 맨 아래 작은 글씨로만 나오던 것, 2026-12-22 사용자 「카메라가 끊기면 리셋」) */}
            <button type="button" className="jc-btn jc-tile" data-warn={camera.state !== 'ready' || undefined} onClick={camera.retry}><RefreshCw aria-hidden="true" /><span>카메라 다시 연결</span></button>
          </div>
          {onTouch && <p className="jc-op-touchnote">터치 화면에서 연 운영자 화면이에요 · 1분 동안 손대지 않으면 저절로 닫혀요</p>}
          {deskFails > 0 && <p className="jc-op-warn">데스크 PC 로 보내지 못한 결과가 {deskFails}장 있어요 — 「두 화면 · 사주 · 관상」 탭의 데스크 칸을 확인해 주세요</p>}
          <p className="jc-op-foot">
            {job ? <>마지막 손님 · {job.label} · {job.copies}장 · {PRINT_TEXT[job.print]}{job.error ? ` — ${job.error}` : ''}</> : '아직 찍은 손님이 없어요'}
            {demo && <span className="jc-op-demo">데모 주소 — 통계 · 관리자 창 없음</span>}
          </p>
        </section>
      )}

      {view === 'settings' && <Settings settings={settings} learnState={learnState} onLearn={() => void learn()} />}

      {view === 'two' && <TwoScreens settings={settings} camera={camera} touchOn={touchOn} next={next} onTouch={onTouch} onRedCarpet={onRedCarpet} onCancelNext={onCancelNext} />}

      {view === 'sheet' && job && (
        <section className="jc-op-sheet">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={job.sheet ?? job.preview} alt="인화 원판 4×6" />
          <div>
            <p>4×6 인화 원판 · {job.label}</p>
            <p>{job.sheet ? '사주는 가로 원판이라 프린터가 돌려 찍어요' : 'QR 을 넣는 중'}</p>
            {job.url && <p className="jc-op-url">{job.url}</p>}
            <button type="button" className="jc-btn" onClick={() => window.print()} disabled={!job.sheet}>브라우저로 인쇄</button>
          </div>
        </section>
      )}
    </div>
  )
}

/** 설정 묶음 제목 — 아이콘 + 글 */
function H({ icon: Icon, children }: { icon: LucideIcon; children: ReactNode }) {
  return <h2><Icon aria-hidden="true" />{children}</h2>
}

function Stepper({ value, min, max, unit, step = 1, onChange }: { value: number; min: number; max: number; unit: string; step?: number; onChange: (v: number) => void }) {
  return (
    <span className="jc-step">
      <button type="button" onClick={() => onChange(Math.max(min, value - step))} disabled={value <= min} aria-label="줄이기">−</button>
      <b>{value}{unit}</b>
      <button type="button" onClick={() => onChange(Math.min(max, value + step))} disabled={value >= max} aria-label="늘리기">+</button>
    </span>
  )
}

function Seg<T extends string | number>({ value, options, onChange }: { value: T; options: [T, ReactNode][]; onChange: (v: T) => void }) {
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
        <H icon={Timer}>촬영</H>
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
        <H icon={Printer}>인화</H>
        <div className="jc-row"><span>인화 틀</span><Seg value={s.frame} options={[['A', 'A 한 컷'], ['B', 'B 네 컷'], ['C', 'C 와인']]} onChange={(v) => writeJimffSettings((p) => withFrame(p, v))} /></div>
        {notice && <p className="jc-op-warn">{notice}</p>}
        <div className="jc-row"><span>레드카펫 인화 매수<small>사주 · 관상은 「두 화면 · 사주 · 관상」 탭</small></span><Stepper value={s.copies} min={JIMFF_LIMITS.copies[0]} max={JIMFF_LIMITS.copies[1]} unit="장" onChange={(v) => set({ copies: v })} /></div>
        <div className="jc-row">
          <span>인화 남음<small>인화지를 넣으면 장수를 적어요</small></span>
          <span className="jc-paper">
            <input type="number" inputMode="numeric" min={0} max={9999} value={paper} onChange={(e) => setPaper(e.target.value)} onBlur={commitPaper} onKeyDown={(e) => { if (e.key === 'Enter') commitPaper() }} />
            <button type="button" onClick={() => set({ paperLeft: s.paperLeft + 100 })}>+100</button>
          </span>
        </div>
        <H icon={Camera}>카메라</H>
        <div className="jc-row"><span>카메라 모양<small>세로: 카메라를 세워 넣음 · 가로: 눕혀 넣음(단체 사진) — 인화본도 같이</small></span><Seg<JimffOrientation> value={s.orientation} options={[['portrait', <><RectangleVertical aria-hidden="true" />세로</>], ['landscape', <><RectangleHorizontal aria-hidden="true" />가로</>]]} onChange={(v) => set(v === 'landscape' ? { orientation: v, rotation: 0 } : { orientation: v })} /></div>
        <div className="jc-row"><span>라이브뷰 회전<small>카메라를 세워 넣었으면 90° · 원본도 같이 돌아요</small></span><Seg<JimffRotation> value={s.rotation} options={[[0, '그대로'], [90, '시계 90°'], [270, '반시계 90°']]} onChange={(v) => set({ rotation: v })} /></div>
        <div className="jc-row"><span>라이브뷰 좌우 반전<small>찍힌 사진은 뒤집지 않아요</small></span><Seg value={s.mirror ? 'on' : 'off'} options={[['off', '끔'], ['on', '켬']]} onChange={(v) => set({ mirror: v === 'on' })} /></div>
        <H icon={Sparkles}>AI 시상식</H>
        <div className="jc-row"><span>레드카펫 사진 · 수상<small>끄면 찍은 그대로 인화</small></span><Seg value={s.ai ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onChange={(v) => set({ ai: v === 'on' })} /></div>
        <div className="jc-row"><span>다 찍은 뒤<small>내려가서 받기: 합성은 뒤에서, 다음 팀이 바로 찍음 · 무대에서 보기: 1분 남짓 합성 · 결과를 무대에서</small></span><Seg value={s.aiLeave ? 'leave' : 'stage'} options={[['leave', '내려가서 받기'], ['stage', '무대에서 보기']]} onChange={(v) => set({ aiLeave: v === 'leave' })} /></div>
        <div className="jc-row"><span>AI 화질<small>{AI_MODEL_NOTE[s.aiModel]}</small></span><Seg<JimffAiModel> value={s.aiModel} options={[['best', '고급'], ['mid', '중간'], ['fast', '빠름']]} onChange={(v) => set({ aiModel: v })} /></div>
        <div className="jc-row"><span>시즌<small>자동: 1월 1일부터 신년</small></span><Seg<JimffSeasonSetting> value={s.season} options={[['auto', '자동'], ['xmas', '겨울'], ['newyear', '신년']]} onChange={(v) => set({ season: v })} /></div>
      </div>
      <div className="jc-op-col">
        <H icon={Gamepad2}>리모컨 키</H>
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
        <H icon={Volume2}>안내 소리</H>
        <div className="jc-row"><span>목소리 · 삑 소리<small>무대 TV 와 터치 화면이 같이 따라요</small></span><Seg value={s.sound ? 'on' : 'off'} options={[['on', <><Volume2 aria-hidden="true" />켬</>], ['off', <><VolumeX aria-hidden="true" />끔</>]]} onChange={(v) => set({ sound: v === 'on' })} /></div>
        <div className="jc-row"><span>크기</span><span className="jc-paper"><Stepper value={s.soundVol} step={10} min={JIMFF_LIMITS.soundVol[0]} max={JIMFF_LIMITS.soundVol[1]} unit="" onChange={(v) => set({ soundVol: v })} /><button type="button" className="jc-icon-btn" onClick={() => say('s-press')} aria-label="들어 보기"><Play aria-hidden="true" /></button></span></div>
        <div className="jc-row"><span>무대 방향<small>터치 화면 「무대로 올라가세요」 화살표</small></span><Seg<JimffStageSide> value={s.stageSide} options={[['left', '← 왼쪽'], ['right', '오른쪽 →']]} onChange={(v) => set({ stageSide: v })} /></div>
        <div className="jc-row"><span>터치 화면 쪽<small>무대에 서서 TV 를 볼 때 — TV 「터치스크린에서 골라 주세요」 화살표</small></span><Seg<JimffStageSide> value={s.touchSide} options={[['left', '← 왼쪽'], ['right', '오른쪽 →']]} onChange={(v) => set({ touchSide: v })} /></div>
        <div className="jc-row"><span>TICKET BOX 쪽<small>무대에 서서 TV 를 볼 때 안내데스크가 있는 쪽 — 결과 · 「내려와 주세요」 화살표</small></span><Seg<JimffDeskSide> value={s.deskSide} options={[['left', '← 왼쪽'], ['none', '화살표 없음'], ['right', '오른쪽 →']]} onChange={(v) => set({ deskSide: v })} /></div>
        <H icon={KeyRound}>운영자 번호</H>
        <PinRow pin={s.operatorPin} onSave={(operatorPin) => set({ operatorPin })} />
      </div>
    </section>
  )
}

/** 두 화면판 — 고를 수 있는 프로그램, 사주 · 관상 확대(빨간 네모가 찍힐 자리), 화면 바꾸기 */
/** 운영자 번호 네 자리 — 터치 화면 오른쪽 위 모서리 2초 뒤에 묻는다 */
function PinRow({ pin, onSave }: { pin: string; onSave: (pin: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? pin
  const save = () => { if (draft && /^\d{4}$/.test(draft)) onSave(draft); setDraft(null) }
  return (
    <div className="jc-row">
      <span>터치 화면에서 열 때<small>오른쪽 위 모서리 2초 → 이 네 자리</small></span>
      <span className="jc-paper">
        <input inputMode="numeric" maxLength={4} value={value} onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 4))} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save() }} aria-label="운영자 번호" />
      </span>
    </div>
  )
}

function TwoScreens({ settings: s, camera, touchOn, next, onTouch, onRedCarpet, onCancelNext }: { settings: JimffSettings; camera: StageCamera; touchOn: boolean; next: JimffTicket | null; onTouch: boolean; onRedCarpet: () => void; onCancelNext: () => void }) {
  const set = (patch: Partial<JimffSettings>) => writeJimffSettings((prev) => ({ ...prev, ...patch }))
  const shell = getBoothShell()
  const preview = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)
  const { liveRef } = camera
  useEffect(() => {
    const timer = window.setInterval(() => {
      const from = liveRef.current, to = preview.current
      if (!to) return
      setLive(Boolean(from))
      if (from) to.getContext('2d')!.drawImage(from, 0, 0, to.width, to.height)
    }, 100)
    return () => window.clearInterval(timer)
  }, [liveRef])
  return (
    <section className="jc-op-two">
      <div>
        <div className="jc-op-zoom">
          <canvas ref={preview} width={500} height={750} />
        </div>
        <p className="jc-muted">{live ? '사주 · 관상은 얼굴을 찾아 안내 타원에 맞게 저절로 키워요' : '대기 화면에서 열면 카메라가 보여요'}</p>
      </div>
      <div className="jc-op-col">
        <H icon={LayoutGrid}>고를 수 있는 프로그램</H>
        {JIMFF_PROGRAMS.map((p) => (
          <div className="jc-row" key={p}>
            <span>{PROGRAM_INFO[p].name}</span>
            <Seg value={s.programs.includes(p) ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onChange={(v) => { const on = JIMFF_PROGRAMS.filter((x) => (x === p ? v === 'on' : s.programs.includes(x))); if (on.length) set({ programs: on }) }} />
          </div>
        ))}
        <H icon={Sparkles}>사주 · 관상</H>
        <div className="jc-row"><span>확대 한도<small>얼굴이 작으면 이만큼까지 키워요</small></span><Stepper value={s.readingZoom / 10} step={0.1} min={1} max={4} unit="배" onChange={(v) => set({ readingZoom: Math.round(v * 10) })} /></div>
        <div className="jc-row"><span>인화하는 곳<small>안내데스크: 데스크 PC 가 받자마자 뽑음(프린터가 데스크에만 있을 때) · 이 부스: 부스 PC 에 프린터를 꽂았을 때</small></span><Seg value={s.printAt} options={[['booth', '이 부스'], ['desk', '안내데스크']]} onChange={(v) => set({ printAt: v })} /></div>
        <div className="jc-row"><span>AI 초상<small>얼굴이 달라지면 찍은 사진으로</small></span><Seg value={s.readingAi ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onChange={(v) => set({ readingAi: v === 'on' })} /></div>
        <div className="jc-row"><span>결과 화면</span><Stepper value={s.readingSec} step={5} min={JIMFF_LIMITS.readingSec[0]} max={JIMFF_LIMITS.readingSec[1]} unit="초" onChange={(v) => set({ readingSec: v })} /></div>
        <div className="jc-row"><span>사주 · 관상 인화 매수</span><Stepper value={s.readingCopies} min={JIMFF_LIMITS.readingCopies[0]} max={JIMFF_LIMITS.readingCopies[1]} unit="장" onChange={(v) => set({ readingCopies: v })} /></div>
      </div>
      <div className="jc-op-col">
        <H icon={MonitorSmartphone}>화면</H>
        <p className="jc-muted">{touchOn ? '터치 화면이 켜져 있어요. 먼저 골라야 시작해요.' : '터치 화면이 없어요. 리모컨을 누르면 바로 레드카펫이에요.'}</p>
        {/* 터치 화면에서 연 동안은 두 창이 잠깐 자리를 바꿔 있어 눌러도 보이는 게 없다 — F2(키보드)로 열었을 때만(점검 S-5) */}
        {shell?.swapScreens && (onTouch
          ? <p className="jc-muted">두 화면 서로 바꾸기는 키보드 F2 로 연 운영자 화면에서 해 주세요.</p>
          : <button type="button" className="jc-btn" onClick={() => void shell.swapScreens?.()}>두 화면 서로 바꾸기</button>)}
        <button type="button" className="jc-btn" onClick={onCancelNext} disabled={!next}>고른 것 지우기{next ? ` (${PROGRAM_INFO[next.program].name})` : ''}</button>
        <button type="button" className="jc-btn" onClick={onRedCarpet}>고르지 않고 레드카펫 바로 시작</button>
        <DeskInfo />
      </div>
    </section>
  )
}

/** 데스크 PC(사진 보여 주기 · 다시 뽑기)에 넣을 이 부스 PC 주소 · 연결 번호 — 부스 앱 안에서만 */
function DeskInfo() {
  const [hello, setHello] = useState<Awaited<ReturnType<typeof deskHello>> | undefined>(undefined)
  useEffect(() => {
    let alive = true
    void deskHello().then((h) => { if (alive) setHello(h) })
    return () => { alive = false }
  }, [])
  return (
    <div className="jc-op-desk">
      <H icon={Printer}>데스크 PC 연결</H>
      {hello === undefined
        ? <p className="jc-muted">확인하는 중…</p>
        : hello
          ? <>
              <p className="jc-row"><span>부스 번호<small>데스크 앱에 이 네 자리만 넣으면 돼요</small></span><b className="jc-op-code">{hello.code}</b></p>
              <p className="jc-muted">두 PC 가 같은 와이파이에 있어야 해요 · 이 PC {hello.addresses.join(' · ') || '와이파이 연결 없음'} · 모아 둔 결과 {hello.count}장({KEEP_UNTIL_LABEL}까지 보관){hello.freeMb !== null ? ` · 남은 공간 ${hello.freeMb >= 1024 ? `${(hello.freeMb / 1024).toFixed(1)}GB` : `${hello.freeMb}MB`}` : ''}</p>
              {(hello.error || (hello.freeMb !== null && hello.freeMb < 2048)) && <p className="jc-op-warn">{hello.error ?? '디스크 공간이 2GB 아래예요 — 사진을 저장하지 못할 수 있어요'}</p>}
            </>
          : getBoothShell()
            ? <p className="jc-op-warn">데스크용 사진 보관이 켜지지 않았어요(포트 17880 을 다른 프로그램이 쓰는 중일 수 있어요). 앱을 껐다 켜 주세요.</p>
            : <p className="jc-muted">부스 앱 안에서만 켜져요(브라우저에서는 데스크로 보내지 않아요).</p>}
    </div>
  )
}
