// 주거복지대전 인화(캔버스) A안 「에디토리얼」 공통 도구 — 2026-12-07. 화면 housing-theme.css 와 같은 종이색 · 매트 액자 · 활자.
//   종이 #F6F1E7 · 매트 #FFFDF8 · 먹 #1E2B2F · 흐린 글 #6B6255 · 가는 줄 #D9CFBD, 프로그램 색은 띠 하나와 「!」 · 연도 같은 작은 곳에만.
//   활자: 워드마크 hz-cormorant 600(「!」만 프로그램 색) · 한글 제목 hz-maru(마루부리) · 정보 Pretendard · 날짜 hz-cormorant-i.
// MOVE IN!(movein-print.ts) · FAMILY!(family-print.ts)가 쓴다. 토정비결 인화는 목판본 그대로(tojeong-print.ts).

import { HZ } from './housing-fonts'

type Ctx = CanvasRenderingContext2D
export type KitPic = HTMLImageElement | HTMLCanvasElement

export const KIT = {
  paper: '#f6f1e7',
  mat: '#fffdf8',
  ink: '#1e2b2f',
  muted: '#6b6255',
  line: '#d9cfbd',
} as const

const LATIN = `${HZ.cormorant}, 'Cormorant Garamond', Georgia, serif`
const LATIN_I = `${HZ.cormorantItalic}, Georgia, serif`
const SERIF = `${HZ.maru}, 'Noto Serif KR', serif`
const SANS = `${HZ.pretendard}, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`

export const latin = (px: number, weight = 600) => `${weight} ${px}px ${LATIN}`
export const latinI = (px: number, weight = 500) => `italic ${weight} ${px}px ${LATIN_I}`
export const serif = (px: number, weight = 700) => `${weight} ${px}px ${SERIF}`
export const sans = (px: number, weight = 500) => `${weight} ${px}px ${SANS}`

/** 오늘 날짜 「2026. 12. 16.」 */
export function stamp(date = new Date()): string {
  return `${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()}.`
}

/** 종이 바탕 — 단색 위에 아주 옅은 잔 점(늘 같은 무늬) */
export function paper(ctx: Ctx, w: number, h: number, base: string = KIT.paper) {
  ctx.fillStyle = base; ctx.fillRect(0, 0, w, h)
  let seed = 1216
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  ctx.save()
  for (let i = 0; i < 2600; i++) {
    ctx.globalAlpha = 0.04 + rnd() * 0.06
    ctx.fillStyle = rnd() < 0.7 ? '#8a7558' : '#ffffff'
    ctx.fillRect(rnd() * w, rnd() * h, 1.6, 1.6)
  }
  ctx.restore()
}

/** 사진을 칸에 채운다(가운데, 세로는 focusY 쪽을 살린다) */
export function cover(ctx: Ctx, pic: KitPic, x: number, y: number, w: number, h: number, focusY = 0.35) {
  const iw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const ih = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale, sh = h / scale
  ctx.drawImage(pic, (iw - sw) / 2, Math.max(0, Math.min(ih - sh, (ih - sh) * focusY)), sw, sh, x, y, w, h)
}

/** 흰 매트 액자 사진 — 매트 · 옅은 그림자 · 가는 바깥 줄 · 사진 안쪽 가는 그늘. (x, y, w, h) 는 매트 바깥 */
export function matted(ctx: Ctx, pic: KitPic, x: number, y: number, w: number, h: number, pad: number, focusY = 0.35) {
  ctx.save()
  ctx.shadowColor = 'rgba(60, 45, 25, 0.16)'; ctx.shadowBlur = 26; ctx.shadowOffsetY = 10
  ctx.fillStyle = KIT.mat; ctx.fillRect(x, y, w, h)
  ctx.restore()
  ctx.strokeStyle = KIT.line; ctx.lineWidth = 1.5; ctx.strokeRect(x + 0.75, y + 0.75, w - 1.5, h - 1.5)
  ctx.save(); ctx.beginPath(); ctx.rect(x + pad, y + pad, w - pad * 2, h - pad * 2); ctx.clip()
  cover(ctx, pic, x + pad, y + pad, w - pad * 2, h - pad * 2, focusY)
  ctx.restore()
  ctx.strokeStyle = 'rgba(30, 43, 47, 0.14)'; ctx.lineWidth = 2; ctx.strokeRect(x + pad, y + pad, w - pad * 2, h - pad * 2)
}

/** 가는 가로줄 */
export function rule(ctx: Ctx, x1: number, x2: number, y: number, color: string = KIT.line, width = 2) {
  ctx.fillStyle = color; ctx.fillRect(x1, Math.round(y - width / 2), x2 - x1, width)
}

/** 글이 maxW 안에 들어가는 가장 큰 크기(min 아래로는 줄이지 않는다) — ctx.font 를 그 크기로 둔다 */
export function fit(ctx: Ctx, lines: string[], font: (px: number) => string, max: number, maxW: number, min = Math.round(max * 0.5)): number {
  let px = max
  for (; px > min; px -= 1) {
    ctx.font = font(px)
    if (lines.every((l) => ctx.measureText(l).width <= maxW)) break
  }
  ctx.font = font(px)
  return px
}

/** 한 줄로 줄여 보고(min 까지), 그래도 넘치면 폭이 비슷해지는 띄어쓰기에서 두 줄로. 첫 줄 기준선 y, 마지막 줄 기준선을 돌려준다 */
export function block(ctx: Ctx, value: string, x: number, y: number, maxW: number, font: (px: number) => string, max: number, color: string, align: CanvasTextAlign = 'center', min = Math.round(max * 0.8), lead = 1.36): number {
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'
  const one = fit(ctx, [value], font, max, maxW, min)
  if (ctx.measureText(value).width <= maxW) { ctx.fillText(value, x, y); ctx.textAlign = 'left'; return y }
  const words = value.split(' ')
  let best = 1, diff = Infinity
  for (let i = 1; i < words.length; i++) {
    const a = ctx.measureText(words.slice(0, i).join(' ')).width, b = ctx.measureText(words.slice(i).join(' ')).width
    if (Math.abs(a - b) < diff) { diff = Math.abs(a - b); best = i }
  }
  const lines = words.length > 1 ? [words.slice(0, best).join(' '), words.slice(best).join(' ')] : [value]
  const px = fit(ctx, lines, font, one, maxW, 16)
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * px * lead))
  ctx.textAlign = 'left'
  return y + (lines.length - 1) * px * lead
}

/** 워드마크 — Cormorant 600, 「!」만 프로그램 색. 폭에 맞춰 줄이고 그린 폭을 돌려준다 */
export function wordmark(ctx: Ctx, word: string, x: number, baseline: number, px: number, maxW: number, color: string, bang: string, align: 'left' | 'center' = 'center'): number {
  const s = fit(ctx, [word], (n) => latin(n), px, maxW, 40)
  ctx.font = latin(s)
  const w = ctx.measureText(word).width
  const head = word.endsWith('!') ? word.slice(0, -1) : word
  const left = align === 'center' ? x - w / 2 : x
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = color; ctx.fillText(head, left, baseline)
  if (head !== word) { ctx.fillStyle = bang; ctx.fillText('!', left + ctx.measureText(head).width, baseline) }
  return w
}

/** 위 머리줄 — 왼쪽 「02 — 입주 기념사진」(자간 넓힌 Pretendard), 오른쪽 날짜(Cormorant 기울임), 아래 가는 줄 */
export function masthead(ctx: Ctx, w: number, label: string, date: string, accent: string, y = 92, pad = 80) {
  ctx.textBaseline = 'alphabetic'
  ctx.textAlign = 'left'; ctx.font = sans(25, 700); ctx.fillStyle = accent
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = '3px'
  ctx.fillText(label, pad, y)
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = '0px'
  ctx.textAlign = 'right'; ctx.font = latinI(36); ctx.fillStyle = KIT.muted
  ctx.fillText(date, w - pad, y + 2)
  ctx.textAlign = 'left'
  rule(ctx, pad, w - pad, y + 30)
}

/** 프로그램 색 띠 — 맨 아래 한 줄 글(흰 글자) */
export function band(ctx: Ctx, w: number, y: number, h: number, accent: string, value?: string, font: (px: number) => string = (px) => sans(px, 500)) {
  ctx.fillStyle = accent; ctx.fillRect(0, y, w, h)
  if (!value) return
  const px = fit(ctx, [value], font, 30, w - 160, 22)
  const oneLine = ctx.measureText(value).width <= w - 160
  // 두 줄이면 띠 가운데에 두 줄이 오게 한 줄 위에서 시작
  const top = oneLine ? y + h / 2 + px * 0.36 : y + h / 2 + px * 0.36 - (px * 1.3) / 2
  block(ctx, value, w / 2, top, w - 160, font, 30, '#fbf8f1', 'center', 22, 1.3)
}
