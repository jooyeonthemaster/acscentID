// 이 부스(기기) 공통 설정 — 관리자 창 「이 기기 설정」(2026-12-09 사용자 지시: 부스 이름 · 카메라 · 소리 · 돌아가는 시간 · 기기 점검).
// 어느 프로그램에서든 같은 값. 이 기기 localStorage 에만 둔다(서버 · 다른 부스와 나누지 않음).
// 0 · 빈 값 = 「기본」 — 화면마다 원래 정해 둔 값을 그대로 쓴다.

import { useSyncExternalStore } from 'react'

export interface DevicePrefs {
  /** 부스 이름(예: 1번 부스) — 관리자 창 위 · 통계에 보인다 */
  name: string
  /** 고른 카메라(MediaDeviceInfo.deviceId) — 빈 값이면 기본 카메라 */
  cameraId: string
  cameraLabel: string
  /** 소리 크기 0~1 — 영상 대사 · 배경음악 · 효과음 모두에 곱한다(device-audio.ts) */
  volume: number
  /** 배경음악 크기 0~1(5% 단위) — 「이 기기 설정」 밀대(2026-12-29 사용자 지시). 영상판 배경음악(stage-bgm.ts)에 volume 과 함께 곱한다 */
  musicVolume: number
  /** 목소리 · 효과음 크기 0~1(5% 단위) — 배경음악이 아닌 모든 소리에 volume 과 함께 곱한다 */
  voiceVolume: number
  /** 손님 손이 멈추고 「계속할까요?」가 뜨기까지(초). 0 = 화면 기본(프로그램 45초 · 매장 30초) */
  idleSec: number
  /** 첫 화면에서 대기화면(한복 로봇 등)이 켜지기까지(초). 0 = 기본 60초 */
  standbySec: number
}

const KEY = 'acscent-booth-device-prefs-v1'
export const BOOTH_NAME_MAX = 20
export const DEFAULT_DEVICE_PREFS: DevicePrefs = { name: '', cameraId: '', cameraLabel: '', volume: 1, musicVolume: 1, voiceVolume: 1, idleSec: 0, standbySec: 0 }
export const VOLUME_CHOICES = [0, 0.25, 0.5, 0.75, 1] as const
export const IDLE_CHOICES = [0, 30, 45, 60, 90, 120] as const
export const STANDBY_CHOICES = [0, 30, 60, 120, 300] as const

/** 밀대 값 — 0~1, 5% 단위. 없으면 fallback */
export function level(value: unknown, fallback: number) {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback
  return Math.round(Math.max(0, Math.min(1, n)) * 20) / 20
}

function pick<T extends number>(value: unknown, choices: readonly T[], fallback: T): T {
  return choices.includes(value as T) ? (value as T) : fallback
}

export function normalizeDevicePrefs(raw: unknown): DevicePrefs {
  const r = raw && typeof raw === 'object' ? (raw as Record<string, unknown>) : {}
  const text = (v: unknown, max: number) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '')
  return {
    name: text(r.name, BOOTH_NAME_MAX),
    cameraId: text(r.cameraId, 200),
    cameraLabel: text(r.cameraLabel, 120),
    volume: pick(r.volume, VOLUME_CHOICES, 1),
    musicVolume: level(r.musicVolume, 1),
    voiceVolume: level(r.voiceVolume, 1),
    idleSec: pick(r.idleSec, IDLE_CHOICES, 0),
    standbySec: pick(r.standbySec, STANDBY_CHOICES, 0),
  }
}

let cacheRaw: string | null | undefined
let cache: DevicePrefs = DEFAULT_DEVICE_PREFS
const listeners = new Set<() => void>()

export function readDevicePrefs(): DevicePrefs {
  if (typeof window === 'undefined') return DEFAULT_DEVICE_PREFS
  let raw: string | null = null
  try { raw = window.localStorage.getItem(KEY) } catch { raw = null }
  if (raw === cacheRaw) return cache
  cacheRaw = raw
  try { cache = normalizeDevicePrefs(raw ? JSON.parse(raw) : null) } catch { cache = DEFAULT_DEVICE_PREFS }
  return cache
}

export function writeDevicePrefs(patch: Partial<DevicePrefs>) {
  const next = normalizeDevicePrefs({ ...readDevicePrefs(), ...patch })
  try { window.localStorage.setItem(KEY, JSON.stringify(next)) } catch { throw new Error('이 부스에 저장하지 못했어요.') }
  listeners.forEach((fn) => fn())
  return next
}

export function subscribeDevicePrefs(fn: () => void) {
  listeners.add(fn)
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) fn() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

export function useDevicePrefs(): DevicePrefs {
  return useSyncExternalStore(subscribeDevicePrefs, readDevicePrefs, () => DEFAULT_DEVICE_PREFS)
}

/** getUserMedia video 에 넣을 카메라 조건 — 고른 카메라가 빠져 있으면 브라우저가 다른 카메라를 잡는다(ideal) */
export function cameraVideoConstraint(): MediaTrackConstraints {
  const id = readDevicePrefs().cameraId
  return id ? { deviceId: { ideal: id } } : { facingMode: 'user' }
}
