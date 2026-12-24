'use client'

// 「JIMFFLEX」 부스 관리 창 — 화면 오른쪽 아래 2초 + 운영자 번호(무대 · 터치 어디서나) · F2. Esc · 닫기로 닫는다.
// 2026-12-24 사용자 「우측 상단 운영자 화면 기능을 우측 하단 누르면 나오는 걸로 다 옮기라」 — 예전 운영자 화면(오른쪽 위)과 앱 관리 창을 이 창 하나로.
// 아이패드 설정처럼(SettingsShell): 지금 부스(상태 · 운영 단추 · 마지막 손님) · 두 화면 · 데스크 / 설정 여섯 칸 / 앱 · 업데이트.
// 데스크 「부스 원격」(JimffRemote)도 같은 SettingsShell · settingsTabs 를 쓴다. 설정은 이 기기에만 저장된다(src/lib/booth/jimff/settings.ts).

import { Fragment, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  Activity, ArrowLeftRight, Camera, Gamepad2, House, KeyRound, MonitorCog, MonitorSmartphone, Play, Power, Printer, RectangleHorizontal, RectangleVertical,
  MoveHorizontal, RefreshCw, RotateCcw, Sparkles, TabletSmartphone, Timer, UserX, Video, Volume2, VolumeX, Wrench, X, type LucideIcon,
} from 'lucide-react'
import { say } from './jimff-sound'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import {
  cleanPoses, FRAME_LABELS, frameNotice, JIMFF_LIMITS, patchJimffSettings, useJimffSettings, useTodayShots, writeJimffSettings,
  type JimffDeskSide, type JimffOrientation, type JimffRotation, type JimffSettings, type JimffStageSide,
} from '@/lib/booth/jimff/settings'
import type { JimffAiModel, JimffSeasonSetting } from '@/lib/booth/jimff/awards'
import { keyLabel, learnRemoteKey, REMOTE_PRESETS, useRemoteLast, type RemotePreset } from '@/lib/booth/jimff/remote'
import { PROGRAM_INFO, type JimffProgram, type JimffTicket } from '@/lib/booth/jimff/link'
import { deskHello, KEEP_UNTIL_LABEL } from '@/lib/booth/jimff/desk'
import type { StageCamera } from './use-stage-camera'
import { buildLabel, UpdateCard, useJimffUpdate } from './JimffAppAdmin'
import { PAPER_LOW, usePrinterLeft } from './use-printer-media'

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

type Dot = 'ok' | 'bad' | 'wait'

const PRINT_TEXT: Record<JimffJob['print'], string> = {
  preparing: '인화본을 만드는 중',
  sending: '프린터로 보내는 중',
  sent: '프린터로 보냄',
  preview: '미리보기만(브라우저)',
  failed: '인화 실패',
  desk: '안내데스크로 보냄',
}

/** 설정 「AI 화질」 설명 — 시간은 awards.ts 의 비교 시험. 원가(원 · 달러)는 화면 어디에도 안 보인다(2026-12-24 사용자) */
const AI_MODEL_NOTE: Record<JimffAiModel, string> = {
  best: '얼굴 · 구도가 가장 좋아요 · 1분 남짓',
  mid: '기본 · 50초 안팎',
  fast: '20초 안팎 · 얼굴이 덜 닮아요',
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

/** 무대 화면이 넘겨주는 지금 상태 · 운영 동작 — 없으면(터치 화면이 무대와 끊겼을 때 · 브라우저) 설정 · 앱만 */
export interface JimffLive {
  camera: StageCamera
  job: JimffJob | null
  demo: boolean
  /** 터치 화면(두 화면판)이 켜져 있나 · 터치 화면에서 고른 다음 팀 */
  touchOn: boolean
  next: JimffTicket | null
  /** 터치 화면에서 열었다(앱이면 무대 창이 잠깐 터치 모니터로 와 있다) — 1분 동안 손대지 않으면 닫힌다 */
  onTouch?: boolean
  /** 데스크 갤러리에 넣지 못한 장수 */
  deskFails?: number
  /** [다시 찍기]가 찍을 것 — 마지막 손님이 한 프로그램 */
  retakeLabel?: string
  onRetake: () => void
  /** 터치 화면에서 고르지 않고 레드카펫 바로 */
  onRedCarpet: () => void
  onCancelNext: () => void
  onReprint: () => void
  onIdle: () => void
}

/**
 * 「부스 관리」 창 — 화면 오른쪽 아래 2초 + 운영자 번호(무대 · 터치 어디서나) · F2.
 * 2026-12-24 사용자 「우측 상단 운영자 화면 기능을 우측 하단 누르면 나오는 걸로 다 옮기라」 — 예전 운영자 화면(오른쪽 위) · 앱 관리 창을 하나로.
 * 데스크 「부스 원격」과 같은 모양(아이패드식): 지금 부스 · 두 화면 · 데스크 / 설정 여섯 칸 / 앱 · 업데이트.
 */
export function JimffPanel({ live, label, note, onClose, onAdmin }: {
  live?: JimffLive
  /** 어느 화면에서 열었나 — 「무대 화면」 · 「터치 화면」 */
  label: string
  /** 창 위 알림(터치 화면이 무대와 끊겼을 때 등) */
  note?: string
  onClose: () => void
  /** 부스 관리자 창(운영 모드 · 기기 설정) — 데모 주소에는 없다 */
  onAdmin?: () => void
}) {
  const settings = useJimffSettings()
  const { learning, learnState, learn } = useLearnKey()
  const update = useJimffUpdate()
  const today = useTodayShots()
  const printer = usePrinterName()
  // 이 부스에서 뽑을 때만 — 프린터가 알려 준 남은 인화 장수(2026-12-24). 못 물으면 설정에 적어 둔 「인화 남음」
  const paperLive = usePrinterLeft(settings.printAt === 'booth')
  const last = useRemoteLast()
  const ago = useSecondsAgo(last?.at ?? null)
  const shell = getBoothShell()

  const tabs: ShellTab[] = []
  if (live) {
    const { camera, job, touchOn, next, deskFails = 0, retakeLabel = '레드카펫 사진' } = live
    const cam: [Dot, string, string] = camera.state === 'ready'
      ? ['ok', '정상', camera.source === 'dslr' ? `DSLR · ${camera.name ?? ''}` : `웹캠 · ${camera.name ?? ''}`]
      : camera.state === 'starting' ? ['wait', '켜는 중', 'DSLR → 웹캠 순서로 찾는 중'] : ['bad', '오류', '10초마다 자동으로 다시 연결해요.']
    // 인화하는 곳 = 안내데스크면 이 부스엔 프린터가 없는 게 정상 — 빨간 「없음」 대신 어디서 뽑는지
    const prn: [Dot, string, string] = settings.printAt === 'desk' ? ['ok', '안내데스크', '데스크 PC 가 받아서 인화해요.'] : !printer.checked ? ['wait', '확인 중', '']
      : printer.shell ? (printer.name ? ['ok', '연결됨', paperLive !== null ? `인화 가능 ${paperLive}장 · ${printer.name}` : printer.name] : ['bad', '없음', '부스 앱에서 프린터를 찾지 못했어요.'])
        : ['wait', '미리보기', '브라우저에서는 미리보기만 돼요.']
    const rem: [Dot, string, string] = last ? ['ok', '정상', `마지막 입력 ${keyLabel(last.key)} · ${ago ?? 0}초 전`] : ['wait', '대기 중', '리모컨을 한 번 눌러 보세요.']
    const tch: [Dot, string, string] = touchOn ? ['ok', '연결됨', next ? `다음 팀 · ${PROGRAM_INFO[next.program].name}` : '손님 선택 대기 중'] : ['wait', '없음', '터치 화면 없이 리모컨으로 바로 레드카펫을 찍어요.']
    const op = (Icon: LucideIcon, text: string, onClick: () => void, o: { off?: boolean; warn?: boolean; ask?: string; gold?: boolean } = {}) => (
      <button type="button" className={`jrp-op${o.gold ? ' jrp-op--gold' : ''}`} data-warn={o.warn || undefined} disabled={o.off}
        onClick={() => { if (!o.ask || window.confirm(o.ask)) onClick() }}><Icon aria-hidden="true" />{text}</button>
    )
    tabs.push({
      key: 'now', label: '지금 부스', icon: Activity, sum: `오늘 ${today}장 · 카메라 ${cam[1]}`,
      body: () => (
        <div className="jrp">
          <ul className="jrp-status">
            {([['카메라', Camera, cam], ['프린터', Printer, prn], ['리모컨', Gamepad2, rem], ['터치 화면', TabletSmartphone, tch]] as const).map(([name, Icon, [dot, state, detail]]) => (
              <li key={name} data-dot={dot}><i><Icon aria-hidden="true" /></i><span><small>{name}</small><b>{state}</b>{detail && <em>{detail}</em>}</span></li>
            ))}
          </ul>
          <dl className="jrp-facts">
            <div><dt>오늘 촬영</dt><dd>{today}</dd></div>
            {settings.printAt === 'desk'
              ? <div><dt>인화하는 곳</dt><dd>안내데스크<small>인화지도 데스크에 넣어요.</small></dd></div>
              : paperLive !== null
                ? <div><dt>인화 가능</dt><dd data-bad={paperLive <= PAPER_LOW || undefined}>{paperLive}장<small>4x6 사진으로 더 뽑을 수 있는 장수예요(6x8 롤 한 칸에 두 장).</small></dd></div>
                : <div><dt>인화 남음</dt><dd data-bad={settings.paperLeft <= 20 || undefined}>{settings.paperLeft}<small>인화지를 넣으면 「인화」에서 남은 장수를 고쳐 주세요.</small></dd></div>}
          </dl>
          {deskFails > 0 && <p className="jrp-note">데스크 PC 로 보내지 못한 결과가 {deskFails}장 있어요. 「두 화면 · 데스크」에서 데스크 연결을 확인해 주세요.</p>}
          <h3>운영</h3>
          <div className="jrp-ops">
            {op(RotateCcw, `${retakeLabel} 다시 찍기`, live.onRetake, { ask: '마지막 손님을 다시 찍을까요?' })}
            {op(Camera, '레드카펫 바로 시작', live.onRedCarpet, { ask: '터치에서 고르지 않고 레드카펫을 바로 찍을까요?' })}
            {op(House, '시작 화면으로', live.onIdle)}
            {/* 카메라 다시 연결 — 늘 보인다(2026-12-22 사용자 「카메라가 끊기면 리셋」) */}
            {op(Video, '카메라 다시 연결', camera.retry, { warn: camera.state !== 'ready' })}
            {op(Printer, settings.printAt === 'desk' ? '데스크에서 1장 더' : '마지막 손님 1장 더', live.onReprint, { off: !job?.sheet || job.print === 'sending' })}
            {op(UserX, `터치에서 고른 팀 지우기${next?.people ? ` (${next.people}명)` : ''}`, live.onCancelNext, { off: !next, ask: '터치에서 고른 팀을 지울까요?' })}
          </div>
          <h3>마지막 손님</h3>
          {job ? (
            <div className="jrp-last">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={job.sheet ?? job.preview} alt="마지막 손님 인화본" />
              <p><b>{job.label}</b>{job.copies}장 · {PRINT_TEXT[job.print]}{job.error ? ` · ${job.error}` : ''}{job.url && <small>{job.url}</small>}</p>
            </div>
          ) : <p className="jrp-note">아직 찍은 손님이 없어요</p>}
        </div>
      ),
    })
  }
  tabs.push({
    key: 'two', label: '두 화면 · 데스크', icon: MonitorSmartphone, sum: live ? (live.touchOn ? '터치 화면 연결됨' : '터치 화면 없음') : '데스크 연결 번호',
    body: () => <TwoScreens camera={live?.camera} touchOn={live?.touchOn} onTouch={live?.onTouch ?? !live} />,
  })
  tabs.push(...settingsTabs({ settings, onSet: patchJimffSettings, onTest: () => say('s-press'), onLearn: () => void learn(), learnState, group: '설정' }))
  const info = update.info
  tabs.push({
    key: 'app', label: '앱 · 업데이트', icon: MonitorCog, group: '부스 앱',
    sum: info ? `앱 ${info.appVersion}${info.newer ? ' · 새 버전 있음' : ''}` : update.jimff ? '확인 중' : '브라우저',
    body: () => (
      <div className="jrp">
        {update.jimff ? (
          <>
            <UpdateCard u={update} />
            <dl className="jrp-facts">
              <div><dt>앱 버전</dt><dd>{info?.appVersion ?? '…'}</dd></div>
              <div><dt>화면 버전</dt><dd>{info ? buildLabel(info.build) : '…'}</dd></div>
              <div><dt>최신</dt><dd>{info?.latest ? buildLabel(info.latest.build) : info?.checkedAt ? '—' : '확인 전'}<small>{info?.latest ? (info.newer ? '새 버전 있음' : '지금이 최신') : ''}</small></dd></div>
            </dl>
          </>
        ) : <p className="jrp-note">브라우저에서 보는 중이에요. 버전 확인 · 업데이트는 설치한 앱에서만 돼요.</p>}
        <div className="jrp-ops">
          <button type="button" className="jrp-op" disabled={update.updating} onClick={() => { if (update.jimff) void update.jimff.reload(); else window.location.reload() }}><RefreshCw aria-hidden="true" />새로고침</button>
          {update.jimff && <button type="button" className="jrp-op" disabled={update.updating} onClick={() => { if (window.confirm('앱을 다시 시작할까요?(20~40초)')) void update.jimff?.restart() }}><RotateCcw aria-hidden="true" />앱 다시 시작</button>}
          {shell && <button type="button" className="jrp-op" disabled={update.updating} onClick={() => { if (window.confirm('앱을 끌까요?')) void shell.quit() }}><Power aria-hidden="true" />앱 끄기</button>}
          {onAdmin && <button type="button" className="jrp-op" onClick={onAdmin}><Wrench aria-hidden="true" />부스 관리자 창</button>}
        </div>
        <p className="jrp-note">업데이트는 인터넷이 필요해요. 바뀐 파일만 받고, 다 받으면 손님이 끝난 뒤 앱이 자동으로 다시 시작해요.</p>
      </div>
    ),
  })

  // 왼쪽 목록이 아홉 칸이라 아래 안내 줄은 두지 않는다 — 알릴 것만 위 띠로
  const banner = note
    ?? (info?.newer && !update.updating && !info.staged ? '새 버전이 있어요. 「앱 · 업데이트」에서 업데이트해 주세요.' : null)
    ?? (live?.onTouch ? '터치 화면에서 열었어요. 1분 동안 손대지 않으면 자동으로 닫혀요.' : null)
  return (
    <SettingsShell
      title="부스 관리" icon={Wrench} onClose={onClose} tabs={tabs} escBlocked={() => learning.current !== null}
      banner={banner ? <p className="jrp-banner">{banner}</p> : null}
      sideLabel={`${label}${live?.demo ? ' · 데모' : ''}`}
    />
  )
}

/** 리모컨 키 배우기 — 운영자 화면 「설정」과 앱 관리 창 「설정」 팝업이 같이 쓴다 */
function useLearnKey() {
  const learning = useRef<{ cancel: () => void } | null>(null)
  const [learnState, setLearnState] = useState<'off' | 'on'>('off')
  useEffect(() => () => learning.current?.cancel(), [])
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
  return { learning, learnState, learn }
}

/**
 * 앱 관리 창(오른쪽 아래 2초) 「설정」 → 운영자 화면 「설정」 장 전부를 팝업으로(2026-12-23 사용자 「오른쪽 아래 눌러서 열리는 창에 설정 버튼을 추가해서
 * 여기에 있는 모든게 팝업창의 형태로」 · 「팝업창은 스크롤 없이」). 무대 · 터치 어느 화면에서 열어도 같은 설정(이 PC 저장 — 두 창이 바로 같이 바뀐다).
 * 가로 화면은 네 칸, 세로(터치) 화면은 두 칸으로 나눠 그린 뒤, 다 그린 크기를 재서 화면 안에 통째로 들어가게 줄인다(스크롤 없음).
 * Esc · 닫기 · 3분 손 안 대면 닫힌다.
 */
/** 팝업 바탕 크기(설계 px) — 이 크기로 그린 뒤 화면에 맞춰 통째로 줄인다(팝업 자체는 스크롤 없음, 오른쪽 칸만 스크롤) */
const POP = { wide: { w: 1600, h: 960 }, tall: { w: 1040, h: 1640 } } as const

/** 설정창 왼쪽 한 칸 — 누르면 오른쪽에 body 를 크게. group 이 바뀌는 곳에 작은 묶음 이름 */
export interface ShellTab { key: string; label: string; icon: LucideIcon; sum?: string; group?: string; body: () => ReactNode }

/**
 * 아이패드 설정처럼 생긴 창(2026-12-24 사용자) — 왼쪽 분류 · 오른쪽 그 분류만 크게(오른쪽 칸만 스크롤).
 * 부스 앱 관리 창 「설정」과 데스크 「부스 원격」이 같이 쓴다. body 로 내보내(portal) 화면 기준으로 자리 잡고, 고정 크기로 그려 화면에 맞춰 줄인다.
 * Esc · 닫기 · 3분 손 안 대면 닫힌다(escBlocked 가 참이면 Esc 는 다른 일 — 리모컨 키 배우기 취소)
 */
const noSub = () => () => {}

export function SettingsShell({ title, icon: TitleIcon, tabs, side, sideLabel, banner, onClose, escBlocked }: {
  title: string; icon: LucideIcon; tabs: ShellTab[]; side?: ReactNode; banner?: ReactNode; onClose: () => void; escBlocked?: () => boolean
  /** 제목 아래 작은 글 — 어느 화면에서 열었나 */
  sideLabel?: string
}) {
  const [tab, setTab] = useState(tabs[0]?.key ?? '')
  const [fit, setFit] = useState<{ shape: 'wide' | 'tall'; scale: number } | null>(null)
  const [touched, setTouched] = useState(0)
  useEffect(() => {
    const measure = () => {
      const vw = window.innerWidth
      const vh = window.innerHeight
      const shape = vh > vw ? 'tall' : 'wide'
      setFit({ shape, scale: Math.min((vw * 0.96) / POP[shape].w, (vh * 0.94) / POP[shape].h) })
    }
    measure()
    window.addEventListener('resize', measure)
    return () => window.removeEventListener('resize', measure)
  }, [])
  const closeRef = useRef(onClose)
  const escRef = useRef(escBlocked)
  useEffect(() => { closeRef.current = onClose; escRef.current = escBlocked }, [onClose, escBlocked])
  useEffect(() => {
    const t = window.setTimeout(() => closeRef.current(), 180_000)
    return () => window.clearTimeout(t)
  }, [touched])
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || escRef.current?.()) return
      e.preventDefault()
      closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  const shape = fit?.shape ?? 'wide'
  const cur = tabs.find((t) => t.key === tab) ?? tabs[0]
  const paneRef = useRef<HTMLDivElement>(null)
  const pick = (key: string) => { setTab(key); paneRef.current?.scrollTo({ top: 0 }) }
  const onClient = useSyncExternalStore(noSub, () => true, () => false)
  if (!onClient) return null
  return createPortal(
    <div className="jc jc-setpop" role="dialog" aria-label={title} onPointerDownCapture={() => setTouched((n) => n + 1)}>
      <div className="jc-op jc-setpop-box" data-shape={shape}
        style={{ width: POP[shape].w, height: POP[shape].h, transform: `translate(-50%, -50%) scale(${fit?.scale ?? 0.5})`, visibility: fit ? undefined : 'hidden' }}>
        <nav className="jc-setpop-side" data-many={tabs.length > 7 ? '' : undefined} aria-label={`${title} 분류`}>
          <h2><TitleIcon aria-hidden="true" /><span>{title}</span>{sideLabel && <small>{sideLabel}</small>}</h2>
          <ul>
            {tabs.map(({ key, label, icon: Icon, sum, group }, i) => (
              <li key={key}>
                {group && group !== tabs[i - 1]?.group && <p className="jc-setpop-group">{group}</p>}
                <button type="button" data-on={key === cur?.key || undefined} onClick={() => pick(key)}>
                  <i><Icon aria-hidden="true" /></i>
                  <span><b>{label}</b>{sum && <small>{sum}</small>}</span>
                </button>
              </li>
            ))}
          </ul>
          {side && <div className="jc-setpop-foot">{side}</div>}
        </nav>
        <section className="jc-setpop-main">
          <header className="jc-setpop-head">
            <h2>{cur && <cur.icon aria-hidden="true" />}{cur?.label}</h2>
            <button type="button" onClick={onClose}><X aria-hidden="true" />닫기</button>
          </header>
          {banner}
          <div className="jc-setpop-pane" ref={paneRef}>{cur?.body()}</div>
        </section>
      </div>
    </div>,
    document.body,
  )
}

/** 설정 분류 — 여덟 묶음을 여섯 칸으로(2026-12-24 사용자 「카테고라이징을 좀 더 잘 해서 복잡하지 않게」). 자주 바꾸는 것부터 */
const SET_CATS: { key: string; label: string; icon: LucideIcon; groups: (keyof SettingsGroups)[]; sum: (s: JimffSettings) => string }[] = [
  { key: 'shoot', label: '촬영', icon: Timer, groups: ['shoot'], sum: (s) => `${s.cuts}컷 · ${s.shootBy === 'press' ? '컷마다 리모컨' : `첫 컷 ${s.firstSec}초`} · 결과 ${s.resultSec}초` },
  { key: 'print', label: '인화', icon: Printer, groups: ['print'], sum: (s) => `${s.printAt === 'desk' ? '안내데스크' : '이 부스'} · ${s.copies}장 · ${FRAME_LABELS[s.frame]}` },
  { key: 'ai', label: 'AI 레드카펫', icon: Sparkles, groups: ['ai'], sum: (s) => (s.ai ? `켬 · ${({ best: '고급', mid: '중간', fast: '빠름' } as Record<string, string>)[s.aiModel] ?? s.aiModel}` : '끔') },
  { key: 'camera', label: '카메라', icon: Camera, groups: ['camera'], sum: (s) => `${s.orientation === 'landscape' ? '가로' : '세로'} · ${s.rotation ? `${s.rotation === 90 ? '시계' : '반시계'} 90°` : '회전 없음'}` },
  { key: 'guide', label: '소리 · 화살표', icon: Volume2, groups: ['sound', 'arrows'], sum: (s) => `소리 ${s.sound ? s.soundVol : '끔'} · 무대 ${s.stageSide === 'left' ? '왼쪽' : '오른쪽'}` },
  { key: 'keys', label: '리모컨 · 번호', icon: Gamepad2, groups: ['remote', 'pin'], sum: (s) => `리모컨 ${[s.remote.space, s.remote.clicker, s.remote.shutter].filter(Boolean).length + s.remote.learned.length}개 · 운영자 번호` },
]

/** 설정 여섯 칸(오른쪽 body) — 이 부스에서는 바로 저장, 데스크 원격에서는 부스로 보내기 */
export function settingsTabs(p: { settings: JimffSettings; onSet: (patch: Partial<JimffSettings>) => void; onTest: () => void; onLearn: () => void; learnState: 'off' | 'on'; remote?: boolean; group?: string }): ShellTab[] {
  return SET_CATS.map((c) => ({
    key: c.key, label: c.label, icon: c.icon, sum: c.sum(p.settings), group: p.group,
    body: () => <Settings key={c.key} settings={p.settings} layout="pane" pick={c.groups} learnState={p.learnState} remote={p.remote} onSet={p.onSet} onTest={p.onTest} onLearn={p.onLearn} />,
  }))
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

/** 설정 묶음을 칸에 어떻게 나누나 — op: 운영자 화면 세 칸(예전 그대로) · wide: 팝업 네 칸 · tall: 세로 터치 화면 팝업 두 칸 */
type SettingsLayout = 'op' | 'pane'
const SETTINGS_COLS: (keyof SettingsGroups)[][] = [['shoot'], ['print', 'camera', 'ai'], ['remote', 'sound', 'arrows', 'pin']]
interface SettingsGroups { shoot: ReactNode; print: ReactNode; camera: ReactNode; ai: ReactNode; remote: ReactNode; sound: ReactNode; arrows: ReactNode; pin: ReactNode }

/** 설정 장 — 값은 settings 로 받고, 바꾸면 onSet(바뀐 칸만). 이 부스에서는 patchJimffSettings, 데스크 원격에서는 부스로 보내기(2026-12-23).
 *  onTest: 소리 들어 보기 · onLearn: 리모컨 키 배우기(원격이면 부스에서 누른다) */
function Settings({ settings: s, onSet: set, onTest, learnState, onLearn, layout = 'op', pick = ['shoot'], remote = false }: { settings: JimffSettings; onSet: (patch: Partial<JimffSettings>) => void; onTest: () => void; learnState: 'off' | 'on'; onLearn: () => void; layout?: SettingsLayout; pick?: (keyof SettingsGroups)[]; remote?: boolean }) {
  const [poses, setPoses] = useState(s.poses.join(', '))
  /** 인화 남음 — 고치는 동안만 따로 들고, 아니면 저장된 값 */
  const [paperDraft, setPaper] = useState<string | null>(null)
  const paper = paperDraft ?? String(s.paperLeft)
  const notice = frameNotice(s)
  const commitPaper = () => {
    const n = Number(paper)
    if (paper.trim() !== '' && Number.isFinite(n)) set({ paperLeft: n })
    setPaper(null)
  }

  const groups: SettingsGroups = {
    shoot: <>
        <H icon={Timer}>촬영</H>
        <div className="jc-row"><span>컷 수</span><Seg value={s.cuts} options={[[1, '1'], [2, '2'], [4, '4']]} onChange={(v) => set({ cuts: v })} /></div>
        <div className="jc-row"><span>셔터<small>{s.shootBy === 'press' ? '손님이 컷마다 리모컨을 눌러 찍어요(레드카펫)' : '숫자를 다 세면 저절로 찍어요'}</small></span><Seg value={s.shootBy} options={[['timer', '자동 카운트다운'], ['press', '컷마다 리모컨']]} onChange={(v) => set({ shootBy: v })} /></div>
        {s.shootBy === 'timer'
          // 첫 컷 전 · 컷 사이를 한 줄에 — 셔터 줄이 들어와도 설정 창이 스크롤 없이 맞게(2026-12-24)
          ? <div className="jc-row"><span>카운트다운</span><span className="jc-step-pair">
              <span><small>첫 컷 전</small><Stepper value={s.firstSec} min={JIMFF_LIMITS.firstSec[0]} max={JIMFF_LIMITS.firstSec[1]} unit="초" onChange={(v) => set({ firstSec: v })} /></span>
              <span><small>컷 사이</small><Stepper value={s.gapSec} min={JIMFF_LIMITS.gapSec[0]} max={JIMFF_LIMITS.gapSec[1]} unit="초" onChange={(v) => set({ gapSec: v })} /></span>
            </span></div>
          : <div className="jc-row"><span>누른 뒤<small>리모컨을 누르고 숫자를 센 뒤 찍어요</small></span><Stepper value={s.gapSec} min={JIMFF_LIMITS.gapSec[0]} max={JIMFF_LIMITS.gapSec[1]} unit="초" onChange={(v) => set({ gapSec: v })} /></div>}
        <div className="jc-row"><span>찍은 사진 확인<small>0초면 바로 합성해요</small></span><Stepper value={s.reviewSec} min={JIMFF_LIMITS.reviewSec[0]} max={JIMFF_LIMITS.reviewSec[1]} unit="초" onChange={(v) => set({ reviewSec: v })} /></div>
        <div className="jc-row"><span>결과 화면</span><Stepper value={s.resultSec} min={JIMFF_LIMITS.resultSec[0]} max={JIMFF_LIMITS.resultSec[1]} unit="초" onChange={(v) => set({ resultSec: v })} /></div>
        <label className="jc-row jc-op-poses">
          <span>포즈 안내<small>쉼표로 나눠요 · 컷마다 순서대로</small></span>
          <input value={poses} onChange={(e) => setPoses(e.target.value)} onBlur={() => { const next = cleanPoses(poses.split(/[,\n]/)); if (next.length) set({ poses: next }); setPoses((next.length ? next : s.poses).join(', ')) }} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur() }} />
        </label>
      </>,
    print: <>
        <H icon={Printer}>인화</H>
        <div className="jc-row"><span>인화 틀</span><Seg value={s.frame} options={[['A', 'A 한 컷'], ['B', 'B 네 컷'], ['C', 'C 와인']]} onChange={(v) => set({ frame: v })} /></div>
        {notice && <p className="jc-op-warn">{notice}</p>}
        <div className="jc-row"><span>인화하는 곳<small>안내데스크는 데스크 PC 가 받자마자 인화해요. 이 부스는 부스 PC 에 프린터를 연결했을 때 골라요.</small></span><Seg value={s.printAt} options={[['desk', '안내데스크'], ['booth', '이 부스']]} onChange={(v) => set({ printAt: v })} /></div>
        <div className="jc-row"><span>인화 매수<small>한 팀에 인화할 레드카펫 사진 장수</small></span><Stepper value={s.copies} min={JIMFF_LIMITS.copies[0]} max={JIMFF_LIMITS.copies[1]} unit="장" onChange={(v) => set({ copies: v })} /></div>
        {/* 인화 남음은 이 부스 프린터 종이 — 안내데스크에서 뽑으면 쓰지 않는다 */}
        {s.printAt === 'booth' && (
          <div className="jc-row">
            <span>인화 남음<small>인화지를 넣으면 남은 장수를 적어 주세요</small></span>
            <span className="jc-paper">
              <input type="number" inputMode="numeric" min={0} max={9999} value={paper} onChange={(e) => setPaper(e.target.value)} onBlur={commitPaper} onKeyDown={(e) => { if (e.key === 'Enter') commitPaper() }} />
              <button type="button" onClick={() => set({ paperLeft: s.paperLeft + 100 })}>+100</button>
            </span>
          </div>
        )}
      </>,
    camera: <>
        <H icon={Camera}>카메라</H>
        <div className="jc-row"><span>카메라 모양<small>카메라를 세웠으면 세로, 눕혔으면(단체 사진) 가로예요. 인화본도 같은 방향이에요.</small></span><Seg<JimffOrientation> value={s.orientation} options={[['portrait', <><RectangleVertical aria-hidden="true" />세로</>], ['landscape', <><RectangleHorizontal aria-hidden="true" />가로</>]]} onChange={(v) => set(v === 'landscape' ? { orientation: v, rotation: 0 } : { orientation: v })} /></div>
        <div className="jc-row"><span>라이브뷰 회전<small>카메라를 세웠으면 90°로 돌려요. 원본 사진도 같이 돌아가요.</small></span><Seg<JimffRotation> value={s.rotation} options={[[0, '그대로'], [90, '시계 90°'], [270, '반시계 90°']]} onChange={(v) => set({ rotation: v })} /></div>
        <div className="jc-row"><span>라이브뷰 좌우 반전<small>찍힌 사진은 뒤집지 않아요</small></span><Seg value={s.mirror ? 'on' : 'off'} options={[['off', '끔'], ['on', '켬']]} onChange={(v) => set({ mirror: v === 'on' })} /></div>
      </>,
    ai: <>
        <H icon={Sparkles}>AI 레드카펫</H>
        <div className="jc-row"><span>AI 옷 합성 · 수상<small>끄면 찍은 사진 그대로 인화해요</small></span><Seg value={s.ai ? 'on' : 'off'} options={[['on', '켬'], ['off', '끔']]} onChange={(v) => set({ ai: v === 'on' })} /></div>
        <div className="jc-row"><span>다 찍은 뒤<small>내려가서 받기는 뒤에서 합성하고 다음 팀이 바로 찍어요. 무대에서 보기는 1분 남짓 합성한 뒤 무대에서 결과를 보여 줘요.</small></span><Seg value={s.aiLeave ? 'leave' : 'stage'} options={[['leave', '내려가서 받기'], ['stage', '무대에서 보기']]} onChange={(v) => set({ aiLeave: v === 'leave' })} /></div>
        <div className="jc-row"><span>AI 화질<small>{AI_MODEL_NOTE[s.aiModel]}</small></span><Seg<JimffAiModel> value={s.aiModel} options={[['best', '고급'], ['mid', '중간'], ['fast', '빠름']]} onChange={(v) => set({ aiModel: v })} /></div>
        <div className="jc-row"><span>시즌<small>자동은 1월 1일부터 신년으로 바뀌어요</small></span><Seg<JimffSeasonSetting> value={s.season} options={[['auto', '자동'], ['xmas', '겨울'], ['newyear', '신년']]} onChange={(v) => set({ season: v })} /></div>
      </>,
    remote: <>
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
          <button type="button" className="jc-btn jc-btn--sm" data-on={learnState === 'on' || undefined} onClick={onLearn}>{learnState === 'on' ? (remote ? '부스에서 리모컨을 한 번 눌러 주세요 · 다시 누르면 취소' : '리모컨을 한 번 눌러 주세요 · Esc 로 취소') : remote ? '키 배우기(부스에서 누르기)' : '키 배우기'}</button>
        </div>
        <p className="jc-muted">0.8초 안에 두 번 눌리면 한 번만 받아요.</p>
      </>,
    sound: <>
        <H icon={Volume2}>안내 소리</H>
        <div className="jc-row"><span>목소리 · 삑 소리<small>무대 TV 와 터치 화면에 같이 적용돼요</small></span><Seg value={s.sound ? 'on' : 'off'} options={[['on', <><Volume2 aria-hidden="true" />켬</>], ['off', <><VolumeX aria-hidden="true" />끔</>]]} onChange={(v) => set({ sound: v === 'on' })} /></div>
        <div className="jc-row"><span>크기</span><span className="jc-paper"><Stepper value={s.soundVol} step={10} min={JIMFF_LIMITS.soundVol[0]} max={JIMFF_LIMITS.soundVol[1]} unit="" onChange={(v) => set({ soundVol: v })} /><button type="button" className="jc-icon-btn" onClick={onTest} aria-label={remote ? '부스에서 들어 보기' : '들어 보기'}><Play aria-hidden="true" /></button></span></div>
      </>,
    arrows: <>
        <H icon={MoveHorizontal}>화살표 방향</H>
        <div className="jc-row"><span>무대 방향<small>터치 화면 「무대로 올라가세요」 화살표</small></span><Seg<JimffStageSide> value={s.stageSide} options={[['left', '← 왼쪽'], ['right', '오른쪽 →']]} onChange={(v) => set({ stageSide: v })} /></div>
        <div className="jc-row"><span>터치 화면 쪽<small>무대에서 TV 를 볼 때 · TV 「터치스크린에서 골라 주세요」</small></span><Seg<JimffStageSide> value={s.touchSide} options={[['left', '← 왼쪽'], ['right', '오른쪽 →']]} onChange={(v) => set({ touchSide: v })} /></div>
        <div className="jc-row"><span>안내데스크 쪽<small>무대에서 TV 를 볼 때 · TV 「티켓 박스로 가서」</small></span><Seg<JimffDeskSide> value={s.deskSide} options={[['left', '← 왼쪽'], ['none', '화살표 없음'], ['right', '오른쪽 →']]} onChange={(v) => set({ deskSide: v })} /></div>
      </>,
    pin: <>
        <H icon={KeyRound}>운영자 번호</H>
        <PinRow pin={s.operatorPin} onSave={(operatorPin) => set({ operatorPin })} />
      </>,
  }

  return (
    <section className="jc-op-set" data-layout={layout}>
      {(layout === 'pane' ? [pick] : SETTINGS_COLS).map((col) => (
        <div className="jc-op-col" key={col.join()}>{col.map((g) => <Fragment key={g}>{groups[g]}</Fragment>)}</div>
      ))}
    </section>
  )
}

/** 두 화면판 — 고를 수 있는 프로그램, 사주 · 관상 확대(빨간 네모가 찍힐 자리), 화면 바꾸기 */
/** 운영자 번호 네 자리 — 화면 오른쪽 아래 모서리 2초 뒤에 묻는다(부스 관리 창) */
function PinRow({ pin, onSave }: { pin: string; onSave: (pin: string) => void }) {
  const [draft, setDraft] = useState<string | null>(null)
  const value = draft ?? pin
  const save = () => { if (draft && /^\d{4}$/.test(draft)) onSave(draft); setDraft(null) }
  return (
    <div className="jc-row">
      <span>부스 관리 창을 열 때<small>화면 오른쪽 아래 모서리를 2초 누른 뒤 이 네 자리를 넣어요</small></span>
      <span className="jc-paper">
        <input inputMode="numeric" maxLength={4} value={value} onChange={(e) => setDraft(e.target.value.replace(/\D/g, '').slice(0, 4))} onBlur={save} onKeyDown={(e) => { if (e.key === 'Enter') save() }} aria-label="운영자 번호" />
      </span>
    </div>
  )
}

/** 두 화면 · 데스크 — 무대 카메라 미리보기 · 두 화면 바꾸기 · 데스크 PC 연결 번호 */
function TwoScreens({ camera, touchOn, onTouch }: { camera?: StageCamera; touchOn?: boolean; onTouch: boolean }) {
  const shell = getBoothShell()
  const preview = useRef<HTMLCanvasElement>(null)
  const [live, setLive] = useState(false)
  const liveRef = camera?.liveRef
  useEffect(() => {
    if (!liveRef) return
    const timer = window.setInterval(() => {
      const from = liveRef.current, to = preview.current
      if (!to) return
      setLive(Boolean(from))
      if (from) to.getContext('2d')!.drawImage(from, 0, 0, to.width, to.height)
    }, 100)
    return () => window.clearInterval(timer)
  }, [liveRef])
  // 2026-12-23 사용자 「고를 수 있는 프로그램 · 확대 한도 같은 사주 · 관상 설정은 이제 필요 없다」 — 프로그램 켜고 끄기 · 사주 · 관상 따로 찍기를 없앴다
  return (
    <div className="jrp jrp-two">
      {camera && (
        <figure className="jrp-cam">
          <canvas ref={preview} width={500} height={750} />
          <figcaption>{live ? '무대 카메라' : '시작 화면에서 열면 카메라가 보여요'}</figcaption>
        </figure>
      )}
      <div className="jrp">
        {(touchOn !== undefined || shell?.swapScreens) && <h3>화면</h3>}
        {touchOn !== undefined && <p className="jrp-note">{touchOn ? '터치 화면이 켜져 있어요. 손님이 터치 화면에서 먼저 골라야 시작해요.' : '터치 화면이 없어요. 리모컨을 누르면 바로 레드카펫 촬영을 시작해요.'}</p>}
        {/* 터치 화면에서 연 동안은 두 창이 잠깐 자리를 바꿔 있어 눌러도 보이는 게 없다 — 무대 화면에서 열었을 때만(점검 S-5) */}
        {shell?.swapScreens && (onTouch
          ? <p className="jrp-note">두 화면 서로 바꾸기는 무대 화면(키보드 F2 또는 무대 화면 오른쪽 아래)에서 열었을 때만 돼요.</p>
          : <div className="jrp-ops"><button type="button" className="jrp-op" onClick={() => { if (window.confirm('무대 TV 와 터치 화면을 서로 바꿀까요?')) void shell.swapScreens?.() }}><ArrowLeftRight aria-hidden="true" />두 화면 서로 바꾸기</button></div>)}
        <DeskInfo />
      </div>
    </div>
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
    <>
      <h3>데스크 PC 연결</h3>
      {hello === undefined
        ? <p className="jrp-note">확인하는 중…</p>
        : hello
          ? <>
              <dl className="jrp-facts">
                <div><dt>부스 번호</dt><dd className="jrp-code">{hello.code}<small>데스크 앱에 이 네 자리만 넣으면 돼요</small></dd></div>
                <div><dt>보관한 결과</dt><dd>{hello.count}장<small>{KEEP_UNTIL_LABEL}까지 보관{hello.freeMb !== null ? ` · 남은 공간 ${hello.freeMb >= 1024 ? `${(hello.freeMb / 1024).toFixed(1)}GB` : `${hello.freeMb}MB`}` : ''}</small></dd></div>
              </dl>
              <p className="jrp-note">두 PC 가 같은 와이파이에 있어야 해요 · 이 PC {hello.addresses.join(' · ') || '와이파이 연결 없음'}</p>
              {(hello.error || (hello.freeMb !== null && hello.freeMb < 2048)) && <p className="jrp-note" data-bad="">{hello.error ?? '디스크 공간이 2GB 아래예요. 사진을 저장하지 못할 수 있어요.'}</p>}
            </>
          : getBoothShell()
            ? <p className="jrp-note" data-bad="">데스크용 사진 보관이 켜지지 않았어요. 다른 프로그램이 포트 17880 을 쓰고 있을 수 있으니 앱을 다시 시작해 주세요.</p>
            : <p className="jrp-note">부스 앱에서만 켜져요. 브라우저에서는 데스크로 보내지 않아요.</p>}
    </>
  )
}
