'use client'

// 별내 체험기 신호(2026-12-21 사용자 지시 「내가 원격으로 관리하기 편해야 — 부족한 거 다 보완」).
// 설치 기기 시작 화면(FungroundStart)이 1분마다 /api/device/beat 로 지금 상태 · 통계(바뀐 때) · 문제 기록을 보내고,
// 원격 관리 화면(/device-remote)이 맡긴 명령을 받아 한다:
//   프로그램 켜고 끄기 · 운영 안내 띄우기/내리기 — 바로(이 기기 localStorage 에 그대로 쓴다, 인터넷이 끊겨도 남는다)
//   화면 다시 불러오기 · 앱 업데이트 — 손님이 없을 때(시작 화면 · 관리자 창 닫힘 · 30초 동안 손대지 않음)
// 처음 보는 종류의 명령(이 기기가 아직 받은 번호가 없을 때)은 10분 안에 맡긴 것만 한다 — 앱을 새로 깐 기기가 오래된 안내 · 다시 불러오기를 하지 않게(프로그램 목록은 늘 따른다).
// 시작 화면 위 6종 화면(iframe)의 서버 · AI 요청 실패와 화면 오류도 여기서 지켜본다(watchFgFrame).

import { boothAdminOpenNow } from '@/lib/booth/admin-bus'
import { normalizeBoothNotice, readBoothNotice, saveBoothNotice } from '@/lib/booth/notice'
import { FG_SETTINGS_EVENT, readFgSettings, saveFgSettings } from './device-settings'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { probeDslrBridge } from '@/lib/photobooth/dslr-bridge'
import { deployIdOf } from '@/lib/device-update'
import { BEAT_MS, type DeviceControl, type DeviceStatus, type PrinterState } from '@/lib/device-remote/shared'
import { readFgHiddenPrograms, setFgHiddenPrograms } from './device-programs'
import { dropFgDeviceEvents, FG_EVENTS_KEY, noteFgDeviceEvent, readFgDeviceEvents } from './device-events'
import { actsAfter, noteAct, noteFetchAct } from '@/lib/ops-monitor/acts-client'
import { startScreenThumb, thumbSender } from '@/lib/ops-monitor/screen-thumb'
import { fakeGuestOn } from './fake-guest'
import { startFgNetWatch } from './net-watch'
import { readFgLast, readFgStats, restoreFgStats } from './stats'

const APPLIED_KEY = 'acscent-fg-remote-applied-v1'
const IDLE_TOUCH_MS = 30_000
const PRINTER_EVERY_MS = 2 * 60_000
/** 처음 보는 명령은 이보다 새것만 한다 */
const FRESH_MS = 10 * 60_000

function readApplied(): Record<string, number> {
  try { return JSON.parse(localStorage.getItem(APPLIED_KEY) || '{}') as Record<string, number> } catch { return {} }
}
function markApplied(kind: string, id: number) {
  try { localStorage.setItem(APPLIED_KEY, JSON.stringify({ ...readApplied(), [kind]: id })) } catch { /* 없음 */ }
}

export interface FgBeatOptions {
  /** 설치 기기 키(dv-…) */
  deviceKey: string
  /** 별내 6종 key(a-color …) — 원격 프로그램 목록 확인용 */
  programs: readonly string[]
  /** 지금 화면 — 'start' 또는 연 프로그램(color · next …) */
  screen: () => string
}

/** 신호를 켠다 — 끄는 함수를 돌려준다 */
/** 상황판 기록을 서버가 어디까지 받았나(기기 일의 at) */
const ACTS_SENT_KEY = 'acscent-device-acts-sent-fg'
function readActsSent(): number {
  try { return Number(window.localStorage.getItem(ACTS_SENT_KEY)) || 0 } catch { return 0 }
}
function writeActsSent(at: number) {
  try { if (at > readActsSent()) window.localStorage.setItem(ACTS_SENT_KEY, String(at)) } catch { /* 없음 */ }
}

/** 화면이 닫힐 때 마지막 신호(2026-12-23 「앱 종료가 되었으면 그것도 기록에」) — 켜진 신호가 맡는다 */
let closingHook: ((reason: string, admin: boolean) => Promise<void>) | null = null
/** 관리자 창 「앱 종료」 — 끄기 전에 「앱 종료」를 서버에 먼저 알린다(최대 3초, 인터넷이 끊겼으면 그냥 끈다) */
export async function fgBeforeQuit(reason = '관리자 창에서 앱 종료'): Promise<void> {
  if (!closingHook) return
  await Promise.race([closingHook(reason, true).catch(() => {}), new Promise((r) => window.setTimeout(r, 3000))])
}

export function startFgBeat(opts: FgBeatOptions): () => void {
  const bootAt = Date.now()
  const web = deployIdOf(document.documentElement.outerHTML)
  let lastTouch = Date.now()
  let sentStats = ''
  let lastCamera: boolean | null = null
  let printer: { at: number; state: PrinterState | null; detail: string | null } = { at: 0, state: null, detail: null }
  let pending: { reload?: number; update?: number; notice?: NonNullable<DeviceControl['notice']> } = {}
  let timer = 0
  let soon = 0
  let busy = false
  let stopped = false

  const onTouch = () => { lastTouch = Date.now() }
  window.addEventListener('pointerdown', onTouch, true)
  window.addEventListener('keydown', onTouch, true)

  const idle = () => opts.screen() === 'start' && !boothAdminOpenNow() && Date.now() - lastTouch > IDLE_TOUCH_MS

  let lastStatus: DeviceStatus | null = null
  let closedSent = 0

  /** 닫히며 보내는 신호 — 지난 상태에 closing 만 붙인다(문제 기록 · 기기 일은 다음에 켜졌을 때 보낸다: 두 번 들어가지 않게).
   *  다시 불러오기면 몇 초 뒤 새 화면의 신호가 덮는다. wait = 관리자 창 종료(기다려 보냄), 아니면 화면이 닫히는 중이라 sendBeacon */
  async function sendClosing(reason: string, admin: boolean) {
    const wait = admin
    if (!lastStatus || Date.now() - closedSent < 10_000) return
    closedSent = Date.now()
    const body = JSON.stringify({ key: opts.deviceKey, status: { ...lastStatus, at: Date.now(), closing: { at: Date.now(), reason, ...(admin ? { admin: true } : {}) } } })
    if (!wait && navigator.sendBeacon?.('/api/device/beat', new Blob([body], { type: 'application/json' }))) return
    await fetch('/api/device/beat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body, keepalive: true, signal: AbortSignal.timeout(3000), cache: 'no-store' })
  }
  closingHook = sendClosing
  const onPageHide = () => { void sendClosing('화면 닫힘 — 앱 끄기 · 윈도우 끄기', false).catch(() => {}) }
  window.addEventListener('pagehide', onPageHide)

  async function status(): Promise<DeviceStatus> {
    const shell = getBoothShell()
    const info = shell ? await shell.info().catch(() => null) : null
    let camera: DeviceStatus['camera'] = null
    if (shell) {
      const health = await probeDslrBridge(1500)
      camera = { reachable: health.reachable, connected: health.connected, model: health.model ?? null, error: health.error ?? null }
      if (!fakeGuestOn()) {
        if (lastCamera !== null && lastCamera !== health.connected) noteFgDeviceEvent('camera', health.connected ? `카메라 다시 잡힘(${health.model ?? ''})` : `카메라 안 잡힘${health.error ? `: ${health.error}` : ''}`, null)
        lastCamera = health.connected
      }
      // 프린터 연결(앱 1.2.8 부터) — 2분마다
      if (shell.printerStatus && Date.now() - printer.at > PRINTER_EVERY_MS) {
        const r = await shell.printerStatus().catch(() => null)
        printer = { at: Date.now(), state: r?.state ?? null, detail: r?.detail ?? null }
      }
    }
    const notice = readBoothNotice()
    const last = readFgLast()
    return {
      at: Date.now(), bootAt, app: info?.version ?? null, web, inApp: Boolean(shell),
      screen: boothAdminOpenNow() ? 'admin' : opts.screen(),
      notice: { active: notice.active, kind: notice.kind, title: notice.title, resumeAt: notice.resumeAt },
      hidden: [...readFgHiddenPrograms()],
      camera,
      printer: info?.printerName ?? null,
      printerState: printer.state,
      printerDetail: printer.detail,
      fakeGuest: fakeGuestOn(),
      lastGuestAt: last.start ?? null,
      lastPrintAt: last.print ?? null,
      applied: readApplied(),
      settings: readFgSettings(),
      screenSize: `${window.screen.width}x${window.screen.height}`,
    }
  }

  /** 명령을 받아 한다. now = 서버 시각(명령 번호도 서버 시각이라 기기 시계와 상관없다) */
  function apply(control: Partial<DeviceControl>, now: number) {
    const applied = readApplied()
    const { programs, notice, reload, update } = control
    // 이 기기가 처음 보는 종류의 명령 — 10분 안에 맡긴 것만 한다(앱을 새로 깐 기기가 오래된 안내 · 다시 불러오기를 하지 않게). 프로그램 목록은 늘 따른다(바라는 상태라서)
    const isNew = (kind: string, id: number | undefined) => {
      if (!id) { if (applied[kind] === undefined) markApplied(kind, 0); return false }
      if (applied[kind] !== undefined) return id > applied[kind]
      if (now - id < FRESH_MS) return true
      markApplied(kind, id)
      return false
    }
    let changed = false
    if (programs && programs.id > (applied.programs ?? 0)) {
      setFgHiddenPrograms(programs.hidden, opts.programs)
      markApplied('programs', programs.id)
      changed = true
    } else if (!programs && applied.programs === undefined) markApplied('programs', 0)
    // 촬영 · 인쇄 자동 설정도 바라는 상태라 늘 따른다(관리자 창에서 그 뒤에 바꾼 것은 번호가 같아 덮지 않는다)
    if (control.settings && control.settings.id > (applied.settings ?? 0)) {
      saveFgSettings(control.settings.value)
      markApplied('settings', control.settings.id)
      changed = true
    }
    // 안내를 띄우는 것은 손님이 시작 화면으로 돌아온 뒤에(체험 중간에 가리지 않게) — 내리는 것은 바로
    if (isNew('notice', notice?.id)) pending.notice = notice
    if (isNew('reload', reload?.id)) pending.reload = reload!.id
    if (isNew('update', update?.id)) pending.update = update!.id
    if (applyNotice()) changed = true
    // 한 일은 곧바로 알린다 — 원격 관리 화면의 「기기에 전하는 중」이 1분씩 남지 않게
    if (changed) beatSoon()
  }

  /** 맡겨 둔 안내 — 내리기는 바로, 띄우기는 시작 화면 · 관리자 창 닫힘일 때. 했으면 true */
  function applyNotice(): boolean {
    const cmd = pending.notice
    if (!cmd) return false
    if (cmd.notice.active && (opts.screen() !== 'start' || boothAdminOpenNow())) return false
    // 빈 제목 · 글은 그 종류의 기본 글(normalizeBoothNotice)
    saveBoothNotice(normalizeBoothNotice(cmd.notice))
    markApplied('notice', cmd.id)
    pending.notice = undefined
    return true
  }

  /** 손님이 없을 때 — 맡겨 둔 안내 · 업데이트 · 다시 불러오기 */
  function runPending() {
    if (applyNotice()) beatSoon()
    if (!idle()) return
    const shell = getBoothShell()
    if (pending.update) {
      markApplied('update', pending.update)
      pending = { notice: pending.notice }
      if (shell?.update) void shell.update()
      else if (shell) void shell.reload()
      else window.location.reload()
      return
    }
    if (pending.reload) {
      markApplied('reload', pending.reload)
      pending = { notice: pending.notice }
      if (shell) void shell.reload()
      else window.location.reload()
    }
  }

  async function beat() {
    if (busy || stopped) return
    busy = true
    try {
      const stats = readFgStats()
      const statsText = JSON.stringify(stats)
      const events = readFgDeviceEvents()
      // 상황판 기록 — 서버가 받았다고 한 데까지 다음 것부터(한 번에 150개)
      const acts = actsAfter('fg', readActsSent(), 150)
      const current = await status()
      lastStatus = current
      const body = {
        key: opts.deviceKey,
        status: current,
        ...(statsText !== sentStats ? { stats } : {}),
        ...(Object.keys(stats.days).length === 0 ? { needStats: true } : {}),
        ...(events.length ? { events } : {}),
        ...(acts.length ? { acts } : {}),
      }
      const res = await fetch('/api/device/beat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000), cache: 'no-store' })
      if (!res.ok) return
      const out = await res.json() as { now?: number; control?: Partial<DeviceControl>; stats?: typeof stats; ackActs?: number }
      sentStats = statsText
      if (events.length) dropFgDeviceEvents(events)
      if (typeof out.ackActs === 'number') writeActsSent(out.ackActs)
      if (out.stats && Object.keys(out.stats.days ?? {}).length && Object.keys(readFgStats().days).length === 0) restoreFgStats(out.stats)
      if (out.control) apply(out.control, out.now ?? Date.now())
    } catch { /* 인터넷이 끊김 — 다음 신호에 */ } finally {
      busy = false
      runPending()
    }
  }

  const loop = () => { if (!stopped) { void beat(); timer = window.setTimeout(loop, BEAT_MS) } }
  /** 문제가 생기면 5초 뒤 바로 한 번(1분을 기다리지 않게) */
  function beatSoon() { window.clearTimeout(soon); soon = window.setTimeout(() => void beat(), 5000) }
  const onStorage = (e: StorageEvent) => { if (e.key === FG_EVENTS_KEY) beatSoon() }
  window.addEventListener('storage', onStorage)
  window.addEventListener('fg-device-event', beatSoon)
  // 관리자 창에서 촬영 · 인쇄 자동을 바꾸면 원격 관리 화면에도 곧 보이게
  window.addEventListener(FG_SETTINGS_EVENT, beatSoon)
  // 손님이 없을 때 맡겨 둔 일 — 15초마다 본다
  const idleTimer = window.setInterval(runPending, 15_000)
  noteFgDeviceEvent('boot', `화면 켜짐${getBoothShell() ? '(앱)' : ''}`, null)
  // 인터넷 끊김 시간 · 어디가 끊겼나를 문제 기록으로(2026-12-23)
  const stopNet = startFgNetWatch()
  // 사무실 상황판 썸네일 — 앱 안에서만 1분마다 지금 화면을 작게(2026-12-23)
  const stopThumb = getBoothShell() ? startScreenThumb(thumbSender({ key: opts.deviceKey })) : () => {}
  timer = window.setTimeout(loop, 3000)

  return () => {
    stopped = true
    if (closingHook === sendClosing) closingHook = null
    window.removeEventListener('pagehide', onPageHide)
    stopNet()
    stopThumb()
    window.clearTimeout(timer); window.clearTimeout(soon); window.clearInterval(idleTimer)
    window.removeEventListener('pointerdown', onTouch, true)
    window.removeEventListener('keydown', onTouch, true)
    window.removeEventListener('storage', onStorage)
    window.removeEventListener('fg-device-event', beatSoon)
    window.removeEventListener(FG_SETTINGS_EVENT, beatSoon)
  }
}

/** 시작 화면 위 프로그램 화면(iframe)을 지켜본다 — 서버 · AI 요청 실패, 화면 오류를 문제 기록에. 화면이 새로 열릴 때마다(onLoad) 부른다 */
export function watchFgFrame(frame: HTMLIFrameElement | null, program: string) {
  type Watched = Window & typeof globalThis & { __fgWatched?: boolean }
  let found: Watched | null = null
  try { found = (frame?.contentWindow ?? null) as Watched | null } catch { return }
  if (!found || found.__fgWatched) return
  const win: Watched = found
  win.__fgWatched = true
  // 체험이 끝나 화면이 닫히거나 다른 주소로 넘어가면 받던 요청이 진짜 연결 실패와 같은 오류(TypeError)로 끝난다 —
  // 그건 끊김이 아니니 적지 않는다(2026-12-23 17:40 CHEESE! 「/api/screen-backgrounds 연결 실패」 = 서버는 200, 화면만 닫힘)
  let leaving = false
  // 상황판 기록(2026-12-23 「모든 액션」) — 체험 시작 · 끝, 서버 요청 · DSLR 촬영 하나하나(성공 · 실패)
  const opened = Date.now()
  noteAct('start', true, '체험 화면 열림', { program })
  win.addEventListener('pagehide', () => {
    if (!leaving) noteAct('end', true, `체험 화면 닫힘 · ${Math.max(1, Math.round((Date.now() - opened) / 1000))}초 머묾`, { program })
    leaving = true
  })
  const original = win.fetch.bind(win)
  win.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    let url: URL | null = null
    try { url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, win.location.href) } catch { url = null }
    const watched = !!url && url.origin === win.location.origin && url.pathname.startsWith('/api/') && !url.pathname.startsWith('/api/device/')
    const started = Date.now()
    try {
      const res = await original(input, init)
      if (watched && (res.status >= 500 || res.status === 429)) noteFgDeviceEvent('api-fail', `${url!.pathname} ${res.status}`, program)
      noteFetchAct(win, input, init, started, res.status, null, program)
      return res
    } catch (error) {
      const name = error instanceof Error ? error.name : ''
      if (watched && name !== 'AbortError' && !leaving && !win.closed) noteFgDeviceEvent('api-fail', `${url!.pathname} ${name === 'TimeoutError' ? '시간 초과' : '연결 실패'}`, program)
      if (name !== 'AbortError' && !leaving && !win.closed) noteFetchAct(win, input, init, started, null, name === 'TimeoutError' ? '시간 초과' : '연결 실패', program)
      throw error
    }
  }
  win.addEventListener('error', (e: ErrorEvent) => {
    if (!e.message || /ResizeObserver loop/i.test(e.message)) return
    noteFgDeviceEvent('error', `${e.message} @${(e.filename || '').split('/').pop()}:${e.lineno}`, program)
  })
  win.addEventListener('unhandledrejection', (e: PromiseRejectionEvent) => {
    const reason = e.reason as { name?: string; message?: string } | undefined
    if (reason?.name === 'AbortError') return
    noteFgDeviceEvent('error', String(reason?.message ?? reason ?? '알 수 없는 오류'), program)
  })
}
