'use client'

// 주거복지대전 「미래가족 상상」 4×6(1200×1800) 인화 원판 두 가지 — 10년 뒤 우리 집 가족사진(AI) + 오늘 찍은 사진(작게).
//   2026-12-07 A안 「에디토리얼」로 통일(화면 housing-theme.css · 공통 도구 housing-print-kit.ts): 종이 #F6F1E7 · 흰 매트 액자 · 먹 글씨,
//   프로그램 색 테라코타 #B0582E 는 띠 하나와 「!」 · 연도에만. 예전 앨범 종이 얼룩 · 크라프트 모서리 · 손글씨 · 보도니 · 집 모양 액자는 뺐다.
//   ① 앨범 — 머리줄(03 — 미래가족 상상 · 날짜) · 가운데 FAMILY! · 큰 2036 매트 사진 · 아래 작은 2026 사진 + 「10년 뒤에도 우리 집에서 함께해요」 · 2026 → 2036 · 테라코타 띠(창작 안내)
//   ② 표지 — 위 테라코타 띠에 종이색 워드마크 · 큰 2036 매트 사진 · 왼쪽 「10년 뒤 우리 가족」 · 2026 → 2036, 오른쪽 작은 2026 사진 · 아래 창작 안내
// 글은 칸 폭에 맞춰 줄어든다(넘치지 않는다). 넣지 않는 것: 행사 이름 · 기관 로고(원본을 받아 따로). 창작 이미지 안내는 원판에 늘 넣는다.

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { loadHousingPrintFonts } from './housing-fonts'
import { KIT, band, block, fit, latin, latinI, masthead, matted, paper, rule, sans, serif, stamp, wordmark } from './housing-print-kit'

export const FAMILY_W = 1200
export const FAMILY_H = 1800
export const FAMILY_NOW_YEAR = 2026
export const FAMILY_LATER_YEAR = FAMILY_NOW_YEAR + 10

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

const ACCENT = '#b0582e'
const PAPER_HI = '#fbf8f1'
const YEARS = `${FAMILY_NOW_YEAR} → ${FAMILY_LATER_YEAR}`

let ready: Promise<void> | null = null
export function loadFamilyPrintAssets(): Promise<void> {
  ready ??= loadHousingPrintFonts('housing-family').catch(() => undefined)
  return ready
}

export function renderFamilyPrint(program: ProgramDef, design: 0 | 1, input: FamilyPrintInput): string {
  const canvas = document.createElement('canvas')
  canvas.width = FAMILY_W; canvas.height = FAMILY_H
  const ctx = canvas.getContext('2d')!
  const date = stamp(input.date ?? new Date())
  if (design === 0) album(ctx, program, input, date)
  else cover(ctx, program, input, date)
  return canvas.toDataURL('image/jpeg', 0.93)
}

/** 사진 아래 한 줄 — 연도(Cormorant · 테라코타) + 이름(마루부리) */
function caption(ctx: Ctx, year: number, name: string, cx: number, y: number, px: number, align: 'center' | 'left' = 'center') {
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'
  ctx.font = latin(px * 1.18, 600); const yw = ctx.measureText(String(year)).width
  ctx.font = serif(px, 600); const nw = ctx.measureText(name).width
  const gap = px * 0.5
  const x = align === 'center' ? cx - (yw + gap + nw) / 2 : cx
  ctx.font = latin(px * 1.18, 600); ctx.fillStyle = ACCENT; ctx.fillText(String(year), x, y)
  ctx.font = serif(px, 600); ctx.fillStyle = KIT.muted; ctx.fillText(name, x + yw + gap, y)
}

/** ① 앨범 */
function album(ctx: Ctx, program: ProgramDef, input: FamilyPrintInput, date: string) {
  paper(ctx, FAMILY_W, FAMILY_H)
  masthead(ctx, FAMILY_W, '03 — 미래가족 상상', date, ACCENT)
  wordmark(ctx, program.wordmark, FAMILY_W / 2, 262, 150, 900, KIT.ink, ACCENT)
  // 큰 2036 사진(안쪽 3:2)
  const mx = 100, my = 316, mw = FAMILY_W - mx * 2, pad = 24
  const mh = Math.round((mw - pad * 2) / 1.5) + pad * 2
  matted(ctx, input.future, mx, my, mw, mh, pad, 0.4)
  caption(ctx, FAMILY_LATER_YEAR, '10년 뒤 우리 가족', FAMILY_W / 2, my + mh + 64, 32)
  // 아래 — 가는 줄 · 왼쪽 작은 2026 사진 · 오른쪽 한 줄과 연도
  const lineY = my + mh + 120
  rule(ctx, mx, FAMILY_W - mx, lineY)
  const sx = mx, sy = lineY + 64, sw = 440, spad = 16
  const sh = Math.round((sw - spad * 2) * 0.75) + spad * 2
  matted(ctx, input.now, sx, sy, sw, sh, spad, 0.4)
  caption(ctx, FAMILY_NOW_YEAR, '오늘의 우리', sx + sw / 2, sy + sh + 46, 26)
  const tx = sx + sw + 56, tw = FAMILY_W - mx - tx
  const head = ['10년 뒤에도', '우리 집에서 함께해요']
  const hs = fit(ctx, head, (px) => serif(px, 700), 58, tw, 40)
  ctx.fillStyle = KIT.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  head.forEach((l, i) => ctx.fillText(l, tx, sy + 66 + i * hs * 1.32))
  ctx.fillStyle = ACCENT; ctx.fillRect(tx, sy + 66 + hs * 1.32 + 44, 64, 5)
  fit(ctx, [YEARS], (px) => latin(px, 600), 64, tw, 40)
  ctx.fillStyle = ACCENT; ctx.fillText(YEARS, tx, sy + 66 + hs * 1.32 + 124)
  // 테라코타 띠 — 창작 이미지 안내
  const bandY = 1696
  band(ctx, FAMILY_W, bandY, FAMILY_H - bandY, ACCENT, input.notice)
}

/** ② 표지 */
function cover(ctx: Ctx, program: ProgramDef, input: FamilyPrintInput, date: string) {
  paper(ctx, FAMILY_W, FAMILY_H)
  // 위 테라코타 띠 — 종이색 워드마크(왼쪽) · 체험 이름과 날짜(오른쪽)
  const top = 214
  ctx.fillStyle = ACCENT; ctx.fillRect(0, 0, FAMILY_W, top)
  wordmark(ctx, program.wordmark, 80, 160, 132, 640, PAPER_HI, PAPER_HI, 'left')
  ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'
  ctx.font = sans(25, 700); ctx.fillStyle = 'rgba(251, 248, 241, 0.82)'
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = '3px'
  ctx.fillText('03 — 미래가족 상상', FAMILY_W - 80, 112)
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = '0px'
  ctx.font = latinI(40); ctx.fillStyle = PAPER_HI
  ctx.fillText(date, FAMILY_W - 80, 162)
  ctx.textAlign = 'left'
  // 큰 2036 사진(안쪽 3:2)
  const mx = 80, my = top + 50, mw = FAMILY_W - mx * 2, pad = 22
  const mh = Math.round((mw - pad * 2) / 1.5) + pad * 2
  matted(ctx, input.future, mx, my, mw, mh, pad, 0.4)
  caption(ctx, FAMILY_LATER_YEAR, '10년 뒤 우리 집에서', mx, my + mh + 58, 28, 'left')
  // 아래 — 왼쪽 큰 제목 · 연도 · 한 줄, 오른쪽 작은 2026 사진
  const y0 = my + mh + 150
  const sw = 440, spad = 16, sh = Math.round((sw - spad * 2) * 0.75) + spad * 2
  const sx = FAMILY_W - mx - sw, sy = y0 + 30
  matted(ctx, input.now, sx, sy, sw, sh, spad, 0.4)
  caption(ctx, FAMILY_NOW_YEAR, '오늘의 우리', sx + sw / 2, sy + sh + 44, 24)
  const tw = sx - 56 - mx
  ctx.fillStyle = ACCENT; ctx.fillRect(mx, y0 + 14, 64, 5)
  const head = ['10년 뒤', '우리 가족']
  const hs = fit(ctx, head, (px) => serif(px, 700), 100, tw, 60)
  ctx.fillStyle = KIT.ink; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  head.forEach((l, i) => ctx.fillText(l, mx, y0 + 30 + hs + i * hs * 1.2))
  const yearsY = y0 + 30 + hs + hs * 1.2 + 86
  fit(ctx, [YEARS], (px) => latin(px, 600), 60, tw, 40)
  ctx.fillStyle = ACCENT; ctx.fillText(YEARS, mx, yearsY)
  block(ctx, '10년 뒤에도 우리 집에서 함께해요', mx, yearsY + 62, tw, (px) => serif(px, 600), 32, KIT.muted, 'left', 26, 1.4)
  // 창작 이미지 안내 — 맨 아래 가는 줄 위
  const ny = FAMILY_H - 66
  rule(ctx, mx, FAMILY_W - mx, ny - 50)
  block(ctx, input.notice, FAMILY_W / 2, ny, FAMILY_W - mx * 2, (px) => sans(px, 500), 26, KIT.muted, 'center', 20, 1.3)
}
