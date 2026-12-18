'use client'

// FACE! 관상(nh-face) 4×6 「관상 감정서」 두 가지 — 얼굴을 잰 풀이(face-reading.ts FaceReport)를 옛 감정서처럼 한 장에.
// 2026-12-08 사용자 지시: 실제 관상처럼 부위마다 평가한 결과를 인쇄해 가져가게.
//   ① 초상 감정서 — 위: 왼쪽 AI 조선 초상 · 오른쪽 먹선 상도(손님 얼굴 478점으로 그린 그림) / 아래: 주인공 관 · 오관 다섯 줄 · 얼굴 바탕 · 삼정 · 고른 궁 · 유년 · 맺음
//   ② 상도(相圖) — 찍은 사진을 옅게 깔고 그 위에 상도 · 이름표를 크게, 아래 오관 표를 짧게
// 초상을 못 받으면 ①은 찍은 사진을 세피아로 같은 자리에. 화면 미리보기 = 폰 저장 = 인쇄 원판(같은 JPEG).

import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { OFFICES, OFFICE_ORDER, type FaceReport, type Verdict } from '@/lib/booth/programs/face-reading'
import { eventBrandFor } from '@/lib/nh-awards/brand'
import { drawFaceChart, type ChartGeometry } from './face-chart'
import { cover, drawFitted, fitFaces, grain, sepia, verticalLine, withHalo, type FaceBox } from './portrait-print'
import { READING_H, READING_W, wrap } from './reading-print'

type Ctx = CanvasRenderingContext2D
type Pic = HTMLImageElement | HTMLCanvasElement

const MYEONGJO = "'nh-myeongjo', 'Noto Serif KR', 'AppleMyungjo', 'Batang', serif"
const HANJA = "'nh-hanja', 'Noto Serif KR', 'AppleMyungjo', 'Batang', serif"
const SANS = "'Pretendard', 'Apple SD Gothic Neo', 'Malgun Gothic', sans-serif"

/** 감정서 색 — 한지(기본, 농협 등) · 레드필름(JIMFFLEX, 2026-12-18 행사 디자인물 v3 — 붉은 벨벳 · 크림 글 · 금색) */
interface FaceTheme {
  paper: string; ink: string; body: string; mute: string; red: string; rule: string
  seal: { bg: string; ink: string; line: string }
  /** 세로 제목 뒤 번짐 */
  halo: string
  /** 상도 판 위 · 아래 띠 */
  band: string
  /** 붉은 벨벳 바탕 · 사진은 색 그대로(세피아 아님) */
  velvet: boolean
}
const HANJI: FaceTheme = {
  paper: '#ece1c8', ink: '#1e1711', body: '#3a2f24', mute: '#7d6e5c', red: '#a3271c', rule: 'rgba(120, 70, 35, 0.35)',
  seal: { bg: '#a3271c', ink: '#f6ecd6', line: '#f3e7cf' }, halo: 'rgba(240,230,208,0.95)', band: '#3b2a1c', velvet: false,
}
const REDFILM: FaceTheme = {
  paper: '#8a0e19', ink: '#f8efdd', body: 'rgba(248, 239, 221, 0.9)', mute: 'rgba(248, 239, 221, 0.66)', red: '#efc163', rule: 'rgba(239, 193, 99, 0.5)',
  seal: { bg: '#efc163', ink: '#5a0710', line: '#5a0710' }, halo: 'rgba(60, 4, 12, 0.9)', band: '#4d0710', velvet: true,
}
/** 지금 그리는 감정서의 색(renderFacePrint 가 정한다) */
let T: FaceTheme = HANJI

/** 바탕 — 한지는 단색, 레드필름은 붉은 벨벳(가운데 밝은 빨강 → 가장자리 와인) + 고운 점 */
function paper(ctx: Ctx, W: number, H: number) {
  if (!T.velvet) { ctx.fillStyle = T.paper; ctx.fillRect(0, 0, W, H); return }
  const g = ctx.createRadialGradient(W / 2, H * 0.46, 0, W / 2, H * 0.46, H * 0.74)
  ;[['#c61c2a', 0], ['#ad1522', 0.38], ['#860d18', 0.7], ['#5b0811', 1]].forEach(([c, at]) => g.addColorStop(at as number, c as string))
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H)
  for (let i = 0; i < 9000; i++) {
    ctx.fillStyle = Math.random() < 0.5 ? `rgba(30,0,4,${Math.random() * 0.18})` : `rgba(255,236,214,${Math.random() * 0.1})`
    ctx.fillRect(Math.random() * W, Math.random() * H, 2, 2)
  }
}

/** 초상 칸 — 레드필름은 사진 가장자리(오른쪽 · 아래)를 투명하게 지워 벨벳에 스며들게 */
function photoBox(ctx: Ctx, w: number, h: number, draw: (c: Ctx) => void) {
  const off = document.createElement('canvas')
  off.width = w; off.height = Math.ceil(h)
  const o = off.getContext('2d', { willReadFrequently: true })!
  draw(o)
  o.globalCompositeOperation = 'destination-out'
  let g = o.createLinearGradient(w - 170, 0, w, 0)
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)')
  o.fillStyle = g; o.fillRect(w - 170, 0, 171, h)
  g = o.createLinearGradient(0, h - 190, 0, h)
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)')
  o.fillStyle = g; o.fillRect(0, h - 190, w, 191)
  ctx.drawImage(off, 0, 0)
  off.width = off.height = 0
}

/** 감정서 바닥 안내 — 무엇을 재고 무엇을 하지 않는지 */
export const FACE_NOTICE = '옛 관상서(『신상전편』 · 『마의상법』 · 『빙감』)의 법도로 재미로 풀어 본 전통 관상이에요. 건강 · 인연 · 앞날을 판정하지 않아요. 얼굴은 기기 안에서만 재고 저장하지 않아요.'

export interface FacePrintInput {
  report: FaceReport
  /** 상도 — 찍은 사진 점 좌표 */
  chart: ChartGeometry
  /** 찍은 사진 · 그 사진 픽셀 ÷ 점 좌표 픽셀 */
  photo: Pic
  photoScale: number
  /** 찍은 사진의 얼굴 가운데(0~1) — 초상이 없을 때 자르기 */
  focus: { x: number; y: number } | null
  /** AI 초상(받았으면) · 그 안 얼굴 상자 */
  portrait: Pic | null
  faces?: FaceBox | null
}

/** 첫 문장만(오관 표 한 줄) */
const firstSentence = (text: string) => (text.match(/^.+?[오소요다]\./)?.[0] ?? text).trim()
const typeName = (v: Verdict) => (v.type ? `${v.type.hanja} ${v.type.ko}` : v.short && v.short !== '—' ? `${v.short} ${v.label}` : v.label)

/** 글 칸 하나 — 높이를 돌려준다(draw false 면 재기만) */
function para(ctx: Ctx, text: string, font: string, color: string, lh: number, x: number, y: number, w: number, draw: boolean, align: CanvasTextAlign = 'left'): number {
  ctx.font = font
  const lines = wrap(ctx, text, w)
  if (draw) { ctx.fillStyle = color; ctx.textAlign = align; lines.forEach((l, i) => ctx.fillText(l, x, y + lh * (i + 0.78))) }
  return lines.length * lh
}

/** 觀相 도장 */
function seal(ctx: Ctx, x: number, y: number, s: number) {
  ctx.save()
  ctx.fillStyle = T.seal.bg; ctx.globalAlpha = 0.92
  ctx.beginPath(); ctx.moveTo(x + 2, y + 1); ctx.lineTo(x + s - 1, y + 3); ctx.lineTo(x + s, y + s - 2); ctx.lineTo(x + 1, y + s); ctx.closePath(); ctx.fill()
  ctx.globalAlpha = 1
  ctx.strokeStyle = T.seal.line; ctx.lineWidth = 2; ctx.strokeRect(x + 7, y + 7, s - 14, s - 14)
  ctx.fillStyle = T.seal.ink; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'
  ctx.font = `${Math.round(s * 0.36)}px ${HANJA}`
  ctx.fillText('觀', x + s / 2, y + s * 0.3); ctx.fillText('相', x + s / 2, y + s * 0.7)
  ctx.textBaseline = 'alphabetic'
  ctx.restore()
}

function rule(ctx: Ctx, x: number, y: number, w: number) {
  ctx.strokeStyle = T.rule; ctx.lineWidth = 1.5; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y); ctx.stroke()
}

/** 삼정 비율 한 줄 */
function tingText(r: FaceReport): string {
  const s = r.sanTing
  return s.upper != null ? `上停 ${s.upper} · 中停 ${s.middle} · 下停 ${s.lower}` : `中停 ${s.middle} · 下停 ${s.lower}(이마는 가려 재지 않음)`
}

/** 주인공 — 큰 붓글씨 유형 이름 + 제목 · 풀이 · 원문. 높이를 돌려준다 */
function heroBlock(ctx: Ctx, r: FaceReport, x: number, y: number, w: number, draw: boolean, s: number): number {
  const h = r.hero
  const kw = h.type?.hanja ?? h.label
  const kwSize = Math.round(124 * s)
  ctx.font = `${kwSize}px ${HANJA}`
  const kwW = Math.min(w * 0.36, ctx.measureText(kw).width)
  if (draw) {
    ctx.textAlign = 'left'; ctx.fillStyle = T.ink
    ctx.fillText(kw, x, y + kwSize * 0.92, w * 0.36)
    ctx.fillStyle = T.red; ctx.font = `${Math.round(22 * s)}px ${SANS}`
    ctx.fillText('주인공 관(官)', x + 2, y + kwSize * 0.92 + 34 * s)
  }
  const tx = x + kwW + 34 * s, tw = w - kwW - 34 * s
  let cy = y + 4 * s
  cy += para(ctx, h.title, `${Math.round(40 * s)}px ${MYEONGJO}`, T.ink, 52 * s, tx, cy, tw, draw)
  cy += 6 * s
  cy += para(ctx, h.reading, `${Math.round(25 * s)}px ${MYEONGJO}`, T.body, 37 * s, tx, cy, tw, draw)
  if (h.classic) { cy += 6 * s; cy += para(ctx, `「${h.classic.text}」 ${h.classic.src}`, `${Math.round(20 * s)}px ${HANJA}`, T.red, 30 * s, tx, cy, tw, draw) }
  return Math.max(cy - y, kwSize + 44 * s)
}

/** 오관 다섯 줄 — 부위 한 글자 · 관 이름 | 유형 · 잰 것 | 첫 문장 풀이 */
function officeTable(ctx: Ctx, r: FaceReport, x: number, y: number, w: number, draw: boolean, s: number, short = false): number {
  let cy = y
  const c1 = 118 * s
  for (const id of OFFICE_ORDER) {
    const v = r.offices[id], o = OFFICES[id]
    const hero = r.hero.office === id
    const top = cy
    let ry = cy + 4 * s
    // 유형 · 잰 것
    ctx.font = `${Math.round(29 * s)}px ${HANJA}`
    const name = typeName(v)
    const nameW = ctx.measureText(name).width
    if (draw) {
      ctx.textAlign = 'left'; ctx.fillStyle = hero ? T.red : T.ink
      ctx.fillText(name, x + c1, ry + 29 * s)
    }
    // 잰 값 — 레드필름(짐플렉스)은 붉은 바탕이라 크게 · 밝게(4×6 에서 4pt 로 안 읽히던 것, 2026-12-18 점검 D-1). 못 잰 부위(귀)는 아래 풀이와 같은 말이라 뺀다(D-2)
    ctx.font = `${Math.round((T.velvet ? 23 : 18) * s)}px ${SANS}`
    const obsW = w - c1 - nameW - 24 * s
    const measured = v.short !== '—'
    const obs = measured && v.observe && ctx.measureText(v.observe).width <= obsW ? v.observe : ''
    if (draw && obs) { ctx.fillStyle = T.velvet ? T.body : T.mute; ctx.textAlign = 'right'; ctx.fillText(obs, x + w, ry + 27 * s) }
    ry += 40 * s
    if (!short) ry += para(ctx, firstSentence(v.reading), `${Math.round(23 * s)}px ${MYEONGJO}`, T.body, 33 * s, x + c1, ry, w - c1, draw)
    else if (v.observe && !obs) ry += para(ctx, v.observe, `${Math.round(18 * s)}px ${SANS}`, T.mute, 26 * s, x + c1, ry, w - c1, draw)
    const rowH = Math.max(ry - top, 74 * s) + 12 * s
    if (draw) {
      // 부위 한 글자(붉게) · 관 이름
      ctx.textAlign = 'left'
      ctx.fillStyle = T.red; ctx.font = `${Math.round(46 * s)}px ${HANJA}`; ctx.fillText(o.partHanja, x, top + 48 * s)
      ctx.fillStyle = T.mute; ctx.font = `${Math.round(17 * s)}px ${HANJA}`; ctx.fillText(o.hanja, x + 2, top + 72 * s)
      if (hero) { ctx.fillStyle = T.red; ctx.beginPath(); ctx.arc(x + 62 * s, top + 22 * s, 5 * s, 0, Math.PI * 2); ctx.fill() }
      if (id !== OFFICE_ORDER[OFFICE_ORDER.length - 1]) { ctx.save(); ctx.setLineDash([4, 6]); rule(ctx, x, top + rowH - 6 * s, w); ctx.restore() }
    }
    cy = top + rowH
  }
  return cy - y
}

/** 얼굴 바탕 · 삼정 · 궁 · 유년 — 왼쪽 이름(붉은 한자) · 오른쪽 풀이 */
function detailRows(ctx: Ctx, r: FaceReport, x: number, y: number, w: number, draw: boolean, s: number): number {
  const rows: [string, string][] = [
    [`${r.shape.zi}字面`, `${r.shape.wx}形(${r.shape.ko}) — ${r.shape.reading}`],
    ['三停', `${tingText(r)} — ${r.sanTing.reading}`],
    [r.palace.hanja, `${r.palace.reading} ${r.palace.advice}`],
    ...(r.liuNian ? [['流年', `${r.liuNian.spots.map(([age, spot]) => `${age} ${spot}`).join(' · ')} — ${r.liuNian.line}`] as [string, string]] : []),
    ...(r.qiSe ? [['氣色', `${r.qiSe.reading} ${r.qiSe.advice}`] as [string, string]] : []),
  ]
  const c1 = 118 * s
  let cy = y
  for (const [label, text] of rows) {
    if (draw) { ctx.textAlign = 'left'; ctx.fillStyle = T.red; ctx.font = `${Math.round(label.length > 3 ? 22 : 26) * s}px ${HANJA}`; ctx.fillText(label, x, cy + 28 * s, c1 - 10 * s) }
    cy += para(ctx, text, `${Math.round(22 * s)}px ${MYEONGJO}`, T.body, 32 * s, x + c1, cy, w - c1, draw) + 10 * s
  }
  return cy - y
}

/** 맺음(冰鑑) + 안내 + 도장 — 아래에서 위로. 높이를 돌려준다 */
/** 레드필름(짐플렉스) 맨 아래 안내 — 한 줄로 줄이고 크게(4×6 에서 읽히게, 점검 D-1) */
const FACE_NOTICE_SHORT = '옛 관상서로 재미로 풀어 본 전통 관상이에요 · 앞날을 판정하지 않고, 얼굴은 저장하지 않아요'
function footer(ctx: Ctx, programId: string, r: FaceReport, x: number, bottom: number, w: number, draw: boolean): number {
  const brand = eventBrandFor(programId)
  const noteFont = T.velvet ? `400 21px ${SANS}` : `400 16px ${SANS}`
  const noteLine = T.velvet ? 28 : 23
  ctx.font = noteFont
  const notice = wrap(ctx, T.velvet ? FACE_NOTICE_SHORT : FACE_NOTICE, w - 110)
  const h = 50 + 34 + notice.length * noteLine + (brand?.line ? 30 : 0)
  if (!draw) return h
  let y = bottom - h
  rule(ctx, x, y, w)
  y += 12
  ctx.textAlign = 'left'
  ctx.fillStyle = T.red; ctx.font = `34px ${HANJA}`; ctx.fillText(`${r.closing.text.replace('，', ' ')}`, x, y + 34)
  const cw = ctx.measureText(r.closing.text).width
  ctx.fillStyle = T.mute; ctx.font = `${T.velvet ? 21 : 17}px ${HANJA}`; ctx.fillText(r.closing.src, x + cw + 14, y + 32)
  y += 50
  ctx.fillStyle = T.body; ctx.font = `21px ${MYEONGJO}`; ctx.fillText(r.closing.reading, x, y + 22, w - 110)
  y += 34
  if (brand?.line) { ctx.fillStyle = T.ink; ctx.font = `600 20px ${SANS}`; ctx.fillText(brand.line, x, y + 20); y += 30 }
  ctx.fillStyle = T.velvet ? T.body : T.mute; ctx.font = noteFont
  notice.forEach((l, i) => ctx.fillText(l, x, y + 17 + i * noteLine))
  seal(ctx, x + w - 84, bottom - 86, 84)
  return h
}

// ─────────── ① 초상 감정서 ───────────

function certificate(ctx: Ctx, program: ProgramDef, input: FacePrintInput) {
  const W = READING_W, H = READING_H, M = 64
  const r = input.report
  paper(ctx, W, H)
  const footH = footer(ctx, program.id, r, M, H - 44, W - M * 2, false)
  // 글 칸 높이를 먼저 재서 초상 칸 높이를 정한다(초상 560~760). 넘치면 글을 줄인다
  let s = 1, textH = 0, topH = 0
  for (; s > 0.78; s -= 0.04) {
    textH = 26 + heroBlock(ctx, r, M, 0, W - M * 2, false, s) + 26 + officeTable(ctx, r, M, 0, W - M * 2, false, s) + 18 + detailRows(ctx, r, M, 0, W - M * 2, false, s)
    topH = H - 44 - footH - 16 - textH
    if (topH >= 560) break
  }
  topH = Math.min(760, Math.max(520, topH))

  // 위 왼쪽 — 초상(없으면 찍은 사진 세피아)
  const pw = 700
  if (T.velvet) {
    // 레드필름 — 사진은 색 그대로, 가장자리만 벨벳에 스며든다
    photoBox(ctx, pw, topH, (c) => {
      if (input.portrait) drawFitted(c, input.portrait, fitFaces(input.portrait, input.faces, 0, 0, pw, topH, 40, topH - 30, 0), 0, 0, pw, topH)
      else cover(c, input.photo, input.focus, 0, 0, pw, topH)
    })
  } else {
    ctx.save(); ctx.beginPath(); ctx.rect(0, 0, pw, topH); ctx.clip()
    if (input.portrait) drawFitted(ctx, input.portrait, fitFaces(input.portrait, input.faces, 0, 0, pw, topH, 40, topH - 30, 0), 0, 0, pw, topH)
    else { cover(ctx, input.photo, input.focus, 0, 0, pw, topH); sepia(ctx, 0, 0, pw, Math.round(topH)) }
    ctx.restore()
    // 오른쪽 · 아래로 한지에 번진다
    let g = ctx.createLinearGradient(pw - 150, 0, pw, 0)
    g.addColorStop(0, 'rgba(236,225,200,0)'); g.addColorStop(1, 'rgba(236,225,200,1)')
    ctx.fillStyle = g; ctx.fillRect(pw - 150, 0, 151, topH)
    g = ctx.createLinearGradient(0, topH - 170, 0, topH)
    g.addColorStop(0, 'rgba(236,225,200,0)'); g.addColorStop(1, 'rgba(236,225,200,1)')
    ctx.fillStyle = g; ctx.fillRect(0, topH - 170, pw, 171)
  }
  // 왼쪽 위 세로 「觀相 · 관상 감정서」
  withHalo(ctx, T.halo, 16, () => { ctx.fillStyle = T.red; ctx.font = `40px ${HANJA}`; verticalLine(ctx, '觀相', M - 8, 48, 44) })
  withHalo(ctx, T.halo, 16, () => { ctx.fillStyle = T.ink; ctx.font = `27px ${MYEONGJO}`; verticalLine(ctx, '관상 감정서', M - 8, 150, 30) })

  // 위 오른쪽 — 상도
  const cx = pw - 10, cw = W - cx - 30
  ctx.textAlign = 'left'; ctx.fillStyle = T.red; ctx.font = `34px ${HANJA}`; ctx.fillText('相圖', cx + 8, 70)
  ctx.fillStyle = T.mute; ctx.font = `${T.velvet ? 23 : 19}px ${SANS}`; ctx.fillText(`얼굴 ${r.measured}곳을 재어 그린 그림`, cx + 90, 66)
  drawFaceChart(ctx, input.chart, cx, 96, cw, topH - 170, { ink: T.ink, red: T.red, label: SANS, hanja: HANJA, report: r, gutterL: 120, gutterR: 74, pad: 0.03 })
  ctx.textAlign = 'center'; ctx.fillStyle = T.ink; ctx.font = `30px ${HANJA}`
  ctx.fillText(`${r.shape.zi}字面 · ${r.shape.wx}形`, cx + cw / 2 + 20, topH - 38)
  if (!T.velvet) grain(ctx, 0, 0, W, H, 900, 0.05)

  // 아래 — 주인공 · 오관 · 바탕 · 삼정 · 궁 · 유년
  let y = topH + 10
  rule(ctx, M, y, W - M * 2); y += 26
  y += heroBlock(ctx, r, M, y, W - M * 2, true, s) + 8
  rule(ctx, M, y, W - M * 2); y += 18
  y += officeTable(ctx, r, M, y, W - M * 2, true, s) + 6
  rule(ctx, M, y, W - M * 2); y += 12
  detailRows(ctx, r, M, y, W - M * 2, true, s)
  footer(ctx, program.id, r, M, H - 44, W - M * 2, true)
}

// ─────────── ② 상도(相圖) ───────────

function chartSheet(ctx: Ctx, program: ProgramDef, input: FacePrintInput) {
  const W = READING_W, H = READING_H, M = 64
  const r = input.report
  paper(ctx, W, H)
  if (!T.velvet) grain(ctx, 0, 0, W, H, 1200, 0.06)
  // 위 · 아래 굵은 띠(옛 책 판심)
  ctx.fillStyle = T.band; ctx.fillRect(0, 0, W, 18); ctx.fillRect(0, H - 18, W, 18)
  // 제목
  ctx.textAlign = 'left'; ctx.fillStyle = T.red; ctx.font = `64px ${HANJA}`; ctx.fillText('相圖', M, 108)
  ctx.fillStyle = T.ink; ctx.font = `34px ${MYEONGJO}`; ctx.fillText(r.hero.title, M + 160, 92)
  ctx.fillStyle = T.mute; ctx.font = `20px ${SANS}`; ctx.fillText(`얼굴 ${r.measured}곳을 재어 그린 관상 그림 · ${r.shape.zi}字面 ${r.shape.wx}形`, M + 162, 124)
  rule(ctx, M, 150, W - M * 2)

  const footH = footer(ctx, program.id, r, M, H - 44, W - M * 2, false)
  const s = 0.94
  const tableH = officeTable(ctx, r, M, 0, W - M * 2, false, s, true)
  const chartTop = 170, chartH = H - 44 - footH - 24 - tableH - 30 - chartTop
  // 찍은 사진(세피아) 위에 상도 — 사진을 먼저 세피아로 바꿔 둔다
  const tone = document.createElement('canvas')
  const iw = input.photo instanceof HTMLImageElement ? input.photo.naturalWidth : input.photo.width
  const ih = input.photo instanceof HTMLImageElement ? input.photo.naturalHeight : input.photo.height
  tone.width = iw; tone.height = ih
  const tctx = tone.getContext('2d', { willReadFrequently: true })!
  tctx.drawImage(input.photo, 0, 0)
  sepia(tctx, 0, 0, iw, ih)
  drawFaceChart(ctx, input.chart, M, chartTop, W - M * 2, chartH, { ink: T.ink, red: T.red, label: SANS, hanja: HANJA, report: r, gutterL: 170, gutterR: 110, pad: 0.1, photo: { image: tone, scale: input.photoScale, alpha: 0.5 } })
  tone.width = tone.height = 0

  let y = chartTop + chartH + 14
  rule(ctx, M, y, W - M * 2); y += 16
  officeTable(ctx, r, M, y, W - M * 2, true, s, true)
  footer(ctx, program.id, r, M, H - 44, W - M * 2, true)
}

/** design 0 = 초상 감정서, 1 = 상도. theme 'redfilm' 은 JIMFFLEX 레드필름 색(기본 한지) */
export function renderFacePrint(program: ProgramDef, design: 0 | 1, input: FacePrintInput, theme: 'hanji' | 'redfilm' = 'hanji'): string {
  T = theme === 'redfilm' ? REDFILM : HANJI
  const canvas = document.createElement('canvas')
  canvas.width = READING_W
  canvas.height = READING_H
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  ;(design === 0 ? certificate : chartSheet)(ctx, program, input)
  const out = canvas.toDataURL('image/jpeg', 0.92)
  canvas.width = canvas.height = 0
  return out
}
