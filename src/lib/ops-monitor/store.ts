// 사무실 상황판 저장(서버 전용) — 비공개 버킷 device-config/ops-monitor/ 의 JSON:
//   config.json(기기마다 감시 켬 · 알림 시간 · 사이니지 원격 코드) · snapshot.json(상황판이 읽는 지금 상태) ·
//   memory.json(크론이 다음 판단에 쓰는 기억 — 연달아 나쁜 수 · 열린 문제) · log.json(기록) ·
//   inbox.json(다른 API 가 남긴 일 — JIMFFLEX AI 합성 실패 등, 크론이 기록으로 옮긴다) · login-fails.json
// 읽기 · 쓰기는 별내 원격 관리와 같은 길(lib/device-remote/store — 캐시 없는 직접 읽기)

import { cleanAlerts } from '@/lib/device-remote/shared'
import { readJson, writeJson } from '@/lib/device-remote/store'
import {
  DEFAULT_TARGET_CONFIG, MONITOR_TARGETS, SIGNAGE_CODE,
  type MonitorConfig, type MonitorLogEntry, type MonitorProblem, type MonitorSnapshot,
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
    targets[t.id] = c ? { enabled: c.enabled !== false, alerts: cleanAlerts(c.alerts) } : { ...DEFAULT_TARGET_CONFIG, alerts: { ...DEFAULT_TARGET_CONFIG.alerts } }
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
  /** 읽어 온 기록의 끝(별내 문제 기록 · 상자) */
  cursor?: number
}
export interface MonitorMemory { at: number; targets: Record<string, TargetMemory> }
export const emptyMemory = (): TargetMemory => ({ lastSeen: null, bad: {}, open: {}, sent: {} })
export async function readMemory(): Promise<MonitorMemory> {
  const raw = await readJson<Partial<MonitorMemory>>(p('memory'))
  return { at: Number(raw?.at) || 0, targets: { ...(raw?.targets ?? {}) } }
}
export const writeMemory = (m: MonitorMemory) => writeJson(p('memory'), m)

const LOG_KEEP_MS = 30 * 86400_000
const LOG_MAX = 800
export async function readLog(): Promise<MonitorLogEntry[]> {
  const list = await readJson<MonitorLogEntry[]>(p('log'))
  return Array.isArray(list) ? list : []
}
/** 기록 더하기 — 크론만 쓴다(한 곳만 써야 서로 덮지 않는다) */
export async function appendLog(old: MonitorLogEntry[], add: MonitorLogEntry[]): Promise<MonitorLogEntry[]> {
  if (!add.length) return old
  const now = Date.now()
  const merged = [...old, ...add].filter((e) => now - e.at < LOG_KEEP_MS).sort((a, b) => a.at - b.at).slice(-LOG_MAX)
  await writeJson(p('log'), merged)
  return merged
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

export async function readLoginFails(): Promise<number[]> {
  const raw = await readJson<number[]>(p('login-fails'))
  return Array.isArray(raw) ? raw.filter((t) => typeof t === 'number') : []
}
export const writeLoginFails = (list: number[]) => writeJson(p('login-fails'), list)
