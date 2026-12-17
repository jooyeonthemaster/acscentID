// COLOR!(catalog 'color' — tone-event.ts) 결과지 — 4×6 세로(1200×1800) · 가로(1800×1200) 두 가지, 300dpi.
// 모양(2026-12-17 사용자 「색만 바뀌었잖아. 행사 배너나 웹 레퍼런스를 찾아 어울리게」): 행사 배너(「199.99 AI퍼스털컬러 진단 배너.ai」)의 말투 그대로 —
//   하늘색 바탕 · 검정 말풍선 안 노란 굵은 글자(배너 「AI 퍼스널컬러 진단」) · 손그림 별 · 점 · 꼬불선 · 행사명 그림(흰 글자 + 검정 1999) · 흰 로고.
//   그 위에 스티커처럼: 흰 테두리 사진(살짝 기울임 · 검정 그림자) + 노란 별 딱지 「BEST」, 검정 테두리 흰 카드(어울리는 색 동그라미 · 측정 · 메이크업 · 헤어 · 피할 색 · 코디), QR 스티커 + 「SCAN ME!」 말풍선.
//   제목 글꼴은 배너 글자에 가장 가까운 Bagel Fat One(public/fonts/ui/bagel-fat-one, OFL), 나머지는 Pretendard.
// 종이 끝이 잘린다 — 드라이버가 원판을 3~4% 키워 긴 변 쪽 끝 6~7mm(약 80px) · 짧은 변 쪽 4mm(약 47px)(strip-print.ts 머리말).
// 바탕이 한 가지 색이라 잘려도 그림이 끊기지 않는다. 글자 · QR 은 모두 그 안쪽에 든다. QR 은 확대 없이 종이 픽셀로.
// 이 파일은 next/font 를 부르지 않는다 — 따로 묶어 Chrome 에서 여덟 유형을 바로 그려 볼 수 있게(design-review/tone-event-art/tools).

import { personalColorType } from '@/lib/kiosk/color-types'
import { TONE_TYPES } from '@/lib/booth/programs/tone'
import { TONE_CARD, TONE_EVENT, type ToneScores } from '@/lib/booth/programs/tone-event'
import { drawPrintQr, PRINT_QR_BOX } from '@/lib/print-qr'
import type { PersonalColorTypeId } from '@/types/analysis'
import type { StripQr } from './strip-print'

export interface ToneEventArt { name: HTMLImageElement | null; logo: HTMLImageElement | null }
export type ToneCardLayout = 'portrait' | 'landscape'
export interface ToneCardInput {
  typeId: PersonalColorTypeId
  scores: ToneScores | null
  /** 이 사람에게서 잰 근거 한 줄 — 없으면 유형 설명 */
  basis?: string | null
  serial: number
  /** 대표 컷 — AI 화보 또는 찍은 사진 */
  shot: HTMLCanvasElement
  /** 투명 배경 사람(있으면 대표 색 바탕 위에) */
  person: HTMLCanvasElement | null
  /** 받기 QR — 'slot': 미리보기(자리만), null: QR 없이(저장 실패 · 늦음) */
  qr: StripQr | 'slot' | null
  /** 행사명 그림 · 로고(loadToneEventArt) — 없으면 받아 둔 것, 그것도 없으면 글자로 */
  art?: ToneEventArt | null
  date?: Date
}

type Ctx = CanvasRenderingContext2D
const K = 'Pretendard, sans-serif'
const FAT_NAME = 'COLOR Bagel'
const FAT = `'${FAT_NAME}', Pretendard, sans-serif`
const FAT_SRC = '/fonts/ui/bagel-fat-one/400.woff2'
// 배너에서 잰 색 — 하늘색 바탕 · 검정 · 말풍선 노랑 · 흰 글자
const SKY = TONE_EVENT.sky, BLACK = '#111111', YELLOW = '#FFF554', WHITE = '#ffffff', SOFT = '#5d6273', LINE = 'rgba(17, 17, 17, 0.14)'

// ───────── 작은 그리기 ─────────

function say(ctx: Ctx, value: string, x: number, y: number, size: number, weight: number, color: string, { align = 'left' as CanvasTextAlign, track = 0, maxW = 0, font = K } = {}): number {
  ctx.save()
  let s = size
  for (;;) {
    ctx.font = font === K ? `${weight} ${s}px ${K}` : `${s}px ${font}`
    ctx.letterSpacing = `${(track * s) / size}px`
    if (!maxW || ctx.measureText(value).width <= maxW || s <= size * 0.55) break
    s -= 1
  }
  ctx.fillStyle = color; ctx.textAlign = align; ctx.textBaseline = 'alphabetic'
  const w = ctx.measureText(value).width
  ctx.fillText(value, align === 'right' ? x + (track * s) / size : x, y)
  ctx.restore()
  return align === 'right' ? w : w - (track * s) / size
}
/** 굵은 제목 글자(Bagel Fat One) */
const fat = (ctx: Ctx, value: string, x: number, y: number, size: number, color: string, o: { align?: CanvasTextAlign; track?: number; maxW?: number } = {}) => say(ctx, value, x, y, size, 400, color, { ...o, font: FAT })

/** 동그라미 색 — 검정 외곽선(배너 그림처럼) */
function dot(ctx: Ctx, cx: number, cy: number, r: number, hex: string, line = 2.5) {
  ctx.save()
  ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = hex; ctx.fill()
  ctx.lineWidth = line; ctx.strokeStyle = BLACK; ctx.stroke()
  ctx.restore()
}

/** 줄 나누기(어절) — maxLines 안에 들 때까지 글자를 줄인다. 두 줄이면 길이를 고르게 */
function lines(ctx: Ctx, value: string, maxW: number, size: number, weight: number, maxLines: number): { size: number; rows: string[] } {
  for (let s = size; ; s -= 1) {
    ctx.font = `${weight} ${s}px ${K}`
    const rows: string[] = []
    let row = ''
    for (const word of value.split(' ')) {
      const next = row ? `${row} ${word}` : word
      if (row && ctx.measureText(next).width > maxW) { rows.push(row); row = word } else row = next
    }
    if (row) rows.push(row)
    if (rows.length === 2) {
      const words = value.split(' ')
      let best = rows, widest = Infinity
      for (let i = 1; i < words.length; i++) {
        const a = words.slice(0, i).join(' '), b = words.slice(i).join(' ')
        const m = Math.max(ctx.measureText(a).width, ctx.measureText(b).width)
        if (m <= maxW && m < widest) { widest = m; best = [a, b] }
      }
      return { size: s, rows: best }
    }
    if (rows.length <= maxLines || s <= size * 0.7) return { size: s, rows }
  }
}

// ───────── 배너 손그림 ─────────

/** 네 갈래 반짝이 별(배너 「1999」 옆 별) */
function sparkle(ctx: Ctx, cx: number, cy: number, r: number, color = BLACK) {
  const k = r * 0.14
  ctx.save(); ctx.fillStyle = color; ctx.beginPath()
  ctx.moveTo(cx, cy - r)
  ctx.quadraticCurveTo(cx + k, cy - k, cx + r, cy); ctx.quadraticCurveTo(cx + k, cy + k, cx, cy + r)
  ctx.quadraticCurveTo(cx - k, cy + k, cx - r, cy); ctx.quadraticCurveTo(cx - k, cy - k, cx, cy - r)
  ctx.fill(); ctx.restore()
}
/** 점 무리(배너 왼쪽 · 오른쪽 점들) */
function dots(ctx: Ctx, x: number, y: number, s: number, color = BLACK) {
  ctx.save(); ctx.fillStyle = color
  ;[[0, 0, 1], [1.6, -0.5, 0.8], [3.1, 0.1, 1.1], [0.6, 1.5, 0.9], [2.3, 1.4, 0.7]].forEach(([dx, dy, k]) => { ctx.beginPath(); ctx.ellipse(x + dx * s, y + dy * s, s * 0.42 * k, s * 0.3 * k, -0.4, 0, Math.PI * 2); ctx.fill() })
  ctx.restore()
}
/** 바깥으로 튀는 세 줄(배너 「1999」 오른쪽 위) */
function burst(ctx: Ctx, x: number, y: number, len: number, angle: number, color = BLACK) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = len * 0.16; ctx.lineCap = 'round'
  ;[-0.55, 0, 0.55].forEach((d) => { const a = angle + d; ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * len * 0.35, y + Math.sin(a) * len * 0.35); ctx.lineTo(x + Math.cos(a) * len, y + Math.sin(a) * len); ctx.stroke() })
  ctx.restore()
}
/** 꼬불선(배너 사람 그림 옆 꼬불꼬불) */
function squiggle(ctx: Ctx, x: number, y: number, w: number, h: number, color = BLACK) {
  ctx.save(); ctx.strokeStyle = color; ctx.lineWidth = Math.max(3, h * 0.16); ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  ctx.beginPath()
  const n = 4
  for (let i = 0; i <= n * 12; i++) {
    const t = i / (n * 12), px = x + t * w + Math.cos(t * n * Math.PI * 2) * h * 0.35, py = y + Math.sin(t * n * Math.PI * 2) * h * 0.5
    if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py)
  }
  ctx.stroke(); ctx.restore()
}

/** 검정 말풍선(배너 가운데) — 둥근 덩어리 + 꼬리 끝(tip). base 는 꼬리가 몸에 붙는 자리 */
function bubble(ctx: Ctx, x: number, y: number, w: number, h: number, tip: [number, number], base: [number, number], color = BLACK, half = Math.min(w, h) * 0.14) {
  const r = Math.min(w, h) * 0.46
  ctx.save(); ctx.fillStyle = color
  ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill()
  // 꼬리 — 배너처럼 굽은 칼 모양. 몸에 붙는 쪽 폭은 꼬리 방향에 수직으로 벌린다(아래 · 옆 어느 쪽으로 뻗어도 같은 굵기)
  const [bx, by] = base, [tx, ty] = tip
  const len = Math.hypot(tx - bx, ty - by) || 1, dx = (tx - bx) / len, dy = (ty - by) / len, nx = -dy, ny = dx
  ctx.beginPath()
  ctx.moveTo(bx + nx * half, by + ny * half)
  ctx.quadraticCurveTo(bx + (tx - bx) * 0.5 + nx * half * 0.2, by + (ty - by) * 0.5 + ny * half * 0.2, tx, ty)
  ctx.quadraticCurveTo(bx + (tx - bx) * 0.35 - nx * half * 0.9, by + (ty - by) * 0.35 - ny * half * 0.9, bx - nx * half * 1.4, by - ny * half * 1.4)
  ctx.closePath(); ctx.fill()
  ctx.restore()
}

/** 검정 테두리 흰 카드 + 검정 그림자(스티커) */
function card(ctx: Ctx, x: number, y: number, w: number, h: number, r = 28, shadow = 10) {
  ctx.save()
  ctx.fillStyle = BLACK; ctx.beginPath(); ctx.roundRect(x + shadow, y + shadow, w, h, r); ctx.fill()
  ctx.fillStyle = WHITE; ctx.beginPath(); ctx.roundRect(x, y, w, h, r); ctx.fill()
  ctx.lineWidth = 4; ctx.strokeStyle = BLACK; ctx.stroke()
  ctx.restore()
}

/** 노란 별 딱지(뾰족 14개) — 가운데 글 두 줄 */
function starBadge(ctx: Ctx, cx: number, cy: number, r: number, top: string, bottom: string, angle = 0.18) {
  ctx.save(); ctx.translate(cx, cy); ctx.rotate(angle)
  ctx.beginPath()
  const n = 14
  for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * Math.PI * 2, rr = i % 2 ? r * 0.82 : r; if (i) ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr); else ctx.moveTo(rr, 0) }
  ctx.closePath(); ctx.fillStyle = YELLOW; ctx.fill(); ctx.lineWidth = 4; ctx.strokeStyle = BLACK; ctx.stroke()
  fat(ctx, top, 0, -r * 0.04, r * 0.36, BLACK, { align: 'center' })
  say(ctx, bottom, 0, r * 0.36, r * 0.21, 900, BLACK, { align: 'center', maxW: r * 1.45 })
  ctx.restore()
}

/** 사람(머리끝 · 가운데) — 작게 줄여 불투명한 칸을 센다 */
function personBox(person: HTMLCanvasElement): { top: number; cx: number } {
  const W = 72, H = 96
  const c = document.createElement('canvas'); c.width = W; c.height = H
  const g = c.getContext('2d', { willReadFrequently: true })!
  g.drawImage(person, 0, 0, W, H)
  const d = g.getImageData(0, 0, W, H).data
  let top = -1, sx = 0, n = 0
  for (let y = 0; y < H; y++) {
    let row = 0
    for (let x = 0; x < W; x++) if (d[(y * W + x) * 4 + 3] > 128) { row++; if (top >= 0 && y < top + H * 0.22) { sx += x; n++ } }
    if (top < 0 && row >= 3) { top = y; y-- } // 첫 줄을 찾으면 그 줄부터 머리 가운데를 센다
  }
  return { top: top < 0 ? 0.1 : top / H, cx: n ? (sx / n + 0.5) / W : 0.5 }
}

/** 대표 컷을 칸에 — 사람만 있으면 대표 색 바탕, 머리끝이 칸 위에서 headroom 쯤 오게 */
function portrait(ctx: Ctx, input: ToneCardInput, hex: string, x: number, y: number, w: number, h: number, headroom: number) {
  const src = input.person ?? input.shot, SW = src.width, SH = src.height
  const fit = Math.max(w / SW, h / SH)
  const sw = w / fit, sh = h / fit
  const b = input.person ? personBox(input.person) : { top: 0.08, cx: 0.5 }
  const sx = Math.max(0, Math.min(SW - sw, b.cx * SW - sw / 2))
  const sy = Math.max(0, Math.min(SH - sh, b.top * SH - headroom * sh))
  ctx.save(); ctx.beginPath(); ctx.rect(x, y, w, h); ctx.clip()
  ctx.fillStyle = hex; ctx.fillRect(x, y, w, h)
  ctx.drawImage(src, sx, sy, sw, sh, x, y, w, h)
  ctx.restore()
}

const dateLine = (d: Date) => `${d.getFullYear()}.${String(d.getMonth() + 1).padStart(2, '0')}.${String(d.getDate()).padStart(2, '0')}`
const serialText = (n: number) => `NO.${String(n % 10000).padStart(4, '0')}`
const heroOf = (typeId: PersonalColorTypeId) => { const t = TONE_TYPES[typeId]; return { hex: personalColorType(typeId).best[t.four[0]], name: t.bestNames[t.four[0]] } }

// ───────── 칸들 ─────────

/** 사진 스티커 — 흰 테두리 · 살짝 기울임 · 검정 그림자. (x, y, w, h)는 테두리 포함 바깥 크기. 노란 별 딱지는 bestBadge 로 맨 나중에(카드 위로) */
function photoSticker(ctx: Ctx, input: ToneCardInput, x: number, y: number, w: number, h: number, angle: number) {
  const hero = heroOf(input.typeId), pad = Math.round(w * 0.04)
  ctx.save(); ctx.translate(x + w / 2, y + h / 2); ctx.rotate(angle)
  ctx.fillStyle = BLACK; ctx.fillRect(-w / 2 + 12, -h / 2 + 14, w, h)
  ctx.fillStyle = WHITE; ctx.fillRect(-w / 2, -h / 2, w, h)
  portrait(ctx, input, hero.hex, -w / 2 + pad, -h / 2 + pad, w - pad * 2, h - pad * 2, 0.1)
  ctx.lineWidth = 4; ctx.strokeStyle = BLACK; ctx.strokeRect(-w / 2, -h / 2, w, h)
  ctx.restore()
}
/** 사진 스티커 오른쪽 아래 노란 별 딱지 「BEST · 대표 색」 */
function bestBadge(ctx: Ctx, input: ToneCardInput, x: number, y: number, w: number, h: number, r: number) {
  starBadge(ctx, x + w - r * 0.55, y + h - r * 0.75, r, 'BEST', heroOf(input.typeId).name)
}

/** 말풍선 속 유형 — 작은 머리글 · 아주 큰 노란 유형 이름 · 영문 · 톤 */
function bubbleText(ctx: Ctx, input: ToneCardInput, cx: number, top: number, w: number, nameSize: number, s: number) {
  const t = TONE_TYPES[input.typeId], c = TONE_CARD[input.typeId]
  say(ctx, '나의 퍼스널 컬러는', cx, top + 34 * s, 32 * s, 800, WHITE, { align: 'center' })
  fat(ctx, t.ko, cx, top + 34 * s + nameSize * 1.02, nameSize, YELLOW, { align: 'center', maxW: w })
  say(ctx, `${c.en}  ·  ${c.chips.join('  ·  ')}`, cx, top + 34 * s + nameSize * 1.02 + 54 * s, 25 * s, 800, WHITE, { align: 'center', track: 2 * s, maxW: w })
}

/** 카드 머리 — 굵은 영문 + 한글 */
function cardHead(ctx: Ctx, en: string, ko: string, x: number, y: number, size: number) {
  const w = fat(ctx, en, x, y, size, BLACK)
  say(ctx, ko, x + w + size * 0.4, y - size * 0.04, size * 0.62, 800, SOFT)
}

/** 어울리는 색 — 검정 외곽선 동그라미 + 이름. 대표 색은 노란 밑칠 이름 + 반짝이 별 */
function swatches(ctx: Ctx, typeId: PersonalColorTypeId, x: number, y: number, w: number, cols: number, rowH: number, r: number, nameSize: number) {
  const best = personalColorType(typeId).best, names = TONE_TYPES[typeId].bestNames, hero = TONE_TYPES[typeId].four[0]
  const cw = w / cols
  best.forEach((hex, i) => {
    const cx = x + (i % cols) * cw + cw / 2, cy = y + Math.floor(i / cols) * rowH + r
    dot(ctx, cx, cy, r, hex, 3.5)
    const ny = cy + r + nameSize * 1.35
    if (i === hero) {
      ctx.save(); ctx.font = `900 ${nameSize}px ${K}`
      const tw = Math.min(ctx.measureText(names[i]).width, cw - 8)
      ctx.restore()
      ctx.fillStyle = YELLOW; ctx.fillRect(cx - tw / 2 - 6, ny - nameSize * 0.78, tw + 12, nameSize * 1.06)
      sparkle(ctx, cx + r * 0.86, cy - r * 0.86, r * 0.42)
    }
    say(ctx, names[i], cx, ny, nameSize, i === hero ? 900 : 700, BLACK, { align: 'center', maxW: cw - 8 })
  })
}

interface RowBox { x: number; y: number; w: number; h: number; size: number }

/** 카드 속 줄 목록 — 왼쪽 검정 알약 이름(노란 글자), 오른쪽 내용, 줄 사이 가는 줄 */
function rows(ctx: Ctx, list: [string, (b: RowBox) => void][], x: number, y: number, w: number, h: number, labelW: number, size: number) {
  list.forEach(([label, draw], i) => {
    const ry = y + i * h, ph = h * 0.62, py = ry + (h - ph) / 2
    ctx.save(); ctx.font = `${size * 0.82}px ${FAT}`
    const pw = Math.min(labelW - 14, ctx.measureText(label).width + ph * 0.9)
    ctx.restore()
    ctx.fillStyle = BLACK; ctx.beginPath(); ctx.roundRect(x, py, pw, ph, ph / 2); ctx.fill()
    fat(ctx, label, x + pw / 2, py + ph / 2 + size * 0.3, size * 0.82, YELLOW, { align: 'center', maxW: pw - ph * 0.5 })
    draw({ x: x + labelW, y: ry, w: w - labelW, h, size })
    if (i < list.length - 1) { ctx.fillStyle = LINE; ctx.fillRect(x, ry + h - 1, w, 2) }
  })
}

/** 작은 영문 이름(LIP 등) + 점 + 글 — 오른쪽 끝을 넘지 않게 */
function swatchLine(ctx: Ctx, b: RowBox, x: number, right: number, en: string, colors: string[], label: string) {
  const cy = b.y + b.h / 2, r = b.size * 0.42, base = cy + b.size * 0.36
  let cx = x
  if (en) cx += say(ctx, en, cx, cy + b.size * 0.26, b.size * 0.62, 900, SOFT, { track: b.size * 0.12 }) + b.size * 0.55
  colors.forEach((hex, i) => dot(ctx, cx + r + i * r * 1.55, cy, r, hex))
  cx += r * 2 + (colors.length - 1) * r * 1.55 + b.size * 0.5
  say(ctx, label, cx, base, b.size * 0.92, 700, BLACK, { maxW: right - cx })
}

function measureRow(ctx: Ctx, input: ToneCardInput, b: RowBox) {
  const t = TONE_CARD[input.typeId].typical, sc = input.scores
  const items: [string, number | null, number][] = [
    ['온도', sc?.warmth ?? null, sc?.warmth ?? t.warmth],
    ['명도', sc?.brightness ?? null, sc?.brightness ?? t.brightness],
    ['선명도', sc?.clarity ?? null, sc?.clarity ?? t.clarity],
    ['대비', sc?.contrast ?? null, sc?.contrast ?? t.contrast],
  ]
  const cw = b.w / 4, base = b.y + b.h * 0.47
  items.forEach(([label, value, place], i) => {
    const x = b.x + i * cw, w = cw - b.size * 1.1
    say(ctx, label, x, base, b.size * 0.84, 800, SOFT)
    fat(ctx, value === null ? '—' : String(value), x + w, base + b.size * 0.08, b.size * 1.1, BLACK, { align: 'right' })
    const th = Math.max(8, b.size * 0.4), ty = base + b.size * 0.3
    ctx.save()
    ctx.beginPath(); ctx.roundRect(x, ty, w, th, th / 2); ctx.fillStyle = WHITE; ctx.fill()
    ctx.save(); ctx.clip(); ctx.fillStyle = SKY; ctx.fillRect(x, ty, (w * Math.max(6, Math.min(96, place))) / 100, th); ctx.restore()
    ctx.lineWidth = 2.5; ctx.strokeStyle = BLACK; ctx.stroke()
    ctx.restore()
  })
}

function avoidRow(ctx: Ctx, typeId: PersonalColorTypeId, b: RowBox) {
  const avoid = personalColorType(typeId).avoid, names = TONE_TYPES[typeId].avoidNames
  const cw = b.w / 4, cy = b.y + b.h / 2, r = b.size * 0.42
  avoid.forEach((hex, i) => {
    const cx = b.x + i * cw + r
    dot(ctx, cx, cy, r, hex)
    ctx.save(); ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(cx - r * 1.05, cy + r * 1.05); ctx.lineTo(cx + r * 1.05, cy - r * 1.05)
    ctx.lineWidth = Math.max(3, b.size * 0.14); ctx.strokeStyle = '#e5322d'; ctx.stroke(); ctx.restore()
    say(ctx, names[i], cx + r + b.size * 0.45, cy + b.size * 0.33, b.size * 0.92, 700, BLACK, { maxW: cw - r * 2 - b.size * 0.8 })
  })
}

function outfitRow(ctx: Ctx, typeId: PersonalColorTypeId, b: RowBox) {
  const o = TONE_CARD[typeId].outfit
  const right = b.x + b.w
  const nw = say(ctx, `#${o.note.replace(/\s+/g, '')}`, right, b.y + b.h / 2 + b.size * 0.32, b.size * 0.8, 800, SOFT, { align: 'right' })
  swatchLine(ctx, b, b.x, right - nw - b.size, '', o.colors, o.label)
}

function detailRows(ctx: Ctx, input: ToneCardInput): [string, (b: RowBox) => void][] {
  const c = TONE_CARD[input.typeId]
  return [
    ['측정', (b) => measureRow(ctx, input, b)],
    ['메이크업', (b) => { swatchLine(ctx, b, b.x, b.x + b.w / 2 - 20, 'LIP', c.lip.colors, c.lip.label); swatchLine(ctx, b, b.x + b.w / 2, b.x + b.w, 'BLUSH', c.blush.colors, c.blush.label) }],
    ['헤어 · 소품', (b) => { swatchLine(ctx, b, b.x, b.x + b.w / 2 - 20, 'HAIR', c.hair.colors, c.hair.label); swatchLine(ctx, b, b.x + b.w / 2, b.x + b.w, 'METAL', c.metal.colors, c.metal.label) }],
    ['피할 색', (b) => avoidRow(ctx, input.typeId, b)],
    ['코디', (b) => outfitRow(ctx, input.typeId, b)],
  ]
}

/** 행사명 그림(흰 글자 + 검정 1999 + 별) — 높이 h, 폭을 돌려준다 */
function eventArt(ctx: Ctx, input: ToneCardInput, x: number, y: number, h: number): number {
  const name = (input.art ?? loadedArt)?.name
  if (name?.naturalWidth) { const w = (h * name.naturalWidth) / name.naturalHeight; ctx.drawImage(name, x, y, w, h); return w }
  fat(ctx, '1999', x, y + h * 0.85, h * 0.5, BLACK)
  say(ctx, TONE_EVENT.name, x, y + h * 0.2, h * 0.1, 800, WHITE)
  return h * 1.1
}

/** 흰 로고(미래가 있다 경기가 있다) — 높이 h */
function logo(ctx: Ctx, input: ToneCardInput, x: number, y: number, h: number) {
  const img = (input.art ?? loadedArt)?.logo
  if (img?.naturalWidth) ctx.drawImage(img, x, y, (h * img.naturalWidth) / img.naturalHeight, h)
}

/** QR 스티커 + 「SCAN ME!」 말풍선 — (right, top)이 QR 스티커 오른쪽 위. QR 은 종이 픽셀 그대로 */
function scanMe(ctx: Ctx, input: ToneCardInput, right: number, top: number, s: number) {
  if (!input.qr) return
  const q = PRINT_QR_BOX, pad = 10, box = q + pad * 2
  const qx = Math.round(right - box), qy = Math.round(top)
  ctx.save()
  ctx.fillStyle = BLACK; ctx.beginPath(); ctx.roundRect(qx + 8, qy + 8, box, box, 18); ctx.fill()
  ctx.fillStyle = WHITE; ctx.beginPath(); ctx.roundRect(qx, qy, box, box, 18); ctx.fill()
  ctx.lineWidth = 4; ctx.strokeStyle = BLACK; ctx.stroke()
  ctx.restore()
  if (input.qr === 'slot') {
    ctx.save(); ctx.strokeStyle = '#9aa3b5'; ctx.lineWidth = 3; ctx.setLineDash([10, 8]); ctx.strokeRect(qx + pad + 6, qy + pad + 6, q - 12, q - 12); ctx.restore()
    say(ctx, 'QR', qx + box / 2, qy + box / 2 + 8, 22, 700, SOFT, { align: 'center' })
  } else drawPrintQr(ctx, input.qr, qx + pad, qy + pad, { radius: 0, ink: BLACK })
  // 말풍선 — 꼬리가 QR 쪽으로
  const bw = 300 * s, bh = 118 * s, bx = qx - bw - 40 * s, by = qy + box / 2 - bh / 2 - 6 * s
  bubble(ctx, bx, by, bw, bh, [qx - 8, qy + box * 0.66], [bx + bw - 34 * s, by + bh * 0.56], BLACK, bh * 0.24)
  fat(ctx, 'SCAN ME!', bx + bw / 2, by + bh * 0.5, 40 * s, YELLOW, { align: 'center' })
  say(ctx, '내 결과를 폰에 저장해요', bx + bw / 2, by + bh * 0.5 + 34 * s, 19 * s, 700, WHITE, { align: 'center' })
}

// ───────── 세로(1200 × 1800) ─────────

function drawPortrait(ctx: Ctx, input: ToneCardInput) {
  const c = TONE_CARD[input.typeId], L = 80, R = 1120
  // 머리 — 행사명 그림 왼쪽, 오른쪽에 「AI 퍼스널컬러 진단 결과지」
  eventArt(ctx, input, L, 82, 214)
  fat(ctx, 'AI 퍼스널컬러', R, 160, 56, BLACK, { align: 'right' })
  fat(ctx, '진단 결과지', R, 228, 56, WHITE, { align: 'right' })
  say(ctx, `${serialText(input.serial)}  ·  ${dateLine(input.date ?? new Date())}`, R, 278, 21, 800, BLACK, { align: 'right', track: 3 })
  sparkle(ctx, 560, 120, 26); dots(ctx, 520, 250, 11); burst(ctx, 640, 196, 44, -0.9)
  // 말풍선 — 꼬리가 아래 사진 쪽으로
  const BY = 322, BH = 330
  bubble(ctx, L, BY, R - L, BH, [L + 250, BY + BH + 50], [L + 300, BY + BH - 6])
  bubbleText(ctx, input, (L + R) / 2, BY + 36, R - L - 120, 150, 1)
  sparkle(ctx, R - 70, BY + 62, 22, YELLOW); sparkle(ctx, L + 88, BY + BH - 70, 14, WHITE)
  // 사진 스티커 · 어울리는 색 카드
  const PY = BY + BH + 58
  photoSticker(ctx, input, L + 10, PY + 8, 432, 552, -0.04)
  const CX = L + 500, CW = R - CX, CH = 524
  card(ctx, CX, PY, CW, CH)
  cardHead(ctx, 'BEST COLORS', '어울리는 색', CX + 30, PY + 62, 36)
  const ln = lines(ctx, input.basis ?? c.line, CW - 60, 24, 700, 2)
  ln.rows.forEach((row, i) => say(ctx, row, CX + 30, PY + 108 + i * ln.size * 1.45, ln.size, 700, SOFT))
  swatches(ctx, input.typeId, CX + 18, PY + 168, CW - 36, 4, 172, 44, 21)
  // 줄 카드
  const IY = PY + CH + 44, IH = 1556 - IY
  card(ctx, L, IY, R - L, IH)
  rows(ctx, detailRows(ctx, input), L + 26, IY + 10, R - L - 52, (IH - 20) / 5, 168, 26)
  // 끝줄 — 로고 · 손그림 · QR
  bestBadge(ctx, input, L + 10, PY + 8, 432, 552, 92)
  const FY = 1572
  logo(ctx, input, L, FY + 30, 104)
  squiggle(ctx, L + 220, FY + 96, 130, 26); dots(ctx, L + 395, FY + 70, 10)
  scanMe(ctx, input, R, FY, 1)
}

// ───────── 가로(1800 × 1200) ─────────

function drawLandscape(ctx: Ctx, input: ToneCardInput) {
  const c = TONE_CARD[input.typeId], L = 110, R = 1690
  // 왼쪽 — 행사명 그림 · 사진 스티커 · 로고
  eventArt(ctx, input, L, 72, 196)
  say(ctx, `${serialText(input.serial)}  ·  ${dateLine(input.date ?? new Date())}`, L + 236, 120, 20, 800, BLACK, { track: 3 })
  fat(ctx, 'AI 퍼스널컬러', L + 236, 186, 44, BLACK)
  fat(ctx, '진단 결과지', L + 236, 240, 44, WHITE)
  photoSticker(ctx, input, L + 14, 296, 470, 616, -0.035)
  bestBadge(ctx, input, L + 14, 296, 470, 616, 90)
  logo(ctx, input, L, 1000, 112)
  squiggle(ctx, L + 220, 1076, 120, 24); sparkle(ctx, L + 420, 1040, 22)
  // 오른쪽 — 말풍선(꼬리는 사진 쪽) · 어울리는 색 · 줄 카드 · QR
  const RX = 680, RW = R - RX
  const BY = 72, BH = 300
  bubble(ctx, RX, BY, RW, BH, [RX - 70, BY + BH + 40], [RX + 90, BY + BH - 30])
  bubbleText(ctx, input, RX + RW / 2, BY + 30, RW - 140, 136, 0.95)
  sparkle(ctx, R - 72, BY + 58, 22, YELLOW)
  const SY = BY + BH + 34, SH = 228
  card(ctx, RX, SY, RW, SH)
  cardHead(ctx, 'BEST COLORS', '어울리는 색', RX + 28, SY + 54, 32)
  say(ctx, input.basis ?? c.line, R - 28, SY + 50, 21, 700, SOFT, { align: 'right', maxW: RW - 470 })
  swatches(ctx, input.typeId, RX + 12, SY + 78, RW - 24, 8, 140, 36, 18)
  const IY = SY + SH + 30, IH = 930 - IY
  card(ctx, RX, IY, RW, IH)
  rows(ctx, detailRows(ctx, input), RX + 24, IY + 8, RW - 48, (IH - 16) / 5, 156, 22)
  scanMe(ctx, input, R, 1128 - PRINT_QR_BOX - 20 - 8, 0.95)
}

/** 결과지 한 장 — 세로 1200×1800 · 가로 1800×1200. 그리기 전에 loadToneEventArt(글꼴 · 그림)를 기다린다 */
export function renderToneCard(layout: ToneCardLayout, input: ToneCardInput): HTMLCanvasElement {
  const portraitLayout = layout === 'portrait'
  const canvas = document.createElement('canvas')
  canvas.width = portraitLayout ? 1200 : 1800; canvas.height = portraitLayout ? 1800 : 1200
  const ctx = canvas.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.fillStyle = SKY; ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (portraitLayout) drawPortrait(ctx, input)
  else drawLandscape(ctx, input)
  return canvas
}

let loadedArt: ToneEventArt | null = null
let artLoad: Promise<ToneEventArt> | null = null
const image = (src: string | null) => new Promise<HTMLImageElement | null>((resolve) => {
  if (!src) { resolve(null); return }
  const img = new Image(); img.onload = () => resolve(img); img.onerror = () => resolve(null); img.src = src
})
/** 제목 글꼴(Bagel Fat One) — 못 받으면 Pretendard 로 그린다 */
async function loadFat(): Promise<void> {
  try {
    const face = new FontFace(FAT_NAME, `url(${FAT_SRC}) format('woff2')`)
    document.fonts.add(await face.load())
  } catch { /* 기본 글꼴로 */ }
}
/** 행사명 그림 · 로고 · 제목 글꼴을 받아 둔다(한 번만) — 결과지를 그리기 전에 */
export function loadToneEventArt(): Promise<ToneEventArt> {
  artLoad ??= Promise.all([image(TONE_EVENT.nameArt), image(TONE_EVENT.logo), loadFat()]).then(([name, logo]) => (loadedArt = { name, logo }))
  return artLoad
}
