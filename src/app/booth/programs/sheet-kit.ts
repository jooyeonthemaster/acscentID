// TONE! · SKIN! 인화물(4×6 세로 1200×1800, 300dpi)이 같이 쓰는 그리기 도구 — 뷰티 매거진 한 벌(2026-12-24). tone-sheet.ts · skin-print.ts

import { G, P } from './print-designs'

export type Ctx = CanvasRenderingContext2D
export const W = 1200, H = 1800
/** 여백: 좌우 · 마지막 줄 */
export const M = 72, FOOT = 1712
export const K = 'Pretendard, sans-serif'

// ───────── colour ─────────
export const rgb = (h: string) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255] }
export const hexOf = (c: number[]) => `#${c.map((v) => Math.round(Math.max(0, Math.min(255, v))).toString(16).padStart(2, '0')).join('')}`
export const mix = (a: string, b: string, t: number) => { const q = rgb(b); return hexOf(rgb(a).map((v, i) => v + (q[i] - v) * t)) }
export const lum = (h: string) => { const [r, g, b] = rgb(h).map((v) => { const s = v / 255; return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
export const contrast = (a: string, b: string) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }

// ───────── type ─────────
interface LineOpt { track?: number; align?: 'left' | 'right'; draw?: boolean; fat?: number }
/** 한 줄 — 글자의 여백이 아니라 잉크가 정확히 x 에 닿는다. fat 은 아주 조금 굵게(가는 세리프는 인화지에서 흐려진다). 잉크 상자를 돌려준다 */
export function line(ctx: Ctx, value: string, x: number, y: number, font: string, color: string, { track = 0, align = 'left', draw = true, fat = 0 }: LineOpt = {}) {
  ctx.save(); ctx.font = font; ctx.fillStyle = color; ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'; ctx.fontKerning = 'normal'; ctx.letterSpacing = `${track}px`
  // W 의 세리프가 i 의 점에 닿는다 — 이 한 쌍만 글꼴 자간을 쓰지 않는다
  const parts = value.startsWith('Wi') ? ['W', value.slice(1)] : [value], step = parts.length > 1 ? ctx.measureText('W').width : 0
  const a = ctx.measureText(parts[0]), z = ctx.measureText(parts[parts.length - 1]), l = -a.actualBoundingBoxLeft, w = step + z.actualBoundingBoxRight - l, at = align === 'left' ? x - l : x - l - w
  if (draw) parts.forEach((p, i) => { ctx.fillText(p, at + i * step, y); if (fat) { ctx.strokeStyle = color; ctx.lineWidth = fat; ctx.lineJoin = 'round'; ctx.strokeText(p, at + i * step, y) } })
  ctx.restore()
  return { w, up: Math.max(a.actualBoundingBoxAscent, z.actualBoundingBoxAscent), down: Math.max(0, a.actualBoundingBoxDescent, z.actualBoundingBoxDescent) }
}
export const measure = (ctx: Ctx, value: string, font: string, track = 0) => line(ctx, value, 0, 0, font, '#000', { track, draw: false })
/** 너비에 들어가는 가장 큰 크기 */
export function fit(ctx: Ctx, value: string, font: (px: number) => string, maxW: number, px: number, em = 0): number {
  let s = px
  while (s > 24 && measure(ctx, value, font(s), s * em).w > maxW) s -= 1
  return s
}
/** 띄어쓰기에서만 줄을 바꾼다. 마지막 줄에 한 낱말만 남지 않게 — 마지막 줄이 아주 짧으면 줄 길이를 고르게 */
export function wrap(ctx: Ctx, value: string, font: string, maxW: number, track = 0): string[] {
  ctx.save(); ctx.font = font; ctx.letterSpacing = `${track}px`
  const run = (width: number) => {
    const out: string[] = []; let cur = ''
    for (const word of value.split(/\s+/)) { const next = cur ? `${cur} ${word}` : word; if (cur && ctx.measureText(next).width > width) { out.push(cur); cur = word } else cur = next }
    if (cur) out.push(cur)
    return out
  }
  let best = run(maxW)
  if (best.length > 1) for (let k = 0.98; k > 0.55; k -= 0.02) {
    if (ctx.measureText(best[best.length - 1]).width > maxW * 0.42) break
    const next = run(maxW * k)
    if (next.length !== best.length) break
    best = next
  }
  ctx.restore()
  return best
}

export const roman = (px: number) => `700 ${px}px ${P()}`, italic = (px: number) => `italic 700 ${px}px ${P()}`
/** 한글 글꼴 — 그릴 때마다 정한다: 바탕체를 다 받았으면 바탕체, 아니면 모든 글자를 Pretendard 로(한 장 안에서 섞이지 않게) */
let korean = K
export const pickKorean = () => { korean = facesOf(G()).every((f) => f.status === 'loaded') ? G() : K }
export const serif = (px: number) => `400 ${px}px ${korean}`, serifBold = (px: number) => `700 ${px}px ${korean}`
const nameOf = (family: string) => family.split(',')[0].replace(/['"]/g, '').trim()
const facesOf = (family: string) => [...document.fonts].filter((f) => nameOf(f.family) === nameOf(family))
/** 인화물 글꼴을 모두 받는다 — 바탕체는 글자 묶음마다 파일이 따로라(굵기마다 95개, 합쳐 3MB) 덜 받고 그리면 그 글자만 다른 글꼴로 찍힌다(2026-12-24). TONE! · SKIN! 에 들어올 때 미리 부른다 */
export const loadSheetFonts = () => Promise.all([G(), P()].flatMap(facesOf).map((f) => f.load().catch(() => undefined)))
export const small = `500 24px ${K}`
export const TIGHT = -0.02, CAP = 0.71
/** 브랜드 — 곧고 굵게. 이 크기에서 이탤릭의 가는 획은 인화에서 사라진다 */
export const brand = (ctx: Ctx, word: string, x: number, y: number, px: number, color: string) => line(ctx, word, x, y, `900 ${px}px ${P()}`, color, { track: px * 0.02, fat: 0.6 }).w

export const box = (ctx: Ctx, x: number, y: number, w: number, h: number, fill: string) => { ctx.fillStyle = fill; ctx.fillRect(x, y, w, h) }
