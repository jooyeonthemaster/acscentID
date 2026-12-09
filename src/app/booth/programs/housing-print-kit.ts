// 주거복지대전 인화(캔버스) 공통 도구 — MOVE IN!(movein-print.ts) · FAMILY!(family-print.ts) · 토정비결 ① 현대 한지 인쇄물(tojeong-print.ts, 12-08 2차부터).
// 2026-12-08 2차: 사진 칸 마지막에 한 번 입히는 「인화 톤」(printTone · TONES — 채도 · 대비 · 세피아 · 밝기 + 고운 필름 입자)을 더했다.
// 2026-12-08 인화 다시 디자인(주거복지대전_인화디자인_수정프롬프트_1208): 12/07 A안(가는 Cormorant 워드마크 · 매트 액자 · 띠)이 촌스럽다 →
//   4×6(1200×1800 · 300dpi · DNP DS-RX1 무테) 공통 규칙을 여기 둔다.
//   - 안전 여백 SAFE 60px: 글 · 로고 · 도장은 가장자리 60px 안쪽. 사진 · 색 면은 끝까지(무테 재단 여유).
//   - 글자 최소 MIN_PX 30px, 본문 BODY_PX 38px — fit() · block() 은 그 아래로 줄이지 않고 두 줄로 나눈다.
//   - 연한 회색 글 · 1px 줄 금지(줄은 2px 이상). 사진 위 글은 그 자리 밝기를 재서 흰색 / 먹을 고른다(inkOn).
//   - 글꼴은 저장소에 있는 것만(housing-fonts.ts HZ): Wanted Sans · Bodoni Moda · 마루부리 · Pretendard · 나눔손글씨 펜.

import { HZ } from './housing-fonts'

type Ctx = CanvasRenderingContext2D
export type KitPic = HTMLImageElement | HTMLCanvasElement

export const PW = 1200
export const PH = 1800
/** 글 · 로고 · 도장 안전 여백(무테 인화 재단 여유) */
export const SAFE = 60
/** 가장 작은 글 */
export const MIN_PX = 30
/** 본문 */
export const BODY_PX = 38

export const KIT = {
  /** 쪽빛 — MOVE IN! */
  indigo: '#2e6a96',
  /** 테라코타 — FAMILY! */
  terracotta: '#b0582e',
  /** 인주(도장) */
  seal: '#a33a2c',
  /** 먹 */
  ink: '#1e2b2f',
  /** 크림 종이(증명서) */
  cream: '#f4ede0',
  /** 흰 인화지(밀착 인화) */
  white: '#fbfaf6',
  /** 필름 */
  film: '#121110',
} as const

const WANTED = `${HZ.wanted}, ${HZ.pretendard}, 'Apple SD Gothic Neo', sans-serif`
const BODONI = `${HZ.bodoni}, 'Bodoni 72', Didot, Georgia, serif`
const MARU = `${HZ.maru}, 'Noto Serif KR', serif`
const SANS = `${HZ.pretendard}, 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif`
const PEN = `${HZ.pen}, ${HZ.maru}, cursive`

export const wanted = (px: number, weight = 900) => `${weight} ${px}px ${WANTED}`
export const bodoni = (px: number, weight = 800) => `${weight} ${px}px ${BODONI}`
export const maru = (px: number, weight = 700) => `${weight} ${px}px ${MARU}`
export const sans = (px: number, weight = 600) => `${weight} ${px}px ${SANS}`
export const pen = (px: number) => `400 ${px}px ${PEN}`

/** 자간(Chrome 캔버스 letterSpacing) */
export function tracking(ctx: Ctx, px: number) {
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${px}px`
}

/** 검사용 기록 — 시험 하네스가 globalThis.__hzPrintLog 를 배열로 두면 사진 칸을 적는다(운영에서는 아무것도 안 한다) */
export function reportPhoto(name: string, x: number, y: number, w: number, h: number) {
  const log = (globalThis as { __hzPrintLog?: unknown[] }).__hzPrintLog
  if (Array.isArray(log)) log.push({ kind: 'photo', name, x, y, w, h })
}

/** 검사용 기록 — 도장(기울여 그린 네모의 바깥 상자) */
export function reportSeal(cx: number, cy: number, size: number) {
  const log = (globalThis as { __hzPrintLog?: unknown[] }).__hzPrintLog
  const r = (size * 1.1 * (Math.cos(0.16) + Math.sin(0.16))) / 2
  if (Array.isArray(log)) log.push({ kind: 'seal', x0: cx - r, y0: cy - r, x1: cx + r, y1: cy + r })
}

/** 날짜 조각 */
export function dateParts(date = new Date()) {
  return { y: date.getFullYear(), m: date.getMonth() + 1, d: date.getDate() }
}
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC']
const MONTHS_FULL = ['JANUARY', 'FEBRUARY', 'MARCH', 'APRIL', 'MAY', 'JUNE', 'JULY', 'AUGUST', 'SEPTEMBER', 'OCTOBER', 'NOVEMBER', 'DECEMBER']
/** 「2026 DEC」 */
export const monthYear = (date = new Date()) => `${date.getFullYear()} ${MONTHS[date.getMonth()]}`
/** 「DECEMBER 16, 2036」 */
export const longDate = (date: Date) => `${MONTHS_FULL[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`
/** 「2026년 12월 16일」 */
export const koDate = (date = new Date()) => `${date.getFullYear()}년 ${date.getMonth() + 1}월 ${date.getDate()}일`
/** 월일 네 자리 「1216」 */
export const mmdd = (date = new Date()) => `${String(date.getMonth() + 1).padStart(2, '0')}${String(date.getDate()).padStart(2, '0')}`
/** 찍은 시각 네 자리 「1423」(일련번호 끝자리) */
export const hhmm = (date = new Date()) => `${String(date.getHours()).padStart(2, '0')}${String(date.getMinutes()).padStart(2, '0')}`

/** 단색 종이 + 아주 옅은 섬유 점(늘 같은 무늬) */
export function paper(ctx: Ctx, base: string, x = 0, y = 0, w = PW, h = PH, fleck = '#8a7558') {
  ctx.fillStyle = base; ctx.fillRect(x, y, w, h)
  let seed = 1216
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  ctx.save()
  const n = Math.round((w * h) / 830)
  for (let i = 0; i < n; i++) {
    ctx.globalAlpha = 0.03 + rnd() * 0.05
    ctx.fillStyle = rnd() < 0.7 ? fleck : '#ffffff'
    ctx.fillRect(x + rnd() * w, y + rnd() * h, 2, 2)
  }
  ctx.restore()
}

const picSize = (pic: KitPic) => pic instanceof HTMLImageElement ? [pic.naturalWidth, pic.naturalHeight] : [pic.width, pic.height]

/** 사진을 칸에 채운다 — 가로 cx · 세로 cy(0~1, 원본에서 살릴 중심)를 될 수 있는 대로 칸 가운데로 */
export function cover(ctx: Ctx, pic: KitPic, x: number, y: number, w: number, h: number, cy = 0.4, cx = 0.5) {
  const [iw, ih] = picSize(pic)
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale, sh = h / scale
  const sx = Math.max(0, Math.min(iw - sw, iw * cx - sw / 2))
  const sy = Math.max(0, Math.min(ih - sh, ih * cy - sh / 2))
  ctx.drawImage(pic, sx, sy, sw, sh, x, y, w, h)
}

/** 원본의 한 영역(sx, sy, sw, sh)을 칸에 그대로 */
export function crop(ctx: Ctx, pic: KitPic, s: { x: number; y: number; w: number; h: number }, x: number, y: number, w: number, h: number) {
  ctx.drawImage(pic, s.x, s.y, s.w, s.h, x, y, w, h)
}

/** 캔버스 영역 평균 밝기(0~255) */
export function lumaAt(ctx: Ctx, x: number, y: number, w: number, h: number): number {
  const X = Math.max(0, Math.round(x)), Y = Math.max(0, Math.round(y))
  const d = ctx.getImageData(X, Y, Math.max(1, Math.min(ctx.canvas.width - X, Math.round(w))), Math.max(1, Math.min(ctx.canvas.height - Y, Math.round(h)))).data
  let sum = 0, n = 0
  for (let i = 0; i < d.length; i += 16) { sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++ }
  return n ? sum / n : 128
}

/** 글 뒤 옅은 그늘 — 맨 위부터 hold 까지 같은 세기, fadeTo 까지 사라진다. 흰 글이면 어둡게 · 먹 글이면 밝게 */
export function scrim(ctx: Ctx, hold: number, fadeTo: number, light: boolean, strength = 0.32) {
  const c = light ? '14,18,22' : '250,247,240'
  ctx.fillStyle = `rgba(${c},${strength})`; ctx.fillRect(0, 0, PW, hold)
  const g = ctx.createLinearGradient(0, hold, 0, fadeTo)
  g.addColorStop(0, `rgba(${c},${strength})`); g.addColorStop(1, `rgba(${c},0)`)
  ctx.fillStyle = g; ctx.fillRect(0, hold, PW, fadeTo - hold)
}

/** 여러 줄 자리(상자들) 밝기를 줄마다 재서 글 색을 고른다 — 가장 나쁜 줄 기준. 모자라면 그늘 세기를 알려 준다 */
export function inkFor(ctx: Ctx, boxes: { x: number; y: number; w: number; h: number }[], dark: string = KIT.ink): { color: string; light: boolean; scrim: number } {
  const ls = boxes.map((b) => lumaAt(ctx, b.x, b.y, b.w, b.h))
  const hi = Math.max(...ls), lo = Math.min(...ls)
  // 흰 글은 가장 밝은 줄, 먹 글은 가장 어두운 줄이 기준 — 여유가 큰 쪽
  const whiteRoom = 150 - hi, inkRoom = lo - 150
  const light = whiteRoom > inkRoom
  const room = light ? whiteRoom : inkRoom
  // 여유가 40 넘으면 그늘 없음, 0 아래로 갈수록 진하게(최대 0.55)
  const need = room >= 40 ? 0 : Math.min(0.55, 0.22 + (40 - room) / 220)
  return { color: light ? '#ffffff' : dark, light, scrim: need }
}

/** 줄(2px 이상) */
export function rule(ctx: Ctx, x1: number, x2: number, y: number, color: string, width = 2) {
  ctx.fillStyle = color; ctx.fillRect(x1, Math.round(y - width / 2), x2 - x1, Math.max(2, width))
}

/** 글이 maxW 안에 들어가는 가장 큰 크기(min 아래로는 줄이지 않는다, min 은 MIN_PX 아래로 못 간다) — ctx.font 를 그 크기로 둔다 */
export function fit(ctx: Ctx, lines: string[], font: (px: number) => string, max: number, maxW: number, min = Math.round(max * 0.7)): number {
  const floor = Math.max(MIN_PX, Math.min(min, max))
  let px = max
  for (; px > floor; px -= 1) {
    ctx.font = font(px)
    if (lines.every((l) => ctx.measureText(l).width <= maxW)) break
  }
  ctx.font = font(px)
  return px
}

/** 줄 나누기 — 한 줄로 min 까지 줄여 보고, 넘치면 폭이 비슷해지는 띄어쓰기에서 두 줄(그래도 넘치면 세 줄). 글자는 MIN_PX 아래로 안 간다 */
export function wrap(ctx: Ctx, value: string, maxW: number, font: (px: number) => string, max: number, min = Math.round(max * 0.8)): { lines: string[]; px: number } {
  const one = fit(ctx, [value], font, max, maxW, min)
  if (ctx.measureText(value).width <= maxW) return { lines: [value], px: one }
  const words = value.split(' ')
  const split = (ws: string[], n: number): string[] => {
    if (n <= 1 || ws.length <= 1) return [ws.join(' ')]
    // n 줄로 고르게 — 첫 줄 길이가 전체/n 에 가장 가까운 자리
    const total = ctx.measureText(ws.join(' ')).width
    let best = 1, diff = Infinity
    for (let i = 1; i < ws.length; i++) {
      const a = ctx.measureText(ws.slice(0, i).join(' ')).width
      if (Math.abs(a - total / n) < diff) { diff = Math.abs(a - total / n); best = i }
    }
    return [ws.slice(0, best).join(' '), ...split(ws.slice(best), n - 1)]
  }
  for (const n of [2, 3]) {
    ctx.font = font(max)
    const lines = split(words, n)
    const px = fit(ctx, lines, font, max, maxW, min)
    if (lines.every((l) => ctx.measureText(l).width <= maxW)) return { lines, px }
  }
  ctx.font = font(max)
  const lines = split(words, 3)
  return { lines, px: fit(ctx, lines, font, max, maxW, min) }
}

/** 여러 줄 글 — 첫 줄 기준선 y, 마지막 줄 기준선을 돌려준다 */
export function block(ctx: Ctx, value: string, x: number, y: number, maxW: number, font: (px: number) => string, max: number, color: string, align: CanvasTextAlign = 'left', min = Math.round(max * 0.8), lead = 1.32): { last: number; px: number; lines: string[] } {
  const { lines, px } = wrap(ctx, value, maxW, font, max, min)
  ctx.font = font(px); ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'
  lines.forEach((l, i) => ctx.fillText(l, x, y + i * px * lead))
  ctx.textAlign = 'left'
  return { last: y + (lines.length - 1) * px * lead, px, lines }
}

/** 7세그먼트 날짜 숫자(필름 카메라 날짜 각인) — 모양으로 그리고 살짝 번지게. 「'26 12 16」. 오른쪽 끝 x 기준, 높이 h. 그린 폭을 돌려준다 */
export function sevenSeg(ctx: Ctx, value: string, right: number, bottom: number, h: number, color = '#ff8a24'): number {
  const SEG: Record<string, string> = { '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc', '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abcdfg' }
  const w = h * 0.52, t = h * 0.11, gap = h * 0.24, slant = h * 0.09
  const width = [...value].reduce((s, ch) => s + (ch === ' ' ? w * 0.6 : ch === "'" ? t * 2.4 : w + gap), 0) - gap
  let x = right - width
  const top = bottom - h
  const poly = (pts: [number, number][]) => {
    ctx.beginPath()
    pts.forEach(([px, py], i) => {
      const sx = px + slant * (1 - (py - top) / h) // 살짝 기울임
      if (i) ctx.lineTo(sx, py); else ctx.moveTo(sx, py)
    })
    ctx.closePath(); ctx.fill()
  }
  const hseg = (x0: number, y: number) => poly([[x0 + t * 0.6, y], [x0 + t * 1.1, y - t / 2], [x0 + w - t * 1.1, y - t / 2], [x0 + w - t * 0.6, y], [x0 + w - t * 1.1, y + t / 2], [x0 + t * 1.1, y + t / 2]])
  const vseg = (x0: number, y0: number, y1: number) => poly([[x0, y0 + t * 0.6], [x0 + t / 2, y0 + t * 1.1], [x0 + t / 2, y1 - t * 1.1], [x0, y1 - t * 0.6], [x0 - t / 2, y1 - t * 1.1], [x0 - t / 2, y0 + t * 1.1]])
  ctx.save()
  ctx.fillStyle = color; ctx.shadowColor = color; ctx.shadowBlur = h * 0.35
  for (const ch of value) {
    if (ch === ' ') { x += w * 0.6; continue }
    if (ch === "'") { poly([[x + t * 0.4, top], [x + t * 1.4, top], [x + t * 0.8, top + h * 0.28], [x, top + h * 0.28]]); x += t * 2.4; continue }
    const on = SEG[ch] ?? ''
    const mid = top + h / 2, xl = x + t / 2, xr = x + w - t / 2
    if (on.includes('a')) hseg(x, top + t / 2)
    if (on.includes('g')) hseg(x, mid)
    if (on.includes('d')) hseg(x, bottom - t / 2)
    if (on.includes('f')) vseg(xl, top, mid)
    if (on.includes('b')) vseg(xr, top, mid)
    if (on.includes('e')) vseg(xl, mid, bottom)
    if (on.includes('c')) vseg(xr, mid, bottom)
    x += w + gap
  }
  ctx.restore()
  return width
}

/** 붉은 도장 — 네모 테두리 안에 두 줄 두 글자씩(예: 입주 / 확인), 기울이고 가장자리를 거칠게(인주가 덜 묻은 자리) */
export function seal(ctx: Ctx, cx: number, cy: number, size: number, lines: [string, string], color: string = KIT.seal, angle = -0.14) {
  const c = document.createElement('canvas'); c.width = c.height = Math.ceil(size * 1.1)
  const s = c.getContext('2d')!
  const o = (c.width - size) / 2
  s.fillStyle = color; s.strokeStyle = color
  s.lineWidth = size * 0.055; s.strokeRect(o + s.lineWidth / 2, o + s.lineWidth / 2, size - s.lineWidth, size - s.lineWidth)
  s.lineWidth = size * 0.018; const ins = size * 0.09; s.strokeRect(o + ins, o + ins, size - ins * 2, size - ins * 2)
  const px = Math.round(size * 0.33)
  s.font = maru(px, 700); s.textAlign = 'center'; s.textBaseline = 'middle'
  lines.forEach((l, i) => {
    const y = o + size * (i === 0 ? 0.33 : 0.69)
    ;[...l].forEach((ch, k) => s.fillText(ch, o + size * (k === 0 ? 0.32 : 0.68), y))
  })
  // 거친 가장자리 · 덜 묻은 점
  let seed = 4242
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  s.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 900; i++) {
    const r = rnd() * size * 0.012 + 0.6
    s.globalAlpha = 0.35 + rnd() * 0.65
    s.beginPath(); s.arc(o + rnd() * size, o + rnd() * size, r, 0, Math.PI * 2); s.fill()
  }
  for (let i = 0; i < 6; i++) { // 인주가 덜 묻은 큰 얼룩
    s.globalAlpha = 0.25 + rnd() * 0.25
    s.beginPath(); s.ellipse(o + rnd() * size, o + rnd() * size, size * (0.08 + rnd() * 0.1), size * (0.04 + rnd() * 0.05), rnd() * 3, 0, Math.PI * 2); s.fill()
  }
  ctx.save()
  ctx.translate(cx, cy); ctx.rotate(angle); ctx.globalAlpha = 0.9; ctx.globalCompositeOperation = 'multiply'
  ctx.drawImage(c, -c.width / 2, -c.height / 2)
  ctx.restore()
}

/** 작은 가짜 바코드(흰 바탕) — 숫자는 MIN_PX. (x, y) 왼쪽 위, 폭 w */
export function barcode(ctx: Ctx, x: number, y: number, w: number, digits: string, ink: string = KIT.ink) {
  const barH = 78, pad = 14, h = barH + MIN_PX + pad * 2 + 8
  ctx.fillStyle = '#ffffff'; ctx.fillRect(x, y, w, h)
  let seed = [...digits].reduce((s, ch) => s * 31 + ch.charCodeAt(0), 7) % 2147483647 || 1
  const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647 }
  ctx.fillStyle = ink
  let bx = x + pad
  const end = x + w - pad
  ctx.fillRect(bx, y + pad, 3, barH + 10); ctx.fillRect(bx + 6, y + pad, 3, barH + 10); bx += 12
  while (bx < end - 14) {
    const bw = rnd() < 0.6 ? 2 : rnd() < 0.7 ? 4 : 6
    if (rnd() < 0.62) ctx.fillRect(bx, y + pad, bw, barH)
    bx += bw + (rnd() < 0.6 ? 2 : 4)
  }
  ctx.fillRect(end - 9, y + pad, 3, barH + 10); ctx.fillRect(end - 3, y + pad, 3, barH + 10)
  ctx.font = sans(MIN_PX, 600); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  tracking(ctx, 1); ctx.fillText(digits, x + w / 2, y + pad + barH + MIN_PX + 6); tracking(ctx, 0)
  ctx.textAlign = 'left'
  return h
}

let grainTile: HTMLCanvasElement | null = null
/** 옅은 필름 입자 — 사진 칸에만(얼굴 색 · 선명도를 해치지 않게 아주 옅게) */
export function grain(ctx: Ctx, x: number, y: number, w: number, h: number, alpha = 0.06) {
  if (!grainTile) {
    grainTile = document.createElement('canvas'); grainTile.width = grainTile.height = 256
    const g = grainTile.getContext('2d')!
    const img = g.createImageData(256, 256)
    let seed = 2036
    for (let i = 0; i < img.data.length; i += 4) {
      seed = (seed * 16807) % 2147483647
      const v = 128 + ((seed / 2147483647) - 0.5) * 190
      img.data[i] = img.data[i + 1] = img.data[i + 2] = v; img.data[i + 3] = 255
    }
    g.putImageData(img, 0, 0)
  }
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  ctx.globalAlpha = alpha; ctx.globalCompositeOperation = 'overlay'
  ctx.fillStyle = ctx.createPattern(grainTile, 'repeat')!
  ctx.fillRect(x, y, w, h)
  ctx.restore()
}

/** 인화 톤 세기 — 1 이면 그대로. gray 1 이면 흑백 */
export interface Tone { sat?: number; con?: number; sepia?: number; bright?: number; gray?: number; grain?: number }
/** 인화 톤별 세기(2026-12-08 2차) — 사진 칸에 마지막에 한 번. 사람 · 배경이 같은 질감으로 묶여야 「오려 붙인 느낌」이 준다 */
export const TONES = {
  /** MOVE IN! ① 에디토리얼 홈 */
  editorial: { sat: 0.82, con: 1.06, sepia: 0.1, bright: 1.02, grain: 0.085 },
  /** MOVE IN! ② 우리 집 문패 */
  nameplate: { sat: 0.85, con: 1.05, sepia: 0.06, grain: 0.08 },
  /** FAMILY! ① 2036 미래에서 온 엽서(2026-12-09 흑백 가족사진관 대신) — 옛 엽서처럼 살짝 바랜 따뜻한 색 */
  postcard: { sat: 0.88, con: 1.05, sepia: 0.1, bright: 1.02, grain: 0.08 },
  /** FAMILY! ② 컬러 스튜디오 */
  studio: { sat: 0.95, con: 1.08, grain: 0.08 },
  /** 토정비결 ① 현대 한지 인쇄물 */
  hanji: { sat: 0.7, sepia: 0.18, con: 1.02, grain: 0.09 },
} satisfies Record<string, Tone>

type M3 = [number, number, number, number, number, number, number, number, number]
/** CSS 필터 행렬(Filter Effects 명세) — grayscale · saturate · sepia */
const grayM = (a: number): M3 => { const k = 1 - a; return [0.2126 + 0.7874 * k, 0.7152 - 0.7152 * k, 0.0722 - 0.0722 * k, 0.2126 - 0.2126 * k, 0.7152 + 0.2848 * k, 0.0722 - 0.0722 * k, 0.2126 - 0.2126 * k, 0.7152 - 0.7152 * k, 0.0722 + 0.9278 * k] }
const satM = (s: number): M3 => [0.213 + 0.787 * s, 0.715 - 0.715 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 + 0.285 * s, 0.072 - 0.072 * s, 0.213 - 0.213 * s, 0.715 - 0.715 * s, 0.072 + 0.928 * s]
const sepiaM = (a: number): M3 => { const k = 1 - a; return [0.393 + 0.607 * k, 0.769 - 0.769 * k, 0.189 - 0.189 * k, 0.349 - 0.349 * k, 0.686 + 0.314 * k, 0.168 - 0.168 * k, 0.272 - 0.272 * k, 0.534 - 0.534 * k, 0.131 + 0.869 * k] }

/**
 * 인화 톤 — 캔버스의 (x, y, w, h) 칸을 흑백 · 채도 · 대비 · 세피아 · 밝기로 한 번 다듬고 고운 필름 입자를 얹는다(사진을 칸에 그린 뒤 부른다).
 * 2026-12-09: 캔버스 ctx.filter 는 Safari 가 지원하지 않아 데모에서 흑백 · 색 보정이 통째로 빠졌다(사용자 확인 — 「흑백이 흑백으로 안 나온다」)
 *   → 같은 CSS 필터 식(명세 행렬 · sRGB · 함수마다 0~1 자르기)을 픽셀로 직접 계산한다. 브라우저와 상관없이 같은 인화가 나온다.
 */
export function printTone(ctx: Ctx, x: number, y: number, w: number, h: number, t: Tone) {
  const X = Math.round(x), Y = Math.round(y), W = Math.round(w), H = Math.round(h)
  const steps: ((v: [number, number, number]) => void)[] = []
  const mat = (m: M3) => (v: [number, number, number]) => {
    const [r, g, b] = v
    v[0] = Math.min(1, Math.max(0, m[0] * r + m[1] * g + m[2] * b))
    v[1] = Math.min(1, Math.max(0, m[3] * r + m[4] * g + m[5] * b))
    v[2] = Math.min(1, Math.max(0, m[6] * r + m[7] * g + m[8] * b))
  }
  const lin = (slope: number, icpt: number) => (v: [number, number, number]) => { for (let i = 0; i < 3; i++) v[i] = Math.min(1, Math.max(0, v[i] * slope + icpt)) }
  if (t.gray) steps.push(mat(grayM(t.gray)))
  if (t.sat !== undefined && t.sat !== 1) steps.push(mat(satM(t.sat)))
  if (t.con !== undefined && t.con !== 1) steps.push(lin(t.con, 0.5 - 0.5 * t.con))
  if (t.sepia) steps.push(mat(sepiaM(t.sepia)))
  if (t.bright !== undefined && t.bright !== 1) steps.push(lin(t.bright, 0))
  if (steps.length && W > 0 && H > 0) {
    const img = ctx.getImageData(X, Y, W, H), d = img.data
    // 같은 색은 같은 결과 — 256³ 를 다 만들 수는 없어 그 자리에서 계산(1056×600 한 칸 수십 ms)
    const v: [number, number, number] = [0, 0, 0]
    for (let i = 0; i < d.length; i += 4) {
      v[0] = d[i] / 255; v[1] = d[i + 1] / 255; v[2] = d[i + 2] / 255
      for (const s of steps) s(v)
      d[i] = Math.round(v[0] * 255); d[i + 1] = Math.round(v[1] * 255); d[i + 2] = Math.round(v[2] * 255)
    }
    ctx.putImageData(img, X, Y)
  }
  if (t.grain) grain(ctx, X, Y, W, H, t.grain)
}

/** 따뜻한 색(필름 느낌) — 아주 옅게 */
export function warm(ctx: Ctx, x: number, y: number, w: number, h: number, alpha = 0.06) {
  ctx.save()
  ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = alpha
  ctx.fillStyle = '#ffb469'; ctx.fillRect(x, y, w, h)
  ctx.restore()
}
