'use client'

// PALM! 손금(nh-palm) 4×6 「손금 감정서」 두 가지 — 관상 감정서(face-print.ts)와 같은 한지 · 먹 · 붉은 한자 결(2026-12-08 사용자 지시:
// 마지막 결과물이 혼자 뜬금없이 모던하다 → 관상 결과물처럼 동양풍으로, 사진은 정말 내 손만 남긴 사진으로).
//   ① 감정서 — 위: 오려 낸 내 손(palm-cutout.ts)에 잰 손금을 붓빛으로 긋고 오른쪽에 掌圖 이름표 / 아래: 주인공 손금 · 여덟 칸(손 모양 · 손가락 · 네 손금) · 맺음
//   ② 掌圖 — 오린 손을 크게, 손금 이름표 · 잰 값, 아래에 짧은 표
// 영어 · 뱃지를 쓰지 않는다(사용자 지시). 낙관은 丁未(새해) — 화면의 「手相」 도장은 사용자 지시로 뺐다.
// 화면 미리보기 = 폰 저장 = 인쇄 원판(같은 JPEG).

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { keywordOf, LINE_NAMES, type LineKey, type PalmReport, type PalmVerdict } from '@/lib/booth/programs/palm-reading'
import { eventBrandFor } from '@/lib/nh-awards/brand'
import type { HandCutout } from './palm-cutout'
import type { PalmScan } from './palm-scan'
import { grain, sepia, verticalLine, withHalo } from './portrait-print'
import { READING_H, READING_W, wrap } from './reading-print'

type Ctx = CanvasRenderingContext2D
type Pt = { x: number; y: number }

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
/** 손금 붓빛 — 화면 정밀 분석(PalmChart)과 같은 빛깔 */
const LINE_INK: Record<LineKey, string> = { life: '#93284f', head: '#24406e', heart: '#c2410c', fate: '#a0700f' }
const LINE_ORDER: LineKey[] = ['heart', 'head', 'life', 'fate']

export const PALM_NOTICE = '옛 손금서(『신상전편』)와 서양 수상학(카이로 · 벤험)으로 재미로 풀어 본 손금이에요. 수명 · 건강 · 인연을 판정하지 않아요. 손은 이 기기 안에서만 재었어요.'

export interface PalmPrintInput {
  report: PalmReport
  scan: PalmScan
  /** 손만 오린 그림 — 못 오리면 null(사진 대신 먹선 손 그림만) */
  cut: HandCutout | null
}

/** 「그래서 …」 문장(뜻) — 없으면 마지막 문장 */
export function meaning(reading: string): string {
  const all = reading.split(/(?<=[.?!])\s+/).filter(Boolean)
  const so = all.find((s) => s.startsWith('그래서'))
  return (so ?? all[all.length - 1] ?? reading).replace(/^그래서\s+/, '')
}

function para(ctx: Ctx, text: string, font: string, color: string, lh: number, x: number, y: number, w: number, draw: boolean, align: CanvasTextAlign = 'left'): number {
  ctx.font = font
  const lines = wrap(ctx, text, w)
  if (draw) { ctx.fillStyle = color; ctx.textAlign = align; lines.forEach((l, i) => ctx.fillText(l, x, y + lh * (i + 0.78))) }
  return lines.length * lh
}

function rule(ctx: Ctx, x: number, y: number, w: number, dash = false) {
  ctx.save()
  if (dash) ctx.setLineDash([4, 6])
  ctx.strokeStyle = RULE; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke()
  ctx.restore()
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

/** 손금 길 — 부드러운 곡선(가운데 점들을 잇는 2차 곡선) */
function curve(ctx: Ctx, pts: Pt[]) {
  if (pts.length < 2) return
  ctx.beginPath()
  ctx.moveTo(pts[0].x, pts[0].y)
  for (let i = 1; i < pts.length - 1; i++) {
    const mx = (pts[i].x + pts[i + 1].x) / 2, my = (pts[i].y + pts[i + 1].y) / 2
    ctx.quadraticCurveTo(pts[i].x, pts[i].y, mx, my)
  }
  ctx.lineTo(pts[pts.length - 1].x, pts[pts.length - 1].y)
  ctx.stroke()
}

/** 오린 손을 상자에 맞춰 그리고(한지빛으로 살짝 데움), 손금을 붓빛으로 긋는다. 손금마다 이름표를 붙일 점(인쇄 좌표)을 돌려준다 */
/** 손금 긋는 모양 — 없으면 감정서 붓빛(LINE_INK) 그대로. 롯데 필름 인화(saju-palm-print.ts)는 가늘게 · 금빛 */
export interface HandLook { ink?: Partial<Record<LineKey, string>>; width?: number; halo?: string }

export function drawHand(ctx: Ctx, input: PalmPrintInput, bx: number, by: number, bw: number, bh: number, middle = false, look: HandLook = {}): Partial<Record<LineKey, Pt>> {
  const { scan, cut } = input
  // 오린 그림이 없으면 21점 둘레로만 — 스캔 좌표를 그대로 세운 틀
  const xs = scan.marks.map((p) => p.x), ys = scan.marks.map((p) => p.y)
  const pad = Math.hypot(scan.marks[5].x - scan.marks[17].x, scan.marks[5].y - scan.marks[17].y) * 0.4
  const bx0 = Math.min(...xs) - pad, by0 = Math.min(...ys) - pad
  const map = cut ? cut.map : (p: Pt) => ({ x: p.x - bx0, y: p.y - by0 })
  const cw = cut ? cut.canvas.width : Math.max(...xs) + pad - bx0
  const ch = cut ? cut.canvas.height : Math.max(...ys) + pad - by0
  const k = Math.min(bw / cw, bh / ch)
  // ① 감정서는 손목을 아래 이름(손 모양)에 붙이고, ② 掌圖는 가운데에
  const ox = bx + (bw - cw * k) / 2, oy = by + (bh - ch * k) * (middle ? 0.5 : 1)
  const P = (p: Pt) => { const q = map(p); return { x: ox + q.x * k, y: oy + q.y * k } }
  if (cut) {
    // 한지 위에 놓인 손 — 원래 빛깔을 살리고 세피아를 옅게(3할) 덮는다
    const tone = document.createElement('canvas')
    tone.width = cut.canvas.width; tone.height = cut.canvas.height
    const t = tone.getContext('2d', { willReadFrequently: true })!
    t.drawImage(cut.canvas, 0, 0)
    sepia(t, 0, 0, tone.width, tone.height)
    ctx.save()
    ctx.shadowColor = 'rgba(70, 45, 20, 0.16)'; ctx.shadowBlur = 10; ctx.shadowOffsetY = 4
    ctx.drawImage(cut.canvas, ox, oy, cw * k, ch * k)
    ctx.restore()
    ctx.save(); ctx.globalAlpha = 0.3; ctx.drawImage(tone, ox, oy, cw * k, ch * k); ctx.restore()
    tone.width = tone.height = 0
  } else {
    // 먹선 손 — 뼈대만
    const m = scan.marks.map(P)
    ctx.save(); ctx.strokeStyle = INK; ctx.globalAlpha = 0.55; ctx.lineWidth = 3; ctx.lineCap = 'round'
    for (const chain of [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]]) {
      ctx.beginPath(); chain.forEach((i, j) => (j ? ctx.lineTo(m[i].x, m[i].y) : ctx.moveTo(m[i].x, m[i].y))); ctx.stroke()
    }
    ctx.restore()
  }
  // 손금 — 붓빛, 옅은 한지빛 테를 둘러 손 위에서도 또렷하게
  const unit = Math.hypot(P(scan.marks[5]).x - P(scan.marks[17]).x, P(scan.marks[5]).y - P(scan.marks[17]).y) / 10
  const anchors: Partial<Record<LineKey, Pt>> = {}
  for (const id of LINE_ORDER) {
    const l = scan.lines.find((x) => x.id === id)
    // 운명선이 옅은 손은 긋지 않는다(옅은 줄을 손가락까지 그으면 손 위에 엉뚱한 점선이 남는다)
    if (!l || l.pts.length < 2 || (id === 'fate' && !l.present)) continue
    const pts = l.pts.slice(0, l.end + 1).map(P)
    if (pts.length < 2) continue
    ctx.save()
    ctx.lineCap = 'round'; ctx.lineJoin = 'round'
    const wk = look.width ?? 1
    ctx.strokeStyle = look.halo ?? 'rgba(250, 242, 224, 0.85)'; ctx.lineWidth = unit * (0.95 + l.clarity * 0.5) * wk; curve(ctx, pts)
    ctx.strokeStyle = look.ink?.[id] ?? LINE_INK[id]; ctx.lineWidth = unit * (0.5 + l.clarity * 0.45) * wk; curve(ctx, pts)
    ctx.restore()
    anchors[id] = pts[Math.floor(pts.length * (id === 'heart' ? 0.3 : 0.55))]
  }
  return anchors
}

/** 오른쪽 이름표 — 손금마다 붉은 한자 이름 · 유형 · 잰 값, 손금 위 점까지 가는 줄 */
function legend(ctx: Ctx, r: PalmReport, anchors: Partial<Record<LineKey, Pt>>, x: number, y0: number, w: number, h: number, big = false) {
  const ids = LINE_ORDER.filter((id) => anchors[id])
  const step = h / Math.max(1, ids.length)
  ids.forEach((id, i) => {
    const v = r.lines[id]
    const top = y0 + step * i + (big ? 10 : 4)
    const a = anchors[id]!
    // 줄 — 손금 위 점 → 이름 왼쪽
    ctx.save()
    ctx.strokeStyle = LINE_INK[id]; ctx.globalAlpha = 0.65; ctx.lineWidth = 1.6
    ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(x - 16, top + 24); ctx.lineTo(x - 4, top + 24); ctx.stroke()
    ctx.globalAlpha = 1; ctx.fillStyle = LINE_INK[id]
    ctx.beginPath(); ctx.arc(a.x, a.y, 6, 0, Math.PI * 2); ctx.fill()
    ctx.strokeStyle = '#f6ecd6'; ctx.lineWidth = 2; ctx.stroke()
    ctx.restore()
    ctx.textAlign = 'left'
    ctx.fillStyle = LINE_INK[id]; ctx.font = `${big ? 38 : 34}px ${HANJA}`; ctx.fillText(LINE_NAMES[id].hanja, x, top + 34)
    const hw = ctx.measureText(LINE_NAMES[id].hanja).width
    ctx.fillStyle = MUTE; ctx.font = `${big ? 19 : 17}px ${HANJA}`; ctx.fillText(LINE_NAMES[id].sancai, x + hw + 10, top + 32)
    let cy = top + 44
    cy += para(ctx, v.type, `${big ? 25 : 23}px ${MYEONGJO}`, r.hero.line === id ? RED : INK, big ? 34 : 31, x, cy, w, true)
    if (big) para(ctx, v.why.filter((s) => !s.startsWith('또렷')).slice(0, 2).join(' · '), `17px ${SANS}`, MUTE, 24, x, cy + 2, w, true)
  })
}

/** 주인공 — 큰 붓글씨 한 낱말 + 주인공 이름 · 풀이 · 새해 한마디 · 원문. 높이를 돌려준다 */
function heroBlock(ctx: Ctx, r: PalmReport, x: number, y: number, w: number, draw: boolean, s: number): number {
  const h = r.hero
  const kw = keywordOf(h.key) || h.type
  const kwSize = Math.round(92 * s)
  ctx.font = `${kwSize}px ${BRUSH}`
  const kwLines = wrap(ctx, kw, w * 0.34)
  const kwW = Math.min(w * 0.34, Math.max(...kwLines.map((l) => ctx.measureText(l).width)))
  if (draw) {
    ctx.textAlign = 'left'; ctx.fillStyle = INK
    kwLines.forEach((l, i) => ctx.fillText(l, x, y + kwSize * (0.9 + i * 0.98)))
    ctx.fillStyle = RED; ctx.font = `${Math.round(22 * s)}px ${MYEONGJO}`
    ctx.fillText('주인공 손금', x + 2, y + kwSize * (0.9 + (kwLines.length - 1) * 0.98) + 38 * s)
  }
  const tx = x + kwW + 34 * s, tw = w - kwW - 34 * s
  let cy = y + 4 * s
  cy += para(ctx, h.title, `${Math.round(38 * s)}px ${MYEONGJO}`, INK, 50 * s, tx, cy, tw, draw)
  cy += 6 * s
  cy += para(ctx, h.reading, `${Math.round(24 * s)}px ${MYEONGJO}`, BODY, 36 * s, tx, cy, tw, draw)
  cy += 8 * s
  cy += para(ctx, `새해 한마디 · ${h.tip}`, `${Math.round(23 * s)}px ${MYEONGJO}`, RED, 34 * s, tx, cy, tw, draw)
  if (h.classic) { cy += 6 * s; cy += para(ctx, `「${h.classic.text}」 ${h.classic.ko}`, `${Math.round(20 * s)}px ${HANJA}`, MUTE, 30 * s, tx, cy, tw, draw) }
  return Math.max(cy - y, kwSize * (0.9 + (kwLines.length - 1) * 0.98) + 50 * s)
}

interface Row { mark: string; sub: string; v: Pick<PalmVerdict, 'type' | 'reading'>; hero?: boolean; ink?: string }
function rowsOf(r: PalmReport, withLines: boolean): Row[] {
  return [
    { mark: r.shape.hanja, sub: '손 모양', v: { type: r.shape.ko, reading: r.shape.reading } },
    { mark: '拇', sub: '엄지', v: r.fingers.thumb },
    { mark: '食', sub: '검지 · 약지', v: r.fingers.indexRing },
    { mark: '小', sub: '새끼', v: r.fingers.little },
    ...(withLines ? (['life', 'head', 'heart', 'fate'] as const).map((id) => ({ mark: LINE_NAMES[id].hanja, sub: LINE_NAMES[id].sancai, v: r.lines[id], hero: r.hero.line === id, ink: LINE_INK[id] })) : []),
  ]
}

/** 칸 표 — 붉은 한자 · 이름 | 유형 · 뜻 한 문장 */
function table(ctx: Ctx, rows: Row[], x: number, y: number, w: number, draw: boolean, s: number, short = false): number {
  let cy = y
  const c1 = 150 * s
  rows.forEach((row, i) => {
    const top = cy
    let ry = cy + 4 * s
    ry += para(ctx, row.v.type, `${Math.round(27 * s)}px ${MYEONGJO}`, row.hero ? RED : INK, 36 * s, x + c1, ry, w - c1, draw)
    if (!short) ry += para(ctx, meaning(row.v.reading), `${Math.round(22 * s)}px ${MYEONGJO}`, BODY, 32 * s, x + c1, ry, w - c1, draw)
    const rowH = Math.max(ry - top, (short ? 48 : 70) * s) + 10 * s
    if (draw) {
      ctx.textAlign = 'left'
      const one = [...row.mark].length === 1
      ctx.fillStyle = row.ink ?? RED; ctx.font = `${Math.round((one ? 42 : 30) * s)}px ${HANJA}`; ctx.fillText(row.mark, x, top + (one ? 44 : 38) * s)
      if (!short || !one) { ctx.fillStyle = MUTE; ctx.font = `${Math.round(17 * s)}px ${one ? MYEONGJO : HANJA}`; ctx.fillText(row.sub, x + 2, top + (one ? 68 : 62) * s) }
      if (i < rows.length - 1) rule(ctx, x, top + rowH - 5 * s, w, true)
    }
    cy = top + rowH
  })
  return cy - y
}

/** 맺음 · 행운 · 안내 · 낙관 — 아래에서 위로. 높이를 돌려준다 */
function footer(ctx: Ctx, programId: string, r: PalmReport, x: number, bottom: number, w: number, draw: boolean): number {
  const brand = eventBrandFor(programId)
  ctx.font = `400 16px ${SANS}`
  const notice = wrap(ctx, PALM_NOTICE, w - 110)
  ctx.font = `30px ${HANJA}`
  const classicW = ctx.measureText(`「${r.closingClassic.text}」`).width
  ctx.font = `19px ${MYEONGJO}`
  const koBelow = classicW + 14 + ctx.measureText(r.closingClassic.ko).width > w
  const h = 46 + (koBelow ? 30 : 0) + 34 + 34 + notice.length * 23 + (brand?.line ? 30 : 0)
  if (!draw) return h
  let y = bottom - h
  rule(ctx, x, y, w)
  y += 10
  ctx.textAlign = 'left'
  ctx.fillStyle = RED; ctx.font = `30px ${HANJA}`; ctx.fillText(`「${r.closingClassic.text}」`, x, y + 30, w)
  ctx.fillStyle = MUTE; ctx.font = `19px ${MYEONGJO}`
  if (koBelow) { y += 46; ctx.fillText(r.closingClassic.ko, x + 8, y + 20, w - 110); y += 30 } else { ctx.fillText(r.closingClassic.ko, x + classicW + 14, y + 28); y += 46 }
  ctx.fillStyle = BODY; ctx.font = `21px ${MYEONGJO}`; ctx.fillText(r.closing, x, y + 22, w - 110)
  y += 34
  ctx.fillStyle = RED; ctx.font = `22px ${HANJA}`; ctx.fillText('行運', x, y + 22)
  ctx.fillStyle = BODY; ctx.font = `21px ${MYEONGJO}`; ctx.fillText(`행운의 색 ${r.lucky.color} · 행운의 물건 ${r.lucky.item}`, x + 62, y + 22, w - 180)
  y += 34
  if (brand?.line) { ctx.fillStyle = INK; ctx.font = `600 20px ${SANS}`; ctx.fillText(brand.line, x, y + 20); y += 30 }
  ctx.fillStyle = MUTE; ctx.font = `400 16px ${SANS}`
  notice.forEach((l, i) => ctx.fillText(l, x, y + 17 + i * 23))
  seal(ctx, x + w - 84, bottom - 86, 84)
  return h
}

/** 왼쪽 위 세로 제목 */
function sideTitle(ctx: Ctx, x: number) {
  withHalo(ctx, 'rgba(240,230,208,0.95)', 16, () => { ctx.fillStyle = RED; ctx.font = `40px ${HANJA}`; verticalLine(ctx, '掌紋', x, 52, 44) })
  withHalo(ctx, 'rgba(240,230,208,0.95)', 16, () => { ctx.fillStyle = INK; ctx.font = `27px ${MYEONGJO}`; verticalLine(ctx, '손금 감정서', x, 156, 30) })
}

/** 바탕 한지 · 위아래 판심 띠 */
function paper(ctx: Ctx, band: boolean) {
  ctx.fillStyle = PAPER; ctx.fillRect(0, 0, READING_W, READING_H)
  const g = ctx.createRadialGradient(READING_W * 0.5, READING_H * 0.32, 80, READING_W * 0.5, READING_H * 0.32, READING_W * 0.9)
  g.addColorStop(0, 'rgba(255, 250, 238, 0.55)'); g.addColorStop(1, 'rgba(255, 250, 238, 0)')
  ctx.fillStyle = g; ctx.fillRect(0, 0, READING_W, READING_H)
  if (band) { ctx.fillStyle = '#3b1a2a'; ctx.fillRect(0, 0, READING_W, 18); ctx.fillRect(0, READING_H - 18, READING_W, 18) }
}

// ─────────── ① 감정서 ───────────

function certificate(ctx: Ctx, program: ProgramDef, input: PalmPrintInput) {
  const W = READING_W, H = READING_H, M = 64
  const r = input.report
  paper(ctx, false)
  const footH = footer(ctx, program.id, r, M, H - 44, W - M * 2, false)
  const rows = rowsOf(r, true)
  let s = 1, textH = 0, topH = 0
  for (; s > 0.7; s -= 0.04) {
    textH = 24 + heroBlock(ctx, r, M, 0, W - M * 2, false, s) + 22 + table(ctx, rows, M, 0, W - M * 2, false, s)
    topH = H - 44 - footH - 16 - textH
    if (topH >= 600) break
  }
  topH = Math.min(760, Math.max(540, topH))

  // 위 — 오린 손 + 손금, 오른쪽 掌圖 이름표
  sideTitle(ctx, M - 8)
  const handX = M + 50, handW = 610
  const anchors = drawHand(ctx, input, handX, 34, handW, topH - 60)
  const lx = handX + handW + 40
  ctx.textAlign = 'left'; ctx.fillStyle = RED; ctx.font = `34px ${HANJA}`; ctx.fillText('掌圖', lx, 78)
  ctx.fillStyle = MUTE; ctx.font = `18px ${MYEONGJO}`; ctx.fillText(`손 ${r.measured}곳을 재어 그은 손금`, lx + 84, 74)
  legend(ctx, r, anchors, lx, 104, W - M - lx, topH - 150)
  ctx.textAlign = 'center'; ctx.fillStyle = INK; ctx.font = `28px ${HANJA}`
  ctx.fillText(`${r.shape.hanja} · ${r.shape.ko}`, handX + handW / 2, topH - 4)
  grain(ctx, 0, 0, W, H, 900, 0.05)

  // 아래 — 주인공 · 여덟 칸
  let y = topH + 18
  rule(ctx, M, y, W - M * 2); y += 24
  y += heroBlock(ctx, r, M, y, W - M * 2, true, s) + 8
  rule(ctx, M, y, W - M * 2); y += 14
  table(ctx, rows, M, y, W - M * 2, true, s)
  footer(ctx, program.id, r, M, H - 44, W - M * 2, true)
}

// ─────────── ② 掌圖 ───────────

function chartSheet(ctx: Ctx, program: ProgramDef, input: PalmPrintInput) {
  const W = READING_W, H = READING_H, M = 64
  const r = input.report
  paper(ctx, true)
  grain(ctx, 0, 0, W, H, 1200, 0.06)
  ctx.textAlign = 'left'; ctx.fillStyle = RED; ctx.font = `64px ${HANJA}`; ctx.fillText('掌圖', M, 108)
  ctx.fillStyle = INK; ctx.font = `34px ${MYEONGJO}`; ctx.fillText(r.hero.title, M + 160, 92)
  ctx.fillStyle = MUTE; ctx.font = `20px ${MYEONGJO}`; ctx.fillText(`손 ${r.measured}곳을 재어 그은 손금 · ${r.shape.ko}`, M + 162, 126)
  rule(ctx, M, 152, W - M * 2)

  const footH = footer(ctx, program.id, r, M, H - 44, W - M * 2, false)
  const s = 0.94
  const rows = rowsOf(r, false)
  const tableH = table(ctx, rows, M, 0, W - M * 2, false, s, true)
  const top = 176, chartH = H - 44 - footH - 24 - tableH - 30 - top
  const handW = 700
  const anchors = drawHand(ctx, input, M - 20, top, handW, chartH, true)
  legend(ctx, r, anchors, M + handW + 20, top + 20, W - M - (M + handW + 20), chartH - 40, true)

  let y = top + chartH + 14
  rule(ctx, M, y, W - M * 2); y += 16
  table(ctx, rows, M, y, W - M * 2, true, s, true)
  footer(ctx, program.id, r, M, H - 44, W - M * 2, true)
}

export function renderPalmPrint(program: ProgramDef, design: 0 | 1, input: PalmPrintInput): string {
  const canvas = document.createElement('canvas')
  canvas.width = READING_W
  canvas.height = READING_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ;(design === 0 ? certificate : chartSheet)(ctx, program, input)
  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}
