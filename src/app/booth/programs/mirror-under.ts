'use client'

/**
 * 거울 밑 겹(롯데 cine SALON 분장 거울, 2026-12-30 사용자 「레이어를 나눠서 손이 거울에 있는 카메라 화면 앞으로」).
 * 거울 장면 영상은 유리 · 전구 자리만 뚫린 알파 영상(webm)이라, 촬영 칸(CaptureStep)이 카메라 · 찍은 사진 · 전구 빛을 여기 알리면
 * 영상 무대(VideoStage)가 영상 밑에 그린다 — 서아 손이 카메라 앞에 오고, 서아 뒤 전구도 서아에 가린 만큼만 보인다.
 */
import { useSyncExternalStore } from 'react'

export interface MirrorUnder {
  /** 실시간 카메라(웹캠 그대로 · 캐논 라이브뷰는 캔버스에서 뽑은 흐름) */
  stream: MediaStream | null
  /** 좌우 뒤집어 보이기(웹캠 — 촬영 칸 미리보기와 같게) */
  mirrored: boolean
  /** 찍은 사진 — 있으면 카메라 대신 */
  photo: string | null
  /** 전구 빛 — 얼굴을 찾기 전 빨강(wait) · 정면이면 초록(ok) · 없으면 영상 그대로 */
  bulbs: 'ok' | 'wait' | null
}

const EMPTY: MirrorUnder = { stream: null, mirrored: true, photo: null, bulbs: null }
let now = EMPTY
const subs = new Set<() => void>()

export function setMirrorUnder(next: Partial<MirrorUnder>) {
  const n = { ...now, ...next }
  if (n.stream === now.stream && n.mirrored === now.mirrored && n.photo === now.photo && n.bulbs === now.bulbs) return
  now = n
  subs.forEach((f) => f())
}

export function resetMirrorUnder() { setMirrorUnder(EMPTY) }

const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }
export const useMirrorUnder = () => useSyncExternalStore(subscribe, () => now, () => EMPTY)
