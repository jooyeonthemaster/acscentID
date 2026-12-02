'use client'

// HOME FIT! 나의 주거 처방전(주거복지대전) — 4×6(1200×1800, 300dpi) 인화 원판 두 가지. 기기 안에서 합성한다.
//   ① 처방전 — 미색 종이 · 초록 한 색 · 서식 줄(약국 처방전처럼): 위 머리 → 내 집 사진 → 주거 성향 유형 → Rx 처방 한마디 · 정책 3 → 마이홈포털 · QR
//   ② 우리 집 — 초록 바탕에 지붕 모양 액자 속 사진, 아래 흰 카드에 같은 글
// 넣는 것: 합성 사진 + 주거 성향 유형 + 맞춤 정책(이름 · 한 줄, 많아야 3) + 「마이홈포털(myhome.go.kr)」 + QR(정책별 공식 안내 페이지).
// 넣지 않는 것: 행사 이름 · 국토부 · LH · HUG 로고(로고는 원본을 받아 따로 정한다), 숫자(금리 · 한도 · 소득 기준).
// 어르신도 읽게 크게(2026-12-02 검토 — 한 줄 · 안내는 10pt 이상): 정책 이름 52px(약 12.5pt) · 한 줄 42px(10pt) · 처방 한마디 38px · 안내 42px · 콜센터 34px.
// 글이 길면 사진을 줄여 자리를 만든다(글을 줄이지 않는다). 처방 한마디는 두 줄 안(housing-policy.ts TEXT_MAX).

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { MYHOME_PORTAL, POLICY_NOTICE, type HousingPolicy } from '@/lib/booth/programs/housing-policy'
import { wrap } from './reading-print'

export const POLICY_W = 1200
export const POLICY_H = 1800

export interface PolicyPrintInput {
  /** 내 집 합성 사진(가로 3:2) — 못 받았으면 찍은 사진 */
  photo: HTMLImageElement | HTMLCanvasElement
  /** 찍은 사진으로 대신했을 때 얼굴 가운데(0~1) — 자르기 기준 */
  focus: { x: number; y: number } | null
  /** AI 합성 사진인가(아니면 「찍은 사진」 표시 없이 그대로) */
  composed: boolean
  type: { name: string; line: string; art: HTMLImageElement | null }
  advice: string
  policies: Pick<HousingPolicy, 'name' | 'oneLine'>[]
  /** 폰 정책 안내 QR — 없으면 마이홈포털 주소를 크게 */
  qr: HTMLImageElement | null
  date?: Date
}

type Ctx = CanvasRenderingContext2D
const SANS = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"
const font = (weight: number, size: number) => `${weight} ${size}px ${SANS}`

/** 생성을 기다리는 동안 받아 둔다(못 받으면 기본 글꼴) */
let ready: Promise<void> | null = null
export function loadPolicyPrintAssets(): Promise<void> {
  ready ??= Promise.all([400, 500, 600, 700, 800, 900].map((w) => document.fonts.load(font(w, 40), '가A1').catch(() => undefined))).then(() => undefined)
  return ready
}

interface Palette {
  paper: string; ink: string; body: string; mute: string; accent: string; accentInk: string; rule: string; soft: string
  /** 정책 번호 색(차례로) */
  marks: [string, string, string]
}
const PRESCRIPTION: Palette = { paper: '#fbf8f1', ink: '#1d2420', body: '#2f3a34', mute: '#5f6b64', accent: '#1f6f5c', accentInk: '#ffffff', rule: '#c9d6cf', soft: '#e6efe9', marks: ['#1f6f5c', '#1f6f5c', '#1f6f5c'] }
const HOME: Palette = { paper: '#ffffff', ink: '#1d2420', body: '#2f3a34', mute: '#5f6b64', accent: '#1f6f5c', accentInk: '#fffaf0', rule: '#dfe7e2', soft: '#f2f6f3', marks: ['#1f6f5c', '#d9733a', '#3a6aa8'] }

/** 사진을 칸에 꽉 차게 — 합성 사진(3:2)은 가운데, 찍은 사진은 얼굴을 위 40% 쯤에 */
function drawCover(ctx: Ctx, pic: PolicyPrintInput['photo'], focus: PolicyPrintInput['focus'], x: number, y: number, w: number, h: number) {
  const iw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const ih = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale, sh = h / scale
  const fx = (focus?.x ?? 0.5) * iw, fy = (focus?.y ?? 0.45) * ih
  const sx = Math.max(0, Math.min(iw - sw, fx - sw / 2))
  const sy = Math.max(0, Math.min(ih - sh, focus ? fy - sh * 0.42 : (ih - sh) / 2))
  ctx.drawImage(pic, sx, sy, sw, sh, x, y, w, h)
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.roundRect(x, y, w, h, r)
}

/** 주거 성향 유형 — 왼쪽 동그란 그림 + 이름 · 한 줄. 돌려주는 값은 높이(잴 때와 그릴 때 같은 w 를 넘긴다) */
function typeBlock(ctx: Ctx, input: PolicyPrintInput, p: Palette, x: number, y: number, w: number, draw: boolean, art = 104): number {
  const tx = art + 24
  let cy = y
  ctx.font = font(700, 26)
  if (draw) {
    const label = '주거 성향 유형'
    const lw = ctx.measureText(label).width + 26
    roundRect(ctx, x + tx, cy, lw, 38, 19); ctx.fillStyle = p.soft; ctx.fill()
    ctx.fillStyle = p.accent; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillText(label, x + tx + 13, cy + 20)
  }
  cy += 44
  const line = (text: string, f: string, color: string, lh: number) => {
    ctx.font = f
    const lines = wrap(ctx, text, w - tx)
    if (draw) { ctx.fillStyle = color; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'; lines.forEach((l, i) => ctx.fillText(l, x + tx, cy + lh * (i + 0.8))) }
    cy += lines.length * lh
  }
  line(input.type.name, font(800, 54), p.ink, 62)
  line(input.type.line, font(500, 36), p.body, 44)
  const h = Math.max(cy - y, art)
  if (draw && input.type.art) {
    const cx = x + art / 2, cyy = y + h / 2
    ctx.save()
    ctx.beginPath(); ctx.arc(cx, cyy, art / 2, 0, Math.PI * 2); ctx.clip()
    drawCover(ctx, input.type.art, null, cx - art / 2, cyy - art / 2, art, art)
    ctx.restore()
    ctx.beginPath(); ctx.arc(cx, cyy, art / 2, 0, Math.PI * 2); ctx.lineWidth = 4; ctx.strokeStyle = p.accent; ctx.stroke()
  }
  return h
}

/** Rx — 왼쪽 큰 Rx 옆에 처방 한마디, 아래 정책(번호 · 이름 · 한 줄). 높이를 재고(draw=false) 그린다 */
function prescription(ctx: Ctx, input: PolicyPrintInput, p: Palette, x: number, y: number, w: number, draw: boolean): number {
  let cy = y
  const rx = 84
  ctx.font = font(500, 38)
  const advice = wrap(ctx, input.advice, w - rx)
  if (draw) {
    ctx.font = `italic 800 60px ${SANS}`; ctx.fillStyle = p.accent; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
    ctx.fillText('Rx', x, cy + 54)
    ctx.font = font(500, 38); ctx.fillStyle = p.body
    advice.forEach((l, i) => ctx.fillText(l, x + rx, cy + 50 * (i + 0.8)))
  }
  cy += Math.max(advice.length * 50, 64) + 14
  input.policies.slice(0, 3).forEach((policy, i) => {
    const mark = 56, gap = 20
    const rowTop = cy
    ctx.font = font(800, 52)
    const nameLines = wrap(ctx, policy.name, w - mark - gap)
    ctx.font = font(500, 42)
    const lineLines = wrap(ctx, policy.oneLine, w - mark - gap)
    if (draw) {
      ctx.beginPath(); ctx.arc(x + mark / 2, rowTop + 33, mark / 2, 0, Math.PI * 2); ctx.fillStyle = p.marks[i]; ctx.fill()
      ctx.fillStyle = p.accentInk; ctx.font = font(800, 34); ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(String(i + 1), x + mark / 2, rowTop + 35)
      ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
      ctx.font = font(800, 52); ctx.fillStyle = p.ink
      nameLines.forEach((l, j) => ctx.fillText(l, x + mark + gap, rowTop + 51 + j * 62))
      ctx.font = font(500, 42); ctx.fillStyle = p.body
      lineLines.forEach((l, j) => ctx.fillText(l, x + mark + gap, rowTop + nameLines.length * 62 + 40 + j * 52))
    }
    cy += nameLines.length * 62 + lineLines.length * 52 + 14
  })
  return cy - y
}

/** 아래 띠 — 안내 · 마이홈포털 · QR. 높이 고정 */
const FOOT_H = 250
function foot(ctx: Ctx, input: PolicyPrintInput, p: Palette, x: number, y: number, w: number) {
  const qr = 206
  const textW = w - qr - 28
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
  ctx.strokeStyle = p.rule; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke()
  let cy = y + 14
  ctx.font = font(700, 40); ctx.fillStyle = p.body
  for (const l of wrap(ctx, POLICY_NOTICE.split(' · ')[0] + '.', textW)) { ctx.fillText(l, x, cy + 42); cy += 50 }
  ctx.font = font(800, 40); ctx.fillStyle = p.accent
  for (const l of wrap(ctx, `자세한 자격은 ${MYHOME_PORTAL.name}(${MYHOME_PORTAL.host})에서 확인하세요`, textW)) { ctx.fillText(l, x, cy + 42); cy += 50 }
  ctx.font = font(600, 34); ctx.fillStyle = p.body
  ctx.fillText(`${MYHOME_PORTAL.callName} ${MYHOME_PORTAL.call}`, x, cy + 38)
  // QR(폰에서 사진 · 정책별 공식 안내) — 없으면 주소 상자
  const qx = x + w - qr, qy = y + 20
  if (input.qr) {
    ctx.fillStyle = '#fff'; ctx.fillRect(qx - 6, qy - 6, qr + 12, qr + 12)
    ctx.drawImage(input.qr, qx, qy, qr, qr)
  } else {
    roundRect(ctx, qx, qy, qr, qr, 16); ctx.strokeStyle = p.accent; ctx.lineWidth = 3; ctx.stroke()
    ctx.fillStyle = p.accent; ctx.font = font(800, 30); ctx.textAlign = 'center'
    ctx.fillText('myhome', qx + qr / 2, qy + qr / 2 - 4); ctx.fillText('.go.kr', qx + qr / 2, qy + qr / 2 + 34)
    ctx.textAlign = 'left'
  }
}

function head(ctx: Ctx, program: ProgramDef, p: Palette, x: number, y: number, w: number, onDark: boolean, date: Date) {
  ctx.textBaseline = 'alphabetic'; ctx.textAlign = 'left'
  ctx.font = `italic 900 60px ${SANS}`; ctx.fillStyle = onDark ? p.accentInk : p.accent
  ctx.fillText(program.wordmark, x, y + 58)
  ctx.textAlign = 'right'
  ctx.font = font(800, 40); ctx.fillStyle = onDark ? p.accentInk : p.ink
  ctx.fillText('나의 주거 처방전', x + w, y + 42)
  ctx.font = font(600, 28); ctx.fillStyle = onDark ? 'rgba(255,250,240,0.85)' : p.body
  ctx.fillText(`${date.getFullYear()}. ${date.getMonth() + 1}. ${date.getDate()}.`, x + w, y + 78)
  ctx.textAlign = 'left'
}

/** 사진 안 오른쪽 아래 작은 띠(합성 사진 표기) — 읽히게 28px · 반투명 바탕 */
function photoNote(ctx: Ctx, input: PolicyPrintInput, right: number, bottom: number) {
  if (!input.composed) return
  const text = 'AI가 만든 합성 사진'
  ctx.font = font(700, 28)
  const tw = ctx.measureText(text).width
  ctx.fillStyle = 'rgba(20,28,24,0.62)'; roundRect(ctx, right - tw - 32, bottom - 50, tw + 22, 40, 8); ctx.fill()
  ctx.fillStyle = '#fff'; ctx.textAlign = 'right'; ctx.textBaseline = 'middle'
  ctx.fillText(text, right - 21, bottom - 29)
  ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic'
}

/** 원판 한 장 → JPEG data URL */
export function renderPolicyPrint(program: ProgramDef, design: 0 | 1, input: PolicyPrintInput): string {
  const canvas = document.createElement('canvas')
  canvas.width = POLICY_W; canvas.height = POLICY_H
  const ctx = canvas.getContext('2d')!
  const date = input.date ?? new Date()
  if (design === 0) drawPrescription(ctx, program, input, date)
  else drawHome(ctx, program, input, date)
  return canvas.toDataURL('image/jpeg', 0.93)
}

/** ① 처방전 — 미색 종이 · 초록 서식 줄 */
function drawPrescription(ctx: Ctx, program: ProgramDef, input: PolicyPrintInput, date: Date) {
  const p = PRESCRIPTION
  const M = 64, W = POLICY_W - M * 2
  ctx.fillStyle = p.paper; ctx.fillRect(0, 0, POLICY_W, POLICY_H)
  // 서식 테두리(겹줄)
  ctx.strokeStyle = p.accent; ctx.lineWidth = 6; ctx.strokeRect(24, 24, POLICY_W - 48, POLICY_H - 48)
  ctx.lineWidth = 2; ctx.strokeRect(36, 36, POLICY_W - 72, POLICY_H - 72)
  head(ctx, program, p, M, 50, W, false, date)
  ctx.strokeStyle = p.accent; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(M, 146); ctx.lineTo(M + W, 146); ctx.stroke()

  const footY = POLICY_H - 42 - FOOT_H
  const typeH = typeBlock(ctx, input, p, M, 0, W, false)
  const rxH = prescription(ctx, input, p, M, 0, W, false)
  const textH = typeH + 18 + 3 + 16 + rxH
  const photoTop = 164
  // 사진은 3:2 를 기본으로, 글이 길면 줄인다(글을 줄이지 않는다)
  const ph = Math.max(360, Math.min(Math.round(W / 1.5), footY - 8 - textH - 22 - photoTop))
  const pw = Math.min(W, Math.round(ph * 1.5))
  const px = M + (W - pw) / 2
  drawCover(ctx, input.photo, input.composed ? null : input.focus, px, photoTop, pw, ph)
  ctx.strokeStyle = p.ink; ctx.lineWidth = 2; ctx.strokeRect(px, photoTop, pw, ph)
  photoNote(ctx, input, px + pw, photoTop + ph)
  let y = photoTop + ph + 22
  typeBlock(ctx, input, p, M, y, W, true)
  y += typeH + 18
  ctx.strokeStyle = p.rule; ctx.lineWidth = 3
  ctx.beginPath(); ctx.moveTo(M, y); ctx.lineTo(M + W, y); ctx.stroke()
  prescription(ctx, input, p, M, y + 16, W, true)
  foot(ctx, input, p, M, footY, W)
}

/** ② 우리 집 — 초록 바탕 · 지붕 있는 집 모양 액자(사진 + 주거 성향 유형) · 아래 흰 카드(처방 · 정책 · 안내) */
function drawHome(ctx: Ctx, program: ProgramDef, input: PolicyPrintInput, date: Date) {
  const p = HOME
  const M = 52, W = POLICY_W - M * 2
  ctx.fillStyle = p.accent; ctx.fillRect(0, 0, POLICY_W, POLICY_H)
  head(ctx, program, p, M, 30, W, true, date)

  const pad = 36
  const cardBottom = POLICY_H - 28
  const footY = cardBottom - 14 - FOOT_H
  const rxH = prescription(ctx, input, p, M + pad, 0, W - pad * 2, false)
  const cardTop = footY - 14 - rxH - 28
  // 집 — 지붕(roof) + 몸통(사진 + 유형 띠). 유형 띠는 사진 폭으로 그리므로 같은 폭으로 잰다(사진이 줄면 줄 수가 바뀐다 — 몇 번 맞춘다)
  const roofTop = 120, roof = 70
  const bodyTop = roofTop + roof
  const typeArt = 88
  const maxPw = W - 100
  let pw = maxPw, ph = Math.round(pw / 1.5), typeH = 0
  for (let i = 0; i < 4; i++) {
    typeH = typeBlock(ctx, input, p, 0, 0, pw - 12, false, typeArt)
    ph = Math.max(330, Math.min(Math.round(maxPw / 1.5), cardTop - 18 - (typeH + 30) - 12 - bodyTop))
    const next = Math.round(ph * 1.5)
    if (next === pw) break
    pw = next
  }
  typeH = typeBlock(ctx, input, p, 0, 0, pw - 12, false, typeArt)
  const stripH = typeH + 30
  const hx = (POLICY_W - pw) / 2 - 16, hw = pw + 32
  const bodyH = 12 + ph + stripH
  ctx.fillStyle = '#fffaf0'
  ctx.beginPath(); ctx.moveTo(hx - 24, bodyTop + 4); ctx.lineTo(POLICY_W / 2, roofTop); ctx.lineTo(hx + hw + 24, bodyTop + 4); ctx.closePath(); ctx.fill()
  ctx.fillRect(hx + hw - 120, roofTop + 4, 38, 52)
  ctx.fillRect(hx, bodyTop, hw, bodyH)
  ctx.fillStyle = p.accent; ctx.beginPath(); ctx.arc(POLICY_W / 2, roofTop + 44, 15, 0, Math.PI * 2); ctx.fill()
  const px = hx + 16, py = bodyTop + 12
  drawCover(ctx, input.photo, input.composed ? null : input.focus, px, py, pw, ph)
  photoNote(ctx, input, px + pw, py + ph)
  typeBlock(ctx, input, p, px + 6, py + ph + 16, pw - 12, true, typeArt)

  // 흰 카드 — 집 아래에서 시작(집이 길어지면 카드가 내려간다)
  const top = Math.max(cardTop, bodyTop + bodyH + 18)
  roundRect(ctx, M, top, W, cardBottom - top, 32); ctx.fillStyle = p.paper; ctx.fill()
  prescription(ctx, input, p, M + pad, top + 26, W - pad * 2, true)
  foot(ctx, input, p, M + pad, footY, W - pad * 2)
}
