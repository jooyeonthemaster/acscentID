/**
 * 매장 부스 exe(tools/booth-app) 가 preload 로 넣어주는 기능.
 * 브라우저에서 열면 없다 — 그때는 window.print() 등 웹 방식으로 폴백한다.
 */
import { noteAct } from '@/lib/ops-monitor/acts-client'

/** 짐플렉스 두 앱의 버전 · 업데이트 상태(tools/booth-app/app/main.js jimffInfo) */
export interface JimffAppInfo {
  app: 'booth' | 'desk' | ''
  appVersion: string
  /** 화면 빌드 — YYYYMMDD-HHMMSS(설치 파일 · 업데이트가 넣는다) */
  build: string
  builtAt: string
  canUpdate: boolean
  latest: { build: string; builtAt: string; appVersion: string } | null
  newer: boolean
  checkedAt: number
  checkError: string
  /** auto: 저절로(밤) 시작한 업데이트 · waiting: 다 받아 두고 손님이 끝나 다시 켜기를 기다리는 중 */
  progress: { phase: 'check' | 'download' | 'install' | 'done' | 'failed'; done: number; total: number; fetched: number; bytes: number; error: string; startedAt: number; auto?: boolean; waiting?: boolean } | null
  /** 받아 둔 새 판 — 다시 켤 때 바뀐다(2026-12-20 4차 점검). auto: 밤에 저절로 받은 것 */
  staged?: { build: string; auto: boolean } | null
  /** 지금 손님 일이 있으면 그 까닭(촬영 중 · AI 만드는 중 · 예약 · 인화 중 …), 없으면 '' */
  guest?: string
  /** 저절로 업데이트(2026-12-20) — on · 손님이 없어야 하는 시간(분) · 저절로 하는 시간대('22-8') · 지금 그 시간대인가 · 새 버전이 있어 기다리는 중 · 멈춘 까닭 */
  auto?: { on: boolean; idleMin: number; hours?: string; inHours?: boolean; pending: boolean; stopped?: string }
  error?: string
}
export interface JimffShell {
  app: 'booth' | 'desk'
  info(): Promise<JimffAppInfo>
  check(): Promise<JimffAppInfo>
  /** 새 판을 받아 둔다(staged) — 다시 켜기는 손님이 끝난 뒤. 지금 바로 켜려면 restart() */
  update(): Promise<{ ok: boolean; error?: string; already?: boolean; staged?: boolean }>
  /** whenFree: 손님이 있으면 끝난 뒤로 미룬다(deferred) */
  restart(o?: { whenFree?: boolean }): Promise<{ ok: boolean; deferred?: boolean; why?: string }>
  reload(): Promise<{ ok: boolean }>
  /** 무대 화면 → 앱: 지금 상태(데스크 원격 조종이 본다) */
  status(s: Record<string, unknown>): void
  /** 데스크 원격 명령 — 돌려준 함수로 그만 듣기 */
  onRemote(cb: (m: { cmd: string; arg: unknown }) => void): () => void
}

/** left: 남은 인화 장수 · full: 새 롤 장수(모르면 null) · busy: 인쇄 중이라 마지막 값 · ok false 면 못 물음(error) */
/** media — 프린터에 들어 있는 롤 종류(DNP INFO MEDIA: 300 6x4 · 310 6x8 · 400 6x9 · 200 5x3.5 · 210 5x7), 앱 1.2.11~. 모르면 null */
export interface PrinterMedia { ok: boolean; left: number | null; full: number | null; media?: number | null; at: number; error: string | null; busy?: boolean }

export interface BoothShell {
  isShell: true
  /** 짐플렉스 두 앱에만(2026-12-18) */
  jimff?: JimffShell
  /** 설치할 때 고른 시작 프로그램(운영 모드 id)과 고른 때 — 새로 고르면 때가 바뀐다. 안 골랐으면 빈 글(1.2.4 부터) */
  startMode?: string
  startStamp?: string
  info(): Promise<{
    shell: string
    version: string
    appUrl: string
    /** config appName(전용 앱 이름 — 「cine SALON 신년운세」) */
    appName?: string
    printerName: string | null
    zoomFactor: number
  }>
  /** 대화상자 없이 바로 인화 — 완성 원판(JPEG data URL)을 넘긴다. cut '2inch' = 프린터 2인치 자르기(2×6 사진 두 장 — ANSAN), copies = 장수(4×6 기준) — 예전 앱은 무시 */
  print(imageDataUrl?: string, options?: { cut?: '2inch'; copies?: number }): Promise<{ ok: boolean; error: string | null; printer: string | null }>
  /** 사진 프린터(DS620)에 남은 인화 장수 — USB 로 직접 묻는다(윈도우 · 2026-12-24 짐플렉스 앱부터, 예전 앱은 없음) */
  printerMedia?(force?: boolean): Promise<PrinterMedia>
  /** 카메라를 놓고 앱 종료 */
  quit(): Promise<{ ok: boolean }>
  reload(): Promise<{ ok: boolean }>
  /** 사무실 상황판 원격 명령 — 앱 다시 켜기 · PC 다시 시작(1.2.13 부터, 예전 앱엔 없다) */
  restart?(): Promise<{ ok: boolean }>
  reboot?(): Promise<{ ok: boolean; error?: string }>
  /** 새 앱 버전이 있으면 설치하고 앱을 다시 켠다, 없으면 화면만 새로 연다 — 되면 돌아오지 않는다(1.2.0 부터, 예전 앱엔 없다) */
  update?(): Promise<{ ok: boolean; error?: string }>
  /** 서버가 맞다고 한 관리자 비밀번호를 기기에 해시로 남긴다 — 인터넷이 끊겨도 앱을 종료할 수 있게(1.2.2 부터) */
  rememberPin?(pin: string): Promise<{ ok: boolean }>
  /** 인터넷 없이 확인. known false = 이 기기가 아직 비밀번호를 모름(ok 는 true — 종료는 막지 않는다), waitSec = 여러 번 틀려 기다릴 초(1.2.2 부터) */
  checkPin?(pin: string): Promise<{ known: boolean; ok: boolean; waitSec?: number }>
  /** 사진 프린터 연결(1.2.8 부터) — ok · offline(꺼짐 · 연결 끊김) · missing(윈도우에 없음) · error, detail = 프린터 이름 · 윈도우가 알린 상태 */
  printerStatus?(): Promise<{ state: 'ok' | 'offline' | 'missing' | 'error'; name: string | null; detail: string | null }>
  /** 화면 배율 (1 = 100%) — 모니터 크기에 맞춰 매장에서 고른다. exe 옆 config.json 에 저장 */
  setZoom(factor: number): Promise<{ ok: boolean; zoomFactor: number }>
  /** 짐플렉스 전용 앱(모니터 두 대)에만 — 무대 화면과 터치 화면의 모니터를 서로 바꾼다(기기에 저장) */
  swapScreens?(): Promise<{ ok: boolean; screens: number }>
  /** 짐플렉스 — 운영자 화면을 연 동안 무대 창을 터치 모니터로 잠깐 옮긴다(false 면 제자리, 저장 안 함) */
  stageOnTouch?(on: boolean): Promise<{ ok: boolean }>
  /** 짐플렉스 데스크 PC 에만 — 매장망에서 방송이 들린 부스(tools/booth-app/app/gallery-server.js) */
  deskBooths?(): Promise<{ name: string; host: string; port: number; seen: number }[]>
  /** 들린 부스가 없으면 같은 망을 한 바퀴 물어 찾는다(몇 초) */
  deskFind?(scan?: boolean): Promise<{ name: string; host: string; port: number; seen: number }[]>
}

/** print 을 감싸 인화 성공 · 실패를 기기 기록에 남긴다(2026-12-23 상황판 「모든 액션」, lib/ops-monitor/acts-client — 적는 화면에서만 적힌다) */
const withActsCache = new WeakMap<BoothShell, BoothShell>()
function withActs(shell: BoothShell): BoothShell {
  const cached = withActsCache.get(shell)
  if (cached) return cached
  const print: BoothShell['print'] = async (image, options) => {
    const started = Date.now()
    const copies = options?.copies && options.copies > 1 ? ` · ${options.copies}장` : ''
    try {
      const r = await shell.print(image, options)
      noteAct('print', r.ok, r.ok ? `프린터로 보냄${r.printer ? ` · ${r.printer}` : ''}${copies}` : `인화 실패 — ${r.error || '프린터가 응답하지 않음'}`, { ms: Date.now() - started })
      return r
    } catch (cause) {
      noteAct('print', false, `인화 실패 — ${cause instanceof Error ? cause.message : String(cause)}`, { ms: Date.now() - started })
      throw cause
    }
  }
  const wrapped: BoothShell = { ...shell, print }
  withActsCache.set(shell, wrapped)
  return wrapped
}

export function getBoothShell(): BoothShell | null {
  if (typeof window === 'undefined') return null
  const own = (window as unknown as { boothShell?: BoothShell }).boothShell
  if (own) return withActs(own)
  // 앱은 바깥 창에만 기능을 넣는다(Electron preload) — 펀그라운드 시작 화면처럼 같은 사이트 iframe 안에서 연 프로그램은 바깥 창 것을 쓴다.
  // 안 그러면 시작 화면으로 들어간 프로그램이 모두 프린터를 못 찾는다(2026-12-17). 다른 사이트에 끼워진 화면이면 접근이 막혀 null
  try {
    const parent = (window.parent as unknown as { boothShell?: BoothShell } | undefined)?.boothShell
    return parent ? withActs(parent) : null
  } catch { return null }
}
