// 자동 촬영 — 손님에게 보이는 카메라 칸 안에 머리가 다 들어왔나(계산만). 2026-12-23 사용자 지시: 점선에 맞추지 않아도, 키가 달라도 찍히게.
// 카메라는 152cm 높이에 수평으로 고정이라, 머리나 턱이 잘리면 키와 상관없이 뒤로 물러나는 것이 답이다.

import type { Pt } from './face-measure'

/** ok: 다 들어옴 · back: 머리나 턱이 잘림(뒤로) · side: 옆으로 치우쳐 얼굴이 잘림 */
export type HeadFit = 'ok' | 'back' | 'side'

/** 얼굴 점 10(이마 위)에서 정수리까지 ÷ 얼굴 길이 — 머리카락 끝이 조금 잘리는 것은 봐준다 */
const CROWN = 0.2
/** 칸 끝에서 이만큼은 떨어져야 한다 */
const EDGE = 0.02

/** 이마 위 ~ 턱 — 칸 높이에서 차지하는 비율 */
export const faceShare = (m: Pt[]) => m[152].y - m[10].y

/** 얼굴 점은 칸 기준 비율(0~1) */
export function headFit(m: Pt[]): HeadFit {
  if (m[10].y - faceShare(m) * CROWN < 0 || m[152].y > 1 - EDGE) return 'back'
  const left = Math.min(m[234].x, m[454].x), right = Math.max(m[234].x, m[454].x)
  if (left < EDGE || right > 1 - EDGE) return right - left > 0.7 ? 'back' : 'side'
  return 'ok'
}

/** 가운데를 잘라 보여 주는 칸(object-fit: cover)에서 실제로 보이는 자리 — aspect 는 칸의 너비 ÷ 높이 */
export function visibleBox(w: number, h: number, aspect: number): { x: number; y: number; w: number; h: number } {
  if (!(aspect > 0) || !Number.isFinite(aspect)) return { x: 0, y: 0, w, h }
  const bw = Math.min(w, h * aspect), bh = Math.min(h, w / aspect)
  return { x: (w - bw) / 2, y: (h - bh) / 2, w: bw, h: bh }
}

/** 자를 자리 — 칸 기준 비율(가로 · 세로 같은 배율이라 칸과 같은 모양) */
export interface Frame { x: number; y: number; s: number }
/** 자르지 않은 칸 전체 */
export const FULL: Frame = { x: 0, y: 0, s: 1 }
/** 점 10 에서 머리카락 끝까지 ÷ 얼굴 길이 · 머리 위 여백(자른 칸 높이의) */
const HAIR = 0.32, HEADROOM = 0.13

/** 이 얼굴이 알맞은 크기로 들어오게 자를 자리 — head: 머리(머리카락 끝 ~ 턱)가 칸 높이에서 차지할 비율. 이미 크면 자르지 않고, 칸 끝에서는 그 안에서 멈춘다 */
export function frameHead(m: Pt[], head: number, maxZoom: number): Frame {
  const clamp = (v: number, lo: number, hi: number) => Math.min(Math.max(v, lo), hi)
  const top = m[10].y - faceShare(m) * HAIR
  const s = clamp((m[152].y - top) / head, 1 / maxZoom, 1)
  return { x: clamp((m[234].x + m[454].x) / 2 - s / 2, 0, 1 - s), y: clamp(top - HEADROOM * s, 0, 1 - s), s }
}
