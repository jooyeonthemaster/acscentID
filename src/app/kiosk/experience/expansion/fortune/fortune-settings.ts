'use client'

// 운세 뽑기 설정 — 이 키오스크에만 저장(기기 저장소). 체험 모드를 기기마다 고르는 것과 같은 범위다(docs/kiosk-modes.md '기기별 체험 모드').
// 경품 수량 · 나간 수도 여기 — 경품은 그 기기 앞에서 나눠 주므로 기기마다 센다.
// 미리보기 주소: ?skin=retro|sangtong · ?wave=1(손 흔들기) · ?game=0(막대 잡기 끔) · ?stick=37(그 번호로 — 경품 모드가 켜져 있으면 무시)

import { useSyncExternalStore } from 'react'
import { DEFAULT_FORTUNE_SETTINGS, FORTUNE_SKINS, readFortuneSettings, type FortuneSettings, type FortuneSkin } from '@/lib/kiosk/expansion/fortune'

const KEY = 'kiosk-fortune-settings-v1'
const listeners = new Set<() => void>()
let cache: { raw: string | null; value: FortuneSettings } | null = null

function load(): FortuneSettings {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { /* 저장소가 막힌 브라우저 — 기본값 */ }
  if (cache && cache.raw === raw) return cache.value
  let parsed: unknown = null
  try { parsed = raw ? JSON.parse(raw) : null } catch { parsed = null }
  cache = { raw, value: readFortuneSettings(parsed) }
  return cache.value
}

export function getFortuneSettings(): FortuneSettings {
  return typeof window === 'undefined' ? DEFAULT_FORTUNE_SETTINGS : load()
}

/** 고치고 저장 — 실패하면 false(관리자 화면이 알린다) */
export function saveFortuneSettings(patch: Partial<FortuneSettings> | ((s: FortuneSettings) => FortuneSettings)): boolean {
  const next = typeof patch === 'function' ? patch(load()) : { ...load(), ...patch }
  try {
    localStorage.setItem(KEY, JSON.stringify(next))
  } catch {
    return false
  }
  cache = null
  listeners.forEach((fn) => fn())
  return true
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  const onStorage = (e: StorageEvent) => { if (e.key === KEY) { cache = null; fn() } }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

export function useFortuneSettings(): FortuneSettings {
  return useSyncExternalStore(subscribe, getFortuneSettings, () => DEFAULT_FORTUNE_SETTINGS)
}

/** 미리보기 주소가 덮어쓰는 값(기기 설정은 그대로) */
export function fortunePreview(): { skin?: FortuneSkin; wave?: boolean; game?: boolean; stick?: number } {
  if (typeof window === 'undefined') return {}
  const q = new URLSearchParams(window.location.search)
  const skin = q.get('skin')
  const stick = Number(q.get('stick'))
  return {
    ...((FORTUNE_SKINS as readonly string[]).includes(skin ?? '') ? { skin: skin as FortuneSkin } : {}),
    ...(q.has('wave') ? { wave: q.get('wave') !== '0' } : {}),
    ...(q.has('game') ? { game: q.get('game') !== '0' } : {}),
    ...(Number.isInteger(stick) && stick >= 1 && stick <= 100 ? { stick } : {}),
  }
}
