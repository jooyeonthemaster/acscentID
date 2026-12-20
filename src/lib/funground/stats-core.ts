// 별내 체험기 통계 — 모양 · 순수 함수(브라우저 · 서버 같이). 기기에서 세는 일은 ./stats.ts, 서버에 모아 두는 일은 lib/device-remote(2026-12-21).

// 날짜 셈은 lib/booth/stats 와 같다 — 그 파일은 React 훅을 싣고 있어 서버(API)가 부를 수 없어 여기에 둔다
const KST = 9 * 3600_000
const STATS_KEEP_DAYS = 90
const kstDay = (ts: number) => new Date(ts + KST).toISOString().slice(0, 10)
const kstHour = (ts: number) => new Date(ts + KST).getUTCHours()

export type FgStatKind = 'start' | 'done' | 'print' | 'qr'
export interface FgStatCell { start: number; done: number; print: number; qr: number; /** 한국 시간 0~23시별 시작 수 */ hours: number[] }
export interface FgStatsFile { v: 1; days: Record<string, Record<string, FgStatCell>> }
/** 별내 6종 — 통계 표의 차례 */
export const FG_STAT_PROGRAMS = ['color', 'next', 'fortune', 'news', 'dream', 'cheese'] as const
export type FgStatProgram = typeof FG_STAT_PROGRAMS[number]

export const EMPTY_FG_STATS: FgStatsFile = { v: 1, days: {} }
export const emptyFgCell = (): FgStatCell => ({ start: 0, done: 0, print: 0, qr: 0, hours: Array(24).fill(0) })
const KINDS: readonly FgStatKind[] = ['start', 'done', 'print', 'qr']

/** 순수 함수 — 한 건 더한 새 파일(오래된 날은 버린다) */
export function addFgStat(file: FgStatsFile, program: string, kind: FgStatKind, n: number, ts: number): FgStatsFile {
  const day = kstDay(ts)
  const days = { ...file.days }
  const programs = { ...(days[day] ?? {}) }
  const cell = programs[program] ? { ...programs[program], hours: [...programs[program].hours] } : emptyFgCell()
  cell[kind] += n
  if (kind === 'start') cell.hours[kstHour(ts)] += n
  programs[program] = cell
  days[day] = programs
  const oldest = kstDay(ts - (STATS_KEEP_DAYS - 1) * 86400_000)
  for (const d of Object.keys(days)) if (d < oldest) delete days[d]
  return { v: 1, days }
}

export interface FgStatSummary { total: FgStatCell; byProgram: Record<string, FgStatCell>; byDay: { day: string; cell: FgStatCell }[] }

export function summarizeFg(file: FgStatsFile, days: string[]): FgStatSummary {
  const total = emptyFgCell()
  const byProgram: Record<string, FgStatCell> = {}
  const add = (to: FgStatCell, c: FgStatCell) => {
    for (const k of KINDS) to[k] += c[k]
    c.hours.forEach((h, i) => { to.hours[i] += h })
  }
  const byDay = days.map((day) => {
    const cell = emptyFgCell()
    for (const [program, c] of Object.entries(file.days[day] ?? {})) {
      add(cell, c); add(total, c)
      add(byProgram[program] ??= emptyFgCell(), c)
    }
    return { day, cell }
  })
  return { total, byProgram, byDay }
}

export function normalizeFgStats(raw: unknown): FgStatsFile {
  const r = raw as FgStatsFile | null
  if (!r || r.v !== 1 || typeof r.days !== 'object' || !r.days) return EMPTY_FG_STATS
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? Math.floor(v) : 0)
  const days: FgStatsFile['days'] = {}
  for (const [day, programs] of Object.entries(r.days)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || !programs || typeof programs !== 'object') continue
    days[day] = {}
    for (const [program, c] of Object.entries(programs)) {
      if (!c || typeof c !== 'object') continue
      days[day][program] = { start: num(c.start), done: num(c.done), print: num(c.print), qr: num(c.qr), hours: Array.isArray(c.hours) && c.hours.length === 24 ? c.hours.map(num) : Array(24).fill(0) }
    }
  }
  return { v: 1, days }
}
