'use client'

// 주거복지대전 「미래가족 상상」 4×6(1200×1800) 인화 원판 두 가지 — 오늘 찍은 사진(2026) + 10년 뒤 우리 집 가족사진(AI, 2036).
// 2026-12-08 2차 다시 디자인(목업 ~/Downloads/포토부스_리디자인_목업/2_FAMILY_개선안 C · D안): 1차(밀착 인화 · 2036 표지 — 필름 구멍 · 색연필 네모 ·
//   7세그먼트 날짜 · 손글씨 · 빨간 로고 · 특집 줄)가 장식이 많고 두 사진이 크기로 다퉜다 → 2026 과 2036 을 「같은 크기로 위아래」에 놓고 비교가 곧 재미.
//   ① 흑백 가족사진관(D안) — 흰 종이(#FAFAF8), 두 사진 모두 1056×600 흑백(위 2026 · 아래 2036), 사진 아래 큰 Bodoni 연도 + 「지금, 우리」 · 「10년 뒤, 우리」,
//      맨 아래 2px 줄 · 「10년 뒤에도, 우리 집에서」(마루부리) · 창작 안내. 흑백이라 웹캠 사진과 AI 사진의 질감 차이가 크게 준다.
//   ② 컬러 스튜디오(C안) — 코발트(#1C3FA8) 한 색 바탕, 두 사진 모두 932×672(위 2026 · 아래 2036), 오른쪽 세로 연도(2026 흰색 · 2036 주황),
//      맨 아래 「10년 뒤에도, 우리 집에서」(Wanted Sans 60 흰색) · 창작 안내(#DCE3F7) · 「Family」(Bodoni 이탤릭).
//   두 사진은 얼굴 상자 기준으로 잘라 두 칸의 얼굴 크기 · 눈높이를 맞춘다(faces — FamilyFlow 가 기기 안 얼굴 특징점으로 읽는다). 사진 칸마다 인화 톤.
// 글자는 30px 아래로 줄지 않는다. 넣지 않는 것: 행사 이름 · 기관 로고. 창작 이미지 안내는 원판에 늘 넣는다.

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { loadHousingPrintFonts } from './housing-fonts'
import { MIN_PX, PH, PW, TONES, block, bodoni, maru, printTone, reportPhoto, rule, tracking, wanted, wrap } from './housing-print-kit'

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
  /** 얼굴 상자(0~1, 기기 안 얼굴 특징점) — 오늘 · 10년 뒤 두 사진을 같은 얼굴 크기 · 눈높이로 자른다(2026-12-08 2차). 없으면 heads · 가운데 */
  faces?: { now: FaceBox[]; future: FaceBox[] }
  date?: Date
}

type Ctx = CanvasRenderingContext2D
type Pic = HTMLImageElement | HTMLCanvasElement
export interface FaceBox { x0: number; y0: number; x1: number; y1: number }

const COBALT = '#1C3FA8'
const ORANGE = '#FF6A3D'
const LINE = '10년 뒤에도, 우리 집에서'

let ready: Promise<void> | null = null
export function loadFamilyPrintAssets(): Promise<void> {
  ready ??= loadHousingPrintFonts('housing-family').catch(() => undefined)
  return ready
}

export function renderFamilyPrint(_program: ProgramDef, design: 0 | 1, input: FamilyPrintInput): string {
  const canvas = document.createElement('canvas')
  canvas.width = FAMILY_W; canvas.height = FAMILY_H
  const ctx = canvas.getContext('2d')!
  if (design === 0) mono(ctx, input)
  else studio(ctx, input)
  return canvas.toDataURL('image/jpeg', 0.93)
}

const size = (pic: Pic) => (pic instanceof HTMLImageElement ? [pic.naturalWidth, pic.naturalHeight] : [pic.width, pic.height])
type Rect = { x: number; y: number; w: number; h: number }

/** 오늘 · 10년 뒤 두 사진을 frame 비율(aspect)로 자를 자리 — 가장 큰 얼굴 높이가 두 칸에서 같은 몫이 되게(얼굴이 작은 쪽을 당겨 키운다,
 *  1.6배 넘게는 키우지 않는다), 얼굴들 가운데를 가로 가운데 · 세로 45% 에(눈높이를 맞춘다). 얼굴을 못 읽은 사진은 가운데 위쪽 */
export function alignedCrops(now: Pic, future: Pic, faces: { now: FaceBox[]; future: FaceBox[] } | undefined, aspect: number, frameH: number): [Rect, Rect] {
  const info = ([pic, fs]: [Pic, FaceBox[]]) => {
    const [iw, ih] = size(pic)
    const h0 = Math.min(ih, iw / aspect)
    if (!fs.length) return { iw, ih, h0, face: 0, cx: iw / 2, cy: ih * 0.42, gw: 0 }
    const x0 = Math.min(...fs.map((f) => f.x0)) * iw, x1 = Math.max(...fs.map((f) => f.x1)) * iw
    const y0 = Math.min(...fs.map((f) => f.y0)) * ih, y1 = Math.max(...fs.map((f) => f.y1)) * ih
    return { iw, ih, h0, face: Math.max(...fs.map((f) => (f.y1 - f.y0) * ih)), cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, gw: x1 - x0 }
  }
  const a = info([now, faces?.now ?? []]), b = info([future, faces?.future ?? []])
  const target = Math.max(a.face ? a.face / a.h0 : 0, b.face ? b.face / b.h0 : 0)
  const rect = (v: ReturnType<typeof info>): Rect => {
    let h = v.h0
    if (v.face && target) h = Math.min(v.h0, Math.max(v.face / target, frameH / 1.6, (v.gw * 1.25) / aspect))
    const w = h * aspect
    const x = Math.max(0, Math.min(v.iw - w, v.cx - w / 2))
    const y = Math.max(0, Math.min(v.ih - h, v.cy - h * 0.45))
    return { x, y, w, h }
  }
  return [rect(a), rect(b)]
}

/** 얼굴을 못 읽었을 때 — 오늘 사진의 머리 상자(사람 읽기)로 대신 */
function nowFaces(input: FamilyPrintInput): FamilyPrintInput['faces'] {
  if (input.faces) return input.faces
  const heads = input.heads?.filter((v) => v.box.x1 > v.box.x0).map((v) => v.box) ?? []
  return { now: heads, future: [] }
}

function photo(ctx: Ctx, pic: Pic, r: Rect, x: number, y: number, w: number, h: number, name: string, tone: typeof TONES[keyof typeof TONES]) {
  ctx.drawImage(pic, r.x, r.y, r.w, r.h, x, y, w, h)
  printTone(ctx, x, y, w, h, tone)
  reportPhoto(name, x, y, w, h)
}

/** ① 흑백 가족사진관 */
function mono(ctx: Ctx, input: FamilyPrintInput) {
  ctx.fillStyle = '#FAFAF8'; ctx.fillRect(0, 0, PW, PH)
  const X = 72, W = 1056, H = 600
  const [rn, rf] = alignedCrops(input.now, input.future, nowFaces(input), W / H, H)
  const rows: [number, Pic, Rect, string, string][] = [
    [72, input.now, rn, String(FAMILY_NOW_YEAR), '지금, 우리'],
    [840, input.future, rf, String(FAMILY_LATER_YEAR), '10년 뒤, 우리'],
  ]
  for (const [y, pic, r, year, label] of rows) {
    photo(ctx, pic, r, X, y, W, H, `${year}`, TONES.mono)
    ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'
    ctx.font = bodoni(92, 500); ctx.fillStyle = '#111'
    const base = y + H + 28 + ctx.measureText(year).actualBoundingBoxAscent
    ctx.fillText(year, X - 4, base)
    ctx.font = wanted(30, 500); tracking(ctx, 4.2); ctx.fillStyle = '#4a4a4a'; ctx.textAlign = 'right'
    ctx.fillText(label, X + W + 4.2, base - 8)
    tracking(ctx, 0); ctx.textAlign = 'left'
  }
  // 맨 아래 — 2px 줄 · 한 줄(마루부리) · 창작 안내(길면 한 줄 따로 · 두 줄까지)
  const bottom = PH - 72
  ctx.font = wanted(30, 500)
  const nl = wrap(ctx, input.notice, W, (px) => wanted(px, 500), MIN_PX, MIN_PX).lines
  ctx.font = maru(44, 600)
  const lw = ctx.measureText(LINE).width
  ctx.font = wanted(30, 500)
  const side = nl.length === 1 && lw + 40 + ctx.measureText(nl[0]).width <= W
  const noteTop = side ? bottom : bottom - (nl.length - 1) * 42
  const lineBase = side ? bottom : noteTop - 58
  rule(ctx, X, X + W, lineBase - 70, '#111', 2)
  ctx.font = maru(44, 600); ctx.fillStyle = '#111'
  ctx.fillText(LINE, X, lineBase)
  ctx.font = wanted(30, 500); ctx.fillStyle = '#4a4a4a'
  if (side) { ctx.textAlign = 'right'; ctx.fillText(nl[0], X + W, bottom); ctx.textAlign = 'left' }
  else nl.forEach((l, i) => ctx.fillText(l, X, noteTop + i * 42))
}

/** 세로 연도 — 위에서 아래로 읽게 90도 돌려서, 오른쪽 끝 right · 위 top 에 맞춘다 */
function verticalYear(ctx: Ctx, year: string, right: number, top: number, color: string) {
  ctx.save()
  ctx.font = wanted(60, 700); tracking(ctx, 3.6)
  const m = ctx.measureText(year)
  // 시계 방향 90도 — 글의 위쪽(ascent)이 오른쪽으로 간다. 기준선을 오른쪽 끝에서 ascent 만큼 안쪽에
  ctx.translate(right - m.actualBoundingBoxAscent, top); ctx.rotate(Math.PI / 2)
  ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'
  ctx.fillText(year, 0, 0)
  ctx.restore()
  tracking(ctx, 0)
}

/** ② 컬러 스튜디오 */
function studio(ctx: Ctx, input: FamilyPrintInput) {
  ctx.fillStyle = COBALT; ctx.fillRect(0, 0, PW, PH)
  const X = 80, W = 932, H = 672
  const [rn, rf] = alignedCrops(input.now, input.future, nowFaces(input), W / H, H)
  photo(ctx, input.now, rn, X, 80, W, H, String(FAMILY_NOW_YEAR), TONES.studio)
  photo(ctx, input.future, rf, X, 788, W, H, String(FAMILY_LATER_YEAR), TONES.studio)
  verticalYear(ctx, String(FAMILY_NOW_YEAR), PW - 60, 80, '#ffffff') // 목업은 오른쪽 52px — 글 안전 여백 60px 에 맞췄다
  verticalYear(ctx, String(FAMILY_LATER_YEAR), PW - 60, 788, ORANGE)
  // 맨 아래 — 큰 한 줄 · 창작 안내(왼쪽) · Family(오른쪽, 안내 마지막 줄과 같은 기준선)
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'
  ctx.font = wanted(60, 700); ctx.fillStyle = '#ffffff'
  ctx.fillText(LINE, X, 1592)
  ctx.font = bodoni(44, 500).replace(/^500/, 'italic 500')
  const fw = ctx.measureText('Family').width
  const n = block(ctx, input.notice, X, 1660, PW - X - 80 - fw - 40, (px) => wanted(px, 500), MIN_PX, '#DCE3F7', 'left', MIN_PX, 1.36)
  ctx.font = bodoni(44, 500).replace(/^500/, 'italic 500'); ctx.fillStyle = '#ffffff'; ctx.textAlign = 'right'
  ctx.fillText('Family', PW - 80, n.last)
  ctx.textAlign = 'left'
}
