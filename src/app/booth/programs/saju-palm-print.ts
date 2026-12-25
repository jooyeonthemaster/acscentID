'use client'

// 사주 + 손금(롯데시네마 lotte-cine-saju-palm, 2026-12-25) 4×6 세로 한 장(1200×1800) — 사주 카드(saju-print.ts) · 손금 감정서(palm-print.ts)의 결:
// 한지 바탕 · 먹 · 붉은 한자 · 丁未 낙관. 영어 · 뱃지는 쓰지 않는다(이전 사용자 지시 — 맨 아래 행사 띠 자리 문구만 예외, brand.ts).
//   위 왼쪽: 얼굴(AI 사주 초상 · 또는 찍은 사진 그대로 — 뒷사람은 흐리게) / 위 오른쪽: 2027 丁未年 · 원국 여덟 칸 · 오행 · 띠 · 일간 · 도움 기운 · 키워드
//   가운데: 정미년 새해 한 줄 / 아래: 주인공 손금(오린 손 + 붓빛 손금 · 한 낱말 · 한 줄) / 맺음(행운 · 안내) + 자세한 풀이 QR(또는 낙관)
//   맨 아래: 롯데시네마 행사 띠(PRINT_BAND_H — 문구 · 그림은 src/lib/booth/lotte-cine/brand.ts)
// 화면 미리보기 = 폰 저장 = 인쇄 원판(같은 JPEG). 인화지 QR 을 켜면 인쇄본만 낙관 자리에 QR 이 들어간다(QR 은 폰 저장 사진의 주소라 폰 사진에는 넣을 수 없다).

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { keywordOf, type PalmReport } from '@/lib/booth/programs/palm-reading'
import { sajuNatureOf, type ReadingStory, type SajuView } from '@/lib/booth/programs/reading'
import { ELEMENT_HANJA, GAN, GAN_ELEMENT, GAN_HANJA, JI, JI_ELEMENT, JI_HANJA, principalStemOf, sipseongOf, type Element } from '@/lib/saju'
import { LOTTE_PRINT_BAND, PRINT_BAND_H } from '@/lib/booth/lotte-cine/brand'
import type { HandCutout } from './palm-cutout'
import type { PalmScan } from './palm-scan'
import { drawHand, meaning } from './palm-print'
import { grain } from './portrait-print'
import { READING_H, READING_W, wrap } from './reading-print'

type Ctx = CanvasRenderingContext2D
type Pic = HTMLImageElement | HTMLCanvasElement

const SERIF = "'nh-serif', 'Times New Roman', serif"
const MYEONGJO = "'nh-myeongjo', 'Noto Serif KR', 'AppleMyungjo', 'Batang', serif"
const HANJA = "'nh-hanja', 'Noto Serif KR', 'AppleMyungjo', 'Batang', serif"
const BRUSH = "'nh-brush', 'nh-myeongjo', 'Noto Serif KR', 'AppleMyungjo', serif"
const SANS = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"

const PAPER = '#ece1c8'
const INK = '#1e1711'
const BODY = '#3a2f24'
const MUTE = '#7d6e5c'
const RED = '#a3271c'
const RULE = 'rgba(120, 70, 35, 0.35)'
const ELEMENT_ORDER: Element[] = ['목', '화', '토', '금', '수']
/** 오행 칸 색 — 사주 카드(saju-print.ts CELL)와 같다 */
const CELL: Record<Element, { bg: string; ink: string; edge?: string }> = {
  목: { bg: '#2f8a4c', ink: '#ffffff' },
  화: { bg: '#cf3a2b', ink: '#ffffff' },
  토: { bg: '#e2b11a', ink: '#1a1a1a' },
  금: { bg: '#f7f4ec', ink: '#1a1a1a', edge: '#b9b7af' },
  수: { bg: '#1b2030', ink: '#ffffff', edge: '#5b6380' },
}

export const SAJU_PALM_NOTICE = '생년월일 · 손금으로 재미 삼아 풀어 본 새해 이야기예요. 앞날 · 건강 · 인연을 판정하지 않아요. 생년월일은 저장하지 않고, 손은 이 기기 안에서만 재었어요.'

export interface SajuPalmPrintInput {
  /** 얼굴 — AI 초상(portrait true) 또는 찍은 사진(뒷사람 흐림) */
  photo: Pic
  portrait: boolean
  /** 찍은 사진일 때 얼굴(들) 가운데(0~1) */
  focus: { x: number; y: number } | null
  story: ReadingStory
  saju: SajuView
  palm: { report: PalmReport; scan: PalmScan; cut: HandCutout | null } | null
  /** 인쇄본 QR(그림) — 없으면 낙관 */
  qr?: HTMLImageElement | null
}

let bandImage: HTMLImageElement | null | undefined
/** 행사 띠 그림(brand.ts image) — 있으면 받아 둔다 */
export function loadSajuPalmPrintAssets(): Promise<void> {
  const src = LOTTE_PRINT_BAND.image
  if (!src || bandImage !== undefined) return Promise.resolve()
  return new Promise((resolve) => {
    const img = new Image()
    img.onload = () => { bandImage = img; resolve() }
    img.onerror = () => { bandImage = null; resolve() }
    img.src = src
  })
}

function para(ctx: Ctx, text: string, font: string, color: string, lh: number, x: number, y: number, w: number, draw = true, max = 9): number {
  ctx.font = font
  let lines = wrap(ctx, text, w)
  if (lines.length > max) { lines = lines.slice(0, max); lines[max - 1] = `${lines[max - 1].replace(/[.,]?\s*$/, '')}…` }
  if (draw) { ctx.fillStyle = color; ctx.textAlign = 'left'; lines.forEach((l, i) => ctx.fillText(l, x, y + lh * (i + 0.78))) }
  return lines.length * lh
}

function rule(ctx: Ctx, x: number, y: number, w: number, dash = false) {
  ctx.save()
  if (dash) ctx.setLineDash([4, 6])
  ctx.strokeStyle = RULE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke()
  ctx.restore()
}

function roundRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath()
}

/** 丁未 낙관 */
function seal(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save()
  ctx.fillStyle = RED; ctx.globalAlpha = 0.92
  ctx.beginPath(); ctx.moveTo(x + 2, y + 1); ctx.lineTo(x + s - 1, y + 3); ctx.lineTo(x + s, y + s - 2); ctx.lineTo(x + 1, y + s); ctx.closePath(); ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = '#f3e7cf'; ctx.lineWidth = 2; ctx.strokeRect(x + 7, y + 7, s - 14, s - 14)
  ctx.fillStyle = '#f6ecd6'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = `${Math.round(s * 0.36)}px ${HANJA}`
  ctx.fillText('丁', x + s / 2, y + s * 0.3); ctx.fillText('未', x + s / 2, y + s * 0.7)
  ctx.textBaseline = 'alphabetic'
  ctx.restore()
}

/** 사진을 칸에 꽉 차게 — 초상은 가운데 위쪽(지시문이 얼굴을 위 가운데에 둔다), 찍은 사진은 얼굴(들)을 위 40% 쯤에 */
function cover(ctx: Ctx, pic: Pic, focus: { x: number; y: number } | null, x: number, y: number, w: number, h: number) {
  const iw = pic instanceof HTMLImageElement ? pic.naturalWidth : pic.width
  const ih = pic instanceof HTMLImageElement ? pic.naturalHeight : pic.height
  const scale = Math.max(w / iw, h / ih)
  const sw = w / scale, sh = h / scale
  const fx = (focus?.x ?? 0.5) * iw, fy = (focus?.y ?? 0.42) * ih
  const sx = Math.max(0, Math.min(iw - sw, fx - sw / 2))
  const sy = Math.max(0, Math.min(ih - sh, fy - sh * 0.42))
  ctx.drawImage(pic, sx, sy, sw, sh, x, y, w, h)
}

interface Glyph { hanja: string; element: Element; sipseong: string }
function columnsOf(saju: SajuView) {
  const dayGan = saju.dayMaster.gan
  const count: Record<Element, number> = { 목: 0, 화: 0, 토: 0, 금: 0, 수: 0 }
  const cols = saju.pillars.map((p) => {
    const gi = p.hanja ? GAN_HANJA.indexOf(p.hanja[0]) : -1, ji = p.hanja ? JI_HANJA.indexOf(p.hanja[1]) : -1
    if (gi < 0 || ji < 0) return { label: p.label, gan: null as Glyph | null, ji: null as Glyph | null }
    count[GAN_ELEMENT[gi]]++; count[JI_ELEMENT[ji]]++
    return {
      label: p.label,
      gan: { hanja: GAN_HANJA[gi], element: GAN_ELEMENT[gi], sipseong: p.label === '일주' ? '나' : sipseongOf(dayGan, GAN[gi]) },
      ji: { hanja: JI_HANJA[ji], element: JI_ELEMENT[ji], sipseong: sipseongOf(dayGan, principalStemOf(JI[ji])) },
    }
  })
  return { cols, count }
}

// ───────── 위 오른쪽 — 사주 ─────────

function sajuColumn(ctx: Ctx, input: SajuPalmPrintInput, x: number, y0: number, w: number, bottom: number) {
  const { saju, story } = input
  let y = y0
  ctx.textAlign = 'left'; ctx.fillStyle = INK
  ctx.font = `400 44px ${SERIF}`; ctx.fillText('2027', x, y + 38)
  const yw = ctx.measureText('2027 ').width
  ctx.font = `38px ${HANJA}`; ctx.fillText('丁未年', x + yw, y + 37)
  ctx.fillStyle = RED; ctx.font = `34px ${HANJA}`; ctx.textAlign = 'right'; ctx.fillText('四柱', x + w, y + 36)
  y += 58
  ctx.fillStyle = RED; ctx.fillRect(x, y, w, 2)
  y += 22

  // 원국 여덟 칸(시 · 일 · 월 · 년)
  const { cols, count } = columnsOf(saju)
  const gap = 16, cw = (w - gap * 3) / 4, cell = Math.min(cw, 90)
  cols.forEach((col, i) => {
    const cx = x + i * (cw + gap) + cw / 2
    ctx.textAlign = 'center'
    ctx.fillStyle = MUTE; ctx.font = `19px ${MYEONGJO}`; ctx.fillText(col.label, cx, y + 20)
    ;[col.gan, col.ji].forEach((g, k) => {
      const cy = y + 32 + k * (cell + 10), left = cx - cell / 2
      if (!g) {
        ctx.strokeStyle = RULE; ctx.lineWidth = 2; ctx.setLineDash([8, 6]); ctx.strokeRect(left + 1, cy + 1, cell - 2, cell - 2); ctx.setLineDash([])
        ctx.fillStyle = MUTE; ctx.font = `21px ${MYEONGJO}`; ctx.fillText('모름', cx, cy + cell / 2 + 8)
        return
      }
      const c = CELL[g.element]
      ctx.fillStyle = c.bg; roundRect(ctx, left, cy, cell, cell, 10); ctx.fill()
      if (c.edge) { ctx.strokeStyle = c.edge; ctx.lineWidth = 2; roundRect(ctx, left + 1, cy + 1, cell - 2, cell - 2, 9); ctx.stroke() }
      ctx.fillStyle = c.ink; ctx.font = `${Math.round(cell * 0.62)}px ${HANJA}`; ctx.fillText(g.hanja, cx, cy + cell * 0.73)
    })
    ctx.fillStyle = INK; ctx.font = `19px ${MYEONGJO}`; ctx.fillText(col.ji?.sipseong ?? '', cx, y + 32 + cell * 2 + 10 + 26)
  })
  y += 32 + cell * 2 + 10 + 44

  // 오행 개수
  const unit = w / 5
  ELEMENT_ORDER.forEach((el, i) => {
    const cx = x + i * unit, c = CELL[el]
    ctx.fillStyle = c.bg; ctx.beginPath(); ctx.arc(cx + 12, y + 12, 11, 0, Math.PI * 2); ctx.fill()
    if (c.edge) { ctx.strokeStyle = c.edge; ctx.lineWidth = 2; ctx.stroke() }
    ctx.textAlign = 'left'; ctx.fillStyle = INK; ctx.font = `24px ${HANJA}`; ctx.fillText(ELEMENT_HANJA[el], cx + 30, y + 21)
    ctx.font = `26px ${MYEONGJO}`; ctx.fillStyle = count[el] ? INK : MUTE; ctx.fillText(String(count[el]), cx + 60, y + 22)
  })
  y += 46
  rule(ctx, x, y, w, true)
  y += 12

  // 띠 · 일간 · 도움 기운
  const zodiacHanja = saju.pillars.find((p) => p.label === '년주')?.hanja?.[1] ?? ''
  const nature = sajuNatureOf(saju.dayMaster.gan)
  const rows: [string, string][] = [
    ['띠', `${saju.zodiac}띠${zodiacHanja ? ` · ${zodiacHanja}` : ''}`],
    ['일간', `${saju.dayMaster.hanja}${ELEMENT_HANJA[saju.dayMaster.element]} · ${nature.image}`],
    ['도움 기운', `${ELEMENT_HANJA[saju.yongsin]}(${saju.yongsin})`],
  ]
  for (const [k, v] of rows) {
    ctx.textAlign = 'left'
    ctx.fillStyle = MUTE; ctx.font = `20px ${MYEONGJO}`; ctx.fillText(k, x, y + 32)
    ctx.fillStyle = INK; ctx.font = `27px ${MYEONGJO}`; ctx.fillText(v, x + 112, y + 33, w - 112)
    y += 44
  }
  y += 10

  // 올해의 키워드 — 큰 붓글씨(AI 가 쓴 낱말) · 제목
  ctx.fillStyle = RED; ctx.font = `21px ${MYEONGJO}`; ctx.fillText('정미년 키워드', x, y + 22)
  y += 30
  const kw = story.keyword
  let size = 84
  ctx.font = `${size}px ${BRUSH}`
  while (size > 56 && wrap(ctx, kw, w).length > 2) { size -= 4; ctx.font = `${size}px ${BRUSH}` }
  const kl = wrap(ctx, kw, w).slice(0, 2)
  ctx.fillStyle = INK
  kl.forEach((l, i) => ctx.fillText(l, x, y + size * (0.86 + i * 0.96)))
  y += size * (0.86 + (kl.length - 1) * 0.96) + 16
  para(ctx, story.title, `30px ${MYEONGJO}`, BODY, 40, x, y, w, true, Math.max(1, Math.floor((bottom - y) / 40)))
}

// ───────── 아래 — 손금 ─────────

function palmBlock(ctx: Ctx, palm: NonNullable<SajuPalmPrintInput['palm']>, x: number, y: number, w: number, h: number) {
  const r = palm.report
  const handW = 250
  // 오린 손(손금 붓빛) — 한지 위에
  drawHand(ctx, { report: r, scan: palm.scan, cut: palm.cut }, x - 6, y + 4, handW, h - 8, true)
  const tx = x + handW + 26, tw = w - handW - 26
  let cy = y
  ctx.textAlign = 'left'
  ctx.fillStyle = RED; ctx.font = `34px ${HANJA}`; ctx.fillText('掌紋', tx, cy + 34)
  const lw = ctx.measureText('掌紋').width
  ctx.fillStyle = MUTE; ctx.font = `20px ${MYEONGJO}`; ctx.fillText(`주인공 손금 · ${r.shape.hanja} ${r.shape.ko}`, tx + lw + 14, cy + 31)
  cy += 50
  const kw = keywordOf(r.hero.key) || r.hero.type
  ctx.fillStyle = INK; ctx.font = `66px ${BRUSH}`
  const kwW = Math.min(tw * 0.5, ctx.measureText(kw).width)
  ctx.fillText(kw, tx, cy + 58, tw * 0.5)
  ctx.fillStyle = RED; ctx.font = `26px ${MYEONGJO}`; ctx.fillText(r.hero.title, tx + kwW + 22, cy + 52, tw - kwW - 22)
  cy += 82
  cy += para(ctx, meaning(r.hero.reading), `25px ${MYEONGJO}`, BODY, 36, tx, cy, tw, true, 2)
  cy += 4
  para(ctx, `새해 한마디 · ${r.hero.tip}`, `23px ${MYEONGJO}`, RED, 33, tx, cy, tw, true, 2)
}

/** 손을 못 잰 손님(손바닥이 안 보였는데 「이 사진으로」) — 손금 칸에는 손 모양 대신 짧은 안내 */
function palmMissing(ctx: Ctx, x: number, y: number, w: number) {
  ctx.textAlign = 'left'
  ctx.fillStyle = RED; ctx.font = `34px ${HANJA}`; ctx.fillText('掌紋', x, y + 34)
  para(ctx, '손바닥이 잘 보이지 않아 이번에는 손금을 긋지 못했어요. 다음에 손가락을 활짝 펴고 다시 들러 주세요.', `25px ${MYEONGJO}`, BODY, 36, x, y + 54, w, true, 3)
}

// ───────── 맨 아래 — 행사 띠 ─────────

function band(ctx: Ctx) {
  const y = READING_H - PRINT_BAND_H, b = LOTTE_PRINT_BAND
  if (bandImage) { cover(ctx, bandImage, null, 0, y, READING_W, PRINT_BAND_H); return }
  ctx.fillStyle = b.bg; ctx.fillRect(0, y, READING_W, PRINT_BAND_H)
  ctx.textAlign = 'center'; ctx.fillStyle = b.ink
  ctx.font = `600 34px ${SERIF}`
  // 자간 — 글자마다 띄워 쓴다(캔버스 letterSpacing 이 없는 브라우저도 같게)
  const spaced = (text: string, cx: number, cy: number, gap: number) => {
    const chars = [...text]
    const total = chars.reduce((a, ch) => a + ctx.measureText(ch).width, 0) + gap * (chars.length - 1)
    let px = cx - total / 2
    ctx.textAlign = 'left'
    for (const ch of chars) { ctx.fillText(ch, px, cy); px += ctx.measureText(ch).width + gap }
  }
  spaced(b.line1, READING_W / 2, y + 66, 4)
  ctx.globalAlpha = 0.8; ctx.font = `400 23px ${SANS}`; ctx.textAlign = 'center'
  ctx.fillText(b.line2, READING_W / 2, y + 108)
  ctx.globalAlpha = 1
}

export function renderSajuPalmPrint(program: ProgramDef, input: SajuPalmPrintInput): string {
  void program
  const W = READING_W, H = READING_H, M = 56
  const canvas = document.createElement('canvas')
  canvas.width = W; canvas.height = H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, W, H)
  const glow = ctx.createRadialGradient(W * 0.5, H * 0.3, 80, W * 0.5, H * 0.3, W * 0.95)
  glow.addColorStop(0, 'rgba(255, 250, 238, 0.55)'); glow.addColorStop(1, 'rgba(255, 250, 238, 0)')
  ctx.fillStyle = glow; ctx.fillRect(0, 0, W, H)

  // 위 왼쪽 — 얼굴(2:3)
  const px = M, py = M, pw = 600, ph = 900
  ctx.save()
  ctx.shadowColor = 'rgba(60, 40, 20, 0.28)'; ctx.shadowBlur = 18; ctx.shadowOffsetY = 6
  ctx.fillStyle = '#10142a'; ctx.fillRect(px, py, pw, ph)
  ctx.restore()
  ctx.save(); ctx.beginPath(); ctx.rect(px, py, pw, ph); ctx.clip()
  cover(ctx, input.photo, input.portrait ? null : input.focus, px, py, pw, ph)
  ctx.restore()
  ctx.strokeStyle = INK; ctx.lineWidth = 2; ctx.strokeRect(px - 8, py - 8, pw + 16, ph + 16)

  // 위 오른쪽 — 사주
  const sx = px + pw + 44, sw = W - M - sx
  sajuColumn(ctx, input, sx, py - 6, sw, py + ph)

  // 가운데 — 정미년 새해 한 줄(AI 가 쓴 둘째 줄 — 2027 의 좋은 흐름)
  let y = py + ph + 30
  rule(ctx, M, y, W - M * 2)
  y += 16
  ctx.textAlign = 'left'; ctx.fillStyle = RED; ctx.font = `34px ${HANJA}`; ctx.fillText('新年', M, y + 38)
  const nw = ctx.measureText('新年').width + 22
  const line = input.story.lines[1] || input.story.lines[0]
  const lh = para(ctx, line, `28px ${MYEONGJO}`, BODY, 40, M + nw, y + 6, W - M * 2 - nw, true, 2)
  y += Math.max(54, lh + 12)
  rule(ctx, M, y, W - M * 2, true)
  y += 14

  // 아래 — 손금
  const footTop = H - PRINT_BAND_H - 215
  if (input.palm) palmBlock(ctx, input.palm, M, y, W - M * 2, footTop - y - 12)
  else palmMissing(ctx, M, y, W - M * 2)

  // 맺음 — 행운 · 덕담 · 안내 | QR(인쇄본) 또는 낙관
  let fy = footTop
  rule(ctx, M, fy, W - M * 2)
  const qrS = 150, qx = W - M - qrS, textW = qx - M - 30
  fy += 16
  ctx.textAlign = 'left'
  ctx.fillStyle = RED; ctx.font = `24px ${HANJA}`; ctx.fillText('行運', M, fy + 26)
  ctx.fillStyle = BODY; ctx.font = `23px ${MYEONGJO}`; ctx.fillText(`행운의 색 ${input.story.lucky.color} · 행운의 물건 ${input.story.lucky.item}`, M + 66, fy + 26, textW - 66)
  fy += 40
  fy += para(ctx, `“${input.story.wish}”`, `25px ${MYEONGJO}`, INK, 34, M, fy, textW, true, 1) + 6
  para(ctx, SAJU_PALM_NOTICE, `400 16px ${SANS}`, MUTE, 23, M, fy, textW, true, 3)
  const qy = footTop + 12
  if (input.qr) {
    ctx.fillStyle = '#ffffff'; ctx.fillRect(qx - 6, qy - 6, qrS + 12, qrS + 12)
    ctx.drawImage(input.qr, qx, qy, qrS, qrS)
    ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = `17px ${MYEONGJO}`
    ctx.fillText('QR · 자세한 풀이', qx + qrS / 2, qy + qrS + 22)
  } else {
    seal(ctx, qx + (qrS - 110) / 2, qy + 22, 110)
  }
  grain(ctx, 0, 0, W, H - PRINT_BAND_H, 900, 0.05)

  // 맨 아래 — 롯데시네마 행사 띠
  band(ctx)

  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}
