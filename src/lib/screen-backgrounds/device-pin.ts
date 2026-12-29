// 기기마다 다른 관리자 비밀번호(2026-12-21 사용자 지시 「별내 기기 설정에서 관리자 비번을 바꿀 수 있게 — 이 기기에서 정한 것은 이 기기에만」).
// 설치 기기 키(dv-<기기 이름>.<서명>, demo-clean-server.ts)를 단 기기가 제 비밀번호를 정하면, 그 기기는 그 비밀번호로만 열린다.
// 다른 기기(포토부스 · 키오스크 · 다른 설치 기기)는 지금처럼 공통 비밀번호(SCREEN_BACKGROUND_ADMIN_PIN). 「공통 비밀번호로 되돌리기」로 지울 수 있다.
// 저장: 비공개 버킷 device-config/<기기 이름>/admin-pin.json = { salt, hash(scrypt), updatedAt } — 표가 아니라 운영 DB 에 SQL 을 따로 넣지 않아도 된다.
// 잊었을 때: 맥에서 node scripts/device-pin.mjs reset <기기 이름> (공통 비밀번호로 돌아간다).

import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { readDeviceKey } from '@/lib/demo-clean-server'
import { correctDevicePin } from './device-auth'
import { BackgroundError } from './store'

export const DEVICE_CONFIG_BUCKET = 'device-config'
const pinPath = (device: string) => `${device}/admin-pin.json`
const PIN = /^\d{6}$/
/** 맥에서 정한 기기 비밀번호(scripts/device-pin.mjs set) — 시네살롱 전용 앱은 4자리(2026-12-29) */
const SAVED_PIN = /^\d{4,6}$/

interface SavedPin { salt: string; hash: string; updatedAt: number }

const hashPin = (pin: string, salt: string) => scryptSync(pin, Buffer.from(salt, 'base64'), 32).toString('base64')
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** 이 기기에 정한 비밀번호(없으면 null). 읽지 못하면 던진다 — 공통 비밀번호로 몰래 열리지 않게 */
// ?t= — 서버 안에서 같은 주소를 캐시해 바꾼 비밀번호를 늦게 읽지 않게(demo-server · usage-cap 과 같은 방법)
export async function readDevicePin(device: string): Promise<SavedPin | null> {
  const { data, error } = await createServiceRoleClient().storage.from(DEVICE_CONFIG_BUCKET).download(`${pinPath(device)}?t=${Date.now()}`)
  if (error || !data) {
    if (!error) return null
    // 아직 한 번도 정하지 않음 — Supabase 는 StorageUnknownError("{}")에 원래 응답(400, NoSuchBucket · NoSuchKey)을 싣는다
    const original = (error as { originalError?: { status?: number; text?: () => Promise<string> } }).originalError
    const detail = original?.text ? await original.text().catch(() => '') : ''
    if (/not.?found|NoSuch/i.test(`${error.message} ${detail}`)) return null
    throw new BackgroundError('기기 설정을 읽지 못했어요. 잠시 뒤 다시 해 주세요.', 503)
  }
  try {
    const saved = JSON.parse(await data.text()) as Partial<SavedPin>
    return typeof saved.salt === 'string' && typeof saved.hash === 'string' ? { salt: saved.salt, hash: saved.hash, updatedAt: Number(saved.updatedAt) || 0 } : null
  } catch { return null }
}

/** 이 비밀번호로 관리자 창을 열 수 있나 — 설치 기기 키에 제 비밀번호가 있으면 그것만, 아니면 공통 비밀번호 */
export async function correctPinFor(deviceKey: unknown, pin: unknown): Promise<boolean> {
  const device = readDeviceKey(deviceKey)
  const saved = device ? await readDevicePin(device) : null
  if (!saved) return correctDevicePin(pin)
  return typeof pin === 'string' && SAVED_PIN.test(pin) && same(hashPin(pin, saved.salt), saved.hash)
}

/** 이 기기의 비밀번호를 정한다(null = 지우고 공통 비밀번호로) */
export async function writeDevicePin(device: string, pin: string | null): Promise<void> {
  const storage = createServiceRoleClient().storage
  const bucket = storage.from(DEVICE_CONFIG_BUCKET)
  if (pin === null) {
    const { error } = await bucket.remove([pinPath(device)])
    if (error && !/not found|does not exist/i.test(error.message)) throw new BackgroundError('비밀번호를 되돌리지 못했어요.', 503)
    return
  }
  if (!PIN.test(pin)) throw new BackgroundError('비밀번호는 숫자 6자리예요.')
  if (!(await storage.getBucket(DEVICE_CONFIG_BUCKET)).data) {
    const { error } = await storage.createBucket(DEVICE_CONFIG_BUCKET, { public: false, fileSizeLimit: 64 * 1024 })
    if (error && !/already exists/i.test(error.message)) throw new BackgroundError('기기 설정 저장소를 만들지 못했어요.', 503)
  }
  const salt = randomBytes(16).toString('base64')
  const body = JSON.stringify({ salt, hash: hashPin(pin, salt), updatedAt: Date.now() } satisfies SavedPin)
  const { error } = await bucket.upload(pinPath(device), Buffer.from(body), { contentType: 'application/json', upsert: true, cacheControl: '0' })
  if (error) throw new BackgroundError('비밀번호를 저장하지 못했어요.', 503)
}
