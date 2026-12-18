// 펀그라운드 COLOR! 화보에 보낼 사진의 자를 자리(2026-12-17) — 머리 위 여백이 8% 쯤 남게 3:4 로. 화면 없이 시험할 수 있게 계산만 따로 둔다.

import type { HeadBox } from '@/lib/kiosk/garment-core'

const RATIO = 3 / 4
/** 머리(둘레 칸의 위 끝) 위로 남길 여백 — 자른 높이에 대한 몫 */
const HEADROOM = 0.08
/** 원래 높이의 이만큼보다 작게는 자르지 않는다(멀리 선 사람을 너무 키우면 흐리다) */
const MIN_HEIGHT = 0.55
/** 이만큼도 안 줄면 자르지 않는다 */
const WORTH = 0.95

/** 사진 W × H(px)와 머리 자리 → 잘라 낼 칸(px). 이미 구도가 맞으면 null */
export function portraitCrop(W: number, H: number, head: HeadBox): { x: number; y: number; w: number; h: number } | null {
  const full = Math.min(H, W / RATIO)
  // 아래 끝(옷)은 그대로 두고 위만 줄인다
  const h = Math.min(full, Math.max(MIN_HEIGHT * H, (H * (1 - head.y)) / (1 - HEADROOM)))
  if (h > full * WORTH) return null
  const w = h * RATIO
  // 머리카락까지 칸 안에 — 얼굴을 바짝 대고 찍어 칸이 머리보다 좁아지면 자르지 않는다
  if (head.w * W > w * 0.92) return null
  const x = Math.max(0, Math.min(W - w, (head.x + head.w / 2) * W - w / 2))
  return { x: Math.round(x), y: Math.round(H - h), w: Math.floor(w), h: Math.floor(h) }
}
