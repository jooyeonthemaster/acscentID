'use client'

// 주거복지대전 「미래가족 상상」 4×6(1200×1800) 인화 원판 두 가지 — 오늘 찍은 사진(2026) + 10년 뒤 우리 집 가족사진(AI, 2036).
// 2026-12-08 2차 다시 디자인(목업 ~/Downloads/포토부스_리디자인_목업/2_FAMILY_개선안 C · D안): 1차(밀착 인화 · 2036 표지 — 필름 구멍 · 색연필 네모 ·
//   7세그먼트 날짜 · 손글씨 · 빨간 로고 · 특집 줄)가 장식이 많고 두 사진이 크기로 다퉜다 → 2026 과 2036 을 「같은 크기로 위아래」에 놓고 비교가 곧 재미.
//   ① 2036 미래에서 온 엽서(2026-12-09, 사용자 「흑백 사진관 말고 아예 다른 콘셉트로」 — 흑백 가족사진관 대신):
//      항공 우편 테두리(빨강 · 남색 빗금) 크림 엽서. 위 = 10년 뒤 가족사진(1056×860, 「GREETINGS FROM 2036」), 아래 = 엽서 뒷면 —
//      왼쪽 펜 손글씨 편지(10년 뒤의 우리에게 … 10년 뒤에도, 우리 집에서), 가운데 세로줄, 오른쪽 우표 = 오늘 찍은 사진(톱니 테두리 · 액면 2026)
//      + 「우리 집 우체국 2036.MM.DD」 소인(우표 왼쪽 끝에 걸침), 받는 사람 「2036년의 우리 가족」, 맨 아래 창작 안내.
//      웹캠 사진은 작은 우표가 되고 AI 사진이 크게 — 질감 차이가 덜 보인다.
//   ② 컬러 스튜디오(C안) — 코발트(#1C3FA8) 한 색 바탕, 두 사진 모두 932×672(위 2026 · 아래 2036), 오른쪽 세로 연도(2026 흰색 · 2036 주황),
//      맨 아래 「10년 뒤에도, 우리 집에서」(Wanted Sans 60 흰색) · 창작 안내(#DCE3F7) · 「Family」(Bodoni 이탤릭).
//   두 사진은 얼굴 상자 기준으로 잘라 두 칸의 얼굴 크기 · 눈높이를 맞춘다(faces — FamilyFlow 가 기기 안 얼굴 특징점으로 읽는다). 사진 칸마다 인화 톤.
// 글자는 30px 아래로 줄지 않는다. 넣지 않는 것: 행사 이름 · 기관 로고. 창작 이미지 안내는 원판에 늘 넣는다.

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { loadHousingPrintFonts } from './housing-fonts'
import { MIN_PX, PH, PW, TONES, block, bodoni, paper, pen, printTone, reportPhoto, rule, tracking, wanted, wrap } from './housing-print-kit'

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
  if (design === 0) postcard(ctx, input)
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

/** ① 2036 미래에서 온 엽서 */
const AIR_RED = '#C8412F', AIR_BLUE = '#26407E', INK = '#2A2622', POST_INK = '#2B3F77', CREAM = '#F5EFE3'

/** 항공 우편 테두리 — 바깥 band px 띠에 빨강 · 크림 · 남색 · 크림 빗금(45도) */
function airmailBorder(ctx: Ctx, band: number) {
  ctx.save()
  ctx.beginPath(); ctx.rect(0, 0, PW, PH); ctx.rect(band, band, PW - band * 2, PH - band * 2); ctx.clip('evenodd')
  ctx.translate(PW / 2, PH / 2); ctx.rotate(-Math.PI / 4)
  const seg = 38, colors = [AIR_RED, CREAM, AIR_BLUE, CREAM]
  for (let k = -60; k < 60; k++) { ctx.fillStyle = colors[((k % 4) + 4) % 4]; ctx.fillRect(k * seg, -1400, seg, 2800) }
  ctx.restore()
}

/** 우표 — 톱니(반원을 파낸) 흰 종이 + 안쪽 사진 칸(위 strip px 는 액면 자리). 돌려주는 값: 사진 칸 */
function stamp(ctx: Ctx, x: number, y: number, w: number, h: number, strip: number): Rect {
  const r = 9, gap = 24
  ctx.save()
  ctx.shadowColor = 'rgba(60,40,20,0.22)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4
  ctx.fillStyle = '#FFFDF8'; ctx.fillRect(x, y, w, h)
  ctx.restore()
  // 톱니 — 가장자리를 따라 반원을 지운다(배경 크림으로 덮기)
  ctx.save(); ctx.fillStyle = CREAM
  const holes = (len: number) => { const n = Math.max(2, Math.round(len / gap)); return Array.from({ length: n + 1 }, (_, i) => (i * len) / n) }
  for (const dx of holes(w)) { ctx.beginPath(); ctx.arc(x + dx, y, r, 0, Math.PI * 2); ctx.arc(x + dx, y + h, r, 0, Math.PI * 2); ctx.fill() }
  for (const dy of holes(h)) { ctx.beginPath(); ctx.arc(x, y + dy, r, 0, Math.PI * 2); ctx.arc(x + w, y + dy, r, 0, Math.PI * 2); ctx.fill() }
  ctx.restore()
  const m = 18
  return { x: x + m, y: y + strip, w: w - m * 2, h: h - strip - m }
}

/** 소인 — 두 겹 원 + 위 · 아래 둥근 글 + 가운데 날짜, 왼쪽으로 물결 넉 줄 */
function postmark(ctx: Ctx, cx: number, cy: number, r: number, top: string, mid: string, bottom: string, waveLeft: number) {
  ctx.save()
  ctx.globalAlpha = 0.82; ctx.strokeStyle = POST_INK; ctx.fillStyle = POST_INK
  ctx.translate(cx, cy); ctx.rotate(-0.12)
  ctx.lineWidth = 4; ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.stroke()
  ctx.lineWidth = 2.5; ctx.beginPath(); ctx.arc(0, 0, r - 12, 0, Math.PI * 2); ctx.stroke()
  const arcText = (s: string, rad: number, upper: boolean) => {
    ctx.font = wanted(MIN_PX, 700)
    const chars = [...s]
    const ws = chars.map((ch) => ctx.measureText(ch).width + 3)
    const total = ws.reduce((a, b) => a + b, 0) / rad
    let acc = -total / 2
    chars.forEach((ch, i) => {
      const a = acc + ws[i] / rad / 2
      acc += ws[i] / rad
      ctx.save()
      if (upper) { ctx.rotate(a); ctx.translate(0, -rad) } else { ctx.rotate(-a); ctx.translate(0, rad); }
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(ch, 0, 0)
      ctx.restore()
    })
  }
  arcText(top, r - 30, true)
  arcText(bottom, r - 30, false)
  ctx.font = wanted(32, 800); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; tracking(ctx, 1)
  ctx.fillText(mid, 0, 2); tracking(ctx, 0)
  ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(-r + 20, -22); ctx.lineTo(r - 20, -22); ctx.moveTo(-r + 20, 24); ctx.lineTo(r - 20, 24); ctx.stroke()
  ctx.restore()
  // 물결 — 원 왼쪽으로
  ctx.save(); ctx.globalAlpha = 0.7; ctx.strokeStyle = POST_INK; ctx.lineWidth = 3.5
  for (let k = 0; k < 4; k++) {
    const yy = cy - 42 + k * 28
    ctx.beginPath()
    for (let xx = waveLeft; xx <= cx - r + 6; xx += 4) { const v = yy + Math.sin((xx - waveLeft) / 15) * 7; if (xx === waveLeft) ctx.moveTo(xx, v); else ctx.lineTo(xx, v) }
    ctx.stroke()
  }
  ctx.restore()
}

function postcard(ctx: Ctx, input: FamilyPrintInput) {
  const date = input.date ?? new Date()
  paper(ctx, CREAM)
  airmailBorder(ctx, 26)
  const X = 72, W = 1056
  // 위 — 10년 뒤 가족사진(엽서 앞면 그림)
  const PY = 72, PHH = 860
  const [, rf] = alignedCrops(input.now, input.future, nowFaces(input), W / PHH, PHH)
  ctx.save(); ctx.fillStyle = '#FFFDF8'; ctx.shadowColor = 'rgba(60,40,20,0.18)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4
  ctx.fillRect(X - 10, PY - 10, W + 20, PHH + 20); ctx.restore()
  ctx.drawImage(input.future, rf.x, rf.y, rf.w, rf.h, X, PY, W, PHH)
  printTone(ctx, X, PY, W, PHH, TONES.postcard)
  reportPhoto(String(FAMILY_LATER_YEAR), X, PY, W, PHH)
  // 사진 왼쪽 아래 — GREETINGS FROM / 2036 (흰 글 · 아래쪽 옅은 그늘)
  ctx.save(); ctx.beginPath(); ctx.rect(X, PY, W, PHH); ctx.clip()
  const g = ctx.createLinearGradient(0, PY + PHH - 300, 0, PY + PHH)
  g.addColorStop(0, 'rgba(20,14,8,0)'); g.addColorStop(1, 'rgba(20,14,8,0.5)')
  ctx.fillStyle = g; ctx.fillRect(X, PY + PHH - 300, W, 300); ctx.restore()
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fillStyle = '#FFFDF8'
  ctx.font = wanted(30, 700); tracking(ctx, 7)
  ctx.fillText('GREETINGS FROM', X + 40, PY + PHH - 150)
  tracking(ctx, 0)
  ctx.font = bodoni(128, 700).replace(/^700/, 'italic 700')
  ctx.fillText(String(FAMILY_LATER_YEAR), X + 34, PY + PHH - 40)

  // 아래 — 엽서 뒷면
  const top = PY + PHH + 40 // 972
  ctx.fillStyle = INK; ctx.font = bodoni(34, 600); tracking(ctx, 10)
  ctx.fillText('POST CARD', X, top + 58)
  tracking(ctx, 0)
  const MID = 640
  // 가운데 세로줄 — 소인 · 물결 아래부터
  ctx.save(); ctx.strokeStyle = 'rgba(42,38,34,0.55)'; ctx.lineWidth = 2
  ctx.beginPath(); ctx.moveTo(MID, top + 230); ctx.lineTo(MID, top + 620); ctx.stroke(); ctx.restore()

  // 왼쪽 — 펜 편지
  const lines = ['10년 뒤의 우리에게,', '지금처럼 서로 웃으며', LINE, '또 만나요!']
  ctx.fillStyle = INK
  let px = 58
  ctx.font = pen(px)
  while (px > 40 && Math.max(...lines.map((l) => ctx.measureText(l).width)) > MID - X - 40) { px -= 2; ctx.font = pen(px) }
  lines.forEach((l, i) => ctx.fillText(l, X + 4, top + 180 + i * 82))
  ctx.font = pen(px - 4); ctx.textAlign = 'right'
  ctx.fillText('— 2026년의 우리가', MID - 40, top + 180 + lines.length * 82 + 30)
  ctx.textAlign = 'left'

  // 오른쪽 — 우표(오늘 사진, 가로 — 여럿이어도 얼굴이 보이게) + 소인(우표 왼쪽 위 모서리에 걸침) + 받는 사람
  const SW = 400, SH = 330, SX = X + W - SW, SY = top + 74
  const inner = stamp(ctx, SX, SY, SW, SH, 56)
  const [rn] = alignedCrops(input.now, input.future, nowFaces(input), inner.w / inner.h, inner.h)
  ctx.drawImage(input.now, rn.x, rn.y, rn.w, rn.h, inner.x, inner.y, inner.w, inner.h)
  printTone(ctx, inner.x, inner.y, inner.w, inner.h, TONES.postcard)
  reportPhoto(String(FAMILY_NOW_YEAR), inner.x, inner.y, inner.w, inner.h)
  ctx.fillStyle = AIR_RED; ctx.font = bodoni(40, 700); ctx.textAlign = 'right'
  ctx.fillText(String(FAMILY_NOW_YEAR), SX + SW - 22, SY + 44)
  ctx.fillStyle = INK; ctx.font = wanted(30, 600); ctx.textAlign = 'center'
  ctx.fillText('지금, 우리', SX + SW / 2, SY + SH + 52)
  ctx.textAlign = 'left'
  const later = new Date(date); later.setFullYear(FAMILY_LATER_YEAR)
  const md = `${FAMILY_LATER_YEAR}.${String(later.getMonth() + 1).padStart(2, '0')}.${String(later.getDate()).padStart(2, '0')}`
  postmark(ctx, SX - 10, SY + 20, 118, '우리 집 우체국', md, '10년 뒤 도착', MID - 180)

  // 받는 사람 — 줄 두 개
  const AX = MID + 40, AW = X + W - AX
  const rows: [string, string][] = [['받는 사람', '2036년의 우리 가족'], ['주소', '10년 뒤, 우리 집']]
  rows.forEach(([k, v], i) => {
    const base = top + 532 + i * 86
    ctx.font = wanted(30, 500); ctx.fillStyle = '#6B6157'; ctx.fillText(k, AX, base)
    const kw = ctx.measureText(k).width
    ctx.font = pen(46); ctx.fillStyle = INK; ctx.fillText(v, AX + kw + 20, base + 2)
    rule(ctx, AX, AX + AW, base + 18, 'rgba(42,38,34,0.45)', 2)
  })

  // 맨 아래 — 창작 안내(가운데, 두 줄까지)
  ctx.font = wanted(30, 500)
  const nl = wrap(ctx, input.notice, W, (p) => wanted(p, 500), MIN_PX, MIN_PX).lines
  ctx.fillStyle = '#6B6157'; ctx.textAlign = 'center'
  nl.forEach((l, i) => ctx.fillText(l, PW / 2, PH - 72 - (nl.length - 1 - i) * 42))
  ctx.textAlign = 'left'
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
