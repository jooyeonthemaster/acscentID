// 원격 관리 화면 로그인(서버 전용, 2026-12-21) — 그 기기의 관리자 비밀번호(기기 전용이 있으면 그것, 없으면 공통)로 연다.
// 12시간 쿠키(기기 이름이 서명에 들어가 다른 기기에는 못 쓴다). 틀린 수는 저장소에(remote-lock) — 다섯 번 틀리면 10분, 스무 번이면 한 시간 막힘.

import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto'
import type { NextRequest, NextResponse } from 'next/server'
import { correctDevicePin } from '@/lib/screen-backgrounds/device-auth'
import { readDevicePin } from '@/lib/screen-backgrounds/device-pin'
import { readRemoteLock, writeRemoteLock } from './store'

export const REMOTE_COOKIE = 'acscent-device-remote'
const SESSION_MS = 12 * 3600_000

function secret() {
  const value = process.env.SCREEN_BACKGROUND_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!value) throw new Error('원격 관리 인증 설정이 없습니다.')
  return value
}
const sign = (device: string, expires: string) => createHmac('sha256', secret()).update(`device-remote:${device}:${expires}`).digest('hex')
const equal = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

/** 쿠키 하나에 기기 여럿 — 'device:expires:sig|…' */
function sessions(request: NextRequest): Map<string, string> {
  const map = new Map<string, string>()
  for (const part of (request.cookies.get(REMOTE_COOKIE)?.value || '').split('|')) {
    const [device, expires, sig] = part.split(':')
    if (device && expires && sig) map.set(device, `${expires}:${sig}`)
  }
  return map
}

export function remoteSessionOk(request: NextRequest, device: string): boolean {
  const value = sessions(request).get(device)
  if (!value) return false
  const [expires, sig] = value.split(':')
  const left = Number(expires) - Date.now()
  return /^\d{13}$/.test(expires) && left > 0 && left <= SESSION_MS && /^[a-f0-9]{64}$/.test(sig) && equal(sig, sign(device, expires))
}

/** 로그인(add = 기기) · 모두 로그아웃(add = null) — 다른 기기 세션은 남긴다 */
export function setRemoteSession(request: NextRequest, response: NextResponse, add: string | null) {
  const map = sessions(request)
  for (const d of [...map.keys()]) if (!remoteSessionOk(request, d)) map.delete(d)
  if (add) {
    const expires = String(Date.now() + SESSION_MS)
    map.set(add, `${expires}:${sign(add, expires)}`)
  } else map.clear()
  const value = [...map].map(([d, v]) => `${d}:${v}`).join('|')
  response.cookies.set(REMOTE_COOKIE, value, { httpOnly: true, secure: process.env.NODE_ENV === 'production', sameSite: 'strict', path: '/api/device/remote', maxAge: value ? SESSION_MS / 1000 : 0 })
}

/** 이 기기 비밀번호가 맞나 — 기기 전용이 있으면 그것만, 아니면 공통 */
async function correctPinForDevice(device: string, pin: string): Promise<boolean> {
  const saved = await readDevicePin(device)
  if (!saved) return correctDevicePin(pin)
  const hash = scryptSync(pin, Buffer.from(saved.salt, 'base64'), 32).toString('base64')
  return /^\d{6}$/.test(pin) && equal(hash, saved.hash)
}

export type UnlockResult = { ok: true } | { ok: false; status: 401 | 429; error: string }

export async function tryRemotePin(device: string, pin: unknown): Promise<UnlockResult> {
  const now = Date.now()
  const lock = await readRemoteLock(device)
  if (lock.until > now) return { ok: false, status: 429, error: `여러 번 틀려 ${Math.ceil((lock.until - now) / 60_000)}분 동안 막혔어요.` }
  if (typeof pin === 'string' && (await correctPinForDevice(device, pin))) {
    if (lock.fails) await writeRemoteLock(device, { fails: 0, until: 0 })
    return { ok: true }
  }
  const fails = lock.fails + 1
  const until = fails >= 20 ? now + 3600_000 : fails % 5 === 0 ? now + 10 * 60_000 : 0
  await writeRemoteLock(device, { fails, until })
  return { ok: false, status: 401, error: until ? '여러 번 틀려 잠시 막혔어요.' : '비밀번호가 맞지 않아요.' }
}
