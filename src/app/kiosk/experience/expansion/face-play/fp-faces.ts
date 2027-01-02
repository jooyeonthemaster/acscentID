// 얼굴 놀이 — 카메라에서 한 사람 또는 두 사람의 얼굴을 따라간다. 얼굴마다 잘라 낸 그림과 그 그림에서 잰 478점을 같이 내놓아, 그림에 끼운 얼굴이 늘 제자리에 붙는다.
// 사진과 얼굴 점은 기기 안에서만 본다.

import { LM, type Pt } from '@/lib/booth/programs/face-measure'
import { moodOf, CALM, type Mood } from '@/lib/kiosk/expansion/face-play/common'
import { loadVision } from '../../kx-vision'
import { bodyOf, keepBody, loadCutter, type Body } from './fp-body'
import { clearGlare } from './fp-glare'

/** 잘라 낸 얼굴 그림의 한 변 — 거울처럼 뒤집혀 있다 */
export const CROP = 640
export interface FaceCut { canvas: HTMLCanvasElement; /** 잘라 낸 그림 안의 자리 0~1 */ marks: Pt[]; /** 볼 · 이마에서 뽑은 살색 0~1 과 밝기 */ skin: [number, number, number]; lum: number; /** 얼굴에 떨어진 빛 — 가로 · 세로 기울기(밝기의 로그)와 얼굴 가운데 */ light: [number, number, number, number]; /** 안경 반사가 눈을 다 덮어 되살리지 못한 정도 0~1 */ glare: number; /** 머리 · 어깨까지 오린 것(취조실만) */ body?: Body }
export interface Seen extends FaceCut {
  /** 왼쪽 사람 0 · 오른쪽 사람 1 (한 사람이면 0) */
  slot: number
  mood: Mood
  /** 고개 — 화면 오른쪽이 +, 정면 0 */
  turn: number
  /** 끄덕임 — 코끝이 이마 위에서 얼마나 내려와 있나(얼굴 폭 = 1, 숙이면 커진다). 턱도 눈도 쓰지 않아 말 · 하품 · 깜빡임에 흔들리지 않는다 */
  nod: number
  roll: number
  /** 거울 화면에서의 가운데(0~1)와 얼굴 폭(화면 높이 = 1) */
  x: number; y: number; w: number
  /** 잘라 낸 네모의 가운데(거울 화면 0~1)와 한 변(화면 높이 = 1) */
  crop: [number, number, number]
  at: number
}

const wide = (m: Pt[]) => Math.hypot(m[LM.cheekL].x - m[LM.cheekR].x, m[LM.cheekL].y - m[LM.cheekR].y)
export function headOf(m: Pt[]) {
  const a = Math.min(m[LM.cheekR].x, m[LM.cheekL].x), b = Math.max(m[LM.cheekR].x, m[LM.cheekL].x), l = m[33].x < m[263].x ? m[33] : m[263], r = l === m[33] ? m[263] : m[33]
  const roll = Math.atan2(r.y - l.y, r.x - l.x), top = m[10], n = m[LM.noseTip], size = Math.hypot(m[LM.cheekL].x - m[LM.cheekR].x, m[LM.cheekL].y - m[LM.cheekR].y, (m[LM.cheekL].z ?? 0) - (m[LM.cheekR].z ?? 0))
  return { turn: Math.max(-1, Math.min(1, (n.x - (a + b) / 2) / Math.max(1e-6, (b - a) / 2))), nod: ((n.y - top.y) * Math.cos(roll) - (n.x - top.x) * Math.sin(roll)) / Math.max(1e-6, size), roll }
}

/** 표정 값 엔진이 잘 못 읽는 둘 — 노려보기(눈썹 안쪽~눈 안쪽)와 울상(입꼬리)은 점 사이 거리로 잰다 */
function shapeOf(m: Pt[]): Pick<Mood, 'knit' | 'droop'> {
  const d = (a: number, b: number) => Math.hypot(m[a].x - m[b].x, m[a].y - m[b].y), w = wide(m), { roll } = headOf(m), mx = (m[13].x + m[14].x) / 2, my = (m[13].y + m[14].y) / 2
  const low = (i: number) => ((m[i].y - my) * Math.cos(roll) - (m[i].x - mx) * Math.sin(roll)) / w
  return { knit: (0.16 - (d(55, 133) + d(285, 362)) / 2 / w) / 0.06, droop: (low(61) + low(291)) / 2 / 0.06 }
}

const tiny = typeof document === 'undefined' ? null : document.createElement('canvas')
/** 살이 보이는 자리 — 이마 · 볼 · 코 · 턱 */
const BARE = [151, 108, 337, 69, 299, 50, 280, 205, 425, 187, 411, 195, 5, 200]
/** 살색과 얼굴에 이미 떨어진 빛의 기울기(옆 창문 · 모니터). 앞머리 · 안경 반사처럼 혼자 튀는 자리는 빼고 잰다 */
function skinOf(canvas: HTMLCanvasElement, m: Pt[]): Pick<FaceCut, 'skin' | 'lum' | 'light'> {
  const n = BARE.length, g = tiny!.getContext('2d', { willReadFrequently: true })!; if (tiny!.width !== n) { tiny!.width = n; tiny!.height = 1 }
  const w = wide(m), s = w * canvas.width * 0.08, cx = (m[LM.cheekL].x + m[LM.cheekR].x) / 2, cy = (m[10].y + m[LM.chin].y) / 2
  BARE.forEach((i, k) => g.drawImage(canvas, m[i].x * canvas.width - s / 2, m[i].y * canvas.height - s / 2, s, s, k, 0, 1, 1))
  const d = g.getImageData(0, 0, n, 1).data, at = BARE.map((i, k) => ({ x: (m[i].x - cx) / w, y: (m[i].y - cy) / w, c: [d[k * 4] / 255, d[k * 4 + 1] / 255, d[k * 4 + 2] / 255], l: 0, k: 1 }))
  for (const p of at) p.l = Math.log(Math.max(0.03, p.c[0] * 0.3 + p.c[1] * 0.59 + p.c[2] * 0.11))
  const middle = at.map((p) => p.l).sort((a, b) => a - b)[n >> 1]; let a = middle, bx = 0, by = 0
  for (let turn = 0; turn < 5; turn++) {
    for (const p of at) { const r = (p.l - a - bx * p.x - by * p.y) / 0.16; p.k = 1 / (1 + r * r) }
    // 세 값(밝기 · 가로 기울기 · 세로 기울기)을 번갈아 맞춘다. 기울기는 조금 눌러 얼굴 입체까지 지우지 않게
    for (let i = 0; i < 6; i++) { let sk = 0, sa = 0, xx = 0.12, sx = 0, yy = 0.25, sy = 0; for (const p of at) { sk += p.k; sa += p.k * (p.l - bx * p.x - by * p.y) } a = sa / sk; for (const p of at) { const r = p.l - a; xx += p.k * p.x * p.x; sx += p.k * p.x * (r - by * p.y) } bx = sx / xx; for (const p of at) { const r = p.l - a; yy += p.k * p.y * p.y; sy += p.k * p.y * (r - bx * p.x) } by = sy / yy }
  }
  const c = [0, 0, 0]; let sum = 0; for (const p of at) { const even = Math.exp(-bx * p.x - by * p.y); sum += p.k; for (let j = 0; j < 3; j++) c[j] += p.c[j] * even * p.k }
  const skin = c.map((v) => v / sum) as [number, number, number]
  return { skin, lum: Math.max(0.05, skin[0] * 0.3 + skin[1] * 0.59 + skin[2] * 0.11), light: [bx / w, by / w, cx, cy] }
}

/** 살색을 재고, 안경 반사를 걷어 낸다 */
function litOf(canvas: HTMLCanvasElement, m: Pt[]): Pick<FaceCut, 'skin' | 'lum' | 'light' | 'glare'> { const s = skinOf(canvas, m); return { ...s, glare: clearGlare(canvas, m, s) } }

/** 그림 한 장에서 얼굴 하나(첫 화면의 가상 얼굴 · 찍은 사진) */
export async function cutImage(img: CanvasImageSource & { width: number; height: number }, whole = false): Promise<FaceCut | null> {
  const engine = await loadVision('faces'), c = document.createElement('canvas'); c.width = c.height = CROP
  const g = c.getContext('2d', { willReadFrequently: true })!, k = CROP / Math.max(img.width, img.height)
  g.fillStyle = '#888'; g.fillRect(0, 0, CROP, CROP); g.drawImage(img, (CROP - img.width * k) / 2, (CROP - img.height * k) / 2, img.width * k, img.height * k)
  const first = engine.detect(c).faceLandmarks[0]
  if (!first) return null
  // 얼굴이 그림에 알맞게 차도록 한 번 더 자른다
  const s = wide(first) * 1.95, cx = (first[LM.cheekL].x + first[LM.cheekR].x) / 2, cy = (first[10].y + first[LM.chin].y) / 2, out = document.createElement('canvas'); out.width = out.height = CROP
  const og = out.getContext('2d', { willReadFrequently: true })!; og.fillStyle = '#888'; og.fillRect(0, 0, CROP, CROP)
  const px = ((cx - s / 2) * CROP - (CROP - img.width * k) / 2) / k, py = ((cy - s / 2) * CROP - (CROP - img.height * k) / 2) / k; og.drawImage(img, px, py, (s * CROP) / k, (s * CROP) / k, 0, 0, CROP, CROP)
  const marks = engine.detect(out).faceLandmarks[0]
  if (!marks) return null
  const cut: FaceCut = { canvas: out, marks: marks as Pt[], ...litOf(out, marks as Pt[]) }; if (!whole) return cut
  const u = (s * CROP) / k / img.height, x0 = px / img.height, y0 = py / img.height, mx = (marks[LM.cheekL].x + marks[LM.cheekR].x) / 2, my = (marks[10].y + marks[LM.chin].y) / 2
  cut.body = (await bodyOf(img, img.width, img.height, false, { x: x0 + mx * u, y: y0 + my * u, w: wide(marks as Pt[]) * u }, null, null, document.createElement('canvas'))) ?? undefined
  return cut
}

/** 지금 이 순간을 떼어 둔다 */
export function keepCut(f: FaceCut): FaceCut {
  const c = document.createElement('canvas'); c.width = f.canvas.width; c.height = f.canvas.height; c.getContext('2d', { willReadFrequently: true })!.drawImage(f.canvas, 0, 0)
  return { canvas: c, marks: f.marks.map((p) => ({ ...p })), skin: f.skin, lum: f.lum, light: f.light, glare: f.glare, body: f.body && keepBody(f.body) }
}

export class FaceWatch {
  faces: Seen[] = []
  onSeen: ((faces: Seen[]) => void) | null = null
  /** 초당 재는 횟수 */
  rate = 0
  private alive = false
  private timer = 0
  private turnNo = 0
  private wideCanvas = document.createElement('canvas')
  private pads = [0, 1].map(() => [0, 1].map(() => { const c = document.createElement('canvas'); c.width = c.height = CROP; return c }))
  private flip = [0, 0]
  private miss = [0, 0]
  private seenAt = 0
  /** 몸까지 오린 그림 두 장을 번갈아 쓴다 */
  private plates = typeof document === 'undefined' ? [] : [0, 1].map(() => document.createElement('canvas'))
  private plateNo = 0
  constructor(private video: () => HTMLVideoElement | null, public max: 1 | 2, /** 머리 · 어깨까지 오린다 */ private whole = false, /** 얼굴 폭의 몇 배를 잘라 내나 */ private span = 2) {}
  start() { if (this.alive) return; this.alive = true; void this.tick() }
  stop() { this.alive = false; window.clearTimeout(this.timer); this.faces = [] }

  /** 거울 좌표(폭 · 높이 0~1)의 네모 둘레를 크게 잘라 다시 잰다 */
  private look(video: HTMLVideoElement, slot: number, cx: number, cy: number, side: number, find: Awaited<ReturnType<typeof loadVision>> & { detect: (c: HTMLCanvasElement) => import('@mediapipe/tasks-vision').FaceLandmarkerResult }): Seen | null {
    const vw = video.videoWidth, vh = video.videoHeight, s = side * vh, pad = this.pads[slot][(this.flip[slot] ^= 1)], g = pad.getContext('2d', { willReadFrequently: true })!
    g.fillStyle = '#777'; g.fillRect(0, 0, CROP, CROP); g.save(); g.translate(CROP, 0); g.scale(-1, 1); g.drawImage(video, (1 - cx) * vw - s / 2, cy * vh - s / 2, s, s, 0, 0, CROP, CROP); g.restore()
    const r = find.detect(pad)
    if (!r.faceLandmarks.length) return null
    const off = (f: { x: number; y: number }[]) => Math.hypot(f[LM.noseTip].x - 0.5, f[LM.noseTip].y - 0.5), i = r.faceLandmarks.reduce((a, f, k) => (off(f) < off(r.faceLandmarks[a]) ? k : a), 0), marks = r.faceLandmarks[i] as Pt[]
    const mx = (marks[LM.cheekL].x + marks[LM.cheekR].x) / 2, my = (marks[10].y + marks[LM.chin].y) / 2
    return { slot, canvas: pad, marks, mood: { ...moodOf(r.faceBlendshapes?.[i]?.categories ?? []), ...shapeOf(marks) }, ...headOf(marks), x: cx + ((mx - 0.5) * s) / vw, y: cy + (my - 0.5) * side, w: wide(marks) * side, crop: [cx, cy, side], at: performance.now(), ...litOf(pad, marks) }
  }

  private async tick() {
    const began = performance.now()
    try {
      const v = this.video()
      if (v?.videoWidth && v.currentTime !== this.seenAt) {
        const engine = (await loadVision('faces')) as never as Parameters<FaceWatch['look']>[5]
        if (!this.alive) return
        this.seenAt = v.currentTime
        const was = this.faces, next: Seen[] = []
        for (const f of was) { const n = this.look(v, f.slot, f.x, f.y, Math.min(1.6, f.w * this.span), engine); if (n) { this.miss[f.slot] = 0; next.push(n) } else if (++this.miss[f.slot] < 4) next.push(f) }
        // 둘이 한 얼굴을 보고 있으면 하나를 버린다
        if (next.length === 2 && Math.abs(next[0].x - next[1].x) * v.videoWidth / v.videoHeight < Math.min(next[0].w, next[1].w) * 0.5) next.pop()
        if (next.length < this.max && (next.length === 0 || this.turnNo++ % 6 === 0)) {
          const c = this.wideCanvas, h = 480, w = Math.round((h * v.videoWidth) / v.videoHeight); if (c.width !== w) { c.width = w; c.height = h }
          const g = c.getContext('2d', { willReadFrequently: true })!; g.save(); g.translate(w, 0); g.scale(-1, 1); g.drawImage(v, 0, 0, w, h); g.restore()
          const all = (engine.detect(c).faceLandmarks as Pt[][]).map((m) => ({ x: (m[LM.cheekL].x + m[LM.cheekR].x) / 2, y: (m[10].y + m[LM.chin].y) / 2, w: Math.hypot((m[LM.cheekL].x - m[LM.cheekR].x) * (w / h), m[LM.cheekL].y - m[LM.cheekR].y) }))
            .filter((m) => m.w > 0.07 && !next.some((n) => Math.abs(n.x - m.x) * (w / h) < n.w * 0.7)).sort((a, b) => b.w - a.w)
          for (const m of all) {
            if (next.length >= this.max) break
            // 둘이면 왼쪽이 0, 오른쪽이 1
            const slot = this.max === 1 ? 0 : next.length ? 1 - next[0].slot : all.length > 1 ? (m.x <= all.find((o) => o !== m)!.x ? 0 : 1) : m.x < 0.5 ? 0 : 1
            const n = this.look(v, slot, m.x, m.y, Math.min(1.6, m.w * this.span), engine); if (n) { this.miss[slot] = 0; next.push(n) }
          }
          if (next.length === 2) { const [l, r] = [...next].sort((a, b) => a.x - b.x); if (l.slot !== 0) { l.slot = 0; r.slot = 1 } }
        }
        if (this.whole) {
          const f = next[0], h = v.videoHeight
          // 얼굴을 잰 바로 그 장이라야 안경 그림과 맞붙는다 — 영상은 이 사이 바뀌지 않는다(같은 차례 안)
          if (f && !was.includes(f)) { await loadCutter(); if (!this.alive) return; const wide = v.videoWidth / h; f.body = (await bodyOf(v, v.videoWidth, h, true, { x: f.x * wide, y: f.y, w: f.w }, { canvas: f.canvas, x: f.crop[0] * wide, y: f.crop[1], side: f.crop[2] }, was[0]?.body ?? null, this.plates[(this.plateNo ^= 1)])) ?? was[0]?.body }
          else if (!f) await loadCutter()
          if (!this.alive) return
        }
        this.faces = next; this.onSeen?.(next)
        this.rate += (1000 / Math.max(1, performance.now() - this.last) - this.rate) * 0.1; this.last = performance.now()
      }
    } catch (error) { console.warn('[face-play] 얼굴 찾기', error instanceof Error ? error.message : error) }
    finally { if (this.alive) this.timer = window.setTimeout(() => void this.tick(), Math.max(6, 33 - (performance.now() - began))) }
  }
  private last = 0
}
export const calmMood = (): Mood => ({ ...CALM })
