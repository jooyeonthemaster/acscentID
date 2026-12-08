// FACE! 관상 — 상도(相圖): 손님 얼굴 478점으로 그린 관상 그림. 화면(만드는 중 · 결과 SVG)과 4×6 감정서(캔버스)가 같은 모양을 쓴다.
// 옛 관상서의 부위 그림처럼 먹선으로 얼굴 둘레 · 눈썹 · 눈 · 코 · 입을 긋고, 삼정(三停) 가로선과 오관 이름표를 단다.
// 점은 사진 픽셀 좌표(face-scan.ts FaceScan.marks) — 기기 밖으로 보내지 않는다.

import type { Pt } from '@/lib/booth/programs/face-measure'
import type { FaceReport, OfficeId } from '@/lib/booth/programs/face-reading'

/** MediaPipe 얼굴 그물(face_mesh_connections)의 윤곽 차례 */
const CONTOURS = {
  oval: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109],
  browR: [70, 63, 105, 66, 107, 55, 65, 52, 53, 46],
  browL: [300, 293, 334, 296, 336, 285, 295, 282, 283, 276],
  eyeR: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246],
  eyeL: [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466],
  bridge: [168, 6, 197, 195, 5, 4],
  noseBase: [129, 98, 97, 2, 326, 327, 358],
  lips: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185],
  lipLine: [78, 95, 88, 178, 87, 14, 317, 402, 318, 324, 308],
} as const
type ContourId = keyof typeof CONTOURS
const CLOSED: ReadonlySet<ContourId> = new Set(['oval', 'browR', 'browL', 'eyeR', 'eyeL', 'lips'])

export interface ChartLine { id: ContourId; pts: Pt[]; closed: boolean }
export interface ChartTing { id: 'top' | 'brow' | 'nose' | 'chin'; a: Pt; b: Pt }
export interface ChartLabel { office: OfficeId | 'yintang'; at: Pt; side: 'left' | 'right' }

export interface ChartGeometry {
  lines: ChartLine[]
  irises: { c: Pt; r: number }[]
  /** 삼정 가로선 — 머리털 선(찾았을 때만) · 눈썹(인당) · 코밑 · 턱끝 */
  ting: ChartTing[]
  /** 오관 이름표가 가리킬 자리(얼굴 왼쪽 = 사진 왼쪽) */
  labels: ChartLabel[]
  /** 얼굴 그물 점(만드는 중 「점 찍기」 — 둘에 하나만) */
  dots: Pt[]
  /** 풀이 쪽 확대(FaceZoom)에 쓰는 점 — 미간 · 콧마루 · 턱끝 · 양 볼(귀 자리) */
  anchors: { glabella: Pt; nasion: Pt; chin: Pt; cheekR: Pt; cheekL: Pt; tip: Pt }
  /** 그림 전체 상자(사진 픽셀) — 머리털 선 · 귀 자리까지 */
  box: { x0: number; y0: number; x1: number; y1: number }
}

const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })

/** 478점 → 상도 모양. hairline 은 측정이 받아들인 머리털 선(없으면 상정 선을 긋지 않는다) */
export function chartOf(marks: Pt[], hairline?: Pt | null): ChartGeometry {
  const P = (i: number) => marks[i]
  const lines: ChartLine[] = (Object.keys(CONTOURS) as ContourId[]).map((id) => ({ id, pts: CONTOURS[id].map(P), closed: CLOSED.has(id) }))
  const irises = [468, 473].map((c) => ({ c: P(c), r: Math.hypot(P(c + 1).x - P(c).x, P(c + 1).y - P(c).y) }))
  // 가로선 방향 = 두 눈동자를 잇는 선(얼굴이 기울어도 얼굴 기준으로)
  const ax = P(473).x - P(468).x, ay = P(473).y - P(468).y
  const len = Math.hypot(ax, ay) || 1
  const ux = ax / len, uy = ay / len
  const half = Math.hypot(P(454).x - P(234).x, P(454).y - P(234).y) * 0.5 + len * 0.18
  const centre = mid(P(234), P(454))
  const across = (p: Pt): { a: Pt; b: Pt } => {
    // centre 를 지나는 얼굴 세로축 위로 p 를 옮겨 양옆으로 half 만큼
    const t = (p.x - centre.x) * ux + (p.y - centre.y) * uy
    const o = { x: p.x - t * ux, y: p.y - t * uy }
    return { a: { x: o.x - ux * half, y: o.y - uy * half }, b: { x: o.x + ux * half, y: o.y + uy * half } }
  }
  const browY = mid(P(105), P(334))
  const ting: ChartTing[] = [
    ...(hairline ? [{ id: 'top' as const, ...across(hairline) }] : []),
    { id: 'brow', ...across(browY) },
    { id: 'nose', ...across(P(2)) },
    { id: 'chin', ...across(P(152)) },
  ]
  const labels: ChartLabel[] = [
    { office: 'brow', at: P(105), side: 'left' },
    { office: 'eye', at: P(468), side: 'left' },
    { office: 'nose', at: P(129), side: 'left' },
    { office: 'mouth', at: P(61), side: 'left' },
    { office: 'ear', at: P(234), side: 'left' },
    { office: 'yintang', at: P(9), side: 'right' },
  ]
  const xs = [...lines.flatMap((l) => l.pts.map((p) => p.x)), ...ting.flatMap((t) => [t.a.x, t.b.x])]
  const ys = [...lines.flatMap((l) => l.pts.map((p) => p.y)), ...ting.flatMap((t) => [t.a.y, t.b.y])]
  const anchors = { glabella: P(9), nasion: P(168), chin: P(152), cheekR: P(234), cheekL: P(454), tip: P(1) }
  const dots = marks.slice(0, 468).filter((_, i) => i % 2 === 0)
  return { lines, irises, ting, labels, anchors, dots, box: { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) } }
}

/** 부드러운 곡선(가운데 점을 잇는 2차 곡선) — SVG path d */
export function pathOf(pts: Pt[], closed: boolean): string {
  if (pts.length < 2) return ''
  const f = (n: number) => n.toFixed(1)
  if (!closed) {
    let d = `M${f(pts[0].x)} ${f(pts[0].y)}`
    for (let i = 1; i < pts.length - 1; i++) { const m = mid(pts[i], pts[i + 1]); d += ` Q${f(pts[i].x)} ${f(pts[i].y)} ${f(m.x)} ${f(m.y)}` }
    const last = pts[pts.length - 1]
    return `${d} L${f(last.x)} ${f(last.y)}`
  }
  const start = mid(pts[pts.length - 1], pts[0])
  let d = `M${f(start.x)} ${f(start.y)}`
  for (let i = 0; i < pts.length; i++) { const m = mid(pts[i], pts[(i + 1) % pts.length]); d += ` Q${f(pts[i].x)} ${f(pts[i].y)} ${f(m.x)} ${f(m.y)}` }
  return `${d} Z`
}

/** 같은 곡선을 캔버스에 */
function tracePath(ctx: CanvasRenderingContext2D, pts: Pt[], closed: boolean, map: (p: Pt) => Pt) {
  const q = pts.map(map)
  ctx.beginPath()
  if (!closed) {
    ctx.moveTo(q[0].x, q[0].y)
    for (let i = 1; i < q.length - 1; i++) { const m = mid(q[i], q[i + 1]); ctx.quadraticCurveTo(q[i].x, q[i].y, m.x, m.y) }
    ctx.lineTo(q[q.length - 1].x, q[q.length - 1].y)
    return
  }
  const s = mid(q[q.length - 1], q[0])
  ctx.moveTo(s.x, s.y)
  for (let i = 0; i < q.length; i++) { const m = mid(q[i], q[(i + 1) % q.length]); ctx.quadraticCurveTo(q[i].x, q[i].y, m.x, m.y) }
  ctx.closePath()
}

/** 이름표 글 — 「眉 劍眉」 꼴(풀이가 없으면 부위 한 글자 · 관 이름) */
export function chartLabelText(office: OfficeId | 'yintang', report?: FaceReport | null): [string, string] {
  if (office === 'yintang') return ['印堂', report ? report.yintang.label : '명궁']
  const part = { brow: '眉', eye: '目', nose: '鼻', mouth: '口', ear: '耳' }[office]
  const v = report?.offices[office]
  return [part, v ? (v.type?.hanja ?? v.short ?? v.label) : { brow: '保壽官', eye: '監察官', nose: '審辨官', mouth: '出納官', ear: '採聽官' }[office]]
}

export interface ChartDrawOptions {
  ink: string
  red: string
  /** 이름표 · 삼정 글자 */
  label: string
  hanja: string
  report?: FaceReport | null
  /** 그림 밖 이름표 칸 너비 — 왼쪽 오관 · 오른쪽 삼정 */
  gutterL: number
  gutterR: number
  /** 아래에 깔 찍은 사진(scale = 사진 픽셀 ÷ 점 좌표 픽셀) — 옅게 */
  photo?: { image: CanvasImageSource; scale: number; alpha: number } | null
  /** 그림 상자 둘레 여유(점 좌표 픽셀 비율) */
  pad?: number
}

/** 상도를 (x, y, w, h) 칸 가운데에 — 왼쪽은 오관 이름표, 오른쪽은 삼정 이름 · 비율 */
export function drawFaceChart(ctx: CanvasRenderingContext2D, geo: ChartGeometry, x: number, y: number, w: number, h: number, o: ChartDrawOptions) {
  const pad = o.pad ?? 0.04
  const px = (geo.box.x1 - geo.box.x0) * pad, py = (geo.box.y1 - geo.box.y0) * pad
  const x0 = geo.box.x0 - px, y0 = geo.box.y0 - py
  const bw = geo.box.x1 - geo.box.x0 + px * 2, bh = geo.box.y1 - geo.box.y0 + py * 2
  const inner = w - o.gutterL - o.gutterR
  const k = Math.min(inner / bw, h / bh)
  const ox = x + o.gutterL + (inner - bw * k) / 2 - x0 * k, oy = y + (h - bh * k) / 2 - y0 * k
  const map = (p: Pt): Pt => ({ x: ox + p.x * k, y: oy + p.y * k })
  const lw = Math.max(1.6, Math.min(3.2, bw * k / 170))
  ctx.save()
  if (o.photo) {
    // 그림 상자만큼 사진을 옅게(둘레는 한지로 번지게)
    const s = o.photo.scale
    const bx = ox + x0 * k, by = oy + y0 * k
    ctx.save()
    ctx.globalAlpha = o.photo.alpha
    ctx.drawImage(o.photo.image, x0 * s, y0 * s, bw * s, bh * s, bx, by, bw * k, bh * k)
    ctx.restore()
  }
  ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  // 삼정 — 붉은 가는 점선
  ctx.strokeStyle = o.red; ctx.lineWidth = lw * 0.6; ctx.setLineDash([lw * 3, lw * 2.4])
  for (const t of geo.ting) { const a = map(t.a), b = map(t.b); ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke() }
  ctx.setLineDash([])
  // 먹선
  ctx.strokeStyle = o.ink
  for (const l of geo.lines) {
    ctx.lineWidth = l.id === 'oval' ? lw * 1.15 : l.id.startsWith('brow') ? lw * 0.9 : lw * 0.8
    tracePath(ctx, l.pts, l.closed, map)
    if (l.id.startsWith('brow')) { ctx.globalAlpha = 0.22; ctx.fillStyle = o.ink; ctx.fill(); ctx.globalAlpha = 1 }
    ctx.stroke()
  }
  ctx.fillStyle = o.ink
  for (const i of geo.irises) { const c = map(i.c); ctx.beginPath(); ctx.arc(c.x, c.y, Math.max(2, i.r * k * 0.55), 0, Math.PI * 2); ctx.fill() }

  // 삼정 이름 — 오른쪽, 두 선 사이 가운데
  const ting = report3(o.report)
  const names: Record<'upper' | 'middle' | 'lower', string> = { upper: '上停', middle: '中停', lower: '下停' }
  const bands: { key: 'upper' | 'middle' | 'lower'; from: ChartTing['id']; to: ChartTing['id'] }[] = [{ key: 'upper', from: 'top', to: 'brow' }, { key: 'middle', from: 'brow', to: 'nose' }, { key: 'lower', from: 'nose', to: 'chin' }]
  const fs = Math.round(Math.max(14, Math.min(30, h / 20)))
  ctx.textBaseline = 'middle'
  for (const band of bands) {
    const a = geo.ting.find((t) => t.id === band.from), b = geo.ting.find((t) => t.id === band.to)
    if (!a || !b) continue
    const ya = (map(a.b).y + map(b.b).y) / 2
    const xr = Math.max(map(a.b).x, map(b.b).x) + 10
    ctx.textAlign = 'left'
    ctx.fillStyle = o.red; ctx.font = `${fs}px ${o.hanja}`; ctx.fillText(names[band.key], xr, ya - fs * 0.45)
    const pct = ting?.[band.key]
    if (pct != null) { ctx.fillStyle = o.ink; ctx.font = `${Math.round(fs * 0.78)}px ${o.label}`; ctx.fillText(`${pct}%`, xr, ya + fs * 0.6) }
  }
  // 오관 이름표 — 왼쪽 칸에 세로로 늘어놓고 가는 선으로 잇는다
  const left = geo.labels.filter((l) => l.side === 'left').sort((a, b) => a.at.y - b.at.y)
  const lx = x + 4
  const gutter = o.gutterL
  const slots = left.map((l, i) => {
    const want = map(l.at).y
    return { l, y: want, i }
  })
  // 겹치지 않게 차례로 내린다
  const gap = fs * 2.1
  for (let i = 1; i < slots.length; i++) slots[i].y = Math.max(slots[i].y, slots[i - 1].y + gap)
  for (const s of slots) {
    const [part, name] = chartLabelText(s.l.office, o.report)
    const at = map(s.l.at)
    ctx.strokeStyle = o.ink; ctx.globalAlpha = 0.45; ctx.lineWidth = 1
    ctx.beginPath(); ctx.moveTo(lx + gutter - 14, s.y); ctx.lineTo(at.x - 4, at.y); ctx.stroke(); ctx.globalAlpha = 1
    ctx.beginPath(); ctx.fillStyle = o.red; ctx.arc(at.x - 2, at.y, 2.6, 0, Math.PI * 2); ctx.fill()
    ctx.textAlign = 'left'
    ctx.fillStyle = o.red; ctx.font = `${fs}px ${o.hanja}`; ctx.fillText(part, lx, s.y - fs * 0.45)
    ctx.fillStyle = o.ink; ctx.font = `${Math.round(fs * 0.82)}px ${o.hanja}`; ctx.fillText(name, lx, s.y + fs * 0.55, gutter - 18)
  }
  ctx.textBaseline = 'alphabetic'
  ctx.restore()
}

function report3(r?: FaceReport | null): Partial<Record<'upper' | 'middle' | 'lower', number>> | null {
  if (!r) return null
  return { upper: r.sanTing.upper, middle: r.sanTing.middle, lower: r.sanTing.lower }
}
