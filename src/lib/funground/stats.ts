// 별내 체험기 통계(2026-12-21 사용자 지시 「통계 기능도」) — 포토부스 「이 부스 통계」(lib/booth/stats)와 따로 센다(이 기기에서 정한 것은 이 기기에만).
// 이 기기 localStorage 에만 쌓는다(인터넷이 끊겨도 센다, 최근 90일). 6종은 시작 화면 위 iframe 이라 같은 저장소를 함께 쓴다.
// 세는 때: 시작 = 시작 화면에서 체험 타일을 누름(FungroundStart) · 완성 = 위 막대가 03(결과)이 됨(FgTopBar · 부스 머리) ·
//          인화 = 4×6 프린터가 받음(fgSendToPrinter) · QR = 「QR로 받기」 창을 엶(FgResultSheet).
// 설치 기기(시작 주소에 설치 기기 키 dv-…)에서만 · 가상 손님 시험 중에는 세지 않는다 — 데모 링크 · 노트북 시연 · 시험이 섞이지 않게.

import { useSyncExternalStore } from 'react'
import { rangeDays, type StatRange } from '@/lib/booth/stats'
import { DEMO_CLEAN_KEY_PARAM, DEMO_CLEAN_VALUE } from '@/lib/demo-clean'
import { fakeGuestOn } from './fake-guest'

export { rangeDays, type StatRange }
import { EMPTY_FG_STATS as EMPTY, normalizeFgStats as normalize, addFgStat, type FgStatKind, type FgStatProgram, type FgStatsFile } from './stats-core'
export * from './stats-core'
const KEY = 'acscent-funground-stats-v1'

let cacheRaw: string | null | undefined
let cache: FgStatsFile = EMPTY
const listeners = new Set<() => void>()

export function readFgStats(): FgStatsFile {
  if (typeof window === 'undefined') return EMPTY
  let raw: string | null = null
  try { raw = window.localStorage.getItem(KEY) } catch { raw = null }
  if (raw === cacheRaw) return cache
  cacheRaw = raw
  try { cache = normalize(raw ? JSON.parse(raw) : null) } catch { cache = EMPTY }
  return cache
}

/** 시작 화면(맨 바깥 창)의 주소 — 6종은 그 안 iframe 이다 */
function topSearch(): string {
  try { return window.top?.location.search ?? window.location.search } catch { return window.location.search }
}

/** 별내 설치 기기에서 손님이 쓰는 중인가 — 설치 기기 키를 단 시작 주소 · 가상 손님 시험이 꺼짐 */
export function fgCountsHere(): boolean {
  if (typeof window === 'undefined' || fakeGuestOn()) return false
  const q = new URLSearchParams(topSearch())
  return q.get('demo') === DEMO_CLEAN_VALUE && (q.get(DEMO_CLEAN_KEY_PARAM) ?? '').startsWith('dv-')
}

/** 지금 화면(iframe)이 어느 체험인가 — 주소로 */
export function fgProgramHere(): FgStatProgram | null {
  if (typeof window === 'undefined') return null
  const { pathname, search } = window.location
  const mode = new URLSearchParams(search).get('mode')
  if (pathname.startsWith('/booth')) {
    if (pathname.startsWith('/booth-demo/funground/')) {
      const page = pathname.split('/')[3]
      return page === 'saju' ? 'fortune' : page === 'news' ? 'news' : page === 'color' ? 'color' : page === 'career' ? 'next' : null
    }
    return mode === 'dream' ? 'dream' : mode === 'cheese' ? 'cheese' : null
  }
  if (pathname.startsWith('/kiosk/pc/')) {
    const page = pathname.split('/')[3]
    return page === 'color' ? 'color' : page === 'career' ? 'next' : null
  }
  return null
}

export function countFgStat(kind: FgStatKind, program: string | null = fgProgramHere(), n = 1) {
  if (!program || !(n > 0) || !fgCountsHere()) return
  const now = Date.now()
  try { window.localStorage.setItem(KEY, JSON.stringify(addFgStat(readFgStats(), program, kind, Math.floor(n), now))) } catch { /* 저장 공간 없음 — 통계만 빠진다 */ }
  // 원격 관리 화면의 「마지막 손님 · 마지막 인쇄」(lib/funground/device-beat)
  try {
    const last = readFgLast()
    window.localStorage.setItem(LAST_KEY, JSON.stringify({ ...last, [kind]: now }))
  } catch { /* 없음 */ }
  listeners.forEach((fn) => fn())
}

const LAST_KEY = 'acscent-funground-last-v1'
/** 종류마다 마지막으로 센 때(이 기기) */
export function readFgLast(): Partial<Record<FgStatKind, number>> {
  try {
    const raw = JSON.parse(window.localStorage.getItem(LAST_KEY) || '{}') as Record<string, unknown>
    return Object.fromEntries(Object.entries(raw).filter(([, v]) => typeof v === 'number')) as Partial<Record<FgStatKind, number>>
  } catch { return {} }
}

/** 서버에 모아 둔 통계를 이 기기에 되살린다(앱을 다시 깔았을 때 — 칸마다 큰 쪽) */
export function restoreFgStats(merged: FgStatsFile) {
  try { window.localStorage.setItem(KEY, JSON.stringify(merged)) } catch { return }
  listeners.forEach((fn) => fn())
}

/** 위 막대 단계가 바뀔 때 — 03(결과)이 되면 완성 한 번. 같은 화면(iframe) 안에서 머리가 다시 그려져도 두 번 세지 않게 모듈에 기억한다 */
let lastStep = 0
export function noteFgStep(step: number | undefined) {
  if (!step) return
  if (step === 3 && lastStep !== 3) countFgStat('done')
  lastStep = step
}

export function clearFgStats() {
  try { window.localStorage.removeItem(KEY) } catch { /* 없음 */ }
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  // iframe(6종)에서 센 것은 storage 이벤트로 시작 화면(관리자 창)에 온다
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) fn() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

export function useFgStats(): FgStatsFile {
  return useSyncExternalStore(subscribe, readFgStats, () => EMPTY)
}
