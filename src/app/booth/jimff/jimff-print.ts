// 「JIMFFLEX」 4×6 인화본(1200×1800, 300dpi) — 틀 셋(B2B 화면초안 3_인화틀_3안.png):
//   A 한 컷 — 흰 테두리(아래가 넓음) 큰 사진 한 장, 아래 JIMFFLEX · 작은 빨간 네모 · 날짜
//   (AI 시상식이 켜져 있으면 세 틀 모두 아래 띠가 「JIMFFLEX AWARDS」 · 날짜 · 시즌 · 수상 부문 · 심사평 — 운영계획(안) 10쪽 견본)
//   B 네 컷 — 흰 카드에 2×2(칸이 거의 세로 2:3 이라 얼굴 · 몸이 다 들어온다), 아래 JIMFFLEX · JIMFF 2026 WINTER.
//            2026-12-12 세로 쌓기(약 3:1 띠)는 얼굴이 잘려 2×2 로 바꿈(사용자 지시). 2컷은 나란히 두 칸, 3컷은 위 두 칸 + 아래 넓은 한 칸
//   C 검정 — 검정 카드에 큰 사진 한 장(얇은 흰 선), 아래 JIMFFLEX · 빨간 선 · 날짜
// 인화본에만 오른쪽 아래 작은 폰 저장 QR(qr) — 폰에 저장되는 사진은 qr 없이 그린다.
// 아래 글자 · QR 은 종이 끝에서 6mm(약 72px) 안쪽 — 중고 포토부스 프린터가 테두리 없이 뽑으며 3~4% 키워도 잘리지 않게(strip-print.ts 실측).

import { qrBlock, type StripQr } from '../programs/strip-print'
import type { JimffFrame } from '@/lib/booth/jimff/settings'

export const PRINT_W = 1200
export const PRINT_H = 1800
export const JIMFF_FONT = 'JIMFF Pretendard'

const PAPER = '#f7f4ee'
const INK = '#1a1716'
const DARK = '#141110'
const CREAM = '#f3eee6'
const RED = '#8c1c22'

const SIDE = 48
const TOP = 48
/** 사진이 끝나는 곳 — 그 아래가 글자 띠 */
const PHOTO_BOTTOM = 1578
/** 글자 띠의 가운데 줄 · QR 아래 끝 */
const FOOT_Y = 1666
const QR_BOTTOM = 1722
const GAP = 24
/** 넓적한 칸(3컷의 아래 칸)은 서 있는 손님의 얼굴 · 상반신이 들어오게 위쪽을 잡는다 */
const WIDE_FOCUS_Y = 0.2

type Ctx = CanvasRenderingContext2D

export async function loadJimffFonts() {
  if (typeof document === 'undefined' || !document.fonts) return
  await Promise.all(['400', '500', '600', '700'].map((w) => document.fonts.load(`${w} 40px '${JIMFF_FONT}'`).catch(() => undefined)))
}

/** 찍은 날 — 2026.12.23 */
export function printDate(ts = Date.now()): string {
  const d = new Date(ts)
  return `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
}

function cover(ctx: Ctx, pic: CanvasImageSource & { width: number; height: number }, x: number, y: number, w: number, h: number, focusY = 0.4) {
  const scale = Math.max(w / pic.width, h / pic.height)
  const dw = pic.width * scale, dh = pic.height * scale
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(pic, x + (w - dw) / 2, y + (h - dh) * focusY, dw, dh)
  ctx.restore()
}

function label(ctx: Ctx, value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, spacing = 0, weight = 500) {
  ctx.save()
  ctx.font = `${weight} ${size}px '${JIMFF_FONT}', Pretendard, sans-serif`
  ctx.fillStyle = color
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${spacing}px`
  // 자간은 글자 뒤에도 붙는다 — 오른쪽 · 가운데 정렬이면 그만큼 민다
  const shift = align === 'right' ? spacing : align === 'center' ? spacing / 2 : 0
  ctx.fillText(value, x + shift, y)
  const width = ctx.measureText(value).width
  ctx.restore()
  return width
}

/** 오른쪽 아래 QR — 있으면 그 왼쪽 끝(글자를 밀 자리)을, 없으면 사진 오른쪽 끝을 돌려준다 */
function placeQr(ctx: Ctx, qr: StripQr | null): number {
  const right = PRINT_W - SIDE
  if (!qr) return right
  const block = qrBlock(ctx, qr, right - 6, QR_BOTTOM)
  return block.x - 28
}

export interface JimffPrintInput {
  frame: JimffFrame
  shots: HTMLCanvasElement[]
  /** 찍은 시각 — 날짜 */
  at: number
  /** AI 시상식(운영계획(안) 07) — 있으면 아래 띠가 「JIMFFLEX AWARDS」 · 날짜 · 시즌 · 수상 부문 · 심사평 */
  award?: { title: string; review: string; band: string; ai: boolean } | null
}

/** AI 시상식 띠가 있을 때 사진이 끝나는 곳 — 띠가 네 줄이라 사진을 조금 줄인다 */
const AWARD_PHOTO_BOTTOM = 1490

/** 사진 칸 — B 는 2×2(2컷 나란히 · 3컷 위 둘 + 아래 하나), A · C 는 한 장 */
function drawPhotos(ctx: Ctx, frame: JimffFrame, shots: HTMLCanvasElement[], bottomY: number) {
  const photoH = bottomY - TOP
  const photoW = PRINT_W - SIDE * 2
  const n = frame === 'B' ? Math.max(1, Math.min(4, shots.length)) : 1
  if (n === 1) { if (shots[0]) cover(ctx, shots[0], SIDE, TOP, photoW, photoH); return }
  const colW = (photoW - GAP) / 2
  const rowH = (photoH - GAP) / 2
  const right = SIDE + colW + GAP
  const lower = TOP + rowH + GAP
  if (n === 2) {
    // 나란히 두 칸(세로로 길쭉 — 가운데 사람은 그대로, 양옆만 잘린다)
    cover(ctx, shots[0], SIDE, TOP, colW, photoH)
    cover(ctx, shots[1], right, TOP, colW, photoH)
    return
  }
  cover(ctx, shots[0], SIDE, TOP, colW, rowH)
  cover(ctx, shots[1], right, TOP, colW, rowH)
  if (n === 3) cover(ctx, shots[2], SIDE, lower, photoW, rowH, WIDE_FOCUS_Y)
  else {
    cover(ctx, shots[2], SIDE, lower, colW, rowH)
    cover(ctx, shots[3], right, lower, colW, rowH)
  }
}

/** 글자가 maxW 를 넘으면 글자 크기를 줄여 한 줄에 */
function fitLabel(ctx: Ctx, value: string, x: number, y: number, size: number, maxW: number, color: string, weight = 500) {
  let px = size
  ctx.save()
  for (; px > 14; px -= 1) {
    ctx.font = `${weight} ${px}px '${JIMFF_FONT}', Pretendard, sans-serif`
    if (ctx.measureText(value).width <= maxW) break
  }
  ctx.restore()
  return label(ctx, value, x, y, px, color, 'left', 0, weight)
}

/** AI 시상식 띠 — 「JIMFFLEX AWARDS」 / 날짜 · 시즌 / ■ 수상 부문 / AI 심사위원 · 심사평 (견본: 운영계획(안) 10쪽) */
function drawAwardBand(ctx: Ctx, award: NonNullable<JimffPrintInput['award']>, date: string, qr: StripQr | null, dark: boolean) {
  const ink = dark ? CREAM : INK
  const mute = dark ? '#b9b2a8' : '#6b6560'
  const x = SIDE + 8
  const end = placeQr(ctx, qr)
  const maxW = end - x - 12
  // 견본(운영계획(안) 10쪽)처럼 제목만 빨강 — 검정 카드에선 크림(빨강은 어두워 안 읽힌다)
  label(ctx, 'JIMFFLEX AWARDS', x, 1544, 30, dark ? CREAM : RED, 'left', 8, 700)
  fitLabel(ctx, `${date} · ${award.band}`, x, 1590, 22, maxW, mute, 400)
  ctx.fillStyle = RED; ctx.fillRect(x, 1642 - 9, 18, 18)
  fitLabel(ctx, award.title, x + 32, 1642, 36, maxW - 32, ink, 700)
  fitLabel(ctx, `${award.ai ? 'AI 심사위원' : '심사평'} · ${award.review}`, x, 1692, 22, maxW, mute, 400)
}

/** 인화본 한 장 — qr 이 있으면 오른쪽 아래에(인쇄본), 없으면 폰 저장본 */
export function renderJimffPrint({ frame, shots, at, award = null }: JimffPrintInput, qr: StripQr | null = null): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  canvas.width = PRINT_W; canvas.height = PRINT_H
  const ctx = canvas.getContext('2d')!
  const date = printDate(at)
  const bottomY = award ? AWARD_PHOTO_BOTTOM : PHOTO_BOTTOM
  const dark = frame === 'C'

  ctx.fillStyle = dark ? DARK : PAPER; ctx.fillRect(0, 0, PRINT_W, PRINT_H)
  drawPhotos(ctx, frame, shots, bottomY)
  if (dark) {
    ctx.strokeStyle = CREAM; ctx.lineWidth = 2
    ctx.strokeRect(SIDE - 1, TOP - 1, PRINT_W - SIDE * 2 + 2, bottomY - TOP + 2)
  }
  if (award) { drawAwardBand(ctx, award, date, qr, dark); return canvas }

  const end = placeQr(ctx, qr)
  if (frame === 'C') {
    const titleW = label(ctx, 'JIMFFLEX', SIDE + 8, FOOT_Y, 32, CREAM, 'left', 9)
    const dateW = label(ctx, date, end, FOOT_Y, 30, CREAM, 'right', 1, 400)
    // 제목과 날짜 사이 가운데에 짧은 빨간 선
    const mid = (SIDE + 8 + titleW + end - dateW) / 2
    ctx.fillStyle = RED; ctx.fillRect(mid - 60, FOOT_Y - 1, 120, 3)
  } else if (frame === 'B') {
    label(ctx, 'JIMFFLEX', SIDE + 8, FOOT_Y, 30, INK, 'left', 8)
    label(ctx, 'JIMFF 2026 WINTER', end, FOOT_Y, 26, INK, 'right', 1, 500)
  } else {
    label(ctx, 'JIMFFLEX', SIDE + 8, FOOT_Y, 32, INK, 'left', 9)
    const dateW = label(ctx, date, end, FOOT_Y, 30, INK, 'right', 1, 400)
    ctx.fillStyle = RED; ctx.fillRect(end - dateW - 44, FOOT_Y - 8, 16, 16)
  }
  return canvas
}
