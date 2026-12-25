// 상황판 AI 비용(서버 전용, 2026-12-25) — 크론이 1분마다 현장 키의 누적 사용액(오픈라우터 GET /api/v1/key)을 재서 한국 날짜별로 쌓는다.
//   하루 비용 = 지금 누적 − 그날 처음 잰 누적(전날 마지막으로 잰 값). 처음 재는 날은 오픈라우터 「오늘(UTC) 사용액」으로 한국 9시부터를 어림한다.
//   12/24 까지는 ERP(neander_fin_api_days, 시간별 기록으로 센 정확한 값)를 한 번 옮겨 넣었다(src 'erp').
// 키 값은 응답 · 기록 어디에도 싣지 않는다.

import { readJson, writeJson } from '@/lib/device-remote/store'
import { COST_SOURCES, costPath, KRW_PER_USD, type CostDay, type CostFile, type CostView } from './shared'

const KEEP_DAYS = 400
const kstDay = (ts: number) => new Date(ts + 9 * 3600_000).toISOString().slice(0, 10)
/** 한국 날짜 0시(UTC 시각) */
const kstMidnight = (day: string) => Date.parse(`${day}T00:00:00+09:00`)
const r6 = (n: number) => Math.round(n * 1e6) / 1e6

export async function readCostFile(): Promise<CostFile> {
  const raw = await readJson<Partial<CostFile>>(costPath)
  return { days: { ...(raw?.days ?? {}) }, last: { ...(raw?.last ?? {}) } }
}

interface KeyInfo { usage: number; daily: number; limit: number | null; remaining: number | null }
async function readKey(key: string): Promise<KeyInfo | null> {
  try {
    const res = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store', signal: AbortSignal.timeout(6000) })
    if (!res.ok) return null
    const d = ((await res.json()) as { data?: Record<string, unknown> }).data ?? {}
    const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
    const usage = num(d.usage)
    if (usage === null) return null
    return { usage, daily: num(d.usage_daily) ?? 0, limit: num(d.limit), remaining: num(d.limit_remaining) }
  } catch { return null }
}

/** 한 현장의 오늘을 지금 잰 값으로 고친다(순수 — 시험용) */
export function advanceCost(file: CostFile, id: string, k: KeyInfo, now: number): void {
  const day = kstDay(now)
  const prev = file.last[id]
  const days = (file.days[day] ??= {})
  let rec: CostDay | undefined = days[id]
  if (!rec || rec.src !== 'live' || rec.start === undefined) {
    const midnight = kstMidnight(day)
    if (prev && prev.usage <= k.usage && now - prev.at < 2 * 86400_000) rec = { usd: 0, src: 'live', start: prev.usage, from: Math.max(midnight, Math.min(prev.at, now)) }
    else {
      // 처음 재는 키 — 오픈라우터 「오늘」은 UTC 0시(한국 9시)부터. 한국 0~9시면 그 「오늘」이 어제 9시부터라 지금부터 잰다
      const utcMidnight = Date.parse(`${new Date(now).toISOString().slice(0, 10)}T00:00:00Z`)
      rec = utcMidnight >= midnight ? { usd: 0, src: 'live', start: r6(k.usage - k.daily), from: utcMidnight } : { usd: 0, src: 'live', start: k.usage, from: now }
    }
    if (rec.from !== undefined && rec.from <= midnight + 60_000) rec.from = midnight
  }
  if (k.usage < (rec.start ?? 0)) rec.start = r6(k.usage - rec.usd) // 키를 갈았다 — 지금까지 센 것은 지킨다
  rec.usd = r6(Math.max(0, k.usage - (rec.start ?? k.usage)))
  days[id] = rec
  file.last[id] = { usage: k.usage, at: now, limit: k.limit, remaining: k.remaining }
}

/** 크론에서 — 현장 키를 모두 재서 저장. 실패해도 상황판 확인을 막지 않는다 */
export async function updateCosts(now = Date.now()): Promise<string | null> {
  const keys = COST_SOURCES.map((s) => ({ s, key: (process.env[s.keyEnv] || '').trim() })).filter((x) => x.key)
  if (!keys.length) return null
  const infos = await Promise.all(keys.map(({ key }) => readKey(key)))
  const file = await readCostFile()
  const failed: string[] = []
  keys.forEach(({ s }, i) => { const k = infos[i]; if (k) advanceCost(file, s.id, k, now); else failed.push(s.label) })
  const cut = kstDay(now - KEEP_DAYS * 86400_000)
  for (const d of Object.keys(file.days)) if (d < cut) delete file.days[d]
  await writeJson(costPath, file)
  return failed.length ? `AI 비용을 읽지 못한 현장: ${failed.join(', ')}` : null
}

export async function costView(daysBack: number, now = Date.now()): Promise<CostView> {
  const file = await readCostFile()
  const today = kstDay(now)
  const from = kstDay(now - (daysBack - 1) * 86400_000)
  const days = Object.keys(file.days).filter((d) => d >= from && d <= today).sort().reverse()
    .map((day) => ({ day, by: Object.fromEntries(Object.entries(file.days[day]).map(([id, c]) => [id, { usd: c.usd, src: c.src, ...(c.requests !== undefined ? { requests: c.requests } : {}), ...(c.from !== undefined && c.from > kstMidnight(day) + 60_000 ? { from: c.from } : {}) }])) }))
  return { sources: COST_SOURCES.map(({ id, label, keyName, targets }) => ({ id, label, keyName, targets })), days, last: file.last, today, rate: KRW_PER_USD }
}
