// 이 부스 통계(관리자 창 「통계」, 2026-12-09 사용자 요청) — 손님이 시작한 수 · 결과까지 간 수 · 인화지 장수를 날짜(한국 시간) · 프로그램 · 시간대별로.
// 이 기기 localStorage 에만 쌓는다(인터넷이 끊겨도 센다, 최근 90일). 데모(?demo=1)는 세지 않는다 — 화면이 setStatsMode 로 알려 줄 때만 센다.
//   시작 = 첫 화면에서 손님이 시작을 누름 · 완성 = 결과 화면까지 감(촬영 기록을 남기는 때) · 인화 = 부스 앱이 인쇄를 받은 인화지 장수.

import { useSyncExternalStore } from 'react'

export type StatKind = 'start' | 'done' | 'print'
export interface StatCell { start: number; done: number; print: number; /** 한국 시간 0~23시별 시작 수 */ hours: number[] }
export interface StatsFile { v: 1; days: Record<string, Record<string, StatCell>> }
export type StatRange = 'today' | 'yesterday' | '7d' | '30d'

const KEY = 'acscent-booth-stats-v1'
export const STATS_KEEP_DAYS = 90
const KST = 9 * 3600_000
const EMPTY: StatsFile = { v: 1, days: {} }

export const emptyCell = (): StatCell => ({ start: 0, done: 0, print: 0, hours: Array(24).fill(0) })

export function kstDay(ts: number) { return new Date(ts + KST).toISOString().slice(0, 10) }
export function kstHour(ts: number) { return new Date(ts + KST).getUTCHours() }

/** 순수 함수 — 한 건 더한 새 파일(오래된 날은 버린다) */
export function addStat(file: StatsFile, mode: string, kind: StatKind, n: number, ts: number): StatsFile {
  const day = kstDay(ts)
  const days = { ...file.days }
  const modes = { ...(days[day] ?? {}) }
  const cell = modes[mode] ? { ...modes[mode], hours: [...modes[mode].hours] } : emptyCell()
  cell[kind] += n
  if (kind === 'start') cell.hours[kstHour(ts)] += n
  modes[mode] = cell
  days[day] = modes
  const oldest = kstDay(ts - (STATS_KEEP_DAYS - 1) * 86400_000)
  for (const d of Object.keys(days)) if (d < oldest) delete days[d]
  return { v: 1, days }
}

export function rangeDays(range: StatRange, now: number): string[] {
  const n = range === 'today' || range === 'yesterday' ? 1 : range === '7d' ? 7 : 30
  const from = range === 'yesterday' ? 1 : 0
  return Array.from({ length: n }, (_, i) => kstDay(now - (from + i) * 86400_000))
}

export interface StatSummary { total: StatCell; byMode: { mode: string; cell: StatCell }[]; byDay: { day: string; cell: StatCell }[] }

export function summarize(file: StatsFile, days: string[]): StatSummary {
  const total = emptyCell()
  const modes = new Map<string, StatCell>()
  const add = (to: StatCell, c: StatCell) => {
    to.start += c.start; to.done += c.done; to.print += c.print
    c.hours.forEach((h, i) => { to.hours[i] += h })
  }
  const byDay = days.map((day) => {
    const cell = emptyCell()
    for (const [mode, c] of Object.entries(file.days[day] ?? {})) {
      add(cell, c); add(total, c)
      if (!modes.has(mode)) modes.set(mode, emptyCell())
      add(modes.get(mode)!, c)
    }
    return { day, cell }
  })
  const byMode = [...modes].map(([mode, cell]) => ({ mode, cell })).sort((a, b) => b.cell.start - a.cell.start || b.cell.done - a.cell.done)
  return { total, byMode, byDay }
}

function normalize(raw: unknown): StatsFile {
  const r = raw as StatsFile | null
  if (!r || r.v !== 1 || typeof r.days !== 'object' || !r.days) return EMPTY
  const days: StatsFile['days'] = {}
  for (const [day, modes] of Object.entries(r.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !modes || typeof modes !== 'object') continue
    days[day] = {}
    for (const [mode, c] of Object.entries(modes)) {
      if (!c || typeof c !== 'object') continue
      const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
      const hours = Array.isArray(c.hours) && c.hours.length === 24 ? c.hours.map(num) : Array(24).fill(0)
      days[day][mode] = { start: num(c.start), done: num(c.done), print: num(c.print), hours }
    }
  }
  return { v: 1, days }
}

let cacheRaw: string | null | undefined
let cache: StatsFile = EMPTY
const listeners = new Set<() => void>()

export function readStats(): StatsFile {
  if (typeof window === 'undefined') return EMPTY
  let raw: string | null = null
  try { raw = window.localStorage.getItem(KEY) } catch { raw = null }
  if (raw === cacheRaw) return cache
  cacheRaw = raw
  try { cache = normalize(raw ? JSON.parse(raw) : null) } catch { cache = EMPTY }
  return cache
}

function save(file: StatsFile) {
  try { window.localStorage.setItem(KEY, JSON.stringify(file)) } catch { /* 저장 공간 없음 — 통계만 빠진다 */ }
  listeners.forEach((fn) => fn())
}

/** 지금 이 화면이 도는 운영 모드 — 데모 · 관리자 미리보기는 null(세지 않음) */
let active: string | null = null
export function setStatsMode(mode: string | null) { active = mode }

export function countBoothStat(kind: StatKind, n = 1) {
  if (!active || typeof window === 'undefined' || !(n > 0)) return
  if (new URLSearchParams(window.location.search).has('demo')) return
  save(addStat(readStats(), active, kind, Math.floor(n), Date.now()))
}

export function clearStats() {
  try { window.localStorage.removeItem(KEY) } catch { /* 없음 */ }
  listeners.forEach((fn) => fn())
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) fn() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

export function useBoothStats(): StatsFile {
  return useSyncExternalStore(subscribe, readStats, () => EMPTY)
}
