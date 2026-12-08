'use client'

// FAMILY!(주거복지대전 미래가족 상상) — 10년 뒤 사진(AI 나이 들기)의 어른 얼굴에 찍은 원본 얼굴을 75% 섞는다(기기 안, 외부 호출 없음).
// 2026-12-07 사용자 결정: AI 가 얼굴을 다시 그리면 「다른 사람 같다」 → 시험(design-review/family-faceblend-test-20261207)에서
//   어른 얼굴 21개 ArcFace 0.719 → 0.778, 추정 나이 +6.0 → +2.7세(흰머리 · 머리 모양 · 분위기로 10년은 남는다). 75% 가 가장 자연스러웠다.
// 방법(시험과 같다):
//   1. 짝짓기 — 서버 사람 읽기의 머리 상자(왼쪽부터) ↔ 찍은 사진 얼굴(코끝이 상자 안). 생성 사진 얼굴과는 얼굴 특징값으로
//      (SFace — OpenCV Zoo, Apache-2.0, public/models/face_recognition_sface_2021dec.onnx). AI 가 자리를 바꿔 그리기도 해서
//      왼쪽부터 순서로 짝지으면 남편 얼굴이 아내에게 섞였다(2026-12-07 시험). 특징값을 못 구하면 섞지 않는다
//   2. 어른(지금 18살 이상)만 — 아이는 10년이면 얼굴 자체가 자라야 해서 섞지 않는다
//   3. 눈 바깥 끝 · 코끝 · 입꼬리 5점으로 원본 얼굴을 생성 얼굴 자리에 맞춰 옮기고(닮음 변환)
//   4. 두 얼굴 윤곽이 겹치는 곳만(생성 얼굴이 더 넓으면 원본 얼굴 밖까지 덮어 볼에 얼룩이 생겼다), 가장자리는 부드럽게
//   5. 빛 · 색(흐린 성분)은 생성 사진, 이목구비 세부(나머지)만 원본에서 — 옆빛에도 이음새가 없게
// 얼굴 수가 맞지 않거나 무엇이든 실패하면 null — 생성 사진을 그대로 쓴다(손님을 막지 않는다).

import { faceLandmarks, preloadFaceDetect } from '@/lib/booth/face-detect'
import type { StripResponse } from '@/lib/booth/programs/timecapsule-strip'
import type { OrtModule, OrtSession } from '@/lib/photobooth/segmentation'

type P = { x: number; y: number }
type Source = HTMLImageElement | HTMLCanvasElement
type Heads = NonNullable<StripResponse['heads']>

export const FACE_BLEND_RATIO = 0.75
/** 섞기를 쓰는지 — 2026-12-08 사용자 지시로 끔: 어둡고 작은 웹캠 얼굴 · 고개 각도가 다르면 얼굴이 흐리고 눈이 겹쳐 「붙여 넣은 것」처럼 보였다.
 *  크기 · 각도 검사를 넣어 고친 뒤 다시 켠다(true 로 바꾸면 예전 그대로 75%) */
export const FACE_BLEND_ON = false
const ADULT_AGE = 18
/** MediaPipe 478점 — 눈 바깥 끝 2 · 코끝 · 입꼬리 2 */
const KEY = [33, 263, 1, 61, 291]

/** 같은 사람으로 볼 최소 특징값 유사도(SFace 코사인) — 시험에서 같은 사람 0.58~0.77, 다른 사람 −0.13~0.44 */
const SAME_PERSON = 0.45

// ───────────────────────── 얼굴 특징값(SFace) ─────────────────────────

const ORT_DIR = '/onnxruntime/'
const ORT_MODULE = '/onnxruntime/ort.wasm.min.mjs'
const SFACE_MODEL = '/models/face_recognition_sface_2021dec.onnx'
/** 112×112 정렬 기준점(ArcFace 표준) — 왼눈 · 오른눈 · 코끝 · 입꼬리 왼 · 오른(사진 기준 왼쪽부터) */
const ALIGN: P[] = [{ x: 38.2946, y: 51.6963 }, { x: 73.5318, y: 51.5014 }, { x: 56.0252, y: 71.7366 }, { x: 41.5493, y: 92.3655 }, { x: 70.7299, y: 92.2041 }]

let sfacePromise: Promise<{ ort: OrtModule; session: OrtSession } | null> | null = null
export function getSface(): Promise<{ ort: OrtModule; session: OrtSession } | null> {
  sfacePromise ??= (async () => {
    try {
      const url = new URL(ORT_MODULE, window.location.origin).href
      const ort = (await import(/* webpackIgnore: true */ /* turbopackIgnore: true */ url)) as OrtModule
      ort.env.wasm.wasmPaths = new URL(ORT_DIR, window.location.origin).href
      ort.env.wasm.numThreads = 1
      ort.env.wasm.proxy = true
      return { ort, session: await ort.InferenceSession.create(SFACE_MODEL, { executionProviders: ['wasm'] }) }
    } catch (error) {
      console.warn('[family-faceblend] SFace 로드 실패', error)
      sfacePromise = null
      return null
    }
  })()
  return sfacePromise
}

/** 촬영 화면에서 미리 — 얼굴 특징점 · 특징값 모델 */
export function preloadFaceBlend(): void {
  preloadFaceDetect()
  void getSface()
}

const mid = (a: P, b: P): P => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
/** 얼굴 하나의 특징값(길이 1) — 5점으로 112×112 정렬, RGB 0~255(OpenCV FaceRecognizerSF 와 같은 전처리) */
export async function embed(ort: OrtModule, session: OrtSession, src: Source, f: P[]): Promise<Float32Array> {
  const pts = [mid(f[33], f[133]), mid(f[362], f[263]), f[1], f[61], f[291]]
  const t = similarity(pts, ALIGN)
  const c = document.createElement('canvas'); c.width = c.height = 112
  const x = c.getContext('2d', { willReadFrequently: true })!
  x.setTransform(t[0], t[1], -t[1], t[0], t[2], t[3]); x.drawImage(src, 0, 0)
  const d = x.getImageData(0, 0, 112, 112).data
  const input = new Float32Array(3 * 112 * 112)
  for (let i = 0; i < 112 * 112; i++) { input[i] = d[i * 4]; input[112 * 112 + i] = d[i * 4 + 1]; input[2 * 112 * 112 + i] = d[i * 4 + 2] }
  const out = await session.run({ [session.inputNames[0]]: new ort.Tensor('float32', input, [1, 3, 112, 112]) })
  const v = out[session.outputNames[0]].data as Float32Array
  const n = Math.hypot(...v)
  return v.map((e) => e / n)
}
export const dot = (a: Float32Array, b: Float32Array) => a.reduce((s, v, i) => s + v * b[i], 0)

/** 가장 잘 맞는 짝(사람 수 ≤ 8 — 순열을 다 본다, 부스는 4명까지) */
export function bestPairing(sim: number[][]): number[] {
  const n = sim.length, m = sim[0]?.length ?? 0
  let best: number[] = [], bestScore = -Infinity
  const go = (i: number, used: Set<number>, acc: number[], score: number) => {
    if (i === n) { if (score > bestScore) { bestScore = score; best = [...acc] } return }
    for (let j = 0; j < m; j++) if (!used.has(j)) { used.add(j); acc.push(j); go(i + 1, used, acc, score + sim[i][j]); acc.pop(); used.delete(j) }
  }
  go(0, new Set(), [], 0)
  return best
}

const sizeOf = (s: Source) => (s instanceof HTMLImageElement ? { w: s.naturalWidth, h: s.naturalHeight } : { w: s.width, h: s.height })

/** 닮음 변환(회전 · 크기 · 이동) 최소제곱 — src 점들을 dst 점들로. [a, b, tx, ty]: x' = a·x − b·y + tx, y' = b·x + a·y + ty */
function similarity(src: P[], dst: P[]): [number, number, number, number] {
  const n = src.length
  const ms = src.reduce((m, p) => ({ x: m.x + p.x / n, y: m.y + p.y / n }), { x: 0, y: 0 })
  const md = dst.reduce((m, p) => ({ x: m.x + p.x / n, y: m.y + p.y / n }), { x: 0, y: 0 })
  let sxx = 0, sxy = 0, ss = 0
  for (let i = 0; i < n; i++) {
    const ax = src[i].x - ms.x, ay = src[i].y - ms.y, bx = dst[i].x - md.x, by = dst[i].y - md.y
    sxx += ax * bx + ay * by; sxy += ax * by - ay * bx; ss += ax * ax + ay * ay
  }
  const a = sxx / ss, b = sxy / ss
  return [a, b, md.x - (a * ms.x - b * ms.y), md.y - (b * ms.x + a * ms.y)]
}
const apply = ([a, b, tx, ty]: [number, number, number, number], p: P): P => ({ x: a * p.x - b * p.y + tx, y: b * p.x + a * p.y + ty })

/** 볼록 껍질(모노톤 체인) */
function hull(points: P[]): P[] {
  const pts = [...points].sort((p, q) => p.x - q.x || p.y - q.y)
  const cross = (o: P, a: P, b: P) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x)
  const lower: P[] = [], upper: P[] = []
  for (const p of pts) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) lower.pop(); lower.push(p) }
  for (const p of pts.reverse()) { while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) upper.pop(); upper.push(p) }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)]
}
/** 가운데 쪽으로 조금 줄인 다각형(가장자리를 얼굴 안으로 — 침식 대신) */
const shrink = (poly: P[], k: number): P[] => {
  const c = poly.reduce((m, p) => ({ x: m.x + p.x / poly.length, y: m.y + p.y / poly.length }), { x: 0, y: 0 })
  return poly.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }))
}
const fillPoly = (ctx: CanvasRenderingContext2D, poly: P[]) => { ctx.beginPath(); poly.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y))); ctx.closePath(); ctx.fill() }

function blurred(src: HTMLCanvasElement, sigma: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.width = src.width; c.height = src.height
  const x = c.getContext('2d')!
  x.filter = `blur(${sigma.toFixed(1)}px)`; x.drawImage(src, 0, 0); x.filter = 'none'
  return c
}

/**
 * 원본(src) 얼굴 o 를 생성 사진의 얼굴 g 자리로 옮겨 ratio 만큼 덮는다(MOVE IN! 도 쓴다 — movein-blend.ts).
 * 5점 닮음 변환 · 두 얼굴 윤곽이 겹치는 곳만 · 가장자리 부드럽게 · 주파수 나누기(빛 · 색은 생성, 이목구비 세부는 원본).
 * octx: 결과 캔버스(생성 사진이 그려져 있다) · genBase: 생성 사진 그대로(흐린 성분을 뽑는다). 덮었으면 true
 */
export function pasteFaceDetail(octx: CanvasRenderingContext2D, genBase: HTMLCanvasElement, src: Source, o: P[], g: P[], ratio: number): boolean {
  const W = genBase.width, H = genBase.height
  const t = similarity(KEY.map((k) => o[k]), KEY.map((k) => g[k]))
  const faceW = Math.hypot(g[234].x - g[454].x, g[234].y - g[454].y)
  if (!(faceW > 24)) return false
  // 원본을 생성 자리로 옮긴 그림
  const warped = document.createElement('canvas'); warped.width = W; warped.height = H
  const wctx = warped.getContext('2d')!
  wctx.setTransform(t[0], t[1], -t[1], t[0], t[2], t[3]); wctx.drawImage(src, 0, 0); wctx.setTransform(1, 0, 0, 1, 0, 0)
  // 마스크 — 생성 얼굴 윤곽 ∩ 옮긴 원본 얼굴 윤곽, 조금 줄이고 부드럽게
  const mask = document.createElement('canvas'); mask.width = W; mask.height = H
  const mctx = mask.getContext('2d')!
  mctx.fillStyle = '#fff'; fillPoly(mctx, shrink(hull(g), 0.92))
  mctx.globalCompositeOperation = 'destination-in'; fillPoly(mctx, shrink(hull(o.map((p) => apply(t, p))), 0.92))
  const soft = blurred(mask, faceW * 0.06)
  // 주파수 나누기 — 빛 · 색은 생성(흐린 성분), 세부는 원본
  const sigma = faceW * 0.07
  const gLow = blurred(genBase, sigma), oLow = blurred(warped, sigma)
  const xs = g.map((p) => p.x), ys = g.map((p) => p.y)
  const x0 = Math.max(0, Math.floor(Math.min(...xs) - faceW * 0.3)), y0 = Math.max(0, Math.floor(Math.min(...ys) - faceW * 0.3))
  const x1 = Math.min(W, Math.ceil(Math.max(...xs) + faceW * 0.3)), y1 = Math.min(H, Math.ceil(Math.max(...ys) + faceW * 0.3))
  const rw = x1 - x0, rh = y1 - y0
  if (rw <= 0 || rh <= 0) return false
  const get = (c: HTMLCanvasElement) => c.getContext('2d', { willReadFrequently: true })!.getImageData(x0, y0, rw, rh).data
  const base = octx.getImageData(x0, y0, rw, rh)
  const b = base.data, wp = get(warped), gl = get(gLow), ol = get(oLow), m = get(soft)
  for (let p = 0; p < b.length; p += 4) {
    const a = (m[p + 3] / 255) * (m[p] / 255) * ratio
    if (a <= 0.001) continue
    for (let c = 0; c < 3; c++) {
      const detail = gl[p + c] + (wp[p + c] - ol[p + c])
      b[p + c] = b[p + c] * (1 - a) + Math.max(0, Math.min(255, detail)) * a
    }
  }
  octx.putImageData(base, x0, y0)
  return true
}

/**
 * 생성 사진(future)의 어른 얼굴에 찍은 사진(now) 얼굴을 ratio 만큼 섞은 캔버스. 할 것이 없거나 실패하면 null
 * heads: 서버 사람 읽기(왼쪽부터 머리 상자 · 나이 — 상자는 now 폭 · 높이 비율)
 */
export async function blendAdultFaces(future: Source, now: Source, heads: Heads | undefined, ratio = FACE_BLEND_RATIO): Promise<HTMLCanvasElement | null> {
  try {
    if (!heads?.length || !heads.some((h) => h.age >= ADULT_AGE)) return null
    const [fo, fg] = await Promise.all([faceLandmarks(now), faceLandmarks(future)])
    if (fg.length !== heads.length || !fo.length) { console.warn('[family-faceblend] 얼굴 수가 맞지 않아 그대로', fg.length, heads.length, fo.length); return null }
    const { w: nw, h: nh } = sizeOf(now)
    const { w: W, h: H } = sizeOf(future)
    // 찍은 얼굴 — 머리 상자 안에 코끝이 있는 것(여럿이면 상자 가운데에 가장 가까운 것)
    const used = new Set<number>()
    const orig = heads.map((h) => {
      const bx0 = h.box.x0 * nw, bx1 = h.box.x1 * nw, by0 = h.box.y0 * nh, by1 = h.box.y1 * nh
      const pad = (bx1 - bx0) * 0.15, cx = (bx0 + bx1) / 2, cy = (by0 + by1) / 2
      let best = -1, bestD = Infinity
      fo.forEach((f, i) => {
        if (used.has(i)) return
        const n = f[1]
        if (n.x < bx0 - pad || n.x > bx1 + pad || n.y < by0 - pad || n.y > by1 + pad) return
        const d = Math.hypot(n.x - cx, n.y - cy)
        if (d < bestD) { bestD = d; best = i }
      })
      if (best >= 0) used.add(best)
      return best >= 0 ? fo[best] : null
    })

    // 생성 얼굴과 짝짓기 — 특징값이 가장 닮은 사람끼리(자리가 바뀌어도). 특징값을 못 구하면 섞지 않는다
    const model = await getSface()
    if (!model) return null
    const eo = await Promise.all(orig.map((o) => (o ? embed(model.ort, model.session, now, o) : null)))
    const eg = await Promise.all(fg.map((g) => embed(model.ort, model.session, future, g)))
    const sim = eo.map((e) => eg.map((g) => (e ? dot(e, g) : -1)))
    const pick = bestPairing(sim)
    const gen = heads.map((_, i) => (sim[i][pick[i]] >= SAME_PERSON ? fg[pick[i]] : null))
    console.log('[family-faceblend] 짝', pick, sim.map((r, i) => r[pick[i]].toFixed(2)))

    const out = document.createElement('canvas'); out.width = W; out.height = H
    const octx = out.getContext('2d', { willReadFrequently: true })!
    octx.drawImage(future, 0, 0)
    const genBase = document.createElement('canvas'); genBase.width = W; genBase.height = H
    genBase.getContext('2d')!.drawImage(future, 0, 0)
    let done = 0
    heads.forEach((h, i) => {
      const o = orig[i], g = gen[i]
      if (h.age < ADULT_AGE || !o || !g) return
      if (pasteFaceDetail(octx, genBase, now, o, g, ratio)) done++
    })
    return done ? out : null
  } catch (error) {
    console.warn('[family-faceblend] 실패 — 생성 사진 그대로', error)
    return null
  }
}
