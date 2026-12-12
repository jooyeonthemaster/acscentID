'use client'

// 포토부스 프로그램 설정(이 기기) — 기본 포토부스 · IDOL! 처럼 매장 화면(BoothClient · BoothClassic)으로 도는 모드는
// 모드마다 화면 디자인(기존 · 레트로 · 맥) · 글꼴 · 배경 · 끈 프레임을 그 기기에 따로 저장한다(2026-12-09 사용자 지시
// 「프로그램마다 따로 관리, 디자인 · 프레임 · 배경은 기기마다 따로」 → 「기본 포토부스와 IDOL! 만 따로 설정창」).
// 예전엔 서버의 기기 설정(settings-booth · selection-booth · 프레임 is_active)이라 모든 부스 · 모든 모드가 함께 바뀌었다.
// 값이 없으면 지금까지처럼 서버 값(모드 전용 배경이 있으면 그것)을 쓴다 — 배포해도 화면이 바뀌지 않게.
// 화면 고르기(ui-switch.tsx)도 싣기 때문에 운영 모드 목록(modes.ts)을 싣지 않는다 — 모드 id 문자열로만 다룬다.

import { useSyncExternalStore } from 'react'
import { isFontId, isScreenUi, type ScreenUi } from '@/lib/screen-backgrounds/types'

export interface ProgramLook {
  ui?: ScreenUi
  /** null = 디자인 기본 글꼴 */
  font?: string | null
  background?: string
  /** 이 부스 · 이 모드에서 끈 프레임 id */
  hiddenFrames?: string[]
}

type Store = Record<string, ProgramLook>

const KEY = 'acscent-booth-program-look-v1'
/** 이 부스만 고른 운영 모드(device-mode.ts 와 같은 키) — 모드 목록을 싣지 않고 읽는다 */
const DEVICE_MODE_KEY = 'acscent-booth-device-mode-v1'
/** 서버 운영 모드가 없을 때(매장 기본) */
export const STORE_MODE = 'wow'
const EMPTY: ProgramLook = Object.freeze({})
const EMPTY_STORE: Store = Object.freeze({}) as Store
const listeners = new Set<() => void>()

function parseLook(v: unknown): ProgramLook | null {
  if (!v || typeof v !== 'object') return null
  const raw = v as Record<string, unknown>
  const look: ProgramLook = {}
  if (isScreenUi(raw.ui)) look.ui = raw.ui
  if (raw.font === null || isFontId(raw.font)) look.font = raw.font as string | null
  if (typeof raw.background === 'string' && raw.background.length <= 120) look.background = raw.background
  if (Array.isArray(raw.hiddenFrames)) look.hiddenFrames = raw.hiddenFrames.filter((id): id is string => typeof id === 'string').slice(0, 500)
  return Object.freeze(look)
}

let cachedRaw: string | null | undefined
let cached: Store = EMPTY_STORE

function readStore(): Store {
  if (typeof window === 'undefined') return EMPTY_STORE
  let raw: string | null
  try { raw = localStorage.getItem(KEY) } catch { return cached }
  if (raw === cachedRaw) return cached
  cachedRaw = raw
  const next: Store = {}
  try {
    const parsed = raw ? JSON.parse(raw) as Record<string, unknown> : {}
    for (const [mode, value] of Object.entries(parsed ?? {})) {
      const look = parseLook(value)
      if (look && /^[a-z0-9-]{1,60}$/.test(mode)) next[mode] = look
    }
  } catch { /* 손상되면 비운다 */ }
  cached = Object.freeze(next) as Store
  return cached
}

export function readProgramLook(mode: string | null | undefined): ProgramLook {
  return readStore()[mode || STORE_MODE] ?? EMPTY
}

/** 바꾼 항목만 — 저장 못 하면 Error */
export function writeProgramLook(mode: string | null | undefined, patch: Partial<ProgramLook>) {
  const id = mode || STORE_MODE
  const next = { ...readStore(), [id]: { ...readProgramLook(id), ...patch } }
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { throw new Error('이 부스에 저장하지 못했어요.') }
  listeners.forEach((fn) => fn())
}

/** 이 부스가 지금 도는 모드(이 부스만 고른 것 → 없으면 서버 모드 → 매장 기본) */
export function currentBoothModeId(serverMode: string | null | undefined): string {
  try {
    const stored = JSON.parse(localStorage.getItem(DEVICE_MODE_KEY) || 'null') as { mode?: unknown } | null
    if (stored && typeof stored.mode === 'string') return stored.mode
  } catch { /* 아래 */ }
  return serverMode || STORE_MODE
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  const onStorage = (event: StorageEvent) => { if (event.key === KEY || event.key === null) fn() }
  window.addEventListener('storage', onStorage)
  return () => { listeners.delete(fn); window.removeEventListener('storage', onStorage) }
}

/** 그 모드의 이 기기 설정 */
export function useProgramLook(mode: string | null | undefined): ProgramLook {
  const store = useSyncExternalStore(subscribe, readStore, () => EMPTY_STORE)
  return store[mode || STORE_MODE] ?? EMPTY
}
