'use client'

// 주거복지대전 「미래가족 상상」 4×6(1200×1800) 인화 원판 두 가지 — 10년 뒤 우리 집 가족사진(AI) + 오늘 찍은 사진.
// 2026-12-08 다시 디자인(주거복지대전_인화디자인_수정프롬프트_1208 · 공통 규칙 housing-print-kit.ts): 12/07 A안(매트 액자 두 장이 다툼 · 가는 워드마크 · 띠)이 촌스럽다 →
//   ① 밀착 인화 — 흰 인화지 위 세로 35mm 필름 띠(양쪽 구멍 · 가장자리 글 SAFETY FILM · 12 → 22 프레임 번호), 3:2 두 칸(위 2026 오늘 · 아래 2036),
//      칸마다 주황 7세그먼트 날짜 각인('26 12 16 · '36 12 16), 2036 칸에 붉은 색연필 네모와 「10년 뒤 우리!」, 아래 종이에 손글씨 한 줄 · 2026 → 2036 · 창작 안내.
//   ② 2036 표지 — 위 2036 사진 풀블리드(1200×860), 왼쪽 위 빨간 네모 로고 FAMILY, 아래 종이에 큰 제목 「10년 뒤 / 우리 가족」 · 특집 줄 · 발행일,
//      오른쪽 아래 작은 2026 사진 「10년 전 오늘」, 맨 아래 창작 안내.
// 글자는 30px 아래로 줄지 않는다(넘치면 두 줄). 넣지 않는 것: 행사 이름 · 기관 로고. 창작 이미지 안내는 원판에 늘 넣는다.

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { loadHousingPrintFonts } from './housing-fonts'
import {
  KIT, MIN_PX, PH, PW, SAFE, BODY_PX, block, bodoni, cover, dateParts, fit, grain, longDate, paper, pen, reportPhoto, rule, sans, sevenSeg,
  tracking, wanted, warm,
} from './housing-print-kit'

export const FAMILY_W = PW
export const FAMILY_H = PH
export const FAMILY_NOW_YEAR = 2026
export const FAMILY_LATER_YEAR = FAMILY_NOW_YEAR + 10

export interface FamilyPrintInput {
  /** 10년 뒤 가족사진(가로 3:2) */
  future: HTMLImageElement
  /** 오늘 찍은 사진 */
  now: HTMLImageElement | HTMLCanvasElement
  /** 창작 이미지 안내(catalog creative) */
  notice: string
  /** 오늘 사진의 머리 상자(0~1, 사람 읽기) — 3:2 로 자를 때 얼굴을 가운데로. 없으면 가운데 */
  heads?: { box: { x0: number; y0: number; x1: number; y1: number } }[]
  date?: Date
}

type Ctx = CanvasRenderingContext2D

/** 표지 빨강 — 테라코타 #B0582E 와 견줘 골랐다(2026-12-08, 작은 로고 면에서 테라코타는 갈색으로 읽혀 표지 느낌이 약했다) */
const COVER_RED = '#c0322a'
const FILM_EDGE = '#e9a43c'
const GREASE = '#ff4b3a'
const YEARS = `${FAMILY_NOW_YEAR} → ${FAMILY_LATER_YEAR}`

let ready: Promise<void> | null = null
export function loadFamilyPrintAssets(): Promise<void> {
  ready ??= loadHousingPrintFonts('housing-family').catch(() => undefined)
  return ready
}

export function renderFamilyPrint(_program: ProgramDef, design: 0 | 1, input: FamilyPrintInput): string {
  const canvas = document.createElement('canvas')
  canvas.width = FAMILY_W; canvas.height = FAMILY_H
  const ctx = canvas.getContext('2d')!
  if (design === 0) contact(ctx, input)
  else magazine(ctx, input)
  return canvas.toDataURL('image/jpeg', 0.93)
}

/** 오늘 사진에서 얼굴들 가운데(0~1) */
function faceCenter(input: FamilyPrintInput): { cx: number; cy: number } {
  const h = input.heads?.filter((v) => v.box.x1 > v.box.x0) ?? []
  if (!h.length) return { cx: 0.5, cy: 0.42 }
  const x0 = Math.min(...h.map((v) => v.box.x0)), x1 = Math.max(...h.map((v) => v.box.x1))
  const y0 = Math.min(...h.map((v) => v.box.y0)), y1 = Math.max(...h.map((v) => v.box.y1))
  return { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2 + 0.06 }
}

/** ① 밀착 인화 */
function contact(ctx: Ctx, input: FamilyPrintInput) {
  const date = input.date ?? new Date()
  const { m, d } = dateParts(date)
  const md = `${String(m).padStart(2, '0')} ${String(d).padStart(2, '0')}`
  paper(ctx, KIT.white, 0, 0, PW, PH, '#9a9182')

  // 필름 띠
  const sx = 20, sw = PW - 40, sy = 30, fx = 100, fw = 1000, fh = Math.round(fw / 1.5), gap = 100
  const f1 = 74, f2 = f1 + fh + gap, se = f2 + fh + 40
  ctx.fillStyle = KIT.film; ctx.fillRect(sx, sy, sw, se - sy)
  // 구멍(양쪽)
  ctx.fillStyle = KIT.white
  for (let y = sy + 16; y < se - 30; y += 48) {
    roundRect(ctx, 28, y, 28, 22, 5); roundRect(ctx, PW - 56, y, 28, 22, 5)
  }
  // 칸 — 위 오늘(2026), 아래 10년 뒤(2036)
  const c = faceCenter(input)
  cover(ctx, input.now, fx, f1, fw, fh, c.cy, c.cx)
  cover(ctx, input.future, fx, f2, fw, fh, 0.45)
  reportPhoto('2026 오늘', fx, f1, fw, fh); reportPhoto('2036 10년 뒤', fx, f2, fw, fh)
  for (const y of [f1, f2]) { warm(ctx, fx, y, fw, fh, 0.08); grain(ctx, fx, y, fw, fh, 0.07) }
  sevenSeg(ctx, `'${String(FAMILY_NOW_YEAR).slice(2)} ${md}`, fx + fw - 36, f1 + fh - 30, 54)
  sevenSeg(ctx, `'${String(FAMILY_LATER_YEAR).slice(2)} ${md}`, fx + fw - 36, f2 + fh - 30, 54)

  // 가장자리 글 — 왼쪽 SAFETY FILM, 오른쪽 프레임 번호(12 → 22 : 10년)
  ctx.fillStyle = FILM_EDGE; ctx.font = sans(MIN_PX, 700); ctx.textBaseline = 'middle'
  edge(ctx, 'SAFETY FILM', 79, f1 + fh * 0.5)
  edge(ctx, 'SAFETY FILM', 79, f2 + fh * 0.5)
  edge(ctx, '12    ▸12A', PW - 79, f1 + fh * 0.5)
  edge(ctx, '22    ▸22A', PW - 79, f2 + fh * 0.5)
  ctx.textBaseline = 'alphabetic'

  // 붉은 색연필 — 2036 칸 둘레 네모 + 칸 사이 「10년 뒤 우리!」
  grease(ctx, fx - 14, f2 - 14, fw + 28, fh + 28)
  ctx.save()
  ctx.translate(PW - 150, f2 - 36); ctx.rotate(-0.04)
  ctx.font = pen(72); ctx.fillStyle = GREASE; ctx.textAlign = 'right'
  ctx.fillText('10년 뒤 우리!', 0, 0)
  ctx.restore()

  // 아래 종이 — 손글씨 한 줄 · 연도 · 창작 안내
  const by = se + 84
  ctx.textAlign = 'left'; ctx.font = pen(66); ctx.fillStyle = KIT.ink
  ctx.fillText('10년 뒤에도, 우리 집에서', SAFE + 12, by)
  ctx.textAlign = 'right'; ctx.font = bodoni(42, 700); ctx.fillStyle = KIT.terracotta
  ctx.fillText(YEARS, PW - SAFE - 12, by - 4)
  ctx.textAlign = 'left'
  block(ctx, input.notice, PW / 2, by + 56, PW - (SAFE + 12) * 2, (px) => sans(px, 500), MIN_PX, KIT.ink, 'center', MIN_PX, 1.3)
}

/** 필름 가장자리 글(세로, 아래에서 위로) */
function edge(ctx: Ctx, value: string, x: number, cy: number) {
  ctx.save(); ctx.translate(x, cy); ctx.rotate(-Math.PI / 2)
  ctx.textAlign = 'center'; tracking(ctx, 4); ctx.fillText(value, 0, 0); tracking(ctx, 0)
  ctx.restore()
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill()
}

/** 색연필 네모 — 손으로 두 번 그은 듯 흔들리는 굵은 줄 */
function grease(ctx: Ctx, x: number, y: number, w: number, h: number) {
  let seed = 1236
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 - 0.5 }
  ctx.save()
  ctx.strokeStyle = GREASE; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  for (let pass = 0; pass < 2; pass++) {
    ctx.globalAlpha = pass ? 0.55 : 0.9; ctx.lineWidth = pass ? 5 : 9
    const pts: [number, number][] = [[x, y], [x + w, y], [x + w, y + h], [x, y + h], [x + 30, y - 6]]
    ctx.beginPath()
    pts.forEach(([px, py], i) => {
      const jx = px + rnd() * 14, jy = py + rnd() * 14
      if (!i) { ctx.moveTo(jx, jy); return }
      const [qx, qy] = pts[i - 1]
      ctx.quadraticCurveTo((qx + px) / 2 + rnd() * 18, (qy + py) / 2 + rnd() * 18, jx, jy)
    })
    ctx.stroke()
  }
  ctx.restore()
}

/** ② 2036 표지 */
function magazine(ctx: Ctx, input: FamilyPrintInput) {
  const date = input.date ?? new Date()
  const later = new Date(date); later.setFullYear(date.getFullYear() + 10)
  paper(ctx, '#f7f3ec', 0, 0, PW, PH, '#9a8a70')
  const ph = 940
  cover(ctx, input.future, 0, 0, PW, ph, 0.42)
  reportPhoto('2036 표지 사진', 0, 0, PW, ph)

  // 빨간 네모 로고
  ctx.font = wanted(104, 900); tracking(ctx, 2)
  const lw = ctx.measureText('FAMILY').width
  const bx = SAFE, by = SAFE, bw = Math.round(lw + 48), bh = 128
  ctx.fillStyle = COVER_RED; ctx.fillRect(bx, by, bw, bh)
  ctx.fillStyle = '#ffffff'; ctx.textBaseline = 'alphabetic'
  ctx.fillText('FAMILY', bx + 24, by + 104)
  tracking(ctx, 0)

  // 아래 종이 — 발행일 · 큰 제목(왼쪽) · 작은 2026 사진(오른쪽) · 특집 줄
  const x = SAFE + 6
  const dy = ph + 76
  ctx.font = bodoni(34, 700); ctx.fillStyle = COVER_RED; tracking(ctx, 5)
  ctx.fillText(longDate(later), x, dy)
  tracking(ctx, 0)
  const iw = 340, ih = 227, ix = PW - SAFE - iw, iy = dy + 54
  const hx = x - 6, hw = ix - 50 - hx
  ctx.font = wanted(164, 900); tracking(ctx, -4)
  const hpx = fit(ctx, ['10년 뒤', '우리 가족'], (px) => wanted(px, 900), 164, hw, 120)
  ctx.fillStyle = KIT.ink
  ctx.fillText('10년 뒤', hx, dy + 40 + hpx)
  ctx.fillText('우리 가족', hx, dy + 40 + hpx + hpx * 1.08)
  tracking(ctx, 0)
  ctx.save()
  ctx.shadowColor = 'rgba(40, 30, 20, 0.25)'; ctx.shadowBlur = 16; ctx.shadowOffsetY = 6
  ctx.fillStyle = '#fff'; ctx.fillRect(ix - 10, iy - 10, iw + 20, ih + 20)
  ctx.restore()
  const c = faceCenter(input)
  cover(ctx, input.now, ix, iy, iw, ih, c.cy, c.cx)
  reportPhoto('2026 작은 사진', ix, iy, iw, ih)
  ctx.font = sans(MIN_PX + 2, 700); ctx.fillStyle = KIT.ink; ctx.textAlign = 'right'
  ctx.fillText('10년 전 오늘', PW - SAFE, iy + ih + 52)
  ctx.textAlign = 'left'
  const ly = Math.round(dy + 40 + hpx * 2.08 + 104)
  ctx.font = sans(BODY_PX + 2, 800); ctx.fillStyle = COVER_RED
  ctx.fillText('특집', x, ly)
  const fw = ctx.measureText('특집').width
  rule(ctx, x + fw + 16, x + fw + 19, ly - 14, COVER_RED, 30)
  ctx.font = sans(BODY_PX + 2, 600); ctx.fillStyle = KIT.ink
  ctx.fillText(`${FAMILY_LATER_YEAR}년, 우리 집 거실에서`, x + fw + 36, ly)

  // 창작 안내 — 맨 아래
  const ny = PH - SAFE - 52
  rule(ctx, SAFE, PW - SAFE, ny - 50, KIT.ink, 2)
  block(ctx, input.notice, x, ny, PW - x - SAFE, (px) => sans(px, 500), MIN_PX, KIT.ink, 'left', MIN_PX, 1.3)
}
