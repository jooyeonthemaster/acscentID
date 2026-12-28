// 「JIMFFLEX」 4×6 인화본(1200×1800, 300dpi) — 틀 셋. 2026-12-18 레드필름 통일세트(행사 디자인물 v3)로 바꿨다:
//   붉은 벨벳 카드 + 종이 질감, 사진은 크림 테두리 + 금색 가는 줄, 아래 띠는 크림 입체 「JIMFFLEX」 · 금색 Cinzel 영문 · 날짜.
//   A 한 컷 — 큰 사진 한 장
//   (AI 시상식이 켜져 있으면 세 틀 모두 아래 띠가 「JIMFFLEX AWARDS」 · 날짜 · 시즌 · 수상 부문 · 심사평 — 운영계획(안) 10쪽 견본)
//   B 네 컷 — 2×2(칸이 거의 세로 2:3 이라 얼굴 · 몸이 다 들어온다). 2컷은 나란히 두 칸, 3컷은 위 두 칸 + 아래 넓은 한 칸
//   C 와인 — 짙은 와인 카드에 큰 사진 한 장
// 그림(종이 질감 · 불꽃)과 글꼴(JIMFF Display · JIMFF Cinzel — jimff.css)은 loadJimffFonts 가 먼저 받아 둔다. 못 받으면 단색 · 기본 글꼴로 그린다.
// 인화본에만 오른쪽 아래 작은 폰 저장 QR(qr) — 폰에 저장되는 사진은 qr 없이 그린다.
// 2026-12-20 사용자 「무대 · 사주 · 관상을 하나로」: QR 이 둘(pair) — 왼쪽 아래 사주 풀이 · 오른쪽 아래 관상 풀이(폰용 세로 결과지, jimff-phone.ts).
//   그때 아래 띠는 늘 넓은 띠(사진이 310px 위에서 끝남) · 글자는 가운데, QR 위에 무엇의 QR 인지 한 줄.
//   종이 질감(grain.png)은 화면에서처럼 보이게 3배로 키워 깐다 — 1배(300dpi 에서 0.08mm 점)는 인쇄하면 보이지 않았다(같은 날 사용자 「그레인 같은 텍스처」).
// 아래 글자 · QR 은 종이 끝에서 6mm(약 72px) 안쪽 — 중고 포토부스 프린터가 테두리 없이 뽑으며 3~4% 키워도 잘리지 않게(strip-print.ts 실측).
// 가로 카메라(설정 orientation 'landscape', 2026-12-18)로 찍은 컷(가로가 긴 사진)이면 종이를 눕힌 6×4(1800×1200)로 같은 틀을 그린다 —
//   자리는 모두 종이 크기(PW · PH)에서 잰다. 프린터는 가로 원판을 돌려 찍는다(사주 접는 카드와 같음).

import { qrBlock, type StripQr } from '../programs/strip-print'
import type { JimffFrame } from '@/lib/booth/jimff/settings'

export const PRINT_W = 1200
export const PRINT_H = 1800
export const JIMFF_FONT = 'JIMFF Pretendard'

export const CREAM = '#f8efdd'
export const DEEP = '#6a0a14'
export const GOLD = '#efc163'
export const DISPLAY = `'JIMFF Display', '${JIMFF_FONT}', Pretendard, sans-serif`
export const LATIN = `'JIMFF Cinzel', '${JIMFF_FONT}', serif`
const RF = '/assets/booth-programs/jimff/redfilm/'
/** AI 시상식 띠 맨 위 한 줄(2026-12-27 사용자 「맨 아래 『제천국제음악영화제 JIMFFLEX AWARDS』로」) — 한글은 JIMFF Display 에 없어 Pretendard 800 으로 그려진다 */
export const AWARD_TITLE = '제천국제음악영화제 JIMFFLEX AWARDS'
/** 받아 둔 그림 — 종이 질감 · 금빛 불꽃 */
const art: { grain?: HTMLImageElement; burst?: HTMLImageElement; paper?: HTMLImageElement } = {}
/** 폰 결과지(영화 티켓) 종이 타일 — loadJimffFonts 뒤에 있다 */
export const ticketPaper = () => art.paper

/** 폰 결과지(영화 티켓, 2026-12-23) 글꼴 — 본문 마루부리 · 제목 검은고딕 · 여덟 글자 한자. CSS 없이 캔버스에 바로 붙인다(한 번만) */
const TICKET_FONTS: [string, string, string, string?][] = [
  ['JIMFF Maru', '/fonts/housing/maruburi-regular.woff2', '400'],
  ['JIMFF Maru', '/fonts/housing/maruburi-semibold.woff2', '600'],
  ['JIMFF Maru', '/fonts/housing/maruburi-bold.woff2', '700'],
  ['JIMFF Ticket', '/fonts/black-han-sans/BlackHanSans-Regular.woff2', '400'],
  ['JIMFF Hanja', '/fonts/hanja/wenkai-tc-700.woff2', '700', 'U+3400-4DBF, U+4E00-9FFF, U+F900-FAFF'],
]
let ticketFonts: Promise<unknown> | null = null
function loadTicketFonts() {
  if (ticketFonts) return ticketFonts
  ticketFonts = Promise.all(TICKET_FONTS.map(async ([family, url, weight, unicodeRange]) => {
    const face = new FontFace(family, `url(${url}) format('woff2')`, { weight, display: 'block', ...(unicodeRange ? { unicodeRange } : {}) })
    document.fonts.add(face)
    await face.load().catch((cause) => console.warn('[jimff-print] 티켓 글꼴 못 받음:', family, weight, cause))
  }))
  return ticketFonts
}

const SIDE = 48
const TOP = 48
/** 지금 그리는 종이 — renderJimffPrint 가 컷 모양을 보고 정한다(세로 1200×1800 · 가로 1800×1200) */
let PW = PRINT_W
let PH = PRINT_H
/** 지금 그리는 종이 크기를 바꾼다(폰 결과지 jimff-phone.ts 가 같은 붓을 쓴다) */
export function setPaper(w: number, h: number) { PW = w; PH = h }
/** 아래 글자 띠의 줄 높이는 종이 아래 끝에서 잰다(세로 종이 기준 숫자 = PH - n) */
const fromBottom = (n: number) => PH - n
/** 사진이 끝나는 곳 — 그 아래가 글자 띠 */
const photoBottom = () => fromBottom(222)
/** QR 아래 끝 */
const qrBottom = () => fromBottom(78)
const GAP = 24
/** 넓적한 칸(3컷의 아래 칸)은 서 있는 손님의 얼굴 · 상반신이 들어오게 위쪽을 잡는다 */
const WIDE_FOCUS_Y = 0.2

type Ctx = CanvasRenderingContext2D

export async function loadJimffFonts() {
  if (typeof document === 'undefined' || !document.fonts) return
  const pic = async (key: keyof typeof art, name: string) => {
    if (art[key]) return
    const img = new Image()
    img.src = `${RF}${name}`
    if (await img.decode().then(() => true, () => false)) art[key] = img
  }
  await Promise.all([
    ...['400', '500', '600', '700'].map((w) => document.fonts.load(`${w} 40px '${JIMFF_FONT}'`).catch(() => undefined)),
    document.fonts.load(`800 40px 'JIMFF Display'`, 'JIMFFLEX AWARDS'),
    document.fonts.load(`800 40px '${JIMFF_FONT}'`, AWARD_TITLE).catch(() => undefined),
    document.fonts.load(`600 40px 'JIMFF Cinzel'`, 'JECHEON 2026').catch(() => undefined),
    pic('grain', 'grain.png'), pic('burst', 'burst-b.webp'), pic('paper', 'ticket-paper.jpg'),
    loadTicketFonts(),
  ])
}

/** 찍은 날 — 2026.12.23. 늘 한국 시간(2026-12-22: 부스 PC 시간대가 한국이 아니라 오후 3시 사진이 전날 날짜로 찍혔다) */
export function printDate(ts = Date.now()): string {
  return new Date(ts + 9 * 3600_000).toISOString().slice(0, 10).replaceAll('-', '.')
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

export function label(ctx: Ctx, value: string, x: number, y: number, size: number, color: string, align: CanvasTextAlign, spacing = 0, weight = 500, family = `'${JIMFF_FONT}', Pretendard, sans-serif`) {
  ctx.save()
  ctx.font = `${weight} ${size}px ${family}`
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
  const right = PW - SIDE
  if (!qr) return right
  const block = qrBlock(ctx, qr, right - 6, qrBottom())
  return block.x - 28
}

/** 아래 두 QR — 왼쪽 사주 풀이 · 오른쪽 관상 풀이(없는 쪽은 비운다) */
export interface JimffQrPair { pair: true; left: { qr: StripQr; label: string } | null; right: { qr: StripQr; label: string } | null }
export const isQrPair = (q: StripQr | JimffQrPair | null): q is JimffQrPair => Boolean(q && 'pair' in q)

export interface JimffPrintInput {
  frame: JimffFrame
  shots: HTMLCanvasElement[]
  /** 찍은 시각 — 날짜 */
  at: number
  /** AI 시상식(운영계획(안) 07) — 있으면 아래 띠가 「JIMFFLEX AWARDS」 · 날짜 · 시즌 · 수상 부문 · 심사평 */
  award?: { title: string; review: string; band: string; ai: boolean } | null
  /** 아래 QR 둘(사주 · 관상) 자리를 비운 넓은 띠로 — 폰 저장본(QR 없이)도 인화본과 같은 모양이 되게 */
  pair?: boolean
}

/** AI 시상식 띠가 있을 때 사진이 끝나는 곳 — 띠가 네 줄이라 사진을 조금 줄인다 */
const awardPhotoBottom = () => fromBottom(310)

/**
 * 인화본에서 index 번째 컷이 들어가는 칸의 가로 ÷ 세로 · 세로 자르기 자리(cover 의 focusY) — 무대 TV 의 카메라 칸이 인화될 모양 그대로 보이게(2026-12-20 사용자).
 * drawPhotos 와 같은 셈: award 는 AI 시상식 띠(사진이 조금 짧아진다), wide 는 가로 카메라(종이를 눕힌 6×4)
 */
export function photoSlot(frame: JimffFrame, cuts: number, award: boolean, wide: boolean, index = 0): { aspect: number; focusY: number } {
  // award: AI 시상식 띠 또는 QR 둘(사주 · 관상) — 둘 다 넓은 띠
  const pw = wide ? PRINT_H : PRINT_W, ph = wide ? PRINT_W : PRINT_H
  const photoH = ph - (award ? 310 : 222) - TOP
  const photoW = pw - SIDE * 2
  const n = frame === 'B' ? Math.max(1, Math.min(4, cuts)) : 1
  if (n === 1) return { aspect: photoW / photoH, focusY: 0.4 }
  const colW = (photoW - GAP) / 2, rowH = (photoH - GAP) / 2
  if (n === 2) return { aspect: colW / photoH, focusY: 0.4 }
  if (n === 3 && index === 2) return { aspect: photoW / rowH, focusY: WIDE_FOCUS_Y }
  return { aspect: colW / rowH, focusY: 0.4 }
}

/** 사진 칸 — B 는 2×2(2컷 나란히 · 3컷 위 둘 + 아래 하나), A · C 는 한 장 */
function drawPhotos(ctx: Ctx, frame: JimffFrame, shots: HTMLCanvasElement[], bottomY: number) {
  const photoH = bottomY - TOP
  const photoW = PW - SIDE * 2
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

/** 크림 입체 글자(무대 화면 큰 글자와 같은 모양) — 가는 크림 줄 · 짙은 빨강 일곱 겹 · 크림 면. 돌려주는 값은 글자 폭 */
export function emboss(ctx: Ctx, value: string, x: number, y: number, size: number, align: CanvasTextAlign = 'left', spacing = 0, maxW = Infinity) {
  ctx.save()
  ctx.textAlign = align
  ctx.textBaseline = 'middle'
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${spacing}px`
  // maxW 를 주면 넘칠 때 글자를 줄인다(겹 그림자도 글자 크기에 맞춰 같이 준다)
  ctx.font = `800 ${size}px ${DISPLAY}`
  while (size > 16 && ctx.measureText(value).width > maxW) { size -= 1; ctx.font = `800 ${size}px ${DISPLAY}` }
  const at = (k: number) => [x + 0.0078 * k * size, y + 0.0115 * k * size] as const
  ctx.fillStyle = 'rgba(248, 239, 221, 0.62)'; ctx.fillText(value, ...at(7))
  ctx.fillStyle = DEEP
  for (let k = 6; k >= 1; k--) ctx.fillText(value, ...at(k))
  const face = ctx.createLinearGradient(0, y - size / 2, 0, y + size / 2)
  face.addColorStop(0, '#fffaf0'); face.addColorStop(0.55, '#f6ead3'); face.addColorStop(1, '#e6d5b4')
  ctx.fillStyle = face
  ctx.fillText(value, x, y)
  const width = ctx.measureText(value).width
  ctx.restore()
  return width
}

/**
 * 종이 질감 — grain.png(흰 · 검은 점)를 scale 배로 키워 깐다. 두 크기를 겹쳐 고르지 않은 필름 입자처럼.
 * 화면(1920px TV)에서 1배로 보이는 입자가 4×6(300dpi)에서는 3배쯤이어야 같은 크기로 보인다
 */
export function grainOver(ctx: Ctx, x: number, y: number, w: number, h: number, alpha = 0.75, scale = 3) {
  if (!art.grain) return
  ctx.save()
  ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  for (const [k, a, shift] of [[scale, 0.9, 0], [scale * 1.7, 0.55, 97]] as const) {
    const pattern = ctx.createPattern(art.grain, 'repeat')
    if (!pattern) continue
    pattern.setTransform(new DOMMatrix().translate(shift, shift * 0.6).scale(k))
    ctx.globalAlpha = alpha * a
    ctx.fillStyle = pattern
    ctx.fillRect(x, y, w, h)
  }
  ctx.restore()
}

/** 붉은 벨벳 바탕 + 종이 질감 — C 는 짙은 와인 */
export function velvet(ctx: Ctx, wine: boolean, h = PH) {
  const g = ctx.createRadialGradient(PW / 2, Math.min(h, PH) * 0.44, 0, PW / 2, Math.min(h, PH) * 0.44, Math.max(PW, Math.min(h, PH)) * 0.72)
  const stops = wine ? ['#7c0d18', '#640a14', '#4a0710', '#32040a'] : ['#c61c2a', '#ad1522', '#860d18', '#5b0811']
  ;[0, 0.38, 0.7, 1].forEach((at, i) => g.addColorStop(at, stops[i]))
  ctx.fillStyle = g; ctx.fillRect(0, 0, PW, h)
  // 가장자리를 조금 더 어둡게(필름 비네트) — 벨벳이 평평한 빨강으로 보이지 않게
  const v = ctx.createRadialGradient(PW / 2, h / 2, Math.min(PW, h) * 0.35, PW / 2, h / 2, Math.hypot(PW, h) * 0.62)
  v.addColorStop(0, 'rgba(20, 0, 4, 0)'); v.addColorStop(1, 'rgba(20, 0, 4, 0.32)')
  ctx.fillStyle = v; ctx.fillRect(0, 0, PW, h)
  grainOver(ctx, 0, 0, PW, h)
}

function sparkle(ctx: Ctx, img: HTMLImageElement | undefined, cx: number, cy: number, w: number) {
  if (!img) return
  const h = (w * img.height) / img.width
  ctx.save(); ctx.globalCompositeOperation = 'screen'; ctx.drawImage(img, cx - w / 2, cy - h / 2, w, h); ctx.restore()
}

/** 사진 칸 테두리 — 크림 띠 + 바깥 금색 가는 줄(무대 화면 사진 틀과 같은 모양) */
function frameLines(ctx: Ctx, frame: JimffFrame, shots: number, bottomY: number) {
  const photoW = PW - SIDE * 2, photoH = bottomY - TOP
  const boxes: [number, number, number, number][] = []
  const n = frame === 'B' ? Math.max(1, Math.min(4, shots)) : 1
  const colW = (photoW - GAP) / 2, rowH = (photoH - GAP) / 2, right = SIDE + colW + GAP, lower = TOP + rowH + GAP
  if (n === 1) boxes.push([SIDE, TOP, photoW, photoH])
  else if (n === 2) boxes.push([SIDE, TOP, colW, photoH], [right, TOP, colW, photoH])
  else {
    boxes.push([SIDE, TOP, colW, rowH], [right, TOP, colW, rowH])
    if (n === 3) boxes.push([SIDE, lower, photoW, rowH])
    else boxes.push([SIDE, lower, colW, rowH], [right, lower, colW, rowH])
  }
  ctx.save()
  ctx.strokeStyle = CREAM; ctx.lineWidth = 8
  for (const [x, y, w, h] of boxes) ctx.strokeRect(x + 4, y + 4, w - 8, h - 8)
  ctx.strokeStyle = 'rgba(239, 193, 99, 0.85)'; ctx.lineWidth = 2
  ctx.strokeRect(SIDE - 14, TOP - 14, photoW + 28, photoH + 28)
  ctx.restore()
}

/** AI 시상식 띠 — 「JIMFFLEX AWARDS」 / 날짜 · 시즌 / ■ 수상 부문 / AI 심사위원 · 심사평 (견본: 운영계획(안) 10쪽) */
function drawAwardBand(ctx: Ctx, award: NonNullable<JimffPrintInput['award']>, date: string, qr: StripQr | null) {
  const x = SIDE + 8
  const end = placeQr(ctx, qr)
  const maxW = end - x - 12
  emboss(ctx, AWARD_TITLE, x, fromBottom(254), 40, 'left', 2, maxW)
  fitLabel(ctx, `${date} · ${award.band}`, x, fromBottom(202), 22, maxW, GOLD, 500)
  ctx.save(); ctx.fillStyle = GOLD; ctx.translate(x + 9, fromBottom(154)); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore()
  fitLabel(ctx, award.title, x + 32, fromBottom(154), 36, maxW - 32, CREAM, 700)
  // 심사평 — 흐린 22px 는 4×6 에서 겨우 읽혀 크림색 26px 로(2026-12-18 점검 D-4)
  fitLabel(ctx, `${award.ai ? 'AI 심사위원' : '심사평'} · ${award.review}`, x, fromBottom(104), 26, maxW, CREAM, 400)
}

/** QR 둘 — 아래 양 끝에, 그 위에 이름 한 줄. 돌려주는 값은 가운데 글자가 쓸 수 있는 왼쪽 · 오른쪽 끝 */
function placeQrPair(ctx: Ctx, qrs: JimffQrPair | null): { x0: number; x1: number } {
  const edge = SIDE + 6
  // QR 이 하나도 없어도(폰 저장본) 같은 자리를 비운다 — 인화본과 폰 저장본의 글자 자리가 같게
  const span = 124
  for (const side of ['left', 'right'] as const) {
    const it = qrs?.[side]
    if (!it) continue
    const right = side === 'left' ? edge + (it.qr.size * Math.max(2, Math.floor(112 / it.qr.size))) : PW - edge
    const block = qrBlock(ctx, it.qr, right, qrBottom())
    label(ctx, it.label, block.x + block.size / 2, block.y - 24, 24, CREAM, 'center', 0, 700)
  }
  return { x0: edge + span + 26, x1: PW - edge - span - 26 }
}

/** 가운데 맞춤 한 줄 — 넘치면 글자를 줄인다 */
function fitCenter(ctx: Ctx, value: string, cx: number, y: number, size: number, maxW: number, color: string, weight = 500, family = `'${JIMFF_FONT}', Pretendard, sans-serif`, spacing = 0) {
  let px = size
  ctx.save()
  ;(ctx as Ctx & { letterSpacing?: string }).letterSpacing = `${spacing}px`
  for (; px > 14; px -= 1) {
    ctx.font = `${weight} ${px}px ${family}`
    if (ctx.measureText(value).width <= maxW) break
  }
  ctx.restore()
  return label(ctx, value, cx, y, px, color, 'center', spacing, weight, family)
}

/** QR 둘 띠 — AI 시상식이면 「JIMFFLEX AWARDS」 · 날짜 · 수상 부문 · 심사평, 아니면 JIMFFLEX · 영화제 이름 · 날짜. 모두 가운데 */
function drawPairBand(ctx: Ctx, award: JimffPrintInput['award'], date: string, qrs: JimffQrPair | null, wideNote: string) {
  const { x0, x1 } = placeQrPair(ctx, qrs)
  const cx = PW / 2, maxW = x1 - x0
  if (award) {
    emboss(ctx, AWARD_TITLE, cx, fromBottom(262), 40, 'center', 2, maxW)
    fitCenter(ctx, `${date} · ${award.band}`, cx, fromBottom(210), 22, maxW, GOLD, 500)
    const titleW = fitCenter(ctx, award.title, cx + 16, fromBottom(160), 36, maxW - 40, CREAM, 700)
    ctx.save(); ctx.fillStyle = GOLD; ctx.translate(cx + 16 - titleW / 2 - 24, fromBottom(160)); ctx.rotate(Math.PI / 4); ctx.fillRect(-7, -7, 14, 14); ctx.restore()
    fitCenter(ctx, `${award.ai ? 'AI 심사위원' : '심사평'} · ${award.review}`, cx, fromBottom(110), 25, maxW, CREAM, 400)
    return
  }
  emboss(ctx, 'JIMFFLEX', cx, fromBottom(212), 66, 'center', 3)
  fitCenter(ctx, 'JECHEON INTERNATIONAL MUSIC & FILM FESTIVAL', cx, fromBottom(150), 15, maxW, GOLD, 600, LATIN, 2)
  fitCenter(ctx, `${date} · ${wideNote}`, cx, fromBottom(108), 24, maxW, CREAM, 600, LATIN, 3)
}

/** 인화본 한 장 — qr 이 있으면 오른쪽 아래에(인쇄본), 없으면 폰 저장본. QR 둘(사주 · 관상)이면 양 끝 */
export function renderJimffPrint({ frame, shots, at, award = null, pair = false }: JimffPrintInput, qr: StripQr | JimffQrPair | null = null): HTMLCanvasElement {
  const canvas = document.createElement('canvas')
  // 가로 카메라 컷이면 눕힌 종이
  const wide = Boolean(shots[0] && shots[0].width > shots[0].height)
  PW = wide ? PRINT_H : PRINT_W; PH = wide ? PRINT_W : PRINT_H
  canvas.width = PW; canvas.height = PH
  const ctx = canvas.getContext('2d')!
  const date = printDate(at)
  const paired = pair || isQrPair(qr)
  const bottomY = award || paired ? awardPhotoBottom() : photoBottom()

  velvet(ctx, frame === 'C')
  drawPhotos(ctx, frame, shots, bottomY)
  frameLines(ctx, frame, shots.length, bottomY)
  if (paired) { drawPairBand(ctx, award, date, isQrPair(qr) ? qr : null, frame === 'B' ? 'JIMFF 2026 WINTER' : 'NOW SHOWING'); return canvas }
  const single = isQrPair(qr) ? null : qr
  if (award) { drawAwardBand(ctx, award, date, single); return canvas }

  const end = placeQr(ctx, single)
  const x = SIDE + 8
  const titleW = emboss(ctx, 'JIMFFLEX', x, fromBottom(148), 62, 'left', 2)
  label(ctx, 'JECHEON INTERNATIONAL MUSIC & FILM FESTIVAL', x, fromBottom(88), 16, GOLD, 'left', 3, 600, LATIN)
  label(ctx, date, end, fromBottom(148), 30, GOLD, 'right', 3, 600, LATIN)
  label(ctx, frame === 'B' ? 'JIMFF 2026 WINTER' : 'NOW SHOWING', end, fromBottom(88), 16, GOLD, 'right', 3, 600, LATIN)
  // 제목과 날짜 사이 금빛 불꽃 하나(QR 이 있으면 자리가 좁아 작게)
  const gap = end - 190 - (x + titleW)
  if (gap > 90) sparkle(ctx, art.burst, (x + titleW + end - 190) / 2, fromBottom(136), Math.min(130, gap - 20))
  return canvas
}
