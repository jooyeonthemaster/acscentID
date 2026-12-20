// 매장 기기 원격 관리 — 서버 저장(서버 전용). 비공개 버킷 device-config/<기기>/ 의 JSON 파일:
//   status.json(기기가 1분마다 덮어씀) · stats.json(칸마다 큰 쪽으로 합침) · events.json(최근 문제 기록) ·
//   control.json(원격 관리 화면이 맡긴 명령 · 알림 설정) · alerts.json(보낸 알림 · 열린 문제) · remote-lock.json(원격 비밀번호 틀린 수).
// 관리자 비밀번호(admin-pin.json)는 lib/screen-backgrounds/device-pin.ts 가 같은 버킷에 둔다.

import { createServiceRoleClient } from '@/lib/supabase/service'
import { DEVICE_CONFIG_BUCKET } from '@/lib/screen-backgrounds/device-pin'
import { normalizeFgStats } from '@/lib/funground/stats-core'
import type { FgStatsFile } from '@/lib/funground/stats-core'
import { cleanAlerts, type DeviceControl, type DeviceEvent, type StoredStatus } from './shared'

const FILE_LIMIT = 512 * 1024
const storage = () => createServiceRoleClient().storage
const bucket = () => storage().from(DEVICE_CONFIG_BUCKET)

export class DeviceStoreError extends Error {}

let bucketReady = false
/** 버킷이 없으면 만들고, 처음 만든 64KB 한도(비밀번호용)를 통계 · 기록에 맞게 넓힌다 */
async function ensureBucket() {
  if (bucketReady) return
  const s = storage()
  const { data } = await s.getBucket(DEVICE_CONFIG_BUCKET)
  if (!data) {
    const { error } = await s.createBucket(DEVICE_CONFIG_BUCKET, { public: false, fileSizeLimit: FILE_LIMIT })
    if (error && !/already exists/i.test(error.message)) throw new DeviceStoreError('기기 저장소를 만들지 못했어요.')
  } else if ((data.file_size_limit ?? 0) < FILE_LIMIT) {
    await s.updateBucket(DEVICE_CONFIG_BUCKET, { public: false, fileSizeLimit: FILE_LIMIT })
  }
  bucketReady = true
}

/**
 * 없는 파일이면 null. 그 밖에 읽지 못하면 던진다.
 * SDK 의 download 는 서버(Next) 안에서 같은 주소를 캐시해 덮어쓴 뒤에도 처음 값을 돌려줬다(2026-12-21 시험: 원격 명령 둘을 잇달아
 * 맡기면 뒤 명령이 앞 명령을 지웠다) — 매번 다른 주소 · no-store 로 직접 읽는다
 */
export async function readJson<T>(path: string): Promise<T | null> {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!base || !key) throw new DeviceStoreError('기기 저장소 설정이 없어요.')
  let res: Response
  try {
    res = await fetch(`${base}/storage/v1/object/authenticated/${DEVICE_CONFIG_BUCKET}/${path}?n=${Date.now()}${Math.random().toString(36).slice(2, 8)}`, {
      headers: { Authorization: `Bearer ${key}`, apikey: key },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
  } catch { throw new DeviceStoreError('기기 기록을 읽지 못했어요.') }
  const text = await res.text().catch(() => '')
  if (!res.ok) {
    if (res.status === 404 || res.status === 400 && /not.?found|NoSuch/i.test(text)) return null
    throw new DeviceStoreError('기기 기록을 읽지 못했어요.')
  }
  try { return JSON.parse(text) as T } catch { return null }
}

export async function writeJson(path: string, value: unknown) {
  await ensureBucket()
  const { error } = await bucket().upload(path, Buffer.from(JSON.stringify(value)), { contentType: 'application/json', upsert: true, cacheControl: '0' })
  if (error) throw new DeviceStoreError('기기 기록을 저장하지 못했어요.')
}

const p = (device: string, name: string) => `${device}/${name}.json`

export const readStatus = (device: string) => readJson<StoredStatus>(p(device, 'status'))
export const writeStatus = (device: string, status: StoredStatus) => writeJson(p(device, 'status'), status)

export async function readStats(device: string): Promise<FgStatsFile> {
  return normalizeFgStats(await readJson(p(device, 'stats')))
}
export const writeStats = (device: string, stats: FgStatsFile) => writeJson(p(device, 'stats'), stats)

const EVENT_KEEP_MS = 14 * 86400_000
const EVENT_MAX = 300
export async function readEvents(device: string): Promise<DeviceEvent[]> {
  const list = await readJson<DeviceEvent[]>(p(device, 'events'))
  return Array.isArray(list) ? list : []
}
/** 새 기록을 더한다(같은 때 · 종류 · 내용은 한 번) — 최근 14일 · 300건 */
export async function appendEvents(device: string, add: DeviceEvent[]): Promise<DeviceEvent[]> {
  const now = Date.now()
  const old = await readEvents(device)
  const seen = new Set(old.map((e) => `${e.at}|${e.kind}|${e.detail}`))
  const merged = [...old, ...add.filter((e) => !seen.has(`${e.at}|${e.kind}|${e.detail}`))]
    .filter((e) => now - e.at < EVENT_KEEP_MS)
    .sort((a, b) => a.at - b.at)
    .slice(-EVENT_MAX)
  await writeJson(p(device, 'events'), merged)
  return merged
}

export async function readControl(device: string): Promise<DeviceControl> {
  const raw = await readJson<Partial<DeviceControl>>(p(device, 'control'))
  return { ...(raw ?? {}), alerts: cleanAlerts(raw?.alerts) }
}
export const writeControl = (device: string, control: DeviceControl) => writeJson(p(device, 'control'), control)

/** 알림 상태 — open: 열린 문제(종류 → 연 때) · sent: 종류마다 마지막으로 보낸 때 · bad: 연달아 나쁜 신호 수 */
export interface AlertState { open: Record<string, number>; sent: Record<string, number>; bad: Record<string, number> }
export async function readAlertState(device: string): Promise<AlertState> {
  const raw = await readJson<Partial<AlertState>>(p(device, 'alerts'))
  return { open: { ...(raw?.open ?? {}) }, sent: { ...(raw?.sent ?? {}) }, bad: { ...(raw?.bad ?? {}) } }
}
export const writeAlertState = (device: string, state: AlertState) => writeJson(p(device, 'alerts'), state)

/** 원격 관리 비밀번호를 틀린 수 — 서버리스라 메모리 대신 저장소에(다섯 번 틀리면 10분, 스무 번이면 한 시간 막힘) */
export interface RemoteLock { fails: number; until: number }
export async function readRemoteLock(device: string): Promise<RemoteLock> {
  const raw = await readJson<Partial<RemoteLock>>(p(device, 'remote-lock'))
  return { fails: Number(raw?.fails) || 0, until: Number(raw?.until) || 0 }
}
export const writeRemoteLock = (device: string, lock: RemoteLock) => writeJson(p(device, 'remote-lock'), lock)

/** 신호를 보낸 적 있는 기기 이름들(꺼짐 살피기용) */
export async function listDevices(): Promise<string[]> {
  const { data, error } = await bucket().list('', { limit: 100 })
  if (error) return []
  return (data ?? []).filter((d) => !d.id && /^[a-z0-9-]{2,24}$/.test(d.name)).map((d) => d.name)
}
