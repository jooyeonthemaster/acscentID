// 별내 체험기 문제 기록(2026-12-21 원격 관리) — 인쇄 실패 · 서버 · AI 요청 실패 · 화면 오류 · 카메라를 이 기기 localStorage 에 줄 세워 두면,
// 시작 화면의 신호(lib/funground/device-beat)가 서버로 보내고 지운다(인터넷이 끊겨도 쌓였다가 나중에 간다).
// 6종은 시작 화면 위 iframe(같은 사이트)이라 같은 저장소를 쓴다. 설치 기기(시작 주소에 설치 기기 키 dv-…)에서만 적는다.

import { DEMO_CLEAN_KEY_PARAM, DEMO_CLEAN_VALUE } from '@/lib/demo-clean'
import type { DeviceEvent, DeviceEventKind } from '@/lib/device-remote/shared'
import { fgProgramHere } from './stats'

export const FG_EVENTS_KEY = 'acscent-fg-device-events-v1'
const MAX = 120
/** 한 화면에서 1분에 이보다 많이는 안 적는다(오류가 쏟아질 때) */
const PER_MINUTE = 20
let minute = 0
let inMinute = 0

function topSearch(): string {
  try { return window.top?.location.search ?? window.location.search } catch { return window.location.search }
}
/** 별내 설치 기기 화면인가(가상 손님 시험이어도 — 프린터 · 서버 문제는 진짜라서) */
export function fgInstalledHere(): boolean {
  if (typeof window === 'undefined') return false
  const q = new URLSearchParams(topSearch())
  return q.get('demo') === DEMO_CLEAN_VALUE && (q.get(DEMO_CLEAN_KEY_PARAM) ?? '').startsWith('dv-')
}

export function readFgDeviceEvents(): DeviceEvent[] {
  try {
    const list = JSON.parse(window.localStorage.getItem(FG_EVENTS_KEY) || '[]') as DeviceEvent[]
    return Array.isArray(list) ? list : []
  } catch { return [] }
}

/** 보낸 것을 지운다 — 보낸 뒤에 새로 쌓인 것은 남긴다 */
export function dropFgDeviceEvents(sent: readonly DeviceEvent[]) {
  if (!sent.length) return
  const gone = new Set(sent.map((e) => `${e.at}|${e.kind}|${e.detail}`))
  try { window.localStorage.setItem(FG_EVENTS_KEY, JSON.stringify(readFgDeviceEvents().filter((e) => !gone.has(`${e.at}|${e.kind}|${e.detail}`)))) } catch { /* 없음 */ }
}

/** at: 일어난 때(기본 지금 — 인터넷 끊김은 끊긴 때를 다시 이어진 뒤에 적는다) */
export function noteFgDeviceEvent(kind: DeviceEventKind, detail: string, program: string | null = fgProgramHere(), at?: number) {
  if (!fgInstalledHere()) return
  const now = Date.now()
  const m = Math.floor(now / 60_000)
  if (m !== minute) { minute = m; inMinute = 0 }
  if (++inMinute > PER_MINUTE) return
  const event: DeviceEvent = { at: at ?? now, kind, program, detail: detail.replace(/\s+/g, ' ').trim().slice(0, 300) }
  try { window.localStorage.setItem(FG_EVENTS_KEY, JSON.stringify([...readFgDeviceEvents(), event].slice(-MAX))) } catch { /* 저장 공간 없음 */ }
  // 같은 창(시작 화면)에서 적은 것은 storage 이벤트가 안 온다 — 신호에게 바로 알린다
  window.dispatchEvent(new CustomEvent('fg-device-event', { detail: event }))
}
