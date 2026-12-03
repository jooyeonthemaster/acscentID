'use client'

// 주거복지대전 「미래가족 상상」 4×6(1200×1800) 인화 원판 두 가지 — 10년 뒤 우리 집 가족사진(AI) + 오늘 찍은 사진(작게).
//   2026-12-03 개편(목업 design-review/housing-mockups-20261203/type-v3/family-print.jpg) — 따뜻한 필름 사진 앨범:
//   미색 앨범 종이 · 크라프트 사진 모서리 · 테라코타 #B5562F · 밤색 #3B2A20 · 옅은 종이 결 · 2026 → 2036.
//   ① 앨범 — 테라코타 테두리 미색 종이: 맨 위 FAMILY!(보도니) · 큰 2036 사진(흰 테 · 모서리) · 손글씨 「2036 · 10년 뒤」
//            아래 작은 2026 사진 + 꾸밈 테 안 「10년 뒤 우리 가족」 · 2026 → 2036 · 손글씨 「10년 뒤에도 우리 집에서 함께해요」 · 창작 안내
//   ② 우리 집 액자 — 테라코타 벽: 지붕 · 굴뚝 있는 미색 집 액자 속 2036 사진, 아래 미색 앨범 카드(2026 사진 · 제목 · 한 줄 · 창작 안내)
// 글꼴(housing-fonts.ts): 워드마크 · 연도 hz-bodoni 700 / 한글 제목 hz-gowun 700 / 사진 손글씨 hz-pen / 날짜 · 안내 Pretendard 600.
// 글은 칸 폭에 맞춰 줄어든다(넘치지 않는다). 넣지 않는 것: 행사 이름 · 기관 로고(원본을 받아 따로). 창작 이미지 안내는 원판에 늘 넣는다.

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { HZ, loadHousingPrintFonts } from './housing-fonts'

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
type Pic = HTMLImageElement | HTMLCanvasElement

const TERRA = '#b5562f'
const INK = '#3b2a20'
const MUTE = '#7a6455'
const PAPER = '#f4e9d9'

const BODONI = `${HZ.bodoni}, 'Bodoni Moda', Didot, serif`
const GOWUN = `${HZ.gowun}, 'Gowun Batang', 'Noto Serif KR', serif`
const PEN = `${HZ.pen}, 'Nanum Pen Script', cursive`
const SANS = `${HZ.pretendard}, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`
const bodoni = (size: number) => `700 ${size}px ${BODONI}`
const gowun = (size: number, weight = 700) => `${weight} ${size}px ${GOWUN}`
const pen = (size: number) => `400 ${size}px ${PEN}`
const sans = (size: number, weight = 600) => `${weight} ${size}px ${SANS}`

let ready: Promise<void> | null = null
export function loadFamilyPrintAssets(): Promise<void> {
  ready ??= loadHousingPrintFonts('housing-family').catch(() => undefined)
  return ready
}

/** 글이 maxW 안에 들어가는 가장 큰 크기(min 아래로는 줄이지 않는다) */
function fit(ctx: Ctx, lines: string[], font: (size: number) => string, max: number, maxW: number, min = Math.round(max * 0.5)): number {
  let size = max
  for (; size > min; size -= 1) {
    ctx.font = font(size)
    if (lines.every((l) => ctx.measureText(l).width <= maxW)) break
  }
  ctx.font = font(size)
  return size
}

/** 한 줄로 줄여 보고, 그래도 넘치면 두 줄로 나눠 가운데 맞춤. 쓴 높이를 돌려준다 */
function noticeLines(ctx: Ctx, text: string, cx: number, y: number, maxW: number, max: number, color: string) {
  const one = fit(ctx, [text], (s) => sans(s), max, maxW, Math.round(max * 0.78))
  ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  if (ctx.measureText(text).width <= maxW) { ctx.fillText(text, cx, y); ctx.textAlign = 'left'; return }
  // 두 줄 — 가운데에 가까운 띄어쓰기에서 나눈다
  const words = text.split(' ')
  let best = 1, bestDiff = Infinity
  for (let i = 1; i < words.length; i++) {
    const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ')
    const d = Math.abs(ctx.measureText(a).width - ctx.measureText(b).width)
    if (d < bestDiff) { bestDiff = d; best = i }
  }
  const lines = [words.slice(0, best).join(' '), words.slice(best).join(' ')]
  const size = fit(ctx, lines, (s) => sans(s), one, maxW, 18)
  lines.forEach((l, i) => ctx.fillText(l, cx, y - size * 1.3 + i * size * 1.3))
  ctx.textAlign = 'left'
}

function cover(ctx: Ctx, pic: Pic, x: number, y: number, w: number, h: number) {
  const iw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const ih = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale, sh = h / scale
  ctx.drawImage(pic, (iw - sw) / 2, Math.max(0, (ih - sh) * 0.4), sw, sh, x, y, w, h)
}

/** 늘 같은 종이 결(씨앗 고정) — 잔 점 · 옅은 얼룩 */
function grain(ctx: Ctx, x: number, y: number, w: number, h: number, dark: string, light: string, density = 1) {
  let seed = 20261216
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296 }
  const n = Math.round((w * h) / 110 * density)
  ctx.save()
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = 0.05 + rnd() * 0.09
    ctx.fillStyle = rnd() < 0.62 ? dark : light
    const s = rnd() < 0.92 ? 1.6 : 3
    ctx.fillRect(x + rnd() * w, y + rnd() * h, s, s)
  }
  ctx.restore()
}

/** 바랜 얼룩(둥근 번짐) */
function stain(ctx: Ctx, cx: number, cy: number, r: number, alpha: number) {
  const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
  g.addColorStop(0, `rgba(176, 120, 64, ${alpha})`); g.addColorStop(1, 'rgba(176, 120, 64, 0)')
  ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
}

/** 앨범 종이 — 미색 바탕 · 가장자리 바램 · 결 · 접힌 자국 */
function paper(ctx: Ctx, x: number, y: number, w: number, h: number, base = PAPER, crease = true) {
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h)
  const v = ctx.createRadialGradient(x + w / 2, y + h * 0.45, Math.min(w, h) * 0.35, x + w / 2, y + h / 2, Math.max(w, h) * 0.75)
  v.addColorStop(0, 'rgba(255, 252, 245, 0.35)'); v.addColorStop(1, 'rgba(176, 128, 80, 0.16)')
  ctx.fillStyle = v; ctx.fillRect(x, y, w, h)
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  stain(ctx, x + w * 0.88, y + h * 0.08, w * 0.16, 0.08)
  stain(ctx, x + w * 0.1, y + h * 0.78, w * 0.18, 0.07)
  stain(ctx, x + w * 0.62, y + h * 0.95, w * 0.2, 0.06)
  // 접힌 자국 — 가로 한 줄(밝은 선 + 그늘)
  if (crease) {
    const fy = y + h * 0.62
    ctx.fillStyle = 'rgba(120, 85, 50, 0.07)'; ctx.fillRect(x, fy, w, 2)
    ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'; ctx.fillRect(x, fy + 2, w, 2)
  }
  ctx.restore()
  grain(ctx, x, y, w, h, '#6b4a2e', '#ffffff')
}

/** 흰 테 사진 — 테 · 그림자 · 사진. 테 안쪽 사진 칸을 돌려준다 */
function matted(ctx: Ctx, pic: Pic, x: number, y: number, w: number, h: number, pad: number) {
  ctx.save()
  ctx.shadowColor = 'rgba(59, 42, 32, 0.28)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8
  ctx.fillStyle = '#fffdf8'; ctx.fillRect(x, y, w, h)
  ctx.restore()
  cover(ctx, pic, x + pad, y + pad, w - pad * 2, h - pad * 2)
  // 사진 안쪽 가는 그늘(인화지 느낌)
  ctx.strokeStyle = 'rgba(59, 42, 32, 0.12)'; ctx.lineWidth = 2; ctx.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2)
}

/** 크라프트 사진 모서리 네 개 — 테 바깥 모서리에 겹친다 */
function corners(ctx: Ctx, x: number, y: number, w: number, h: number, s: number) {
  const tri = (ax: number, ay: number, dx: number, dy: number) => {
    // (ax, ay) 꼭짓점, 두 변이 dx · dy 방향
    ctx.save()
    ctx.shadowColor = 'rgba(59, 42, 32, 0.35)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2
    const g = ctx.createLinearGradient(ax, ay, ax + dx * s * 0.6, ay + dy * s * 0.6)
    g.addColorStop(0, '#b8915f'); g.addColorStop(1, '#d2b086')
    ctx.fillStyle = g
    ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(ax + dx * s, ay); ctx.lineTo(ax, ay + dy * s); ctx.closePath(); ctx.fill()
    ctx.restore()
    // 빗변 쪽 밝은 접힌 띠
    ctx.strokeStyle = '#ead5b0'; ctx.lineWidth = Math.max(3, s * 0.07)
    ctx.beginPath(); ctx.moveTo(ax + dx * s * 0.93, ay + dy * s * 0.04); ctx.lineTo(ax + dx * s * 0.04, ay + dy * s * 0.93); ctx.stroke()
  }
  const o = s * 0.18 // 테 바깥으로 조금 나간다
  tri(x - o, y - o, 1, 1)
  tri(x + w + o, y - o, -1, 1)
  tri(x - o, y + h + o, 1, -1)
  tri(x + w + o, y + h + o, -1, -1)
}

/** 손으로 그은 듯한 밑줄 */
function underline(ctx: Ctx, x: number, y: number, w: number, color: string, width = 4) {
  ctx.strokeStyle = color; ctx.lineWidth = width; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.moveTo(x, y + 4)
  ctx.bezierCurveTo(x + w * 0.3, y - 3, x + w * 0.65, y + 7, x + w, y - 2)
  ctx.stroke(); ctx.lineCap = 'butt'
}

/** 작은 덩굴 꾸밈(꾸밈 테 모서리) */
function flourish(ctx: Ctx, x: number, y: number, s: number, flip = 1) {
  ctx.save(); ctx.translate(x, y); ctx.scale(s / 40, (s / 40) * flip)
  ctx.strokeStyle = TERRA; ctx.lineWidth = 2.4; ctx.lineCap = 'round'
  ctx.beginPath(); ctx.arc(-10, -6, 8, Math.PI * 0.1, Math.PI * 1.7); ctx.stroke()
  ctx.beginPath(); ctx.arc(10, -6, 8, Math.PI * 1.3, Math.PI * 0.9, false); ctx.stroke()
  ctx.beginPath(); ctx.moveTo(0, 4); ctx.bezierCurveTo(-6, 10, 6, 16, 0, 22); ctx.stroke()
  ctx.restore()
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

/** 큰 제목 「10년 뒤 / 우리 가족」 + 2026 → 2036 + 손글씨 한 줄 — 두 디자인이 같이 쓴다. 쓴 아래 끝 y 를 돌려준다 */
function titleBlock(ctx: Ctx, x: number, y: number, w: number, o: { head: number; years: number; hand: number; gap: number }) {
  const head = ['10년 뒤', '우리 가족']
  const hs = fit(ctx, head, (s) => gowun(s), o.head, w)
  ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  head.forEach((l, i) => ctx.fillText(l, x, y + hs + i * hs * 1.18))
  const yearsY = y + hs + hs * 1.18 + o.gap + o.years * 0.9
  const years = `${FAMILY_NOW_YEAR} → ${FAMILY_LATER_YEAR}`
  const ys = fit(ctx, [years], bodoni, o.years, w * 0.8)
  ctx.fillStyle = TERRA; ctx.fillText(years, x, yearsY)
  const yw = ctx.measureText(years).width
  const by = yearsY + o.gap + o.hand * 1.05
  const hand = ['10년 뒤에도', '우리 집에서 함께해요']
  const ps = fit(ctx, hand, pen, o.hand, w)
  ctx.fillStyle = INK
  hand.forEach((l, i) => ctx.fillText(l, x, by + i * ps * 1.12))
  const lw = ctx.measureText(hand[1]).width
  const end = by + ps * 1.12 + ps * 0.3
  underline(ctx, x - 4, end, lw + 12, TERRA, 4)
  return { end: end + 10, yearsRight: x + yw, yearsY: yearsY - ys * 0.32 }
}

/** ① 앨범 — 테라코타 테두리 미색 종이 */
function album(ctx: Ctx, program: ProgramDef, input: FamilyPrintInput, stamp: string) {
  ctx.fillStyle = TERRA; ctx.fillRect(0, 0, FAMILY_W, FAMILY_H)
  grain(ctx, 0, 0, FAMILY_W, FAMILY_H, '#5a2412', '#e08a63', 0.25)
  const B = 24
  paper(ctx, B, B, FAMILY_W - B * 2, FAMILY_H - B * 2)
  // 날짜
  ctx.font = sans(30); ctx.fillStyle = MUTE; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'
  ctx.fillText(stamp, FAMILY_W - 74, 98)
  // 워드마크 + 손글씨 프로그램 이름
  ctx.textAlign = 'center'
  fit(ctx, [program.wordmark], bodoni, 150, 760)
  ctx.fillStyle = TERRA; ctx.fillText(program.wordmark, FAMILY_W / 2, 226)
  fit(ctx, [program.name], pen, 54, 600)
  ctx.fillStyle = INK; ctx.fillText(program.name, FAMILY_W / 2, 286)
  // 큰 2036 사진 — 흰 테 · 모서리 · 아래 손글씨
  const mx = 112, my = 330, mw = FAMILY_W - mx * 2, pad = 28
  const mh = Math.round((mw - pad * 2) / 1.5) + pad * 2
  matted(ctx, input.future, mx, my, mw, mh, pad)
  corners(ctx, mx, my, mw, mh, 92)
  ctx.textAlign = 'center'
  fit(ctx, [`${FAMILY_LATER_YEAR} · 10년 뒤`], pen, 60, 600)
  ctx.fillStyle = INK; ctx.fillText(`${FAMILY_LATER_YEAR} · 10년 뒤`, FAMILY_W / 2, my + mh + 82)
  // 아래 — 작은 2026 사진 + 꾸밈 테 안 제목
  const top = my + mh + 150
  const sx = 96, sw = 440, spad = 18, sh = Math.round((sw - spad * 2) * 0.75) + spad * 2
  matted(ctx, input.now, sx, top, sw, sh, spad)
  corners(ctx, sx, top, sw, sh, 58)
  fit(ctx, [`${FAMILY_NOW_YEAR} · 오늘`], pen, 46, sw)
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText(`${FAMILY_NOW_YEAR} · 오늘`, sx + sw / 2, top + sh + 58)
  // 꾸밈 테 — 위 선(왼쪽 점) · 오른쪽 세로 선 · 모서리 덩굴
  const tx = 610, right = FAMILY_W - 96
  ctx.strokeStyle = TERRA; ctx.lineWidth = 2.5
  ctx.beginPath(); ctx.moveTo(tx, top + 4); ctx.lineTo(right - 22, top + 4); ctx.stroke()
  ctx.fillStyle = TERRA; ctx.beginPath(); ctx.arc(tx, top + 4, 6, 0, Math.PI * 2); ctx.fill()
  flourish(ctx, right - 6, top + 12, 34)
  const t = titleBlock(ctx, tx, top + 30, right - tx - 40, { head: 92, years: 50, hand: 56, gap: 22 })
  const vEnd = t.yearsY
  ctx.strokeStyle = TERRA; ctx.lineWidth = 2.5
  ctx.beginPath(); ctx.moveTo(right - 6, top + 40); ctx.lineTo(right - 6, vEnd - 30); ctx.stroke()
  flourish(ctx, right - 6, vEnd - 4, 34, -1)
  ctx.beginPath(); ctx.moveTo(t.yearsRight + 24, vEnd); ctx.lineTo(right - 24, vEnd); ctx.stroke()
  // 창작 안내
  noticeLines(ctx, input.notice, FAMILY_W / 2, FAMILY_H - 88, FAMILY_W - 200, 32, MUTE)
}

/** ② 우리 집 액자 — 테라코타 벽 · 지붕 있는 미색 집 액자 · 아래 앨범 카드 */
function frame(ctx: Ctx, program: ProgramDef, input: FamilyPrintInput, stamp: string) {
  const cream = '#f7eddf'
  ctx.fillStyle = TERRA; ctx.fillRect(0, 0, FAMILY_W, FAMILY_H)
  grain(ctx, 0, 0, FAMILY_W, FAMILY_H, '#5a2412', '#e8956d', 0.6)
  // 워드마크 · 날짜
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  fit(ctx, [program.wordmark], bodoni, 88, 520)
  ctx.fillStyle = cream; ctx.fillText(program.wordmark, 70, 124)
  ctx.font = sans(30); ctx.fillStyle = 'rgba(247, 237, 223, 0.88)'; ctx.textAlign = 'right'
  ctx.fillText(stamp, FAMILY_W - 70, 118)
  // 집 — 지붕(삼각) · 굴뚝 · 몸통(미색 종이)
  const hx = 84, hw = FAMILY_W - hx * 2, apex = 168, eave = 340, bottom = 1046
  ctx.save()
  ctx.shadowColor = 'rgba(60, 20, 8, 0.35)'; ctx.shadowBlur = 30; ctx.shadowOffsetY = 10
  ctx.fillStyle = cream
  ctx.beginPath()
  ctx.moveTo(hx - 36, eave); ctx.lineTo(FAMILY_W / 2, apex); ctx.lineTo(hx + hw + 36, eave)
  ctx.lineTo(hx + hw, eave); ctx.lineTo(hx + hw, bottom); ctx.lineTo(hx, bottom); ctx.lineTo(hx, eave); ctx.closePath()
  ctx.fill()
  ctx.fillRect(hx + hw - 200, apex + 28, 58, 92)
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.moveTo(hx - 36, eave); ctx.lineTo(FAMILY_W / 2, apex); ctx.lineTo(hx + hw + 36, eave)
  ctx.lineTo(hx + hw, eave); ctx.lineTo(hx + hw, bottom); ctx.lineTo(hx, bottom); ctx.lineTo(hx, eave); ctx.closePath()
  ctx.rect(hx + hw - 200, apex + 28, 58, 92)
  ctx.clip()
  paper(ctx, hx - 40, apex, hw + 80, bottom - apex, cream, false)
  ctx.restore()
  // 지붕 선 · 둥근 창
  ctx.strokeStyle = 'rgba(181, 86, 47, 0.55)'; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(hx + 10, eave - 6); ctx.lineTo(FAMILY_W / 2, apex + 26); ctx.lineTo(hx + hw - 10, eave - 6); ctx.stroke()
  ctx.fillStyle = TERRA; ctx.beginPath(); ctx.arc(FAMILY_W / 2, apex + 98, 26, 0, Math.PI * 2); ctx.fill()
  ctx.strokeStyle = cream; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(FAMILY_W / 2 - 26, apex + 98); ctx.lineTo(FAMILY_W / 2 + 26, apex + 98); ctx.moveTo(FAMILY_W / 2, apex + 72); ctx.lineTo(FAMILY_W / 2, apex + 124); ctx.stroke()
  // 2036 사진 — 흰 테 · 모서리 · 손글씨
  const pad = 22, mx = hx + 44, mw = hw - 88, mh = Math.round((mw - pad * 2) / 1.5) + pad * 2, my = eave + 4
  matted(ctx, input.future, mx, my, mw, mh, pad)
  corners(ctx, mx, my, mw, mh, 80)
  ctx.textAlign = 'center'
  fit(ctx, [`${FAMILY_LATER_YEAR} · 10년 뒤`], pen, 54, 600)
  ctx.fillStyle = INK; ctx.fillText(`${FAMILY_LATER_YEAR} · 10년 뒤`, FAMILY_W / 2, my + mh + 52)
  // 아래 앨범 카드
  const cx = 70, cy = bottom + 44, cw = FAMILY_W - cx * 2, ch = FAMILY_H - cy - 60
  ctx.save()
  ctx.shadowColor = 'rgba(60, 20, 8, 0.32)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 8
  ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 30); ctx.fillStyle = cream; ctx.fill()
  ctx.restore()
  ctx.save(); ctx.beginPath(); ctx.roundRect(cx, cy, cw, ch, 30); ctx.clip()
  paper(ctx, cx, cy, cw, ch, cream, false)
  ctx.restore()
  // 카드 안 — 안내 선 위 칸에 사진 · 제목을 세로 가운데로
  const sx = cx + 48, sw = 430, spad = 16, sh = Math.round((sw - spad * 2) * 0.75) + spad * 2
  const sy = cy + 40 + Math.round((ch - 150 - (sh + 60)) / 2)
  matted(ctx, input.now, sx, sy, sw, sh, spad)
  corners(ctx, sx, sy, sw, sh, 52)
  fit(ctx, [`${FAMILY_NOW_YEAR} · 오늘`], pen, 42, sw)
  ctx.fillStyle = INK; ctx.textAlign = 'center'; ctx.fillText(`${FAMILY_NOW_YEAR} · 오늘`, sx + sw / 2, sy + sh + 50)
  const tx = sx + sw + 50
  titleBlock(ctx, tx, sy - 12, cx + cw - 40 - tx, { head: 90, years: 48, hand: 52, gap: 18 })
  // 창작 안내 — 카드 맨 아래, 위에 가는 선
  const ny = cy + ch - 42
  ctx.strokeStyle = 'rgba(59, 42, 32, 0.18)'; ctx.lineWidth = 1.5
  ctx.beginPath(); ctx.moveTo(cx + 50, ny - 62); ctx.lineTo(cx + cw - 50, ny - 62); ctx.stroke()
  noticeLines(ctx, input.notice, FAMILY_W / 2, ny, cw - 90, 28, MUTE)
}
