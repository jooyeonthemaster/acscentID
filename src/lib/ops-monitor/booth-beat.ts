'use client'

// 일반 포토부스 → 사무실 상황판 신호(2026-12-25 재능대 상상플랫폼 팝업 — 사용자 「현장 기기 상황판에도 추가」).
// 상황판에 실린 운영 모드(shared BOOTH_TARGET_OF_MODE)로 도는 부스 화면이 1분마다 /api/ops-monitor/booth-beat 로 지금 상태를 보낸다:
//   지금 화면(고르는 화면 · 프로그램 · 관리자 창) · 캐논 카메라(브리지) · 프린터(앱 1.2.8~) · 오늘 손님 · 인화 · 앱 버전,
//   기기가 한 일(서버 요청 · 촬영 · 인화, 성공 · 실패 — acts-client), 손님이 QR 로 받은 결과(상황판 「결과물」), 화면 미리보기(앱 안에서만).
// 별내와 달리 원격 명령은 받지 않는다(보여 주기만). 데모 화면(?demo=1)에서는 켜지 않는다.

import { boothAdminOpenNow } from '@/lib/booth/admin-bus'
import { lockedBoothMode } from '@/lib/booth/locked-app'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { printableSheets, rollName } from '@/app/booth/jimff/use-printer-media'
import { probeDslrBridge } from '@/lib/photobooth/dslr-bridge'
import { deployIdOf } from '@/lib/device-update'
import { BEAT_MS } from '@/lib/device-remote/shared'
import { actsAfter, noteAct, noteFetchAct, setActSource, ACT_EVENT } from './acts-client'
import { startScreenThumb, thumbSender } from './screen-thumb'
import { BOOTH_CMD_LABEL, isBoothCmd, type BoothBeatStatus, type BoothCmd, type DeviceAct } from './shared'

const SRC = 'booth'
const TODAY_KEY = 'acscent-ops-booth-today-v1'
const ACTS_SENT_KEY = 'acscent-device-acts-sent-booth'
/** 마지막으로 한 원격 명령 — 다시 불러온 뒤에도 같은 명령을 또 하지 않고, 했다고 서버에 알린다 */
const CMD_DONE_KEY = 'acscent-ops-booth-cmd-done'
const readCmdDone = () => { try { return window.localStorage.getItem(CMD_DONE_KEY) || '' } catch { return '' } }

/** 상황판 원격 명령을 한다 — 앱 안에서만(서버도 앱 화면에만 보낸다). 예전 앱이라 못 하는 것은 화면 다시 불러오기로 */
async function runCmd(id: string, cmd: BoothCmd): Promise<void> {
  try { window.localStorage.setItem(CMD_DONE_KEY, id) } catch { /* 없음 */ }
  const shell = getBoothShell()
  const label = BOOTH_CMD_LABEL[cmd]
  if (!shell) return
  const old = (cmd === 'restart-app' && !shell.restart) || (cmd === 'reboot-pc' && !shell.reboot) || (cmd === 'update' && !shell.update)
  noteAct('remote', !old, old ? `원격 명령 · ${label} — 앱이 예전 버전이라 화면 다시 불러오기로` : `원격 명령 · ${label}`)
  await new Promise((r) => window.setTimeout(r, 1500)) // 기록이 먼저 올라가게(다음 신호)
  if (cmd === 'reboot-pc' && shell.reboot) { const r = await shell.reboot().catch(() => ({ ok: false })); if (r.ok) return }
  if (cmd === 'restart-app' && shell.restart) { await shell.restart().catch(() => undefined); return }
  if (cmd === 'update' && shell.update) { await shell.update().catch(() => undefined); return }
  await shell.reload().catch(() => window.location.reload())
}
/** 손님이 체험 중이면 원격 명령을 미루는 시간 — 화면이 이만큼 안 바뀌면 멈춘 것으로 보고 한다 */
const CMD_WAIT_GUEST_MS = 3 * 60_000
const PRINTER_EVERY_MS = 2 * 60_000
/** 남은 인화지 — 5분마다(앱이 인쇄 중이면 마지막 값을 준다) */
const PAPER_EVERY_MS = 5 * 60_000
const kstDay = (ts: number) => new Date(ts + 9 * 3600_000).toISOString().slice(0, 10)

interface Today { day: string; starts: Record<string, number>; prints: number; printFails: number; ai: number; aiLocal: number; lastGuestAt: number | null; lastPrintAt: number | null }

function readToday(): Today {
  const day = kstDay(Date.now())
  let v: Partial<Today> = {}
  try { v = JSON.parse(window.localStorage.getItem(TODAY_KEY) || '{}') as Partial<Today> } catch { /* 없음 */ }
  const last = { lastGuestAt: v.lastGuestAt ?? null, lastPrintAt: v.lastPrintAt ?? null }
  return v.day === day ? { day, starts: v.starts ?? {}, prints: v.prints ?? 0, printFails: v.printFails ?? 0, ai: v.ai ?? 0, aiLocal: v.aiLocal ?? 0, ...last } : { day, starts: {}, prints: 0, printFails: 0, ai: 0, aiLocal: 0, ...last }
}
function saveToday(t: Today) {
  try { window.localStorage.setItem(TODAY_KEY, JSON.stringify(t)) } catch { /* 없음 */ }
}
/** 기기가 한 일 하나 → 오늘 수 */
function countAct(a: DeviceAct) {
  if (a.kind !== 'start' && a.kind !== 'print' && a.kind !== 'ai') return
  const t = readToday()
  if (a.kind === 'start' && a.program) { t.starts[a.program] = (t.starts[a.program] ?? 0) + 1; t.lastGuestAt = a.at }
  if (a.kind === 'print') { if (a.ok) { t.prints++; t.lastPrintAt = a.at } else t.printFails++ }
  if (a.kind === 'ai') { t.ai++; if (!a.ok) t.aiLocal++ }
  saveToday(t)
}

function readActsSent(): number {
  try { return Number(window.localStorage.getItem(ACTS_SENT_KEY)) || 0 } catch { return 0 }
}
function writeActsSent(at: number) {
  try { if (at > readActsSent()) window.localStorage.setItem(ACTS_SENT_KEY, String(at)) } catch { /* 없음 */ }
}

const RESULT_PATHS: Record<string, 'photo' | 'share'> = { '/api/photobooth/result': 'photo', '/api/kiosk/share': 'share' }

type Watched = Window & { __opsFetchWatched?: boolean }

export interface BoothBeatOptions {
  /** 상황판 기기(jeiu-pick …) */
  target: string
  /** 지금 화면 — 'pick' 또는 연 프로그램 id */
  screen: () => string
  /** 지금 화면이 시작된 때 — 한 단계에 오래 머물면 상황판이 「화면 멈춤」으로 알린다 */
  screenSince?: () => number
}

/** 신호를 켠다 — 끄는 함수를 돌려준다 */
export function startBoothBeat(opts: BoothBeatOptions): () => void {
  const unit = Math.random().toString(36).slice(2, 12).padEnd(8, '0')
  const bootAt = Date.now()
  const web = deployIdOf(document.documentElement.outerHTML)
  let printer: { at: number; state: BoothBeatStatus['printerState']; detail: string | null } = { at: 0, state: null, detail: null }
  let paper: NonNullable<BoothBeatStatus['paper']> | null = null
  let paperAskedAt = 0
  let cameraSeen = false
  let results: { kind: 'photo' | 'share'; token: string }[] = []
  let lastStatus: BoothBeatStatus | null = null
  let closedSent = 0
  let timer = 0
  let soon = 0
  let busy = false
  let stopped = false

  setActSource(SRC)
  /** 지금 연 프로그램(고르는 화면 · 관리자 창이면 없음) — 기록 줄에 붙인다 */
  const programNow = () => { const s = opts.screen(); return s === 'pick' || s === 'admin' ? null : s }
  const onAct = (e: Event) => {
    const a = (e as CustomEvent<DeviceAct>).detail
    if (!a || a.src !== SRC) return
    countAct(a)
    if (!a.ok) beatSoon()
  }
  window.addEventListener(ACT_EVENT, onAct)

  // 서버 요청 하나하나를 기록에 · QR 로 받은 결과는 상황판 「결과물」에(이 창의 fetch 를 한 번만 감싼다)
  const w = window as Watched
  let restore: (() => void) | null = null
  if (!w.__opsFetchWatched) {
    w.__opsFetchWatched = true
    const original = window.fetch
    const bound = original.bind(window)
    window.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
      const started = Date.now()
      const prog = programNow()
      try {
        const res = await bound(input, init)
        noteFetchAct(window, input, init, started, res.status, null, prog)
        let path = ''
        try { path = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, window.location.href).pathname } catch { /* 없음 */ }
        const kind = RESULT_PATHS[path]
        if (kind && res.ok && (init?.method ?? 'GET').toUpperCase() === 'POST') {
          void res.clone().json().then((d: { token?: unknown; part?: unknown }) => {
            if (typeof d?.token === 'string' && !d.part) results = [...results, { kind, token: d.token }].slice(-20)
          }).catch(() => {})
        }
        return res
      } catch (error) {
        const name = error instanceof Error ? error.name : ''
        if (name !== 'AbortError') noteFetchAct(window, input, init, started, null, name === 'TimeoutError' ? '시간 초과' : '연결 실패', prog)
        throw error
      }
    }
    restore = () => { window.fetch = original; w.__opsFetchWatched = false }
  }

  async function status(): Promise<BoothBeatStatus> {
    const shell = getBoothShell()
    const info = shell ? await shell.info().catch(() => null) : null
    let camera: BoothBeatStatus['camera'] = null
    if (shell) {
      const h = await probeDslrBridge(1500)
      if (h.reachable) cameraSeen = true
      camera = { reachable: h.reachable, connected: h.connected, model: h.model ?? null, error: h.error ?? null, seen: cameraSeen }
      if (shell.printerStatus && Date.now() - printer.at > PRINTER_EVERY_MS) {
        const r = await shell.printerStatus().catch(() => null)
        printer = { at: Date.now(), state: r?.state ?? null, detail: r?.detail ?? null }
      }
      // 남은 인화지 — 상황판에서 100장 아래 노랑 · 30장 아래 노션 알림(watch.ts)
      if (shell.printerMedia && Date.now() - paperAskedAt > PAPER_EVERY_MS) {
        paperAskedAt = Date.now()
        const m = await shell.printerMedia().catch(() => null)
        paper = m ? { left: m.ok ? printableSheets(m) : null, roll: rollName(m.media), why: m.ok ? null : (m.error || '프린터가 답하지 않음').slice(0, 120), at: Date.now() } : { left: null, roll: null, why: '프린터에 묻지 못함', at: Date.now() }
      }
    }
    const t = readToday()
    return {
      at: Date.now(), bootAt, app: info?.version ?? null, web, inApp: Boolean(shell),
      // 전용 앱(시네살롱 등)인지 — 상황판 「앱」 줄에 앱 이름으로(2026-12-29 사용자 「상황판에 롯데용 앱으로 안 되어 있다」)
      appName: info?.appName ?? null, locked: lockedBoothMode(),
      screen: boothAdminOpenNow() ? 'admin' : opts.screen(),
      camera,
      printer: info?.printerName ?? null,
      printerState: printer.state,
      printerDetail: printer.detail,
      paper,
      today: { day: t.day, starts: t.starts, prints: t.prints, printFails: t.printFails, ai: t.ai, aiLocal: t.aiLocal },
      screenSince: opts.screenSince?.(),
      lastGuestAt: t.lastGuestAt,
      lastPrintAt: t.lastPrintAt,
      screenSize: `${window.screen.width}x${window.screen.height}`,
    }
  }

  async function beat() {
    if (busy || stopped) return
    busy = true
    try {
      const acts = actsAfter(SRC, readActsSent(), 150)
      const current = await status()
      lastStatus = current
      const sending = results
      const done = readCmdDone()
      const body = { target: opts.target, unit, status: current, ...(acts.length ? { acts } : {}), ...(sending.length ? { results: sending } : {}), ...(done ? { ackCmd: done } : {}) }
      const res = await fetch('/api/ops-monitor/booth-beat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20_000), cache: 'no-store' })
      if (!res.ok) return
      const out = await res.json() as { ackActs?: number; ackResults?: number; cmd?: { id?: unknown; cmd?: unknown } }
      if (typeof out.ackActs === 'number') writeActsSent(out.ackActs)
      if (out.ackResults) results = results.filter((r) => !sending.includes(r))
      // 상황판 원격 명령 — 처음 받는 것만 한 번(했다는 표시는 다음 신호에 ackCmd 로)
      const c = out.cmd
      //   손님이 체험 중이면(처음 화면이 아니고 3분 안에 화면이 바뀜) 다음 신호까지 미룬다 — 한 화면에 3분 넘게 멈췄으면 바로 한다
      const guestBusy = current.screen !== 'pick' && current.screen !== 'admin' && typeof current.screenSince === 'number' && current.screenSince > 0 && Date.now() - current.screenSince < CMD_WAIT_GUEST_MS
      if (c && typeof c.id === 'string' && isBoothCmd(c.cmd) && c.id !== readCmdDone() && !guestBusy) { void runCmd(c.id, c.cmd); beatSoon() }
    } catch { /* 인터넷이 끊김 — 다음 신호에 */ } finally {
      busy = false
    }
  }

  /** 닫히며 보내는 신호 — 지난 상태에 closing 만 붙인다. 다시 불러오기면 몇 초 뒤 새 화면의 신호가 덮는다.
   *  앱(1.2.13~)이 끄기 직전에 까닭을 알려 주면(PC 끔 · 앱 끔) 그것을 먼저 보낸다 */
  const sendClosing = (reason: string) => {
    if (!lastStatus || Date.now() - closedSent < 10_000) return
    closedSent = Date.now()
    const body = JSON.stringify({ target: opts.target, unit, status: { ...lastStatus, at: Date.now(), closing: { at: Date.now(), reason } } })
    try { navigator.sendBeacon?.('/api/ops-monitor/booth-beat', new Blob([body], { type: 'application/json' })) } catch { /* 없음 */ }
  }
  const onPageHide = () => sendClosing('화면 닫힘 — 앱 끄기 · 윈도우 끄기 · 새로고침')
  const onShellClosing = (e: Event) => sendClosing(String((e as CustomEvent<string>).detail || '앱 끔').slice(0, 80))
  window.addEventListener('pagehide', onPageHide)
  window.addEventListener('booth-closing', onShellClosing)

  const loop = () => { if (!stopped) { void beat(); timer = window.setTimeout(loop, BEAT_MS) } }
  /** 실패가 생기면 5초 뒤 한 번 더(1분을 기다리지 않게) */
  function beatSoon() { window.clearTimeout(soon); soon = window.setTimeout(() => void beat(), 5000) }
  noteAct('state', true, `화면 켜짐${getBoothShell() ? '(앱)' : '(브라우저)'}`)
  // 상황판 화면 미리보기 — 앱 안에서만 1분마다 지금 화면을 작게
  const stopThumb = getBoothShell() ? startScreenThumb(thumbSender({ booth: opts.target, unit })) : () => {}
  timer = window.setTimeout(loop, 3000)

  return () => {
    stopped = true
    stopThumb()
    restore?.()
    setActSource(null)
    window.clearTimeout(timer); window.clearTimeout(soon)
    window.removeEventListener(ACT_EVENT, onAct)
    window.removeEventListener('pagehide', onPageHide)
    window.removeEventListener('booth-closing', onShellClosing)
  }
}
