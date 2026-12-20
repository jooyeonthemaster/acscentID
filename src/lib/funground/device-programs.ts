'use client'

// 펀그라운드 별내 설치 기기 — 시작 화면에서 숨길 프로그램(2026-12-18 사용자 지시 「별내용 앱에는 별내 프로그램만, 관리자 기능은 그대로」).
// 관리자 창 「프로그램 켜고 끄기」가 쓰고, 시작 화면(FungroundStart)이 읽는다. 이 기기에만 저장한다(localStorage) — 고장 · 점검 중인 체험을 잠깐 내릴 때.
// 적어도 하나는 늘 켜져 있다.

import { useSyncExternalStore } from 'react'

const KEY = 'fg-device-hidden-programs'
const EVENT = 'fg-device-programs'
const EMPTY: readonly string[] = []

let cachedRaw: string | null = null
let cached: readonly string[] = EMPTY

function read(): readonly string[] {
  let raw: string | null = null
  try { raw = localStorage.getItem(KEY) } catch { return cached }
  if (raw === cachedRaw) return cached
  cachedRaw = raw
  try {
    const list = JSON.parse(raw ?? '[]')
    cached = Array.isArray(list) ? list.filter((v): v is string => typeof v === 'string') : EMPTY
  } catch { cached = EMPTY }
  return cached
}

function subscribe(fn: () => void) {
  const onStorage = (event: StorageEvent) => { if (event.key === KEY) fn() }
  window.addEventListener(EVENT, fn)
  window.addEventListener('storage', onStorage)
  return () => { window.removeEventListener(EVENT, fn); window.removeEventListener('storage', onStorage) }
}

/** 숨긴 프로그램 key(a-color …) */
export function useFgHiddenPrograms(): readonly string[] {
  return useSyncExternalStore(subscribe, read, () => EMPTY)
}

/** 켜고 끄기 — all 은 전체 프로그램 key. 다 끄게 되면 바꾸지 않고 false */
export function setFgProgramShown(key: string, shown: boolean, all: readonly string[]): boolean {
  const hidden = new Set(read())
  if (shown) hidden.delete(key)
  else hidden.add(key)
  if (all.every((k) => hidden.has(k))) return false
  const next = all.filter((k) => hidden.has(k))
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { return false }
  window.dispatchEvent(new Event(EVENT))
  return true
}

/** 지금 숨긴 것(훅 밖 — 원격 관리 신호 lib/funground/device-beat) */
export const readFgHiddenPrograms = (): readonly string[] => read()

/** 원격 관리 화면이 정한 목록을 통째로 — 모두 끄게 되면 바꾸지 않고 false */
export function setFgHiddenPrograms(hidden: readonly string[], all: readonly string[]): boolean {
  const next = all.filter((k) => hidden.includes(k))
  if (all.length && next.length >= all.length) return false
  try { localStorage.setItem(KEY, JSON.stringify(next)) } catch { return false }
  window.dispatchEvent(new Event(EVENT))
  return true
}

/** 시작 화면에 보일 프로그램 — 숨긴 것이 다 빠지면(옛 값 등) 모두 보인다 */
export function visibleFgPrograms<T extends { key: string }>(programs: readonly T[], hidden: readonly string[]): T[] {
  const shown = programs.filter((p) => !hidden.includes(p.key))
  return shown.length ? shown : [...programs]
}
