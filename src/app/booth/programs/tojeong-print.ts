'use client'

// 주거복지 AI 토정비결(주거복지대전 로봇 부스) — 4×6(1200×1800, 300dpi) 인화 원판 두 가지. 기기 안에서 합성한다.
// A안 「옛 책 토정비결」(2026-12-03 승인 목업 design-review/housing-mockups-20261203/type-v3/tojeong-A-print-1 · print-2).
// 2026-12-07 최종 견적(16판): 정책 장부 표 · 안내 · QR 을 빼고 그 자리에 「띠 칸」(띠 동물 수묵담채 + 띠 풀이 + 새해 덕담)을 넣었다
//   (사용자가 고른 1안 — 목업 design-review/housing-tojeong-16pan-20261207/zodiac.jpg).
//   ① 목판본 — 옛 책 한 쪽: 한지 · 먹 겹줄 광곽 · 왼쪽 끝 쪽빛 실 다섯 바늘 매듭. 왼쪽 위 겹줄 사진판, 오른쪽에 괘사를 큰 한자 두 줄(세로) + 붉은 한글 읽기,
//      사진 아래 괘 뜻 · 올해 우리 집 운(풀이) · 붉은 도장 꼬리표(길한 것), 아래 띠 칸(광곽 바닥까지), 위 오른쪽 붉은 丁未 도장
//   ② 산가지 괘 — 왼쪽 쪽빛 천 표지 띠 + 검은 제첨(土亭秘訣 세로 쪽지). 사진 옆에 上卦 · 中卦 · 下卦 산가지 셋 → 큰 가로 괘사 · 붉은 읽기 · 뜻 → 운 → 길한 것 → 띠 칸 → 「재미로 보는 풀이」
// 2026-12-08 2차(목업 ~/Downloads/포토부스_리디자인_목업/3_토정비결_개선안 E안): 부스 ① 을 「현대 한지 인쇄물」로 — 컨셉(옛 책 · 한지 · 직인)은 두고
//   박스 안의 박스 · 꼬리표 3개 · 세로쓰기 2줄 · 실 매듭 · 겹줄 광곽을 걷어 냈다. 한지 바탕(#F2EBDC, 섬유 아주 옅게) 위에 머리줄 한 줄
//   「住居福祉 AI 土亭秘訣 · 2027 丁未年」 → 사진(1024×660, 인화 톤) + 아래 명당 한 줄 → 괘사 뒤 구(고민 괘, 예: 開門萬福)를 가로로 크게(hz-chiron 172) ·
//   오른쪽 붉은 丁未 직인 → 읽기 · 뜻(46) → 올해 우리 집 운(38, 두 줄) → 2px 줄 · 띠 칸(띠 그림 320 + 「未 양띠의 한 해」 + 띠 풀이 · 새해 덕담 세 줄) →
//   2px 줄 · 길한 자리 · 색 · 들이면 좋은 것 한 줄 → 날짜. 붉은색은 직인과 길한 것 이름 · 띠 한자에만. 글이 넘치면 사진을 600 까지 줄이고, 그래도 넘치면 띠 칸 글을 줄인다.
//   예전 목판본은 지우지 않았다 — TOJEONG_LOOK 을 'woodblock' 으로 바꾸면 ① 이 목판본으로 돌아간다.
// 넣는 것: 합성 사진 + 2027 丁未年 · 날짜 + 괘사(한자 · 읽기 · 뜻) + 집 운(AI 또는 미리 쓴 글) + 띠 · 길한 것 + 띠 그림 · 띠 풀이 + 새해 덕담.
// 2026-12-07 사용자 지시로 「AI가 만든 합성 사진」 꼬리표 · 「옛 토정비결 형식을 빌려 재미로 보는 풀이예요」 한 줄도 뺐다. 부스에서는 ① 목판본만 쓴다(② 는 코드만 남김).
// 넣지 않는 것: 주거복지 정책 · 마이홈포털 · 콜센터 · QR(2026-12-07 사용자 결정), 행사 이름 · 기관 로고.
// 글꼴(housing-fonts) — 한자: hz-chiron(목판 명조) · 한글 제목 · 읽기 · 덕담: hz-songmyung · 본문: hz-gowun. 글이 길면 사진을 줄이고, 그래도 넘치면 글씨를 조금씩 줄인다(넘치지 않게).

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { CONCERN_VERSE, SITES, TOJEONG_YEAR } from '@/lib/booth/programs/housing-tojeong'
import { HZ, loadHousingPrintFonts } from './housing-fonts'
import { wrap } from './reading-print'
import { PH, PW, TONES, maru, printTone, reportPhoto, reportSeal, tracking } from './housing-print-kit'

export const TOJEONG_W = 1200
export const TOJEONG_H = 1800

export interface TojeongPrintInput {
  /** 명당 우리 집 합성 사진(가로 3:2) — 못 받았으면 찍은 사진 */
  photo: HTMLImageElement | HTMLCanvasElement
  /** 찍은 사진으로 대신했을 때 얼굴 가운데(0~1) — 자르기 기준 */
  focus: { x: number; y: number } | null
  composed: boolean
  /** 괘사 「背山臨水 有備無患」 · 읽기 · 뜻 */
  verse: { hanja: string; reading: string; meaning: string }
  /** 고른 명당 이름 */
  site: string
  zodiac: { label: string; hanja: string }
  lucky: { hanja: string; direction: string; color: string; item: string }
  fortune: string
  /** 새해 덕담 한 줄(AI 또는 미리 쓴 글) */
  advice: string
  /** 띠 동물 수묵담채(못 받았으면 null — 글만) */
  art: HTMLImageElement | null
  /** 띠 풀이(미리 쓴 좋은 말) */
  zodiacLine: string
  date?: Date
}

type Ctx = CanvasRenderingContext2D

// 색 — 한지 미색 · 먹 · 인주 · 바랜 쪽빛 실
const PAPER = '#f2e8d5'
const INK = '#1e1a16'
const BODY = '#2f2821'
const MUTE = '#5e5347'
const RED = '#b3261e'
const INDIGO = '#2e3a59'

const SERIF = "'Noto Serif KR', 'AppleMyungjo', 'Batang', serif"
const hanja = (size: number, weight = 900) => `${weight} ${Math.round(size)}px ${HZ.chiron}, ${SERIF}`
const song = (size: number) => `400 ${Math.round(size)}px ${HZ.songmyung}, ${SERIF}`
const body = (weight: 400 | 700, size: number) => `${weight} ${Math.round(size)}px ${HZ.gowun}, ${SERIF}`

/** 인화 글꼴(hz-chiron · hz-songmyung · hz-gowun) — 이미 받았으면 다시 받지 않는다 */
let ready: Promise<void> | null = null
export function loadTojeongPrintAssets(): Promise<void> {
  ready ??= loadHousingPrintFonts('housing-tojeong')
  return ready
}

/** 부스 ① 의 모양 — 'hanji' 현대 한지 인쇄물(2026-12-08 2차) · 'woodblock' 예전 목판본 */
export type TojeongLook = 'hanji' | 'woodblock'
export const TOJEONG_LOOK: TojeongLook = 'hanji'

/** 원판 한 장 → JPEG data URL. look 은 검수용(목판본 비교) — 부스는 TOJEONG_LOOK */
export function renderTojeongPrint(program: Pick<ProgramDef, 'name' | 'wordmark'>, design: 0 | 1, input: TojeongPrintInput, look: TojeongLook = TOJEONG_LOOK): string {
  const canvas = document.createElement('canvas')
  canvas.width = TOJEONG_W; canvas.height = TOJEONG_H
  const ctx = canvas.getContext('2d')!
  const date = input.date ?? new Date()
  if (design === 0 && look === 'hanji') drawHanjiModern(ctx, input, date)
  else if (design === 0) drawWoodblock(ctx, program, input, date)
  else drawCountingRods(ctx, program, input, date)
  return canvas.toDataURL('image/jpeg', 0.93)
}

// ───────────────────────── 공통 그리기 ─────────────────────────

/** 같은 원판이면 같은 무늬 — 한지 섬유 · 도장 닳음이 매번 달라지지 않게 */
function seeded(seed: number) {
  let s = seed >>> 0
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296 }
}

/** 한지 — 미색 바탕 · 옅은 얼룩 · 섬유 · 티끌 */
function hanji(ctx: Ctx, w: number, h: number) {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, w, h)
  const rnd = seeded(1103)
  for (let i = 0; i < 28; i++) {
    const cx = rnd() * w, cy = rnd() * h, r = 90 + rnd() * 280
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    g.addColorStop(0, rnd() < 0.55 ? 'rgba(150,118,72,0.06)' : 'rgba(255,251,240,0.16)')
    g.addColorStop(1, 'rgba(242,232,213,0)')
    ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
  ctx.save()
  ctx.lineCap = 'round'
  for (let i = 0; i < 950; i++) {
    const x = rnd() * w, y = rnd() * h, len = 8 + rnd() * 42, a = rnd() * Math.PI
    ctx.strokeStyle = rnd() < 0.62 ? `rgba(128,98,58,${0.05 + rnd() * 0.07})` : 'rgba(255,253,246,0.45)'
    ctx.lineWidth = 0.8 + rnd() * 1.4
    ctx.beginPath(); ctx.moveTo(x, y)
    ctx.quadraticCurveTo(x + Math.cos(a) * len * 0.5 + (rnd() - 0.5) * 10, y + Math.sin(a) * len * 0.5 + (rnd() - 0.5) * 10, x + Math.cos(a) * len, y + Math.sin(a) * len)
    ctx.stroke()
  }
  for (let i = 0; i < 360; i++) {
    ctx.fillStyle = `rgba(90,70,40,${0.08 + rnd() * 0.12})`
    ctx.beginPath(); ctx.arc(rnd() * w, rnd() * h, 0.6 + rnd() * 1.3, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}

/** 광곽 — 바깥 굵은 먹줄 + 안 가는 줄(옛 목판 테두리) */
function frame(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.save()
  ctx.strokeStyle = INK
  ctx.lineWidth = 7; ctx.strokeRect(x, y, w, h)
  ctx.lineWidth = 2.5; ctx.strokeRect(x + 12, y + 12, w - 24, h - 24)
  ctx.restore()
}

/** 사진을 칸에 꽉 차게 — 합성 사진(3:2)은 가운데, 찍은 사진은 얼굴을 위 40% 쯤에 */
function drawCover(ctx: Ctx, pic: TojeongPrintInput['photo'], focus: TojeongPrintInput['focus'], x: number, y: number, w: number, h: number) {
  const iw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const ih = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale, sh = h / scale
  const fx = (focus?.x ?? 0.5) * iw, fy = (focus?.y ?? 0.45) * ih
  const sx = Math.max(0, Math.min(iw - sw, fx - sw / 2))
  const sy = Math.max(0, Math.min(ih - sh, focus ? fy - sh * 0.42 : (ih - sh) / 2))
  ctx.drawImage(pic, sx, sy, sw, sh, x, y, w, h)
}

/** 도장 — 朱文(붉은 테 · 붉은 글자, 바탕은 종이) 또는 白文(붉은 바탕 · 종이색 글자). 글자는 위아래로, 가장자리는 조금 닳게 */
function seal(ctx: Ctx, cx: number, cy: number, size: number, text: string, style: 'zhu' | 'bai', rot = 0, seed = 7) {
  const rnd = seeded(seed)
  const chars = [...text]
  ctx.save()
  ctx.translate(cx, cy); ctx.rotate(rot)
  const h = size / 2
  if (style === 'bai') {
    ctx.fillStyle = RED; ctx.fillRect(-h, -h, size, size)
    ctx.fillStyle = PAPER
  } else {
    ctx.strokeStyle = RED
    ctx.lineWidth = size * 0.075; ctx.strokeRect(-h + size * 0.0375, -h + size * 0.0375, size * 0.925, size * 0.925)
    ctx.lineWidth = size * 0.022; ctx.strokeRect(-h + size * 0.12, -h + size * 0.12, size * 0.76, size * 0.76)
    ctx.fillStyle = RED
  }
  ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  const fs = size * (chars.length > 2 ? 0.27 : 0.38)
  ctx.font = hanja(fs)
  const step = fs * 1.04
  chars.forEach((ch, i) => ctx.fillText(ch, 0, (i - (chars.length - 1) / 2) * step + fs * 0.04))
  // 닳은 자국 — 종이색 티끌
  ctx.fillStyle = PAPER
  for (let i = 0; i < size * 0.9; i++) {
    const edge = rnd() < 0.6
    const x = edge ? (rnd() < 0.5 ? -h : h) + (rnd() - 0.5) * size * 0.1 : (rnd() - 0.5) * size
    const y = (rnd() - 0.5) * size
    ctx.globalAlpha = 0.35 + rnd() * 0.55
    ctx.beginPath(); ctx.arc(edge && rnd() < 0.5 ? y : x, edge && rnd() < 0.5 ? x : y, 0.6 + rnd() * size * 0.012, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}

/** 쪽빛 실 매듭(오침안정) — 책 왼쪽 끝을 감는 다섯 바늘. x 는 바늘구멍 줄 */
function binding(ctx: Ctx, x: number, h: number, color: string, light: string) {
  const ys = [0.1, 0.3, 0.5, 0.7, 0.9].map((r) => Math.round(h * r))
  ctx.save()
  ctx.lineCap = 'round'
  const thread = (x1: number, y1: number, x2: number, y2: number) => {
    ctx.strokeStyle = 'rgba(20,24,40,0.28)'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(x1 + 2, y1 + 2); ctx.lineTo(x2 + 2, y2 + 2); ctx.stroke()
    ctx.strokeStyle = color; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke()
    // 꼰 실 결
    ctx.strokeStyle = light; ctx.lineWidth = 1.6; ctx.setLineDash([5, 6])
    ctx.beginPath(); ctx.moveTo(x1, y1 - 1); ctx.lineTo(x2, y2 - 1); ctx.stroke(); ctx.setLineDash([])
  }
  thread(x, 0, x, h)
  for (const y of ys) { thread(0, y - 5, x, y - 5); thread(0, y + 5, x, y + 5) }
  ctx.fillStyle = 'rgba(20,16,12,0.55)'
  for (const y of ys) { ctx.beginPath(); ctx.arc(x, y, 5, 0, Math.PI * 2); ctx.fill() }
  ctx.restore()
}

/** 글씨 크기를 폭에 맞춘다(max → min) */
function fitSize(ctx: Ctx, text: string, width: number, max: number, min: number, font: (s: number) => string): number {
  let s = max
  ctx.font = font(s)
  while (s > min && ctx.measureText(text).width > width) { s -= 1; ctx.font = font(s) }
  return s
}

/** 날짜(오늘) */
const dateText = (d: Date) => `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`

/** 줄 수는 그대로 두고 폭을 좁혀 줄 길이를 고르게(마지막 줄에 한두 글자만 남지 않게) */
function balanced(ctx: Ctx, text: string, width: number): string[] {
  const lines = wrap(ctx, text, width)
  if (lines.length < 2) return lines
  let lo = width * 0.5, hi = width
  for (let i = 0; i < 12; i++) { const mid = (lo + hi) / 2; if (wrap(ctx, text, mid).length > lines.length) lo = mid; else hi = mid }
  return wrap(ctx, text, hi)
}

/** 띠 칸의 글 — 머리 · 띠 이름 · 띠 풀이 · 점선 · 새해 덕담 */
function panelText(ctx: Ctx, input: TojeongPrintInput, tw: number, k: number) {
  ctx.font = body(400, 30 * k)
  const descL = balanced(ctx, input.zodiacLine, tw)
  ctx.font = song(36 * k)
  const adviceL = input.advice ? balanced(ctx, input.advice, tw) : []
  const titleS = 58 * k
  const h = 34 * k * 1.35 + titleS * 1.25 + descL.length * 42 * k + (adviceL.length ? 30 * k + 30 * k + adviceL.length * 48 * k : 0)
  return { titleS, descL, adviceL, h }
}

/** 띠 칸 — 겹줄 먹 테 안에 띠 동물 수묵담채(왼쪽) + 글(오른쪽). need=true 면 글이 들어갈 최소 높이만 잰다 */
function artPanel(ctx: Ctx, input: TojeongPrintInput, x: number, y: number, w: number, h: number, k: number, need: boolean): number {
  const pad = 22
  // 잴 때는 그림을 가장 크게 잡는다(글 폭이 가장 좁아 줄 수가 가장 많다) — 그릴 때 그림이 작아지면 글 폭만 넓어진다
  const full = Math.min(Math.round(w * 0.38), 400)
  if (need) {
    const t0 = panelText(ctx, input, x + w - pad - 6 - (x + pad + full + 32), k)
    return t0.h + pad * 2
  }
  // 칸이 넉넉하면(사진을 3:2 로 줄여 띠 칸이 커졌을 때) 그림 · 글씨를 키운다 — 들어가는 가장 큰 배율(1.3 → 1)
  let s = Math.min(h - pad * 2, full), tx = x + pad + s + 32, tw = x + w - pad - 6 - tx, t = panelText(ctx, input, tw, k), kk = k
  for (const up of [1.3, 1.2, 1.1]) {
    const s2 = Math.min(h - pad * 2, Math.round(full * Math.min(up, 1.15)))
    const tx2 = x + pad + s2 + 32, tw2 = x + w - pad - 6 - tx2
    const t2 = panelText(ctx, input, tw2, k * up)
    if (t2.h + pad * 2 <= h) { s = s2; tx = tx2; tw = tw2; t = t2; kk = k * up; break }
  }
  ctx.strokeStyle = INK
  ctx.lineWidth = 3.5; ctx.strokeRect(x, y, w, h)
  ctx.lineWidth = 1.2; ctx.strokeRect(x + 7, y + 7, w - 14, h - 14)
  // 그림 — 한지에 배어든 것처럼(곱하기)
  const ax = x + pad, ay = y + (h - s) / 2
  if (input.art) {
    // 가장자리를 흐려 한지에 번진 것처럼 — 네모 칸이 떠 보이지 않게
    const off = document.createElement('canvas'); off.width = s; off.height = s
    const o = off.getContext('2d')!
    drawCover(o, input.art, null, 0, 0, s, s)
    o.globalCompositeOperation = 'destination-in'
    const g = o.createRadialGradient(s / 2, s / 2, s * 0.36, s / 2, s / 2, s * 0.56)
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    o.fillStyle = g; o.fillRect(0, 0, s, s)
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(off, ax, ay); ctx.restore()
  }
  // 글 — 세로 가운데
  let cy = y + (h - t.h) / 2
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  ctx.font = song(34 * kk); ctx.fillStyle = RED; ctx.fillText('올해 나의 띠', tx, cy + 34 * kk * 0.92)
  cy += 34 * kk * 1.35
  // 띠 한자 — 붉은 네모(白文) + 띠 이름
  const g = t.titleS * 1.08
  ctx.fillStyle = RED; ctx.fillRect(tx, cy + t.titleS * 0.12, g, g)
  ctx.font = hanja(g * 0.8); ctx.fillStyle = PAPER; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.fillText(input.zodiac.hanja, tx + g / 2, cy + t.titleS * 0.12 + g / 2 + 2)
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  ctx.font = song(t.titleS); ctx.fillStyle = INK; ctx.fillText(input.zodiac.label, tx + g + 18 * kk, cy + t.titleS)
  cy += t.titleS * 1.25
  ctx.font = body(400, 30 * kk); ctx.fillStyle = BODY
  t.descL.forEach((l, i) => ctx.fillText(l, tx, cy + 42 * kk * (i + 0.76)))
  cy += t.descL.length * 42 * kk
  if (t.adviceL.length) {
    cy += 18 * kk
    ctx.fillStyle = 'rgba(30,26,22,0.55)'
    for (let xx = tx + 4; xx < tx + tw; xx += 18) { ctx.beginPath(); ctx.arc(xx, cy, 2.4, 0, Math.PI * 2); ctx.fill() }
    cy += 12 * kk + 30 * kk
    ctx.font = song(36 * kk); ctx.fillStyle = INK
    t.adviceL.forEach((l, i) => ctx.fillText(l, tx, cy + 48 * kk * (i + 0.2)))
  }
  return h
}

// ───────────────────────── ① 현대 한지 인쇄물(2026-12-08 2차) ─────────────────────────

const E = { paper: '#F2EBDC', ink: '#17140f', head: '#3a3226', body: '#2f2821', grey: '#4a4a4a', red: '#C0391F', L: 88, R: 1112 } as const

/** 괘사에서 크게 쓸 네 글자 · 읽기 · 뜻 — 「명당 구 고민 구」 두 구면 뒤 구(올해 우리 집 괘), 앞 구(명당)는 사진 아래 한 줄로 */
export function verseParts(verse: TojeongPrintInput['verse']) {
  const h = verse.hanja.split(' '), r = verse.reading.split(' '), m = verse.meaning.split(', ')
  const two = h.length >= 2 && r.length >= 2 && m.length >= 2
  return two
    ? { big: h[1], reading: r[1], meaning: m.slice(1).join(', '), site: { hanja: h[0], reading: r[0], meaning: m[0] } }
    : { big: h[0], reading: r[0] ?? verse.reading, meaning: verse.meaning, site: null }
}

/** 한지 — 미색 바탕에 섬유 · 얼룩을 아주 옅게(목판본 한지를 40% 로) */
function hanjiLight(ctx: Ctx) {
  ctx.fillStyle = E.paper; ctx.fillRect(0, 0, PW, PH)
  const c = document.createElement('canvas'); c.width = PW; c.height = PH
  hanji(c.getContext('2d')!, PW, PH)
  ctx.save(); ctx.globalAlpha = 0.4; ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(c, 0, 0); ctx.restore()
}

/** 줄 나누기 — 넘치면 마지막 줄 끝을 「…」로 */
function linesWithin(ctx: Ctx, text: string, width: number, max: number): string[] {
  const lines = balanced(ctx, text, width)
  if (lines.length <= max) return lines
  const out = lines.slice(0, max)
  let last = out[max - 1]
  while (last.length > 1 && ctx.measureText(`${last}…`).width > width) last = last.slice(0, -1)
  out[max - 1] = `${last.replace(/[\s,.]+$/, '')}…`
  return out
}

/** 직인 — 붉은 정사각(白文) · 안쪽 종이색 겹선 · 丁 未 두 줄, 조금 기울여 */
function chop(ctx: Ctx, cx: number, cy: number, size: number, chars: string) {
  ctx.save()
  ctx.translate(cx, cy); ctx.rotate((-4 * Math.PI) / 180)
  const h = size / 2
  ctx.fillStyle = E.red; ctx.fillRect(-h, -h, size, size)
  ctx.strokeStyle = E.paper; ctx.lineWidth = 3; ctx.strokeRect(-h + 10, -h + 10, size - 20, size - 20)
  ctx.lineWidth = 2; ctx.strokeRect(-h + 16, -h + 16, size - 32, size - 32)
  ctx.fillStyle = E.paper; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.font = hanja(56, 800)
  ;[...chars].slice(0, 2).forEach((ch, i) => ctx.fillText(ch, 0, (i - 0.5) * 58 + 2))
  // 인주가 덜 묻은 자리 — 종이색 티끌
  const rnd = seeded(211)
  for (let i = 0; i < 150; i++) {
    ctx.globalAlpha = 0.3 + rnd() * 0.5
    ctx.beginPath(); ctx.arc((rnd() - 0.5) * size, (rnd() - 0.5) * size, 0.6 + rnd() * 1.6, 0, Math.PI * 2); ctx.fill()
  }
  ctx.restore()
}

function drawHanjiModern(ctx: Ctx, input: TojeongPrintInput, date: Date) {
  hanjiLight(ctx)
  const { L, R } = E, W = R - L
  const v = verseParts(input.verse)
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'

  // 머리줄
  ctx.font = hanja(30, 500); tracking(ctx, 5.4); ctx.fillStyle = E.head
  ctx.fillText('住居福祉 AI 土亭秘訣', L, 96)
  ctx.textAlign = 'right'; ctx.fillText(`${TOJEONG_YEAR.year} ${TOJEONG_YEAR.hanja}`, R + 5.4, 96)
  tracking(ctx, 0); ctx.textAlign = 'left'

  // 아래부터 잰다 — 괘사(172) · 읽기 · 운 · 띠 칸 · 길한 것 · 날짜. 남는 만큼 사진(660 → 600), 그래도 모자라면 띠 칸 글 줄 수를 줄인다
  const BIG = 172
  ctx.font = maru(46, 600)
  const readText = `${v.reading} · ${v.meaning}`
  const readPx = fitSize(ctx, readText, W, 46, 38, (n) => maru(n, 600))
  ctx.font = maru(38, 400)
  const fortune = linesWithin(ctx, input.fortune, W, 3) // 운은 자르지 않는다(56자 상한 — 보통 두 줄)
  const artW = 320, tx = 392, tw = R - tx
  ctx.font = maru(38, 400)
  const zText = [input.zodiacLine, input.advice].filter(Boolean).join(', ')
  let zLines = linesWithin(ctx, zText, tw, 4)
  const DATE_BASE = PH - 64 // 글 아래 끝이 안전 여백(60) 안
  const measure = (photoH: number, zl: number) => {
    const photoB = 152 + photoH
    const siteB = photoB + 44
    const bigTop = (v.site ? siteB : photoB) + 34
    const readB = bigTop + BIG * 0.86 + 72
    const fortB = readB + 60 + (fortune.length - 1) * 54
    const rule1 = fortB + 40
    const zoneH = Math.max(artW, 60 + 62 + zl * 50)
    const rule2 = rule1 + 30 + zoneH + 26
    const luckyB = rule2 + 58
    return { photoB, siteB, bigTop, readB, fortB, rule1, rule2, luckyB, ok: luckyB + 74 <= DATE_BASE }
  }
  let photoH = 660
  let plan = measure(photoH, zLines.length)
  while (!plan.ok && photoH > 600) { photoH -= 10; plan = measure(photoH, zLines.length) }
  while (!plan.ok && zLines.length > 1) { ctx.font = maru(38, 400); zLines = linesWithin(ctx, zText, tw, zLines.length - 1); plan = measure(photoH, zLines.length) }

  // 사진 — 꽉, 인화 톤
  drawCover(ctx, input.photo, input.composed ? null : input.focus, L, 152, W, photoH)
  printTone(ctx, L, 152, W, photoH, TONES.hanji)
  reportPhoto('명당 우리 집', L, 152, W, photoH)
  // 명당 한 줄(사진 아래 오른쪽)
  if (v.site) {
    ctx.font = maru(30, 500); ctx.fillStyle = E.grey; ctx.textAlign = 'right'
    ctx.fillText(`명당 ${v.site.reading} — ${v.site.meaning}`, R, plan.siteB)
    ctx.textAlign = 'left'
  }
  // 괘사 — 가로로 크게 · 오른쪽 직인
  ctx.font = hanja(BIG, 700); tracking(ctx, 10); ctx.fillStyle = E.ink
  const bm = ctx.measureText(v.big)
  ctx.fillText(v.big, 80, plan.bigTop + bm.actualBoundingBoxAscent)
  tracking(ctx, 0)
  const sealC = { x: PW - 92 - 74, y: plan.bigTop + 8 + 74 }
  chop(ctx, sealC.x, sealC.y, 148, TOJEONG_YEAR.hanja.slice(0, 2))
  reportSeal(sealC.x, sealC.y, 148)
  // 읽기 · 뜻 · 올해 우리 집 운
  ctx.font = maru(readPx, 600); ctx.fillStyle = E.ink
  ctx.fillText(readText, L, plan.readB)
  ctx.font = maru(38, 400); ctx.fillStyle = E.body
  fortune.forEach((l, i) => ctx.fillText(l, L, plan.readB + 60 + i * 54))
  // 띠 칸
  ctx.fillStyle = E.ink; ctx.fillRect(L, plan.rule1 - 1, W, 2)
  const zTop = plan.rule1 + 30
  if (input.art) {
    const off = document.createElement('canvas'); off.width = artW; off.height = artW
    const o = off.getContext('2d')!
    drawCover(o, input.art, null, 0, 0, artW, artW)
    o.globalCompositeOperation = 'destination-in'
    const g = o.createRadialGradient(artW / 2, artW / 2, artW * 0.3, artW / 2, artW / 2, artW * 0.52)
    g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(1, 'rgba(0,0,0,0)')
    o.fillStyle = g; o.fillRect(0, 0, artW, artW)
    ctx.save(); ctx.globalCompositeOperation = 'multiply'; ctx.drawImage(off, L - 8, zTop); ctx.restore()
  }
  const zx = input.art ? tx : L, zw = input.art ? tw : W
  ctx.font = hanja(48, 800); ctx.fillStyle = E.red
  ctx.fillText(input.zodiac.hanja, zx, zTop + 60)
  const gw = ctx.measureText(input.zodiac.hanja).width
  ctx.font = maru(48, 700); ctx.fillStyle = E.ink
  ctx.fillText(` ${input.zodiac.label}의 한 해`, zx + gw, zTop + 60)
  ctx.font = maru(38, 400); ctx.fillStyle = E.body
  const zl = zw === tw ? zLines : linesWithin(ctx, zText, zw, zLines.length)
  zl.forEach((l, i) => ctx.fillText(l, zx, zTop + 60 + 62 + i * 50))
  // 길한 것 한 줄 — 이름만 붉은 굵은 글씨
  ctx.fillStyle = E.ink; ctx.fillRect(L, plan.rule2 - 1, W, 2)
  const items: [string, string][] = [['길한 자리', input.lucky.direction], ['길한 색', input.lucky.color], ['들이면 좋은 것', input.lucky.item]]
  const widths = items.map(([k, val]) => { ctx.font = maru(32, 700); const a = ctx.measureText(`${k} `).width; ctx.font = maru(32, 500); return a + ctx.measureText(val).width })
  const gap = (W - widths.reduce((a, b) => a + b, 0)) / 2
  let lx = L
  items.forEach(([k, val], i) => {
    ctx.font = maru(32, 700); ctx.fillStyle = E.red; ctx.fillText(`${k} `, lx, plan.luckyB)
    const kw = ctx.measureText(`${k} `).width
    ctx.font = maru(32, 500); ctx.fillStyle = E.ink; ctx.fillText(val, lx + kw, plan.luckyB)
    lx += widths[i] + gap
  })
  // 날짜
  ctx.font = maru(30, 500); ctx.fillStyle = E.grey; tracking(ctx, 2)
  ctx.fillText(`${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()}`, L, DATE_BASE)
  tracking(ctx, 0)
}

// ───────────────────────── ① 목판본(TOJEONG_LOOK 'woodblock') ─────────────────────────

/** 붉은 도장 꼬리표(띠 · 길한 것) — 흐르게 놓고 넘치면 다음 줄. 높이를 재고(draw=false) 그린다 */
function stampLabels(ctx: Ctx, input: TojeongPrintInput, x: number, y: number, w: number, k: number, draw: boolean): number {
  const items = ([
    ['', input.zodiac.label],
    ['길한 자리', input.lucky.direction],
    ['길한 색', input.lucky.color],
    ['들이면 좋은 것', input.lucky.item],
  ] as [string, string][]).filter(([label]) => label !== '') // 띠는 아래 띠 칸에 크게 — 꼬리표는 길한 것만
  const h = 50 * k, gap = 12 * k, fs = 29 * k, padX = 14 * k
  let cx = x, cy = y
  for (const [label, value] of items) {
    ctx.font = body(700, fs)
    const glyph = label ? 0 : h - 10 * k
    const lw = label ? ctx.measureText(`${label} · `).width : 0
    const vw = ctx.measureText(value).width
    const bw = Math.min(w, padX * 2 + glyph + (glyph ? 10 * k : 0) + lw + vw)
    if (cx + bw > x + w && cx > x) { cx = x; cy += h + gap }
    if (draw) {
      ctx.strokeStyle = RED; ctx.lineWidth = 2.6; ctx.strokeRect(cx, cy, bw, h)
      ctx.lineWidth = 1; ctx.strokeRect(cx + 4, cy + 4, bw - 8, h - 8)
      ctx.textBaseline = 'middle'; ctx.textAlign = 'left'
      let tx = cx + padX
      if (glyph) {
        // 띠 한자 — 붉은 칸에 종이색 글자(白文)
        ctx.fillStyle = RED; ctx.fillRect(cx + 5 * k, cy + 5 * k, glyph, h - 10 * k)
        ctx.font = hanja(glyph * 0.78); ctx.fillStyle = PAPER; ctx.textAlign = 'center'
        ctx.fillText(input.zodiac.hanja, cx + 5 * k + glyph / 2, cy + h / 2 + 2)
        ctx.textAlign = 'left'
        tx = cx + 5 * k + glyph + 10 * k
      }
      ctx.font = body(700, fs)
      if (label) { ctx.fillStyle = RED; ctx.fillText(`${label} · `, tx, cy + h / 2 + 2); tx += lw }
      ctx.fillStyle = INK; ctx.fillText(value, tx, cy + h / 2 + 2)
      ctx.textBaseline = 'alphabetic'
    }
    cx += bw + gap
  }
  return cy + h - y
}

/** 세로 글줄 — 글자를 위에서 아래로(가운데 cx). 빈칸은 반 칸 띄움 */
function vertical(ctx: Ctx, text: string, cx: number, top: number, size: number, pitch: number, font: string, color: string): number {
  ctx.save()
  ctx.font = font; ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  let y = top
  for (const ch of text) {
    if (ch === ' ') { y += pitch * 0.5; continue }
    if (ch === '·') { ctx.fillText('·', cx, y + pitch * 0.32); y += pitch * 0.64; continue }
    ctx.fillText(ch, cx, y + pitch / 2)
    y += pitch
  }
  ctx.restore()
  return y - top
}

function drawWoodblock(ctx: Ctx, program: Pick<ProgramDef, 'name' | 'wordmark'>, input: TojeongPrintInput, date: Date) {
  hanji(ctx, TOJEONG_W, TOJEONG_H)
  // 책 왼쪽 — 접힌 그늘 · 실 매듭
  const fold = ctx.createLinearGradient(0, 0, 110, 0)
  fold.addColorStop(0, 'rgba(120,92,56,0.16)'); fold.addColorStop(1, 'rgba(120,92,56,0)')
  ctx.fillStyle = fold; ctx.fillRect(0, 0, 110, TOJEONG_H)
  ctx.strokeStyle = 'rgba(120,92,56,0.22)'; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(92, 0); ctx.lineTo(92, TOJEONG_H); ctx.stroke()
  binding(ctx, 52, TOJEONG_H, INDIGO, 'rgba(150,165,205,0.55)')

  const FL = 128, FR = 1146, FT = 238, FB = 1774
  const cx0 = (FL + FR) / 2
  // 머리 — 이름 · 土亭秘訣 · 2027 丁未年 (가운데), 오른쪽 위 丁未 도장, 왼쪽 날짜
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'
  ctx.font = song(38); ctx.fillStyle = INK; ctx.fillText(program.name, cx0, 74)
  ctx.font = hanja(98); ctx.fillText(program.wordmark, cx0, 172)
  ctx.font = hanja(40, 800); ctx.fillText(`${TOJEONG_YEAR.year} ${TOJEONG_YEAR.hanja}`, cx0, 222)
  ctx.textAlign = 'left'; ctx.font = body(400, 27); ctx.fillStyle = MUTE
  ctx.fillText(dateText(date), FL + 4, 222)
  seal(ctx, 1072, 146, 158, TOJEONG_YEAR.hanja.slice(0, 2), 'zhu', -0.04, 31)
  frame(ctx, FL, FT, FR - FL, FB - FT)

  // 안쪽 — 내용 칸
  const L = FL + 34, R = FR - 34, T = FT + 36, B = FB - 32
  const W = R - L
  // 오른쪽 괘사 칸: [계선] 큰 한자 [계선] 붉은 읽기 [광곽]
  const readCx = FR - 12 - 52
  const ruleB = readCx - 46
  const hanjaCx = ruleB - 74
  const ruleA = hanjaCx - 76
  const leftW = ruleA - 24 - L

  // 맞추기 — 사진(최대 560) · 사진 아래 글 · 띠 칸(글이 들어갈 만큼, 넉넉하면 420) · 맨 아래 한 줄.
  //   글씨 배율 k(1 → 0.78)를 내려 가며 사진이 360 이상이 되는 첫 배율
  let k = 1
  let plan = layoutLeft(ctx, input, k, leftW)
  let photoH = 0, room = 0
  // 합성 사진은 3:2 그대로(명당 둘레 풍경이 양옆에서 잘리지 않게, 12-07), 찍은 사진으로 대신하면 얼굴 기준으로 560 까지
  const maxPhoto = input.composed ? Math.round((leftW - 28) / 1.5) : 560
  for (const kk of [1, 0.95, 0.9, 0.86, 0.82, 0.78]) {
    k = kk
    plan = layoutLeft(ctx, input, k, leftW)
    const need = Math.max(artPanel(ctx, input, L, 0, W, 0, k, true), 300 * k)
    room = B - T - 28 - plan.fixed - 28 * k
    photoH = Math.min(maxPhoto, room - Math.max(need, 420 * k))
    if (photoH < 360) photoH = Math.min(maxPhoto, room - need)
    if (photoH >= 360) break
  }
  photoH = Math.max(280, photoH)
  const panelTop = T + photoH + 28 + plan.fixed + 28 * k
  const panelH = B - panelTop

  // 사진판 — 겹줄 먹 테두리
  const plateW = leftW, plateH = photoH + 28
  ctx.strokeStyle = INK
  ctx.lineWidth = 4.5; ctx.strokeRect(L, T, plateW, plateH)
  ctx.lineWidth = 1.5; ctx.strokeRect(L + 8, T + 8, plateW - 16, plateH - 16)
  drawCover(ctx, input.photo, input.composed ? null : input.focus, L + 14, T + 14, plateW - 28, photoH)
  ctx.lineWidth = 1.2; ctx.strokeRect(L + 14, T + 14, plateW - 28, photoH)
  // 사진판 아래 「AI가 만든 합성 사진」 꼬리표는 2026-12-07 사용자 지시로 뺐다
  let y = T + plateH + 14 * k
  y += plan.gap
  // 괘 뜻 — 작은 풀이 글
  ctx.font = body(400, 27 * k); ctx.fillStyle = MUTE; ctx.textAlign = 'left'
  plan.meaning.forEach((l, i) => ctx.fillText(l, L, y + 36 * k * (i + 0.76)))
  y += plan.meaning.length * 36 * k + plan.gap
  // 올해 우리 집 운
  ctx.font = body(700, 38 * k); ctx.fillStyle = INK
  plan.fortune.forEach((l, i) => ctx.fillText(l, L, y + 52 * k * (i + 0.76)))
  y += plan.fortune.length * 52 * k + plan.gap
  stampLabels(ctx, input, L, y, leftW, k, true)

  // 괘사 — 계선 두 줄 · 큰 한자 세로 두 구 · 붉은 읽기
  const colTop = T, colBottom = panelTop - 26 * k
  ctx.strokeStyle = INK; ctx.lineWidth = 1.8
  for (const rx of [ruleA, ruleB]) { ctx.beginPath(); ctx.moveTo(rx, colTop - 12); ctx.lineTo(rx, colBottom); ctx.stroke() }
  const avail = colBottom - colTop - 20
  const size = Math.max(64, Math.min(124, avail / 8.9))
  const pitch = size * 1.06
  const hanjaH = pitch * 8.5
  vertical(ctx, input.verse.hanja, hanjaCx, colTop + Math.max(4, (avail - hanjaH) / 2), size, pitch, hanja(size), INK)
  const reading = input.verse.reading.replace(' ', ' · ')
  const rs = Math.min(50, avail / 10.6)
  vertical(ctx, reading, readCx, colTop + 14, rs, rs * 1.12, song(rs), RED)

  // 띠 칸 · 맨 아래 한 줄
  artPanel(ctx, input, L, panelTop, W, panelH, k, false)
}

/** ① 사진 아래 글(괘 뜻 · 운 · 꼬리표)의 높이 — 사진 높이를 정하려고 먼저 잰다 */
function layoutLeft(ctx: Ctx, input: TojeongPrintInput, k: number, w: number) {
  const gap = 18 * k
  ctx.font = body(400, 27 * k)
  const meaning = wrap(ctx, input.verse.meaning, w)
  ctx.font = body(700, 38 * k)
  const fortune = wrap(ctx, input.fortune, w)
  const labels = stampLabels(ctx, input, 0, 0, w, k, false)
  const fixed = 14 * k + gap + meaning.length * 36 * k + gap + fortune.length * 52 * k + gap + labels
  return { gap, meaning, fortune, fixed }
}

// ───────────────────────── ② 산가지 괘 ─────────────────────────

/** 쪽빛 천 — 바탕 · 올 · 얼룩 */
function cloth(ctx: Ctx, x: number, y: number, w: number, h: number) {
  ctx.save()
  ctx.fillStyle = INDIGO; ctx.fillRect(x, y, w, h)
  const rnd = seeded(509)
  for (let i = 0; i < 18; i++) {
    const cx = x + rnd() * w, cy = y + rnd() * h, r = 40 + rnd() * 140
    const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, r)
    g.addColorStop(0, rnd() < 0.5 ? 'rgba(10,14,30,0.22)' : 'rgba(120,135,175,0.14)'); g.addColorStop(1, 'rgba(46,58,89,0)')
    ctx.fillStyle = g; ctx.fillRect(cx - r, cy - r, r * 2, r * 2)
  }
  ctx.globalAlpha = 0.09; ctx.strokeStyle = '#c9d0e6'; ctx.lineWidth = 1
  for (let yy = y; yy < y + h; yy += 4) { ctx.beginPath(); ctx.moveTo(x, yy + 0.5); ctx.lineTo(x + w, yy + 0.5); ctx.stroke() }
  ctx.globalAlpha = 0.07; ctx.strokeStyle = '#05070f'
  for (let xx = x; xx < x + w; xx += 4) { ctx.beginPath(); ctx.moveTo(xx + 0.5, y); ctx.lineTo(xx + 0.5, y + h); ctx.stroke() }
  ctx.restore()
}

/** 산가지 수 — 띠(1~8) · 명당(1~6) · 고민(1~3), 옛 토정비결의 상 · 중 · 하괘 자리를 빌린 그림(재미) */
function rodNumbers(input: TojeongPrintInput): [number, number, number] {
  const branch = '子丑寅卯辰巳午未申酉戌亥'.indexOf(input.zodiac.hanja)
  const [up, down] = input.verse.hanja.split(' ')
  const site = Object.values(SITES).findIndex((s) => s.hanja === up)
  const concern = Object.values(CONCERN_VERSE).findIndex((c) => c.hanja === down)
  return [(Math.max(0, branch) % 8) + 1, (Math.max(0, site) % 6) + 1, (Math.max(0, concern) % 3) + 1]
}

/** 산가지 한 칸 — 겹줄 칸 안에 셈막대(5 이상은 가로 막대 하나 + 세로).
 *  look: 색을 바꿔 다른 곳에서도 쓴다(키오스크 운세 뽑기 산통 스킨 — 감열지 흑백이면 모두 검정). 없으면 이 인화물 그대로 */
export function rodBox(ctx: Ctx, x: number, y: number, w: number, h: number, n: number, look: { ink?: string; rod?: string; numeral?: string } = {}) {
  ctx.strokeStyle = look.ink ?? INK
  ctx.lineWidth = 3; ctx.strokeRect(x, y, w, h)
  ctx.lineWidth = 1.2; ctx.strokeRect(x + 7, y + 7, w - 14, h - 14)
  const rodW = Math.max(9, w * 0.05), gap = rodW * 1.9
  const vertical = n > 5 ? n - 5 : n
  const rodH = h * (n > 5 ? 0.46 : 0.6)
  const groupW = vertical * rodW + (vertical - 1) * (gap - rodW)
  const x0 = x + (w - groupW) / 2
  const y0 = y + h / 2 - rodH / 2 + (n > 5 ? h * 0.1 : 0)
  const rod = (rx: number, ry: number, rw: number, rh: number) => {
    const g = ctx.createLinearGradient(rx, ry, rx + rw, ry + rh)
    g.addColorStop(0, '#5a4630'); g.addColorStop(0.45, '#2a211a'); g.addColorStop(1, '#14100c')
    ctx.fillStyle = look.rod ?? g; ctx.beginPath(); ctx.roundRect(rx, ry, rw, rh, Math.min(rw, rh) / 2); ctx.fill()
  }
  for (let i = 0; i < vertical; i++) rod(x0 + i * gap, y0, rodW, rodH)
  if (n > 5) rod(x + w * 0.2, y + h * 0.2, w * 0.6, rodW)
  // 수(一~八) — 칸 오른쪽 아래 작은 붉은 한자
  const fs = Math.min(30, h * 0.24)
  ctx.font = hanja(fs, 800); ctx.fillStyle = look.numeral ?? RED; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'
  ctx.fillText('一二三四五六七八'[n - 1], x + w - 14, y + h - 14)
  ctx.textAlign = 'left'
}

function drawCountingRods(ctx: Ctx, program: Pick<ProgramDef, 'name' | 'wordmark'>, input: TojeongPrintInput, date: Date) {
  hanji(ctx, TOJEONG_W, TOJEONG_H)
  // 왼쪽 쪽빛 천 표지 띠 · 실 매듭
  const stripW = 96
  cloth(ctx, 0, 0, stripW, TOJEONG_H)
  const sh = ctx.createLinearGradient(stripW, 0, stripW + 26, 0)
  sh.addColorStop(0, 'rgba(30,26,22,0.28)'); sh.addColorStop(1, 'rgba(30,26,22,0)')
  ctx.fillStyle = sh; ctx.fillRect(stripW, 0, 26, TOJEONG_H)
  binding(ctx, 56, TOJEONG_H, '#7f8bb0', 'rgba(230,234,246,0.5)')

  const FL = 140, FR = 1166, FT = 34, FB = 1772
  frame(ctx, FL, FT, FR - FL, FB - FT)
  const L = FL + 40, R = FR - 40, B = FB - 32
  const W = R - L
  const cx0 = (L + R) / 2

  // 머리 — 이름(송명) · 2027 丁未年 + 작은 도장 · 날짜 (제첨 오른쪽)
  const headL = 392
  ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.fillStyle = INK
  const nameS = fitSize(ctx, program.name, R - headL, 56, 36, song)
  ctx.font = song(nameS); ctx.fillText(program.name, (headL + R) / 2, 148)
  ctx.textAlign = 'right'; ctx.font = hanja(50, 800)
  ctx.fillText(`${TOJEONG_YEAR.year} ${TOJEONG_YEAR.hanja}`, R - 80, 228)
  seal(ctx, R - 34, 210, 62, TOJEONG_YEAR.hanja.slice(0, 2), 'bai', 0.03, 53)
  ctx.textAlign = 'left'; ctx.font = body(400, 27); ctx.fillStyle = MUTE
  ctx.fillText(dateText(date), headL, 228)

  // 아래부터 잰다 — 안내 · 정책 · 길한 것 · 운 · 괘사, 남는 만큼 사진 · 산가지
  const blockTop = 276
  let k = 1
  let m = measureLower(ctx, input, W, k)
  let blockH = 0
  for (const kk of [1, 0.95, 0.9, 0.86, 0.82, 0.78]) {
    k = kk
    m = measureLower(ctx, input, W, k)
    const need = Math.max(artPanel(ctx, input, L, 0, W, 0, k, true), 300 * k)
    const avail = B - m.total - 30 - blockTop
    blockH = Math.min(500, avail - Math.max(need, 400 * k))
    if (blockH < 330) blockH = Math.min(500, avail - need)
    if (blockH >= 330) break
  }
  blockH = Math.max(300, blockH)
  const verseTop = blockTop + blockH + 30

  // 제첨 — 검은 쪽지(위 끝에서 사진 칸 아래까지) 속 종이 이름표에 土亭秘訣 세로
  const slipX = 188, slipW = 170, slipB = blockTop + blockH
  ctx.save()
  ctx.shadowColor = 'rgba(20,16,12,0.35)'; ctx.shadowBlur = 16; ctx.shadowOffsetX = 4; ctx.shadowOffsetY = 6
  ctx.fillStyle = '#211d1a'; ctx.fillRect(slipX, 0, slipW, slipB)
  ctx.restore()
  const rnd = seeded(91)
  ctx.globalAlpha = 0.08; ctx.strokeStyle = '#d8cdb8'
  for (let i = 0; i < 160; i++) { const yy = rnd() * slipB, xx = slipX + rnd() * slipW; ctx.beginPath(); ctx.moveTo(xx, yy); ctx.lineTo(xx + 6 + rnd() * 18, yy + (rnd() - 0.5) * 3); ctx.stroke() }
  ctx.globalAlpha = 1
  const labX = slipX + 22, labW = slipW - 44, labT = 64, labB = Math.min(slipB - 40, labT + 580)
  ctx.fillStyle = '#efe4cc'; ctx.fillRect(labX, labT, labW, labB - labT)
  ctx.strokeStyle = INK; ctx.lineWidth = 3; ctx.strokeRect(labX + 6, labT + 6, labW - 12, labB - labT - 12)
  ctx.lineWidth = 1; ctx.strokeRect(labX + 12, labT + 12, labW - 24, labB - labT - 24)
  const ts = Math.min(104, (labB - labT - 60) / 4.3)
  vertical(ctx, program.wordmark, labX + labW / 2, labT + (labB - labT - ts * 1.1 * 4) / 2, ts, ts * 1.1, hanja(ts), INK)

  // 산가지 上卦 · 中卦 · 下卦 + 사진
  const nums = rodNumbers(input)
  const photoW = Math.min(440, Math.round(blockH * 1.04))
  const photoX = R - photoW
  const rodsL = 392, labelW = 48
  const boxX = rodsL + labelW, boxW = photoX - 26 - boxX
  const gapY = 14, boxH = (blockH - gapY * 2) / 3
  ;['上卦', '中卦', '下卦'].forEach((label, i) => {
    const by = blockTop + i * (boxH + gapY)
    const ls = Math.min(34, boxH / 2.6)
    vertical(ctx, label, rodsL + labelW / 2 - 4, by + boxH / 2 - ls * 1.08, ls, ls * 1.08, hanja(ls, 800), INK)
    rodBox(ctx, boxX, by, boxW, boxH, nums[i])
  })
  ctx.strokeStyle = INK; ctx.lineWidth = 4.5; ctx.strokeRect(photoX, blockTop, photoW, blockH)
  ctx.lineWidth = 1.4; ctx.strokeRect(photoX + 8, blockTop + 8, photoW - 16, blockH - 16)
  drawCover(ctx, input.photo, input.composed ? null : input.focus, photoX + 13, blockTop + 13, photoW - 26, blockH - 26)

  // 괘사 — 큰 가로 한자 · 붉은 읽기 · 뜻 · 점선
  let y = verseTop
  ctx.textAlign = 'center'
  ctx.font = hanja(m.verseS); ctx.fillStyle = INK
  ctx.fillText(input.verse.hanja.replace(' ', '  '), cx0, y + m.verseS * 0.9)
  y += m.verseS * 1.12
  ctx.font = song(48 * k); ctx.fillStyle = RED
  ctx.fillText(input.verse.reading.replace(' ', ' · '), cx0, y + 48 * k * 0.9)
  y += 48 * k * 1.3
  ctx.font = body(400, 28 * k); ctx.fillStyle = MUTE
  m.meaning.forEach((l, i) => ctx.fillText(l, cx0, y + 38 * k * (i + 0.76)))
  y += m.meaning.length * 38 * k + 16 * k
  // 점선(옛 책 구두점 줄)
  ctx.fillStyle = 'rgba(30,26,22,0.55)'
  for (let xx = L + 6; xx < R; xx += 22) { ctx.beginPath(); ctx.arc(xx, y, 3, 0, Math.PI * 2); ctx.fill() }
  y += 22 * k
  // 운
  ctx.font = body(700, 36 * k); ctx.fillStyle = INK
  m.fortune.forEach((l, i) => ctx.fillText(l, cx0, y + 50 * k * (i + 0.76)))
  y += m.fortune.length * 50 * k + 14 * k
  rule(ctx, L, R, y); y += 16 * k
  // 길한 것 — 두 칸 두 줄
  y += luckyGrid(ctx, input, L, y, W, k, true) + 22 * k
  ctx.textAlign = 'left'
  artPanel(ctx, input, L, y, W, B - y, k, false)
}

function rule(ctx: Ctx, l: number, r: number, y: number) {
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(l, y); ctx.lineTo(r, y); ctx.stroke()
}

/** ② 아래 글 높이 — 괘사부터 안내까지 */
function measureLower(ctx: Ctx, input: TojeongPrintInput, w: number, k: number) {
  const verseS = fitSize(ctx, input.verse.hanja.replace(' ', '  '), w, 112 * k, 70, (s) => hanja(s))
  ctx.font = body(400, 28 * k)
  const meaning = wrap(ctx, input.verse.meaning, w)
  ctx.font = body(700, 36 * k)
  const fortune = wrap(ctx, input.fortune, w)
  const verseH = verseS * 1.12 + 48 * k * 1.3 + meaning.length * 38 * k + 16 * k + 22 * k
  const fortuneH = fortune.length * 50 * k + 14 * k + 16 * k
  const luckyH = luckyGrid(ctx, input, 0, 0, w, k, false) + 22 * k
  return { verseS, meaning, fortune, total: verseH + fortuneH + luckyH }
}

/** ② 띠 · 길한 자리 · 길한 색 · 들이면 좋은 것 — 두 칸 두 줄, 칸보다 길면 글씨를 줄인다 */
function luckyGrid(ctx: Ctx, input: TojeongPrintInput, x: number, y: number, w: number, k: number, draw: boolean): number {
  const cells: [string, string][] = [
    ['', input.zodiac.label],
    ['길한 자리', input.lucky.direction],
    ['길한 색', input.lucky.color],
    ['들이면 좋은 것', input.lucky.item],
  ]
  const colW = (w - 30) / 2, rowH = 54 * k
  if (!draw) return rowH * 2
  ctx.textAlign = 'left'; ctx.textBaseline = 'middle'
  cells.forEach(([label, value], i) => {
    const cx = x + (i % 2) * (colW + 30), cy = y + Math.floor(i / 2) * rowH + rowH / 2
    if (!label) {
      const gs = 44 * k
      ctx.font = hanja(gs); ctx.fillStyle = RED; ctx.fillText(input.zodiac.hanja, cx, cy + 2)
      const gw = ctx.measureText(input.zodiac.hanja).width + 14
      ctx.font = body(700, 34 * k); ctx.fillStyle = INK; ctx.fillText(value, cx + gw, cy + 2)
      return
    }
    // 붉은 작은 마름모 표 · 이름(붉은) · 값
    ctx.fillStyle = RED; ctx.save(); ctx.translate(cx + 7, cy); ctx.rotate(Math.PI / 4); ctx.fillRect(-5, -5, 10, 10); ctx.restore()
    const text = `${label} · ${value}`
    const s = fitSize(ctx, text, colW - 26, 34 * k, 24, (n) => body(700, n))
    ctx.font = body(700, s)
    ctx.fillStyle = RED; ctx.fillText(`${label} · `, cx + 24, cy + 2)
    const lw = ctx.measureText(`${label} · `).width
    ctx.fillStyle = INK; ctx.fillText(value, cx + 24 + lw, cy + 2)
  })
  ctx.textBaseline = 'alphabetic'
  return rowH * 2
}
