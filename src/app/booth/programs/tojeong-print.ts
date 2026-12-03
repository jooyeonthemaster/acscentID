'use client'

// 로봇 AI 주거복지 토정비결(주거복지대전 로봇 부스 새 안) — 4×6(1200×1800, 300dpi) 인화 원판 두 가지. 기기 안에서 합성한다.
// A안 「옛 책 토정비결」(2026-12-03 승인 목업 design-review/housing-mockups-20261203/type-v3/tojeong-A-print-1 · print-2).
//   ① 목판본 — 옛 책 한 쪽: 한지 · 먹 겹줄 광곽 · 왼쪽 끝 쪽빛 실 다섯 바늘 매듭. 왼쪽 위 겹줄 사진판, 오른쪽에 괘사를 큰 한자 두 줄(세로) + 붉은 한글 읽기,
//      사진 아래 괘 뜻 · 올해 우리 집 운(풀이) · 붉은 도장 꼬리표(띠 · 길한 것), 아래 정책 셋 장부 표 → 안내 · QR, 위 오른쪽 붉은 丁未 도장
//   ② 산가지 괘 — 왼쪽 쪽빛 천 표지 띠 + 검은 제첨(土亭秘訣 세로 쪽지). 사진 옆에 上卦 · 中卦 · 下卦 산가지 셋 → 큰 가로 괘사 · 붉은 읽기 · 뜻 → 운 → 길한 것 → 정책 → 안내 · QR
// 넣는 것: 합성 사진(「AI가 만든 합성 사진」) + 2027 丁未年 · 날짜 + 괘사(한자 · 읽기 · 뜻) + 집 운(AI 또는 미리 쓴 글) + 띠 · 길한 것 + 처방 한마디 + 정책 3(이름 · 한 줄)
//          + 「대상이 될 수 있는 정책이에요」 · 마이홈포털 · 콜센터 · 「재미로 보는 풀이」 + QR.
// 넣지 않는 것: 행사 이름 · 기관 로고(HOME FIT! 과 같다 — 로고는 원본을 받아 따로), 정책 숫자.
// 글꼴(housing-fonts) — 한자: hz-chiron(목판 명조) · 한글 제목 · 읽기: hz-songmyung · 본문 · 표 · 안내: hz-gowun. 글이 길면 사진을 줄이고, 그래도 넘치면 글씨를 조금씩 줄인다(넘치지 않게).

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { MYHOME_PORTAL, POLICY_NOTICE, type HousingPolicy } from '@/lib/booth/programs/housing-policy'
import { CONCERN_VERSE, SITES, TOJEONG_YEAR } from '@/lib/booth/programs/housing-tojeong'
import { HZ, loadHousingPrintFonts } from './housing-fonts'
import { wrap } from './reading-print'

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
  advice: string
  policies: Pick<HousingPolicy, 'name' | 'oneLine'>[]
  qr: HTMLImageElement | null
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

/** 원판 한 장 → JPEG data URL */
export function renderTojeongPrint(program: ProgramDef, design: 0 | 1, input: TojeongPrintInput): string {
  const canvas = document.createElement('canvas')
  canvas.width = TOJEONG_W; canvas.height = TOJEONG_H
  const ctx = canvas.getContext('2d')!
  const date = input.date ?? new Date()
  if (design === 0) drawWoodblock(ctx, program, input, date)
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

/** 안내 · QR — 아래 맞춤. 높이를 재고(draw=false) 그린다. bottom = 아래 끝 */
function foot(ctx: Ctx, input: TojeongPrintInput, x: number, bottom: number, w: number, k: number, draw: boolean): number {
  const qr = 184
  const tw = w - qr - 28
  const rows: { text: string; font: string; color: string; lh: number }[] = []
  const push = (text: string, font: string, color: string, lh: number) => {
    ctx.font = font
    for (const l of wrap(ctx, text, tw)) rows.push({ text: l, font, color, lh })
  }
  push(POLICY_NOTICE.split(' · ')[0], body(700, 32 * k), INK, 42 * k)
  push(`자세한 자격은 ${MYHOME_PORTAL.name}(${MYHOME_PORTAL.host})에서 확인하세요`, body(700, 32 * k), INK, 42 * k)
  push(`${MYHOME_PORTAL.callName} ${MYHOME_PORTAL.call}`, body(700, 30 * k), BODY, 42 * k)
  push('옛 토정비결 형식을 빌려 재미로 보는 풀이예요', body(400, 28 * k), MUTE, 38 * k)
  const textH = rows.reduce((a, r) => a + r.lh, 0)
  const h = Math.max(qr, textH)
  if (!draw) return h
  const top = bottom - h
  let cy = top + (h - textH)
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  for (const r of rows) { ctx.font = r.font; ctx.fillStyle = r.color; ctx.fillText(r.text, x, cy + r.lh * 0.76); cy += r.lh }
  const qx = x + w - qr, qy = bottom - qr
  if (input.qr) {
    ctx.fillStyle = '#fff'; ctx.fillRect(qx - 8, qy - 8, qr + 16, qr + 16)
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(qx - 8, qy - 8, qr + 16, qr + 16)
    ctx.drawImage(input.qr, qx, qy, qr, qr)
  } else {
    ctx.strokeStyle = RED; ctx.lineWidth = 3; ctx.strokeRect(qx, qy, qr, qr)
    ctx.fillStyle = RED; ctx.font = body(700, 30); ctx.textAlign = 'center'
    ctx.fillText('myhome', qx + qr / 2, qy + qr / 2 - 4); ctx.fillText('.go.kr', qx + qr / 2, qy + qr / 2 + 34)
    ctx.textAlign = 'left'
  }
  return h
}

/** 날짜(오늘) */
const dateText = (d: Date) => `${d.getFullYear()}. ${d.getMonth() + 1}. ${d.getDate()}.`

/**
 * 올해 집 운을 여는 주거복지 — 머리(송명) · 처방 한마디 · 정책 셋.
 *  table: 장부 표(번호 칸 · 줄 긋기) — ① 목판본 / list: 번호 · 이름 — 한 줄 — ② 산가지 괘.
 *  이름과 한 줄이 한 줄에 들어가면 한 줄로, 아니면 이름 아래에 한 줄(줄바꿈). 높이를 재고(draw=false) 그린다
 */
function policyBlock(ctx: Ctx, input: TojeongPrintInput, x: number, y: number, w: number, k: number, look: 'table' | 'list', draw: boolean): number {
  let cy = y
  const headS = 44 * k
  if (draw) { ctx.font = song(headS); ctx.fillStyle = INK; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; ctx.fillText('올해 집 운을 여는 주거복지', x, cy + headS * 0.92) }
  cy += headS * 1.3
  if (look === 'list' && draw) { ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.stroke() }
  cy += look === 'list' ? 12 * k : 0
  ctx.font = body(400, 29 * k)
  const advice = wrap(ctx, input.advice, w)
  if (draw) { ctx.fillStyle = MUTE; advice.forEach((l, i) => ctx.fillText(l, x, cy + 38 * k * (i + 0.76))) }
  cy += advice.length * 38 * k + 10 * k

  const numW = look === 'table' ? 60 : 44
  const pad = look === 'table' ? 13 * k : 6 * k
  const tx = x + numW + (look === 'table' ? 18 : 10)
  const tw = x + w - tx - (look === 'table' ? 16 : 0)
  const nameF = body(700, 36 * k), oneF = body(400, 30 * k)
  const nameLH = 46 * k, oneLH = 40 * k
  const top = cy
  const dash = ' — '
  input.policies.slice(0, 3).forEach((p, i) => {
    ctx.font = nameF; const nw = ctx.measureText(p.name).width
    ctx.font = oneF; const dw = ctx.measureText(dash).width, ow = ctx.measureText(p.oneLine).width
    const single = nw + dw + ow <= tw
    ctx.font = nameF; const names = single ? [p.name] : wrap(ctx, p.name, tw)
    ctx.font = oneF; const ones = single ? [] : wrap(ctx, p.oneLine, tw)
    const rowH = pad * 2 + names.length * nameLH + ones.length * oneLH
    if (draw) {
      ctx.textBaseline = 'alphabetic'
      // 번호
      ctx.font = body(700, 34 * k); ctx.fillStyle = look === 'table' ? INK : RED; ctx.textAlign = 'center'
      ctx.fillText(String(i + 1), x + numW / 2, cy + pad + nameLH * 0.76)
      ctx.textAlign = 'left'
      ctx.font = nameF; ctx.fillStyle = INK
      names.forEach((l, j) => ctx.fillText(l, tx, cy + pad + nameLH * (j + 0.76)))
      if (single) {
        ctx.font = oneF; ctx.fillStyle = MUTE; ctx.fillText(dash, tx + nw, cy + pad + nameLH * 0.76)
        ctx.fillStyle = BODY; ctx.fillText(p.oneLine, tx + nw + dw, cy + pad + nameLH * 0.76)
      } else {
        ctx.font = oneF; ctx.fillStyle = BODY
        ones.forEach((l, j) => ctx.fillText(l, tx, cy + pad + names.length * nameLH + oneLH * (j + 0.74)))
      }
      if (look === 'table' && i > 0) { ctx.strokeStyle = INK; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x, cy); ctx.lineTo(x + w, cy); ctx.stroke() }
    }
    cy += rowH
  })
  if (draw && look === 'table') {
    ctx.strokeStyle = INK
    ctx.lineWidth = 3; ctx.strokeRect(x, top, w, cy - top)
    ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(x + numW, top); ctx.lineTo(x + numW, cy); ctx.stroke()
  }
  return cy - y
}

// ───────────────────────── ① 목판본 ─────────────────────────

/** 붉은 도장 꼬리표(띠 · 길한 것) — 흐르게 놓고 넘치면 다음 줄. 높이를 재고(draw=false) 그린다 */
function stampLabels(ctx: Ctx, input: TojeongPrintInput, x: number, y: number, w: number, k: number, draw: boolean): number {
  const items: [string, string][] = [
    ['', input.zodiac.label],
    ['길한 자리', input.lucky.direction],
    ['길한 색', input.lucky.color],
    ['들이면 좋은 것', input.lucky.item],
  ]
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

function drawWoodblock(ctx: Ctx, program: ProgramDef, input: TojeongPrintInput, date: Date) {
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

  // 맞추기 — 글씨 배율 k(1 → 0.8)를 내려 가며 사진이 340 이상이 되는 첫 배율
  let k = 1
  let plan = layoutLeft(ctx, input, k, leftW)
  let footH = 0, polH = 0, policyTop = 0, photoH = 0
  for (const kk of [1, 0.95, 0.9, 0.86, 0.82, 0.78]) {
    k = kk
    plan = layoutLeft(ctx, input, k, leftW)
    footH = foot(ctx, input, L, B, W, k, false)
    polH = policyBlock(ctx, input, L, 0, W, k, 'table', false)
    policyTop = B - footH - 26 * k - polH
    photoH = Math.min(560, policyTop - 30 - T - 28 - plan.fixed)
    if (photoH >= 340) break
  }
  photoH = Math.max(280, photoH)

  // 사진판 — 겹줄 먹 테두리
  const plateW = leftW, plateH = photoH + 28
  ctx.strokeStyle = INK
  ctx.lineWidth = 4.5; ctx.strokeRect(L, T, plateW, plateH)
  ctx.lineWidth = 1.5; ctx.strokeRect(L + 8, T + 8, plateW - 16, plateH - 16)
  drawCover(ctx, input.photo, input.composed ? null : input.focus, L + 14, T + 14, plateW - 28, photoH)
  ctx.lineWidth = 1.2; ctx.strokeRect(L + 14, T + 14, plateW - 28, photoH)
  let y = T + plateH + 14 * k
  if (input.composed) {
    // 「AI가 만든 합성 사진」 — 사진판 아래 작은 먹 꼬리표
    ctx.font = body(700, 26 * k)
    const t = 'AI가 만든 합성 사진'
    const tw = ctx.measureText(t).width + 26 * k
    ctx.fillStyle = 'rgba(255,252,244,0.6)'; ctx.fillRect(L, y, tw, 42 * k)
    ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(L, y, tw, 42 * k)
    ctx.fillStyle = INK; ctx.textBaseline = 'middle'; ctx.fillText(t, L + 13 * k, y + 22 * k); ctx.textBaseline = 'alphabetic'
    y += 42 * k
  }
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
  const colTop = T, colBottom = policyTop - 26 * k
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

  // 정책 장부 · 안내
  policyBlock(ctx, input, L, policyTop, W, k, 'table', true)
  foot(ctx, input, L, B, W, k, true)
}

/** ① 사진 아래 글(괘 뜻 · 운 · 꼬리표)의 높이 — 사진 높이를 정하려고 먼저 잰다 */
function layoutLeft(ctx: Ctx, input: TojeongPrintInput, k: number, w: number) {
  const gap = 18 * k
  ctx.font = body(400, 27 * k)
  const meaning = wrap(ctx, input.verse.meaning, w)
  ctx.font = body(700, 38 * k)
  const fortune = wrap(ctx, input.fortune, w)
  const labels = stampLabels(ctx, input, 0, 0, w, k, false)
  const fixed = 14 * k + (input.composed ? 42 * k : 0) + gap + meaning.length * 36 * k + gap + fortune.length * 52 * k + gap + labels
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

/** 산가지 한 칸 — 겹줄 칸 안에 셈막대(5 이상은 가로 막대 하나 + 세로) */
function rodBox(ctx: Ctx, x: number, y: number, w: number, h: number, n: number) {
  ctx.strokeStyle = INK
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
    ctx.fillStyle = g; ctx.beginPath(); ctx.roundRect(rx, ry, rw, rh, Math.min(rw, rh) / 2); ctx.fill()
  }
  for (let i = 0; i < vertical; i++) rod(x0 + i * gap, y0, rodW, rodH)
  if (n > 5) rod(x + w * 0.2, y + h * 0.2, w * 0.6, rodW)
  // 수(一~八) — 칸 오른쪽 아래 작은 붉은 한자
  const fs = Math.min(30, h * 0.24)
  ctx.font = hanja(fs, 800); ctx.fillStyle = RED; ctx.textAlign = 'right'; ctx.textBaseline = 'alphabetic'
  ctx.fillText('一二三四五六七八'[n - 1], x + w - 14, y + h - 14)
  ctx.textAlign = 'left'
}

function drawCountingRods(ctx: Ctx, program: ProgramDef, input: TojeongPrintInput, date: Date) {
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
  for (const kk of [1, 0.95, 0.9, 0.86, 0.82, 0.78]) {
    k = kk
    m = measureLower(ctx, input, W, k)
    if (B - m.total - 30 - blockTop >= 330) break
  }
  const blockH = Math.max(300, Math.min(470, B - m.total - 30 - blockTop))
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
  if (input.composed) {
    const t = 'AI가 만든 합성 사진'
    ctx.font = body(700, 24); const tw = ctx.measureText(t).width + 22
    const tx = photoX + photoW - 13 - tw, ty = blockTop + blockH - 13 - 40
    ctx.fillStyle = 'rgba(30,26,22,0.72)'; ctx.fillRect(tx, ty, tw, 40)
    ctx.fillStyle = '#fbf5e8'; ctx.textBaseline = 'middle'; ctx.fillText(t, tx + 11, ty + 21); ctx.textBaseline = 'alphabetic'
  }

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
  y += luckyGrid(ctx, input, L, y, W, k, true) + 14 * k
  rule(ctx, L, R, y); y += 18 * k
  ctx.textAlign = 'left'
  policyBlock(ctx, input, L, y, W, k, 'list', true)
  foot(ctx, input, L, B, W, k, true)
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
  const luckyH = luckyGrid(ctx, input, 0, 0, w, k, false) + 14 * k + 18 * k
  const policyH = policyBlock(ctx, input, 0, 0, w, k, 'list', false)
  const footH = foot(ctx, input, 0, 0, w, k, false)
  return { verseS, meaning, fortune, total: verseH + fortuneH + luckyH + policyH + 20 * k + footH }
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
