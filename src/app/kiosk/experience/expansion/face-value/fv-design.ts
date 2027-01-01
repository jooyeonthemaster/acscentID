'use client'

// 얼굴값의 화면 디자인 — 이 기기(localStorage)에만 저장한다. 흐름 · 풀이 · 결제 · 결과지는 어느 디자인이나 같다.
// 차례: 주소 look= → 주소 fx=1(형광) → 기기에 저장한 값 → 탈. 관리자 창에서 고르면 주소도 같이 바뀐다.

import { useSyncExternalStore } from 'react'

export const FACE_DESIGNS = [
  { id: 'ink', name: '흑백' },
  { id: 'neon', name: '형광' },
  { id: 'bujeok', name: '부적' },
  { id: 'tal', name: '탈' },
  { id: 'mokpan', name: '목판' },
] as const
export type FaceDesign = (typeof FACE_DESIGNS)[number]['id']
const isDesign = (v: unknown): v is FaceDesign => FACE_DESIGNS.some((d) => d.id === v)

const KEY = 'acscent-face-value-design'
const listeners = new Set<() => void>()

export function readFaceDesign(): FaceDesign {
  const q = new URLSearchParams(window.location.search), look = q.get('look')
  if (isDesign(look)) return look
  if (q.get('fx') === '1') return 'neon'
  try { const kept = localStorage.getItem(KEY); return isDesign(kept) ? kept : 'tal' } catch { return 'tal' }
}

/** 저장하지 못하면 false — 그래도 지금 화면은 바뀐다 */
export function writeFaceDesign(id: FaceDesign): boolean {
  let ok = true
  try { localStorage.setItem(KEY, id) } catch { ok = false }
  const url = new URL(window.location.href)
  if (url.searchParams.has('look') || url.searchParams.has('fx')) { url.searchParams.set('look', id); window.history.replaceState(window.history.state, '', url) }
  listeners.forEach((f) => f())
  return ok
}

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useFaceDesign = (): FaceDesign | null => useSyncExternalStore(subscribe, readFaceDesign, () => null)
