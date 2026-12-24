// 기기가 한 일(성공 · 실패 모두)을 이 기기 localStorage 에 줄 세워 둔다(2026-12-23 사용자 「모든 기기의 모든 액션이 다 기기 상황판 기록에」).
//   별내 체험기    시작 화면의 1분 신호(lib/funground/device-beat)가 서버로 보내고, 서버는 device-config/<기기>/acts-<날짜>.json 에 모은다
//   JIMFFLEX 기기  5초마다 방송하는 상태(use-ops)에 최근 10분 것을 붙인다 — 상황판 크론이 1분마다 받아 간다
// 적는 곳이 정해진 화면에서만 적는다: 별내 설치 기기(주소에 설치 기기 키) · JIMFFLEX 운영 화면(use-ops 가 __opsActsSrc 를 단다).
// 같은 PC 의 두 창(무대 · 터치)은 저장소를 같이 쓰니 src 로 가른다.

//
// 이 파일은 booth-shell(서버 코드도 부른다)이 부르므로 React 쪽 파일(funground/stats · device-events · dslr-bridge)을 부르지 않는다 —
// 아래 세 판단은 그 파일들과 같은 규칙을 여기 따로 둔다(바꿀 때 같이).

import { DEMO_CLEAN_KEY_PARAM, DEMO_CLEAN_VALUE } from '@/lib/demo-clean'
import { apiLabel, isNoisyApi, type DeviceAct } from './shared'

/** lib/photobooth/dslr-bridge DSLR_BRIDGE_URL */
const DSLR_ORIGIN = 'http://127.0.0.1:9120'

function topSearch(): string {
  try { return window.top?.location.search ?? window.location.search } catch { return window.location.search }
}
/** lib/funground/device-events fgInstalledHere — 별내 설치 기기 화면(시작 주소에 설치 기기 키) */
function fgInstalledHere(): boolean {
  const q = new URLSearchParams(topSearch())
  return q.get('demo') === DEMO_CLEAN_VALUE && (q.get(DEMO_CLEAN_KEY_PARAM) ?? '').startsWith('dv-')
}
/** lib/funground/stats fgProgramHere — 지금 창이 어느 체험인가(주소로) */
function fgProgramHere(): string | null {
  const { pathname, search } = window.location
  const mode = new URLSearchParams(search).get('mode')
  if (pathname.startsWith('/booth-demo/funground/')) {
    const page = pathname.split('/')[3]
    return page === 'saju' ? 'fortune' : page === 'news' ? 'news' : page === 'color' ? 'color' : page === 'career' ? 'next' : null
  }
  if (pathname.startsWith('/booth')) return mode === 'dream' ? 'dream' : mode === 'cheese' ? 'cheese' : null
  if (pathname.startsWith('/kiosk/pc/')) {
    const page = pathname.split('/')[3]
    return page === 'color' ? 'color' : page === 'career' ? 'next' : null
  }
  return null
}

const KEY = 'acscent-device-acts-v1'
/** 적을 때마다 이 창에 알린다(detail = 적은 일) — 일반 포토부스 신호(booth-beat)가 오늘 손님 · 인화를 센다 */
export const ACT_EVENT = 'ops-act'
const MAX = 600
const KEEP_MS = 2 * 86400_000
/** 한 창에서 1분에 이보다 많이는 안 적는다(무언가 쏟아질 때) */
const PER_MINUTE = 60
let minute = 0
let inMinute = 0

type ActWindow = Window & { __opsActsSrc?: string; __opsFetchWatched?: boolean }

/** 이 창이 적는 곳 — 없으면 null(적지 않음) */
export function actSource(): string | null {
  if (typeof window === 'undefined') return null
  const own = (window as ActWindow).__opsActsSrc
  if (own) return own
  try {
    const parent = (window.parent as ActWindow | null)?.__opsActsSrc
    if (parent) return parent
  } catch { /* 다른 사이트 */ }
  return fgInstalledHere() ? 'fg' : null
}

/** JIMFFLEX 운영 화면 — 이 창이 적을 곳을 정한다(use-ops) */
export function setActSource(src: string | null) {
  if (typeof window === 'undefined') return
  const w = window as ActWindow
  if (src) w.__opsActsSrc = src
  else delete w.__opsActsSrc
}

export function readActs(): DeviceAct[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(KEY) || '[]') as DeviceAct[]
    return Array.isArray(list) ? list : []
  } catch { return [] }
}

/** src 의 일 중 after 보다 뒤 것(오래된 것부터 max 개) */
export function actsAfter(src: string, after: number, max: number): DeviceAct[] {
  return readActs().filter((a) => a.src === src && a.at > after).slice(0, max)
}

export function noteAct(kind: string, ok: boolean, detail: string, extra: { program?: string | null; ms?: number } = {}) {
  const src = actSource()
  if (!src) return
  const now = Date.now()
  const m = Math.floor(now / 60_000)
  if (m !== minute) { minute = m; inMinute = 0 }
  if (++inMinute > PER_MINUTE) return
  try {
    const list = readActs().filter((a) => now - a.at < KEEP_MS)
    const tail = list.length ? list[list.length - 1].at : 0
    const program = extra.program !== undefined ? extra.program : src === 'fg' ? fgProgramHere() : null
    const act: DeviceAct = {
      at: Math.max(now, tail + 1), src, kind, ok,
      detail: detail.replace(/\s+/g, ' ').trim().slice(0, 200),
      ...(program ? { program } : {}),
      ...(extra.ms !== undefined && Number.isFinite(extra.ms) ? { ms: Math.round(extra.ms) } : {}),
    }
    window.localStorage.setItem(KEY, JSON.stringify([...list, act].slice(-MAX)))
    window.dispatchEvent(new CustomEvent(ACT_EVENT, { detail: act }))
  } catch { /* 저장 공간 없음 */ }
}

/** fetch 하나를 적는다 — 우리 서버 /api/ 요청(반복 확인 빼고)과 DSLR 촬영. 다른 것은 그냥 둔다 */
export function noteFetchAct(win: Window, input: RequestInfo | URL, init: RequestInit | undefined, started: number, status: number | null, error: string | null, program?: string | null) {
  let url: URL
  try { url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url, win.location.href) } catch { return }
  const method = (init?.method ?? (typeof input === 'object' && 'method' in input ? input.method : 'GET')).toUpperCase()
  const ms = Date.now() - started
  const extra = program !== undefined ? { program, ms } : { ms }
  if (url.origin === DSLR_ORIGIN && url.pathname === '/capture') {
    noteAct('shot', status !== null && status < 400, status !== null ? `DSLR 촬영${status < 400 ? '' : ` ${status}`}` : `DSLR 촬영 — ${error ?? '실패'}`, extra)
    return
  }
  if (url.origin !== win.location.origin || !url.pathname.startsWith('/api/') || isNoisyApi(method, url.pathname)) return
  const label = apiLabel(url.pathname)
  const ok = status !== null && status < 400
  noteAct('api', ok, status !== null ? `${label}${label === url.pathname ? '' : ` (${url.pathname})`} ${status}` : `${label} (${url.pathname}) — ${error ?? '실패'}`, extra)
}

/** 이 창의 fetch 를 한 번만 감싸 서버 요청을 적는다(JIMFFLEX 운영 화면 — 별내 프로그램 창은 device-beat 의 watchFgFrame 이 감싼다) */
export function watchFetchActs(win: Window = window) {
  const w = win as ActWindow
  if (w.__opsFetchWatched) return
  w.__opsFetchWatched = true
  const original = win.fetch.bind(win)
  win.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const started = Date.now()
    try {
      const res = await original(input, init)
      noteFetchAct(win, input, init, started, res.status, null)
      return res
    } catch (error) {
      const name = error instanceof Error ? error.name : ''
      if (name !== 'AbortError') noteFetchAct(win, input, init, started, null, name === 'TimeoutError' ? '시간 초과' : '연결 실패')
      throw error
    }
  }
}
