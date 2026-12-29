// 사무실 상황판 저장(서버 전용) — 비공개 버킷 device-config/ops-monitor/ 의 JSON:
//   config.json(기기마다 감시 켬 · 알림 시간 · 사이니지 원격 코드) · snapshot.json(상황판이 읽는 지금 상태) ·
//   memory.json(크론이 다음 판단에 쓰는 기억 — 연달아 나쁜 수 · 열린 문제) · log/<한국 날짜>.json(그날 기록 — 2026-12-23 부터 하루 한 파일,
//   그 전 기록은 log.json 한 파일) ·
//   inbox.json(다른 API 가 남긴 일 — JIMFFLEX AI 합성 실패 등, 크론이 기록으로 옮긴다) · login-fails.json
// 읽기 · 쓰기는 별내 원격 관리와 같은 길(lib/device-remote/store — 캐시 없는 직접 읽기)

import { cleanAlerts } from '@/lib/device-remote/shared'
import { readJson, writeJson } from '@/lib/device-remote/store'
import {
  DEFAULT_TARGET_CONFIG, MONITOR_TARGETS, SIGNAGE_CODE,
  DISMISS_MEMO_MAX,
  type MonitorConfig, type MonitorDismissal, type MonitorLogEntry, type MonitorProblem, type MonitorSnapshot, type ThumbRef,
} from './shared'

const DIR = 'ops-monitor'
const p = (name: string) => `${DIR}/${name}.json`

export async function readConfig(): Promise<MonitorConfig> {
  const raw = await readJson<Partial<MonitorConfig>>(p('config'))
  return cleanConfig(raw)
}
export function cleanConfig(raw: unknown): MonitorConfig {
  const v = (raw && typeof raw === 'object' ? raw : {}) as Partial<MonitorConfig>
  const targets: MonitorConfig['targets'] = {}
  for (const t of MONITOR_TARGETS) {
    const c = v.targets?.[t.id]
    targets[t.id] = c ? { enabled: c.enabled !== false, shown: c.shown !== false, alerts: cleanAlerts(c.alerts) } : { ...DEFAULT_TARGET_CONFIG, alerts: { ...DEFAULT_TARGET_CONFIG.alerts, ...t.hours } }
  }
  const signage: MonitorConfig['signage'] = {}
  for (const t of MONITOR_TARGETS.filter((x) => x.type === 'signage')) {
    const code = String(v.signage?.[t.id]?.code ?? '').trim().toUpperCase()
    if (SIGNAGE_CODE.test(code)) signage[t.id] = { code }
  }
  return { targets, signage }
}
export const writeConfig = (c: MonitorConfig) => writeJson(p('config'), c)

export const readSnapshot = () => readJson<MonitorSnapshot>(p('snapshot'))
export const writeSnapshot = (s: MonitorSnapshot) => writeJson(p('snapshot'), s)

/** 기기마다 크론의 기억 */
export interface TargetMemory {
  lastSeen: number | null
  /** 연달아 나쁜 확인 수(문제 이름 → 수) */
  bad: Record<string, number>
  /** 열린 문제 */
  open: Record<string, MonitorProblem>
  /** 종류마다 마지막으로 노션에 보낸 때 */
  sent: Record<string, number>
  /** 사이니지 — 화면마다 지난번 받은 화면 보고 시각(PC 시계라 서로 비교만 한다) */
  prev?: Record<string, number>
  /** 읽어 온 기록의 끝(별내 문제 기록 · 상자 · JIMFFLEX 기기 일) */
  cursor?: number
  /** 별내 — 읽어 온 기기 일(acts)의 끝 */
  actCursor?: number
  /** 사이니지 — 지난 확인 때의 상태(바뀐 것만 기록) */
  sig?: Record<string, string>
  /** 사이니지 — 지난번 썸네일(PC 가 답하지 않을 때 그대로 보인다) */
  thumbs?: ThumbRef[]
  /** 별내 — 「앱 꺼짐」을 기록에 적은 그 꺼짐(closing.at) — 한 번만 적게 */
  closedLogged?: number
  /** 「알림 해제」를 기록에 적은 문제(problemAckKey) — 해제 · 해제 취소를 한 번씩만 적게 */
  dismissLogged?: string[]
}
export interface MonitorMemory { at: number; targets: Record<string, TargetMemory> }
export const emptyMemory = (): TargetMemory => ({ lastSeen: null, bad: {}, open: {}, sent: {} })
export async function readMemory(): Promise<MonitorMemory> {
  const raw = await readJson<Partial<MonitorMemory>>(p('memory'))
  return { at: Number(raw?.at) || 0, targets: { ...(raw?.targets ?? {}) } }
}
export const writeMemory = (m: MonitorMemory) => writeJson(p('memory'), m)

/** 하루 기록 — 모든 기기의 모든 일(2026-12-23)이 들어가 하루 수천 줄이라 날짜마다 한 파일 */
const LOG_DAY_MAX = 8000
export const logDayOf = (ts: number) => new Date(ts + 9 * 3600_000).toISOString().slice(0, 10)
export const LOG_DAY = /^\d{4}-\d{2}-\d{2}$/
export async function readDayLog(day: string): Promise<MonitorLogEntry[]> {
  const list = await readJson<MonitorLogEntry[]>(p(`log/${day}`))
  if (Array.isArray(list)) return list
  // 하루 파일이 생기기 전 기록(한 파일 log.json)
  const legacy = await readJson<MonitorLogEntry[]>(p('log'))
  return Array.isArray(legacy) ? legacy.filter((e) => logDayOf(e.at) === day) : []
}
/** 기록 더하기 — 크론만 쓴다(한 곳만 써야 서로 덮지 않는다). 날짜마다 나눠 그날 파일에 */
export async function appendLog(add: MonitorLogEntry[]): Promise<void> {
  if (!add.length) return
  const byDay = new Map<string, MonitorLogEntry[]>()
  for (const e of add) byDay.set(logDayOf(e.at), [...(byDay.get(logDayOf(e.at)) ?? []), e])
  for (const [day, list] of byDay) {
    const old = await readDayLog(day)
    await writeJson(p(`log/${day}`), [...old, ...list].sort((a, b) => a.at - b.at).slice(-LOG_DAY_MAX))
  }
}

/** 다른 API 가 남기는 일(JIMFFLEX AI 합성 실패 등) — 크론이 다음 확인 때 기록으로 옮기고 판단한다 */
export interface InboxItem { at: number; target: string; kind: 'api-fail' | 'print-fail' | 'error'; detail: string }
const INBOX_KEEP_MS = 3 * 86400_000
export async function readInbox(): Promise<InboxItem[]> {
  const list = await readJson<InboxItem[]>(p('inbox'))
  return Array.isArray(list) ? list : []
}
export async function pushInbox(item: InboxItem) {
  const now = Date.now()
  const list = (await readInbox()).filter((e) => now - e.at < INBOX_KEEP_MS)
  list.push({ ...item, detail: item.detail.slice(0, 300) })
  await writeJson(p('inbox'), list.slice(-300))
}
/** 저장 실패가 원래 API 를 막지 않게 — 던지지 않는다 */
export async function noteMonitorEvent(item: Omit<InboxItem, 'at'>) {
  try { await pushInbox({ ...item, at: Date.now() }) } catch (error) {
    console.error('[ops-monitor] 상자에 못 남김', item.target, error instanceof Error ? error.message : error)
  }
}

/** 상황판 「메모 남기고 알림 해제」 — 상황판 API 가 쓰고 크론이 읽는다(크론은 쓰지 않는다). 사흘 지난 것은 버린다 */
const DISMISS_KEEP_MS = 3 * 86400_000
export async function readDismissals(now = Date.now()): Promise<MonitorDismissal[]> {
  const raw = await readJson<MonitorDismissal[]>(p('dismiss'))
  if (!Array.isArray(raw)) return []
  return raw.filter((d) => d && typeof d.target === 'string' && typeof d.key === 'string' && Number.isFinite(d.since) && Number.isFinite(d.at) && now - d.at < DISMISS_KEEP_MS)
    .map((d) => ({ target: d.target, key: d.key, since: d.since, at: d.at, memo: String(d.memo ?? '').slice(0, DISMISS_MEMO_MAX) }))
}
export const writeDismissals = (list: MonitorDismissal[]) => writeJson(p('dismiss'), list.slice(-200))

export async function readLoginFails(): Promise<number[]> {
  const raw = await readJson<number[]>(p('login-fails'))
  return Array.isArray(raw) ? raw.filter((t) => typeof t === 'number') : []
}
export const writeLoginFails = (list: number[]) => writeJson(p('login-fails'), list)
