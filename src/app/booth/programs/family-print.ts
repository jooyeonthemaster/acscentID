'use client'

// 주거복지대전 「미래가족 상상」 4×6(1200×1800) 인화 원판 두 가지 — 10년 뒤 우리 집 가족사진(AI) + 오늘 찍은 사진(작게).
//   ① 앨범 — 미색 종이: 큰 2036 사진 · 아래 작은 2026 사진과 「10년 뒤에도 우리 집에서 함께」
//   ② 우리 집 액자 — 붉은 벽돌색 바탕 · 지붕 있는 집 모양 액자 속 2036 사진 · 아래 흰 카드
// 넣지 않는 것: 행사 이름 · 기관 로고(원본을 받아 따로). 창작 이미지 안내는 원판에 늘 넣는다.

import type { ProgramDef } from '@/lib/booth/programs/catalog'

export const FAMILY_W = 1200
export const FAMILY_H = 1800
const NOW_YEAR = 2026
const LATER_YEAR = NOW_YEAR + 10

export interface FamilyPrintInput {
  /** 10년 뒤 가족사진(가로 3:2) */
  future: HTMLImageElement
  /** 오늘 찍은 사진 */
  now: HTMLImageElement | HTMLCanvasElement
  /** 창작 이미지 안내(catalog creative) */
  notice: string
  date?: Date
}

type Ctx = CanvasRenderingContext2D
const SANS = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"
const font = (weight: number, size: number) => `${weight} ${size}px ${SANS}`

let ready: Promise<void> | null = null
export function loadFamilyPrintAssets(): Promise<void> {
  ready ??= Promise.all([500, 600, 700, 800, 900].map((w) => document.fonts.load(font(w, 40), '가A1').catch(() => undefined))).then(() => undefined)
  return ready
}

function cover(ctx: Ctx, pic: HTMLImageElement | HTMLCanvasElement, x: number, y: number, w: number, h: number) {
  const iw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const ih = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale, sh = h / scale
  ctx.drawImage(pic, (iw - sw) / 2, Math.max(0, (ih - sh) * 0.4), sw, sh, x, y, w, h)
}

function pill(ctx: Ctx, text: string, x: number, y: number, bg: string, fg: string, size = 34) {
  ctx.font = font(800, size)
  const w = ctx.measureText(text).width + size * 1.1
  ctx.beginPath(); ctx.roundRect(x, y, w, size * 1.6, size * 0.8); ctx.fillStyle = bg; ctx.fill()
  ctx.fillStyle = fg; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(text, x + size * 0.55, y + size * 0.82)
  ctx.textBaseline = 'alphabetic'
}

function wrapCenter(ctx: Ctx, text: string, cx: number, y: number, maxW: number, lh: number): number {
  const words = text.split(' ')
  const lines: string[] = []
  let line = ''
  for (const w of words) { const next = line ? `${line} ${w}` : w; if (ctx.measureText(next).width > maxW && line) { lines.push(line); line = w } else line = next }
  if (line) lines.push(line)
  ctx.textAlign = 'center'
  lines.forEach((l, i) => ctx.fillText(l, cx, y + i * lh))
  ctx.textAlign = 'left'
  return lines.length * lh
}

export function renderFamilyPrint(program: ProgramDef, design: 0 | 1, input: FamilyPrintInput): string {
  const canvas = document.createElement('canvas')
  canvas.width = FAMILY_W; canvas.height = FAMILY_H
  const ctx = canvas.getContext('2d')!
  const date = input.date ?? new Date()
  const stamp = `${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()}.`
  if (design === 0) album(ctx, program, input, stamp)
  else frame(ctx, program, input, stamp)
  return canvas.toDataURL('image/jpeg', 0.93)
}

/** ① 앨범 — 미색 종이 */
function album(ctx: Ctx, program: ProgramDef, input: FamilyPrintInput, stamp: string) {
  const ink = '#2b211c', accent = '#b5562f', paper = '#faf6ef', mute = '#6b5d54'
  ctx.fillStyle = paper; ctx.fillRect(0, 0, FAMILY_W, FAMILY_H)
  const M = 60, W = FAMILY_W - M * 2
  ctx.font = `italic 900 64px ${SANS}`; ctx.fillStyle = accent; ctx.textAlign = 'left'
  ctx.fillText(program.wordmark, M, 118)
  ctx.textAlign = 'right'; ctx.font = font(800, 42); ctx.fillStyle = ink
  ctx.fillText('10년 뒤 우리 가족', M + W, 92)
  ctx.font = font(600, 28); ctx.fillStyle = mute
  ctx.fillText(stamp, M + W, 132)
  ctx.textAlign = 'left'
  // 큰 2036
  const fy = 170, fh = Math.round(W / 1.5)
  ctx.fillStyle = '#fff'; ctx.fillRect(M - 14, fy - 14, W + 28, fh + 28)
  cover(ctx, input.future, M, fy, W, fh)
  pill(ctx, `${LATER_YEAR} · 10년 뒤`, M + 24, fy + 24, accent, '#fff')
  // 아래 — 작은 2026 + 글
  const ny = fy + fh + 64, nw = 500, nh = Math.round(nw / 1.5)
  ctx.save(); ctx.translate(M + 20 + nw / 2, ny + nh / 2); ctx.rotate(-0.035)
  ctx.fillStyle = '#fff'; ctx.fillRect(-nw / 2 - 14, -nh / 2 - 14, nw + 28, nh + 70)
  cover(ctx, input.now, -nw / 2, -nh / 2, nw, nh)
  ctx.font = font(800, 30); ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.fillText(`${NOW_YEAR} · 오늘`, 0, nh / 2 + 42)
  ctx.restore()
  const tx = M + nw + 80, tw = M + W - tx
  ctx.font = font(800, 60); ctx.fillStyle = ink
  const lines = ['10년 뒤에도', '우리 집에서', '함께해요']
  lines.forEach((l, i) => { ctx.textAlign = 'left'; ctx.fillText(l, tx, ny + 70 + i * 78) })
  ctx.font = font(700, 34); ctx.fillStyle = accent
  ctx.fillText(`${NOW_YEAR} → ${LATER_YEAR}`, tx, ny + 70 + lines.length * 78 + 20)
  void tw
  // 안내
  ctx.fillStyle = '#efe6da'; ctx.fillRect(0, FAMILY_H - 150, FAMILY_W, 150)
  ctx.font = font(700, 34); ctx.fillStyle = mute
  wrapCenter(ctx, input.notice, FAMILY_W / 2, FAMILY_H - 92, W, 46)
}

/** ② 우리 집 액자 — 벽돌색 바탕 · 지붕 있는 집 */
function frame(ctx: Ctx, program: ProgramDef, input: FamilyPrintInput, stamp: string) {
  const bg = '#b5562f', cream = '#fff8ef', ink = '#2b211c', mute = '#6b5d54'
  ctx.fillStyle = bg; ctx.fillRect(0, 0, FAMILY_W, FAMILY_H)
  ctx.font = `italic 900 62px ${SANS}`; ctx.fillStyle = cream; ctx.textAlign = 'left'
  ctx.fillText(program.wordmark, 60, 104)
  ctx.textAlign = 'right'; ctx.font = font(700, 30); ctx.fillStyle = 'rgba(255,248,239,0.85)'
  ctx.fillText(stamp, FAMILY_W - 60, 98)
  ctx.textAlign = 'left'
  // 집 — 지붕 + 몸통 속 2036 사진
  const pw = 1000, ph = Math.round(pw / 1.5)
  const px = (FAMILY_W - pw) / 2, roofTop = 150, py = roofTop + 130
  ctx.fillStyle = cream
  ctx.beginPath(); ctx.moveTo(px - 50, py + 8); ctx.lineTo(FAMILY_W / 2, roofTop); ctx.lineTo(px + pw + 50, py + 8); ctx.closePath(); ctx.fill()
  ctx.fillRect(px + pw - 170, roofTop + 20, 52, 84)
  ctx.fillRect(px - 22, py, pw + 44, ph + 44)
  ctx.fillStyle = bg; ctx.beginPath(); ctx.arc(FAMILY_W / 2, roofTop + 80, 24, 0, Math.PI * 2); ctx.fill()
  cover(ctx, input.future, px, py + 22, pw, ph)
  pill(ctx, `${LATER_YEAR} · 10년 뒤`, px + 22, py + 44, bg, cream)
  // 아래 카드 — 오늘 사진 · 10년 뒤 우리 가족 · 안내를 카드 높이에 고르게
  const cy = py + ph + 100, ch = FAMILY_H - cy - 60
  ctx.beginPath(); ctx.roundRect(60, cy, FAMILY_W - 120, ch, 36); ctx.fillStyle = cream; ctx.fill()
  const nw = 440, nh = Math.round(nw / 1.5), nx = 110, ny = cy + 56
  ctx.fillStyle = '#fff'; ctx.fillRect(nx - 12, ny - 12, nw + 24, nh + 24)
  cover(ctx, input.now, nx, ny, nw, nh)
  ctx.font = font(800, 30); ctx.fillStyle = ink; ctx.textAlign = 'center'; ctx.fillText(`${NOW_YEAR} · 오늘`, nx + nw / 2, ny + nh + 58)
  ctx.textAlign = 'left'
  const tx = nx + nw + 60
  ctx.font = font(800, 76); ctx.fillStyle = ink
  ctx.fillText('10년 뒤', tx, ny + 92); ctx.fillText('우리 가족', tx, ny + 184)
  ctx.font = font(700, 40); ctx.fillStyle = bg
  ctx.fillText(`${NOW_YEAR} → ${LATER_YEAR}`, tx, ny + 254)
  ctx.font = font(700, 32); ctx.fillStyle = mute
  wrapCenter(ctx, input.notice, FAMILY_W / 2, cy + ch - 56, FAMILY_W - 220, 44)
}
