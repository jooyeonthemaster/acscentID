// 얼굴 놀이 — 카메라에서 한 사람 또는 두 사람의 얼굴을 따라간다. 얼굴마다 잘라 낸 그림과 그 그림에서 잰 478점을 같이 내놓아, 그림에 끼운 얼굴이 늘 제자리에 붙는다.
// 사진과 얼굴 점은 기기 안에서만 본다.

import { LM, type Pt } from '@/lib/booth/programs/face-measure'
import { moodOf, CALM, type Mood } from '@/lib/kiosk/expansion/face-play/common'
import { loadVision } from '../../kx-vision'

/** 잘라 낸 얼굴 그림의 한 변 — 거울처럼 뒤집혀 있다 */
export const CROP = 640
export interface FaceCut { canvas: HTMLCanvasElement; /** 잘라 낸 그림 안의 자리 0~1 */ marks: Pt[]; /** 볼 · 이마에서 뽑은 살색 0~1 과 밝기 */ skin: [number, number, number]; lum: number }
export interface Seen extends FaceCut {
  /** 왼쪽 사람 0 · 오른쪽 사람 1 (한 사람이면 0) */
  slot: number
  mood: Mood
  /** 고개 — 화면 오른쪽이 +, 정면 0 */
  turn: number
  /** 끄덕임 — 코끝이 눈과 턱 사이 어디에 있나(숙이면 커진다) */
  nod: number
  roll: number
  /** 거울 화면에서의 가운데(0~1)와 얼굴 폭(화면 높이 = 1) */
  x: number; y: number; w: number
  at: number
}

const wide = (m: Pt[]) => Math.hypot(m[LM.cheekL].x - m[LM.cheekR].x, m[LM.cheekL].y - m[LM.cheekR].y)
export function headOf(m: Pt[]) {
  const a = Math.min(m[LM.cheekR].x, m[LM.cheekL].x), b = Math.max(m[LM.cheekR].x, m[LM.cheekL].x), eyeY = (m[33].y + m[263].y) / 2, l = m[33].x < m[263].x ? m[33] : m[263], r = l === m[33] ? m[263] : m[33]
  return { turn: Math.max(-1, Math.min(1, (m[LM.noseTip].x - (a + b) / 2) / Math.max(1e-6, (b - a) / 2))), nod: (m[LM.noseTip].y - eyeY) / Math.max(1e-6, m[LM.chin].y - eyeY), roll: Math.atan2(r.y - l.y, r.x - l.x) }
}

const tiny = typeof document === 'undefined' ? null : document.createElement('canvas')
/** 볼 둘 · 이마의 색 */
function skinOf(canvas: HTMLCanvasElement, m: Pt[]): { skin: [number, number, number]; lum: number } {
  const g = tiny!.getContext('2d', { willReadFrequently: true })!; tiny!.width = 3; tiny!.height = 1
  const s = wide(m) * canvas.width * 0.12;
  [50, 280, 151].forEach((i, k) => g.drawImage(canvas, m[i].x * canvas.width - s / 2, m[i].y * canvas.height - s / 2, s, s, k, 0, 1, 1))
  const d = g.getImageData(0, 0, 3, 1).data, c = [0, 1, 2].map((j) => (d[j] + d[4 + j] + d[8 + j]) / 765) as [number, number, number]
  return { skin: c, lum: Math.max(0.05, c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11) }
}

/** 그림 한 장에서 얼굴 하나(첫 화면의 가상 얼굴 · 찍은 사진) */
export async function cutImage(img: CanvasImageSource & { width: number; height: number }): Promise<FaceCut | null> {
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
  return marks ? { canvas: out, marks: marks as Pt[], ...skinOf(out, marks as Pt[]) } : null
}

/** 지금 이 순간을 떼어 둔다 */
export function keepCut(f: FaceCut): FaceCut {
  const c = document.createElement('canvas'); c.width = f.canvas.width; c.height = f.canvas.height; c.getContext('2d', { willReadFrequently: true })!.drawImage(f.canvas, 0, 0)
  return { canvas: c, marks: f.marks.map((p) => ({ ...p })), skin: f.skin, lum: f.lum }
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
  constructor(private video: () => HTMLVideoElement | null, public max: 1 | 2) {}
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
    return { slot, canvas: pad, marks, mood: moodOf(r.faceBlendshapes?.[i]?.categories ?? []), ...headOf(marks), x: cx + ((mx - 0.5) * s) / vw, y: cy + (my - 0.5) * side, w: wide(marks) * side, at: performance.now(), ...skinOf(pad, marks) }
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
        for (const f of was) { const n = this.look(v, f.slot, f.x, f.y, Math.min(1.4, f.w * 2), engine); if (n) { this.miss[f.slot] = 0; next.push(n) } else if (++this.miss[f.slot] < 4) next.push(f) }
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
            const n = this.look(v, slot, m.x, m.y, Math.min(1.4, m.w * 2), engine); if (n) { this.miss[slot] = 0; next.push(n) }
          }
          if (next.length === 2) { const [l, r] = [...next].sort((a, b) => a.x - b.x); if (l.slot !== 0) { l.slot = 0; r.slot = 1 } }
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
