// PALM! 손금 — 찍은 사진에서 손을 재고 손금 선 넷(생명선 · 두뇌선 · 감정선 · 운명선)을 따라 긋는다. 기기 안에서만(사진 · 점은 밖으로 보내지 않는다).
//
// 1. 손 21점(MediaPipe) → 손바닥 좌표(palm-measure.ts frameOf: 손목이 원점, 중지 뿌리까지가 세로 1, 손바닥 가로의 반이 가로 1).
// 2. 손바닥을 그 좌표로 펴서(세로 150칸) 「주름 진하기」 지도를 만든다 — 둘레(번진 밝기)보다 어두운 만큼. 손금은 가늘고 어두운 골이다.
// 3. 선마다 손금이 놓이는 길(해부학 · 수상학의 정해진 자리: 감정선 = 원위 손바닥 가로 주름, 두뇌선 = 근위 가로 주름, 생명선 = 엄지두덩 주름)
//    곁에서 길과 나란한 골을 동적 계획법으로 찾는다. 선은 한 칸에 조금씩만 꺾일 수 있다.
// 4. 길을 따라 진하기가 이어지는 곳까지를 선의 끝으로 보고, 둘레보다 얼마나 진한지를 뚜렷함으로 잰다. 운명선은 옅으면 「없음」.

import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { randomPalmValues } from '@/lib/booth/programs/palm-reading'
import { frameOf, measureHand, toImage, toPalm, type PalmFrame, type PalmMeasure, type PalmProblem, type PalmValues, type Pt } from '@/lib/booth/programs/palm-measure'

export type LineId = 'life' | 'head' | 'heart' | 'fate'
export interface PalmLine {
  id: LineId
  /** 사진 픽셀 — 그을 길 전체(시작 → 끝) */
  pts: Pt[]
  /** pts 중 뚜렷한 곳이 이어지는 끝(이 뒤는 옅다) */
  end: number
  /** 0~1 */
  clarity: number
  /** 선이 있다고 볼 만큼 진한가(운명선만 없을 수 있다) */
  present: boolean
}
export interface PalmScan {
  measure: PalmMeasure
  /** 사진 픽셀 21점 */
  marks: Pt[]
  frame: PalmFrame
  lines: PalmLine[]
  width: number
  height: number
  /** 엔진을 못 띄워 섞어 고른 값(randomScan) — 선 그림 · 손 오리기는 하지 않는다 */
  random?: true
}

/** 손 읽기 엔진을 못 띄움 — 손금 풀이는 섞은 값으로(사진은 그대로 손금 줄 첫 칸에), 2026-12-30 */
export function randomScan(): PalmScan {
  const o = { x: 0, y: 0 }
  return {
    measure: { values: randomPalmValues(), hand: null, problems: [], count: 0 },
    marks: [], frame: { o, u: o, v: o, k: 1, length: 0, width: 0 },
    lines: Math.random() < 0.55 ? [{ id: 'fate', pts: [], end: 0, clarity: 0.5, present: true }] : [],
    width: 0, height: 0, random: true,
  }
}

// ───────── 손바닥을 편 격자 ─────────

const U0 = -1.5, U1 = 1.5, V0 = -0.12, V1 = 1.08

interface Grid { cols: number; rows: number; du: number; dv: number; dark: Float32Array; grey: Float32Array; inside: Uint8Array }
const uOf = (g: Grid, c: number) => U0 + c * g.du
const vOf = (g: Grid, r: number) => V0 + r * g.dv
const colOf = (g: Grid, u: number) => Math.round((u - U0) / g.du)
const rowOf = (g: Grid, v: number) => Math.round((v - V0) / g.dv)

/** 손바닥 안(손가락 · 손목 밖 빼고) — 21점으로 그린 손바닥 테두리 */
function palmOutline(f: PalmFrame, m: Pt[]): { u: number; v: number }[] {
  const p = (i: number) => toPalm(f, m[i])
  // 검지 뿌리 → 새끼 뿌리는 손가락 사이 골보다 조금 아래, 옆선은 뿌리보다 바깥(손바닥은 뿌리 마디보다 넓다)
  const i5 = p(5), i9 = p(9), i13 = p(13), i17 = p(17), t1 = p(1), t2 = p(2)
  return [
    { u: i17.u + 0.28, v: i17.v - 0.04 }, { u: i13.u, v: i13.v + 0.02 }, { u: i9.u, v: i9.v + 0.03 }, { u: i5.u, v: i5.v + 0.02 },
    { u: i5.u - 0.22, v: i5.v - 0.08 }, { u: t2.u - 0.05, v: t2.v + 0.02 }, { u: t1.u - 0.1, v: t1.v - 0.02 }, { u: -0.55, v: -0.08 },
    { u: 0.75, v: -0.08 }, { u: 1.3, v: 0.25 }, { u: i17.u + 0.36, v: i17.v - 0.3 },
  ]
}
function insidePoly(poly: { u: number; v: number }[], u: number, v: number): boolean {
  let hit = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const a = poly[i], b = poly[j]
    if ((a.v > v) !== (b.v > v) && u < ((b.u - a.u) * (v - a.v)) / (b.v - a.v) + a.u) hit = !hit
  }
  return hit
}

function buildGrid(src: HTMLCanvasElement, f: PalmFrame, m: Pt[]): Grid {
  const rows = 150
  const dv = (V1 - V0) / rows
  const du = dv / f.k // 한 칸이 실제로 정사각형이 되게
  const cols = Math.round((U1 - U0) / du)
  // 손바닥 둘레 상자만 읽는다
  const corners = [toImage(f, U0, V0), toImage(f, U1, V0), toImage(f, U0, V1), toImage(f, U1, V1)]
  const x0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.x))) - 2), y0 = Math.max(0, Math.floor(Math.min(...corners.map((c) => c.y))) - 2)
  const x1 = Math.min(src.width, Math.ceil(Math.max(...corners.map((c) => c.x))) + 2), y1 = Math.min(src.height, Math.ceil(Math.max(...corners.map((c) => c.y))) + 2)
  const w = x1 - x0, h = y1 - y0
  const ctx = src.getContext('2d', { willReadFrequently: true })!
  const data = ctx.getImageData(x0, y0, w, h).data
  // 한 칸이 사진에서 몇 픽셀인지 — 그만큼 평균 내며 읽는다(잔무늬 · 잡티는 지우고 골은 남긴다)
  const px = f.length * dv
  const lum = (x: number, y: number) => {
    const xi = Math.min(w - 2, Math.max(0, Math.floor(x - x0))), yi = Math.min(h - 2, Math.max(0, Math.floor(y - y0)))
    const fx = x - x0 - xi, fy = y - y0 - yi
    const at = (xx: number, yy: number) => { const i = (yy * w + xx) * 4; return data[i] * 0.3 + data[i + 1] * 0.59 + data[i + 2] * 0.11 }
    return at(xi, yi) * (1 - fx) * (1 - fy) + at(xi + 1, yi) * fx * (1 - fy) + at(xi, yi + 1) * (1 - fx) * fy + at(xi + 1, yi + 1) * fx * fy
  }
  const off = Math.max(0.5, px / 3)
  const grey = new Float32Array(cols * rows)
  const inside = new Uint8Array(cols * rows)
  const poly = palmOutline(f, m)
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const u = U0 + c * du, v = V0 + r * dv
    const p = toImage(f, u, v)
    grey[r * cols + c] = (lum(p.x - off, p.y - off) + lum(p.x + off, p.y - off) + lum(p.x - off, p.y + off) + lum(p.x + off, p.y + off)) / 4
    inside[r * cols + c] = insidePoly(poly, u, v) ? 1 : 0
  }
  // 둘레 밝기(반지름 약 손바닥 세로의 4%) — 상자 흐림 두 번
  const bg = boxBlur(boxBlur(grey, cols, rows, 4), cols, rows, 4)
  const dark = new Float32Array(cols * rows)
  const vals: number[] = []
  for (let i = 0; i < dark.length; i++) {
    const d = Math.max(0, bg[i] - grey[i]) / (bg[i] + 8)
    dark[i] = d
    if (inside[i]) vals.push(d)
  }
  // 손바닥 안 98 백분위로 0~1 — 사진 밝기 · 대비가 달라도 같은 눈금
  vals.sort((a, b) => a - b)
  const top = vals[Math.floor(vals.length * 0.98)] || 1
  for (let i = 0; i < dark.length; i++) dark[i] = inside[i] ? Math.min(1, dark[i] / top) : 0
  return { cols, rows, du, dv, dark, grey, inside }
}

function boxBlur(a: Float32Array, cols: number, rows: number, r: number): Float32Array {
  const tmp = new Float32Array(a.length), out = new Float32Array(a.length)
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let s = 0, n = 0
    for (let k = -r; k <= r; k++) { const xx = x + k; if (xx >= 0 && xx < cols) { s += a[y * cols + xx]; n++ } }
    tmp[y * cols + x] = s / n
  }
  for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
    let s = 0, n = 0
    for (let k = -r; k <= r; k++) { const yy = y + k; if (yy >= 0 && yy < rows) { s += tmp[yy * cols + x]; n++ } }
    out[y * cols + x] = s / n
  }
  return out
}

// ───────── 가장 어두운 길 ─────────

/**
 * n 걸음 × m 자리 — 걸음마다 자리를 하나 고른다. 이웃 걸음 사이 자리는 step 칸까지만 움직이고, 움직인 만큼 조금 비싸다.
 * cost(i, j) 가 null 이면 갈 수 없는 자리. 시작 걸음은 [startLo, startHi] 안에서만.
 */
function darkestPath(n: number, m: number, cost: (i: number, j: number) => number | null, startLo: number, startHi: number, step = 2, bend = 0.06): number[] | null {
  const INF = 1e9
  let prev = new Float64Array(m).fill(INF)
  const from: Int16Array[] = []
  for (let j = Math.max(0, startLo); j <= Math.min(m - 1, startHi); j++) { const c = cost(0, j); if (c != null) prev[j] = c }
  from.push(new Int16Array(m).fill(-1))
  for (let i = 1; i < n; i++) {
    const cur = new Float64Array(m).fill(INF), back = new Int16Array(m).fill(-1)
    for (let j = 0; j < m; j++) {
      const c = cost(i, j)
      if (c == null) continue
      let best = INF, arg = -1
      for (let d = -step; d <= step; d++) {
        const k = j + d
        if (k < 0 || k >= m || prev[k] >= INF) continue
        const s = prev[k] + Math.abs(d) * bend
        if (s < best) { best = s; arg = k }
      }
      if (arg >= 0) { cur[j] = best + c; back[j] = arg }
    }
    prev = cur
    from.push(back)
  }
  let j = -1, best = INF
  for (let k = 0; k < m; k++) if (prev[k] < best) { best = prev[k]; j = k }
  if (j < 0) return null
  const path = new Array<number>(n)
  for (let i = n - 1; i >= 0; i--) { path[i] = j; j = from[i][j] }
  return path.some((x) => x < 0) ? null : path
}

const darkAt = (g: Grid, u: number, v: number) => {
  const c = colOf(g, u), r = rowOf(g, v)
  return c < 0 || r < 0 || c >= g.cols || r >= g.rows ? 0 : g.dark[r * g.cols + c]
}
const isIn = (g: Grid, u: number, v: number) => {
  const c = colOf(g, u), r = rowOf(g, v)
  return c >= 0 && r >= 0 && c < g.cols && r < g.rows && g.inside[r * g.cols + c] === 1
}
/** 칸 값 — 어두울수록 싸다. 손바닥 밖은 비싸게(지나갈 수는 있다 — 선이 테두리 근처에서 끊기지 않게) */
const costAt = (g: Grid, u: number, v: number) => (isIn(g, u, v) ? 1.05 - darkAt(g, u, v) : 2)

interface UV { u: number; v: number; /** 그 자리 골의 깊이 0~1(traceGuide 로 찾은 길만) */ d?: number }
/** 그릴 때만 — 칸 계단을 펴는 일곱 칸 평균(양 끝은 그대로) */
const smooth = (path: UV[]): UV[] => path.map((p, i) => {
  if (i < 3 || i > path.length - 4) return p
  let u = 0, v = 0
  for (let k = -3; k <= 3; k++) { u += path[i + k].u; v += path[i + k].v }
  return { u: u / 7, v: v / 7 }
})

/**
 * 길을 따라 진하기 — 뚜렷함 · 끝.
 * 뚜렷함 = 길 가운데 둘레보다 확실히 어두운 칸의 몫(선이 얼마나 이어져 있나). 가장 어두운 길은 늘 찾아지므로 평균 진하기만으로는 「없는 선」을 못 가른다.
 */
function strength(g: Grid, path: UV[], bandMedian: number): { clarity: number; end: number; mean: number } {
  if (path[0]?.d != null) {
    // 정해진 길 곁에서 찾은 선 — 골이 이어진 몫이 뚜렷함, 마지막으로 골이 보이는 곳이 끝(중간에 잠깐 옅어도 끊지 않는다 · 짧아도 길의 65%)
    const sm = path.map((_, i) => { let s = 0, n = 0; for (let k = -3; k <= 3; k++) if (path[i + k]) { s += path[i + k].d!; n++ } return s / n })
    const last = sm.reduce((a, x, i) => (x >= 0.3 ? i : a), 0)
    return { clarity: sm.filter((x) => x >= 0.35).length / sm.length, end: Math.max(Math.round(path.length * 0.65), last), mean: sm.reduce((a, b) => a + b, 0) / sm.length }
  }
  const d = path.map((p) => Math.max(darkAt(g, p.u, p.v), darkAt(g, p.u, p.v + g.dv), darkAt(g, p.u, p.v - g.dv)))
  // 다섯 칸 평균
  const sm = d.map((_, i) => { let s = 0, n = 0; for (let k = -2; k <= 2; k++) if (d[i + k] != null) { s += d[i + k]; n++ } return s / n })
  const mean = d.reduce((a, b) => a + b, 0) / d.length
  const firm = Math.max(0.32, bandMedian * 2)
  const clarity = sm.filter((x) => x >= firm).length / sm.length
  // 끝 — 길 앞에서부터, 진하기가 길 평균의 45% 아래로 여덟 칸 넘게 이어지기 전까지
  const thr = Math.max(bandMedian + 0.04, mean * 0.45)
  let end = d.length - 1, gap = 0
  for (let i = 0; i < sm.length; i++) {
    if (sm[i] < thr) { gap++; if (gap > 8) { end = i - gap; break } } else gap = 0
  }
  return { clarity, end: Math.max(Math.min(4, d.length - 1), end), mean }
}

function bandMedianOf(g: Grid, uLo: number, uHi: number, vLo: number, vHi: number): number {
  const vals: number[] = []
  for (let u = uLo; u <= uHi; u += g.du * 2) for (let v = vLo; v <= vHi; v += g.dv * 2) if (isIn(g, u, v)) vals.push(darkAt(g, u, v))
  vals.sort((a, b) => a - b)
  return vals[Math.floor(vals.length / 2)] ?? 0.2
}

/** 세로로 가는 선(운명선) — v 를 올라가며 u 를 고른다 */
function traceUp(g: Grid, vFrom: number, vTo: number, band: (v: number) => [number, number]): UV[] | null {
  const r0 = rowOf(g, vFrom), r1 = rowOf(g, vTo)
  const n = r1 - r0 + 1
  const [slo, shi] = band(vFrom)
  const path = darkestPath(n, g.cols, (i, c) => {
    const v = vOf(g, r0 + i), u = uOf(g, c)
    const [lo, hi] = band(v)
    return u < lo || u > hi ? null : costAt(g, u, v)
  }, colOf(g, slo), colOf(g, shi), 1, 0.12)
  return path && path.map((c, i) => ({ u: uOf(g, c), v: vOf(g, r0 + i) }))
}

/**
 * 정해진 길(3차 곡선) 곁에서 손금 찾기 — 생명선 · 두뇌선 · 감정선.
 * 예전에는 넓은 띠 안에서 가장 어두운 길을 골라, 새끼손가락 쪽 손 가장자리 그늘을 생명선으로 그은 손이 있었다(2026-12-13 사용자 사진 · 손 사진 18장 중 3장).
 * 길에서 벗어날수록 비싸고, 길과 나란한 골(양옆보다 어두운 줄)만 손금으로 본다 — 가로지르는 잔주름 · 그늘은 건너뛴다. 주름이 옅으면 정해진 길에 가깝게 남는다.
 * reach — 길 양옆으로 어디까지(손바닥 세로 = 1). ok — 갈 수 없는 자리(다른 선을 넘는 곳)는 false
 */
function traceGuide(g: Grid, k: number, [start, c1, c2, e]: [UV, UV, UV, UV], reach: number, ok?: (p: UV) => boolean): UV[] | null {
  const steps = 90, side = 24
  const guide = Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1), m = 1 - t
    const w = [m * m * m, 3 * m * m * t, 3 * m * t * t, t * t * t], d = [m * m, 2 * m * t, t * t]
    const x = (w[0] * start.u + w[1] * c1.u + w[2] * c2.u + w[3] * e.u) * k, y = w[0] * start.v + w[1] * c1.v + w[2] * c2.v + w[3] * e.v
    const tx = (d[0] * (c1.u - start.u) + d[1] * (c2.u - c1.u) + d[2] * (e.u - c2.u)) * k, ty = d[0] * (c1.v - start.v) + d[1] * (c2.v - c1.v) + d[2] * (e.v - c2.v)
    const l = Math.hypot(tx, ty) || 1
    return { x, y, tx: tx / l, ty: ty / l }
  })
  const m = side * 2 + 1
  const at = (i: number, j: number) => { const q = guide[i], o = ((j - side) / side) * reach; return { x: q.x - q.ty * o, y: q.y + q.tx * o } }
  const grey = (x: number, y: number) => {
    const c = (x / k - U0) / g.du, r = (y - V0) / g.dv
    const ci = Math.max(0, Math.min(g.cols - 2, Math.floor(c))), ri = Math.max(0, Math.min(g.rows - 2, Math.floor(r)))
    const fc = Math.max(0, Math.min(1, c - ci)), fr = Math.max(0, Math.min(1, r - ri)), b = ri * g.cols + ci
    return (g.grey[b] * (1 - fc) + g.grey[b + 1] * fc) * (1 - fr) + (g.grey[b + g.cols] * (1 - fc) + g.grey[b + g.cols + 1] * fc) * fr
  }
  // 나란한 골의 깊이 — 길 방향으로 일곱 점 평균 낸 밝기가 양옆(세 칸 밖) 가운데 어두운 쪽보다도 어두운 만큼
  const valley = new Float32Array(steps * m)
  for (let i = 0; i < steps; i++) for (let j = 0; j < m; j++) {
    const p = at(i, j), { tx, ty } = guide[i]
    const bar = (o: number) => { let s = 0; for (let t = -3; t <= 3; t++) s += grey(p.x + tx * t * g.dv * 1.3 - ty * o, p.y + ty * t * g.dv * 1.3 + tx * o); return s / 7 }
    const mid = bar(0), far = g.dv * 3.2
    valley[i * m + j] = Math.max(0, Math.min(bar(far), bar(-far)) - mid) / (mid + 8)
  }
  const top = [...valley].sort((a, b) => a - b)[Math.floor(valley.length * 0.95)] || 1
  const path = darkestPath(steps, m, (i, j) => {
    const p = at(i, j)
    return 1.05 - Math.min(1, valley[i * m + j] / top) + 0.55 * ((j - side) / side) ** 2 + (ok && !ok({ u: p.x / k, v: p.y }) ? 1.5 : 0)
  }, 0, m - 1, 1, 0.22)
  return path && path.map((j, i) => { const p = at(i, j); return { u: p.x / k, v: p.y, d: Math.min(1, valley[i * m + j] / top) } })
}

// ───────── 한 장 재기 ─────────

function toCanvas(src: HTMLCanvasElement | HTMLImageElement, maxEdge = 1600): HTMLCanvasElement {
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width
  const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const s = Math.min(1, maxEdge / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * s); c.height = Math.round(h * s)
  c.getContext('2d', { willReadFrequently: true })!.drawImage(src, 0, 0, c.width, c.height)
  return c
}

const curveOf = (path: UV[], k: number) => {
  if (path.length < 3) return 0
  const a = path[0], b = path[path.length - 1]
  const ax = a.u * k, ay = a.v, bx = b.u * k, by = b.v
  const chord = Math.hypot(bx - ax, by - ay) || 1
  let worst = 0
  for (const p of path) worst = Math.max(worst, Math.abs((bx - ax) * (ay - p.v) - (ax - p.u * k) * (by - ay)) / chord)
  return worst / chord
}

/** 손금 재기 — 손을 못 찾으면 problems 에 'no-hand' 만 담아 돌려준다(흐름은 멈추지 않는다) */
export async function scanPalm(src: HTMLCanvasElement | HTMLImageElement): Promise<PalmScan | null> {
  const canvas = toCanvas(src)
  try {
    const found = (await loadVision('hand')).detect(canvas)
    const raw = found.landmarks[0]
    if (!raw) return null
    const marks = raw.map((p) => ({ x: p.x * canvas.width, y: p.y * canvas.height }))
    const label = found.handedness[0]?.[0]?.categoryName
    const hand = label === 'Left' ? 'left' : label === 'Right' ? 'right' : null
    const f = frameOf(marks)
    const values: PalmValues = measureHand(marks)
    const problems: PalmProblem[] = []
    if (f.length < Math.min(canvas.width, canvas.height) * 0.12) problems.push('far')
    if ((values.spread ?? 0) < 4 && (values.thumbAngle ?? 0) < 20) problems.push('closed')
    if (raw.some((p) => p.x < 0 || p.x > 1 || p.y < 0 || p.y > 1)) problems.push('cut')

    const g = buildGrid(canvas, f, marks)
    const P = (i: number) => toPalm(f, marks[i])
    const i5 = P(5), i9 = P(9), i13 = P(13), i17 = P(17), t1 = P(1), t2 = P(2)

    // 감정선 — 새끼 쪽 가장자리에서 검지 쪽으로. 새끼 뿌리보다 아래, 손가락 뿌리 선 바로 밑 띠
    const rootV = (u: number) => (u > i13.u ? i17.v + (i13.v - i17.v) * Math.max(0, Math.min(1, (i17.u - u) / (i17.u - i13.u))) : u > i9.u ? i13.v + (i9.v - i13.v) * ((i13.u - u) / (i13.u - i9.u || 1)) : i9.v + (i5.v - i9.v) * Math.max(0, Math.min(1, (i9.u - u) / (i9.u - i5.u || 1))))
    const heartPath = traceGuide(g, f.k, [{ u: i17.u + 0.2, v: i17.v - 0.19 }, { u: 0.7, v: i17.v - 0.17 }, { u: 0.15, v: 0.75 }, { u: i5.u + 0.2, v: i5.v - 0.07 }], 0.11, (p) => p.v < rootV(p.u) - 0.03)
    const heartV = (u: number) => {
      if (!heartPath) return rootV(u) - 0.2
      let best = heartPath[0]
      for (const p of heartPath) if (Math.abs(p.u - u) < Math.abs(best.u - u)) best = p
      return best.v
    }
    // 생명선 — 엄지와 검지 사이 가장자리에서 엄지두덩을 돌아 손목의 엄지 쪽으로
    const web = { u: i5.u - 0.18, v: i5.v * 0.52 + t2.v * 0.48 - 0.03 }
    const lifePath = traceGuide(g, f.k, [web, { u: web.u + 0.62, v: web.v - 0.07 }, { u: -0.03, v: 0.36 }, { u: -0.32, v: 0.03 }], 0.15, (p) => p.v < heartV(p.u) - 0.05)
    // 두뇌선 — 생명선과 같은 자리 근처에서 시작해 손바닥을 비스듬히 가로질러 새끼 쪽으로. 감정선보다 아래
    const from = lifePath?.[0] ?? web
    const headPath = traceGuide(g, f.k, [from, { u: from.u + 0.55, v: from.v - 0.04 }, { u: 0.35, v: 0.58 }, { u: i17.u - 0.15, v: 0.42 }], 0.14, (p) => p.v < heartV(p.u) - 0.07)
    // 운명선 — 손목 가운데에서 중지 쪽으로, 생명선보다 새끼 쪽(같은 주름을 두 번 잡지 않게). 없을 수 있다
    const lifeU = (v: number) => {
      if (!lifePath) return -1
      let best = -9
      for (const p of lifePath) if (Math.abs(p.v - v) < g.dv * 3) best = Math.max(best, p.u)
      return best
    }
    const fatePath = traceUp(g, 0.06, Math.max(0.5, heartV(i9.u) - 0.02), (v) => {
      const mid = i9.u * Math.min(1, v + 0.1)
      return [Math.max(mid - 0.42, lifeU(v) + 0.22), mid + 0.42]
    })

    const lines: PalmLine[] = []
    const add = (id: LineId, path: UV[] | null, band: [number, number, number, number], presentAt: number) => {
      if (!path) return null
      const s = strength(g, path, bandMedianOf(g, ...band))
      lines.push({ id, pts: smooth(path).map((p) => toImage(f, p.u, p.v)), end: s.end, clarity: s.clarity, present: s.clarity >= presentAt })
      return s
    }
    const sHeart = add('heart', heartPath, [i5.u, i17.u, i17.v - 0.4, i9.v - 0.05], 0)
    const sHead = add('head', headPath, [i5.u, i17.u, 0.3, i5.v - 0.15], 0)
    const sLife = add('life', lifePath, [t1.u, i9.u, 0.05, i5.v - 0.2], 0)
    const sFate = add('fate', fatePath, [-0.5, 0.5, 0.05, 0.7], 0.5)

    if (heartPath && sHeart) {
      const endP = heartPath[sHeart.end]
      // 끝 자리 — 검지 뿌리 = −1, 중지 뿌리 = 0, 새끼 뿌리 = +1
      values.heartEnd = endP.u <= i9.u ? -Math.min(1.3, (i9.u - endP.u) / (i9.u - i5.u || 1)) : Math.min(1.3, (endP.u - i9.u) / (i17.u - i9.u || 1))
      values.heartCurve = curveOf(heartPath.slice(0, sHeart.end + 1), f.k)
      values.heartLen = (heartPath[0].u - endP.u) / 2
      values.heartClear = sHeart.clarity
    }
    if (headPath && sHead) {
      const seg = headPath.slice(0, sHead.end + 1), a = seg[0], b = seg[seg.length - 1]
      values.headSlope = (Math.atan2(a.v - b.v, (b.u - a.u) * f.k) * 180) / Math.PI
      values.headLen = (b.u - a.u) / 2
      values.headCurve = curveOf(seg, f.k)
      values.headClear = sHead.clarity
    }
    if (lifePath && sLife) {
      const seg = lifePath.slice(0, sLife.end + 1)
      // 휜 폭은 그은 길 전체로 — 앞쪽이 잠깐 옅다고 잘라 재면 크게 휜 선도 「엄지 곁」이 된다
      values.lifeArc = Math.max(...lifePath.map((p) => p.u - t1.u)) / 2
      values.lifeReach = Math.max(0, Math.min(1, 1 - Math.min(...seg.map((p) => p.v)) / Math.max(0.2, seg[0].v)))
      values.lifeClear = sLife.clarity
    }
    if (headPath && lifePath) {
      // 두 선이 손바닥 세로의 4% 안으로 붙어 가는 길이
      let joined = 0
      for (let i = 1; i < Math.min(headPath.length, 40); i++) {
        const h = headPath[i]
        const near = Math.min(...lifePath.slice(0, 40).map((l) => Math.hypot((l.u - h.u) * f.k, l.v - h.v)))
        if (near > 0.04) break
        joined = Math.hypot((h.u - headPath[0].u) * f.k, h.v - headPath[0].v)
      }
      values.joined = joined
    }
    if (sFate) values.fateClear = sFate.clarity

    const count = Object.values(values).filter((v) => v != null && Number.isFinite(v)).length + 21
    return { measure: { values, hand, problems, count }, marks, frame: f, lines, width: canvas.width, height: canvas.height }
  } finally {
    canvas.width = canvas.height = 0
  }
}
