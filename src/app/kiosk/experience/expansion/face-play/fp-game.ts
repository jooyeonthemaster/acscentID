'use client'

// 얼굴 놀이 — 이 기기에서 어느 놀이를 열지. 차례: 주소 game= → 기기에 저장한 값(관리자 창) → 발연기

import { useSyncExternalStore } from 'react'
import { isFacePlay, type FacePlayId } from '@/lib/kiosk/expansion/face-play/common'

const KEY = 'acscent-face-play-game'
const listeners = new Set<() => void>()

export function readFacePlay(): FacePlayId {
  const g = new URLSearchParams(window.location.search).get('game')
  if (isFacePlay(g)) return g
  try { const kept = localStorage.getItem(KEY); return isFacePlay(kept) ? kept : 'act' } catch { return 'act' }
}

/** 저장하지 못하면 false — 그래도 지금 화면은 바뀐다 */
export function writeFacePlay(id: FacePlayId, keep = true): boolean {
  let ok = true
  if (keep) try { localStorage.setItem(KEY, id) } catch { ok = false }
  const url = new URL(window.location.href)
  // 저장하지 않고 바꿀 때(데모 숫자 키)와 저장이 막혔을 때는 주소에 적는다
  if (!keep || !ok || url.searchParams.has('game')) { url.searchParams.set('game', id); window.history.replaceState(window.history.state, '', url) }
  listeners.forEach((f) => f())
  return ok
}

const subscribe = (f: () => void) => { listeners.add(f); return () => { listeners.delete(f) } }
export const useFacePlay = (): FacePlayId | null => useSyncExternalStore(subscribe, readFacePlay, () => null)
