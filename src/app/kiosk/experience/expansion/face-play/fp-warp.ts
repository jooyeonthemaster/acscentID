// 얼굴 바꾸기 — 「웃으면 짐」의 기술. 478점을 얼굴 폭 = 1 좌표(가운데 0, 위가 +)에서 밀고 당긴다. 세기 0~1.
import type { SmileMove } from '@/lib/kiosk/expansion/face-play/smile'

export type Warp = Partial<Record<SmileMove, number>>
/** 얼굴 점에서 읽은 부위 자리 */
export interface Spots { eyeL: [number, number]; eyeR: [number, number]; nose: [number, number]; mouth: [number, number] }

export function warp(p: Float32Array, n: number, w: Warp, s: Spots, t: number) {
  const bulge = (c: [number, number], r: number, k: number, ky = k) => {
    for (let i = 0; i < n; i++) {
      const dx = p[i * 3] - c[0], dy = p[i * 3 + 1] - c[1], d = (dx * dx + dy * dy) / (r * r)
      if (d >= 1) continue
      const f = (1 - d) ** 2; p[i * 3] = c[0] + dx * (1 + k * f); p[i * 3 + 1] = c[1] + dy * (1 + ky * f)
    }
  }
  const all = w.all ?? 0, beat = 0.85 + 0.15 * Math.sin(t * 7)
  const eyes = Math.max(w.eyes ?? 0, all * 0.9), nose = Math.max(w.nose ?? 0, all * 0.8), lips = Math.max(w.lips ?? 0, all * 0.9), wave = Math.max(w.wave ?? 0, all * 0.5), long = w.long ?? 0, tiny = w.tiny ?? 0, flip = w.flip ?? 0
  if (eyes) { const k = eyes * 1.1 * beat; bulge(s.eyeL, 0.3, k); bulge(s.eyeR, 0.3, k * (1 - 0.35 * Math.sin(t * 3))) }
  if (nose) bulge(s.nose, 0.36, nose * 1.7 * beat)
  if (lips) bulge(s.mouth, 0.42, lips * 1.0 * beat, lips * 2.0 * beat)
  if (long) { const k = long * (0.75 + 0.2 * Math.sin(t * 4)); for (let i = 0; i < n; i++) { const y = p[i * 3 + 1]; p[i * 3] *= 1 - 0.34 * k * (1 - Math.min(1, Math.abs(y) * 0.4)); p[i * 3 + 1] = y * (1 + 0.62 * k) - 0.02 } }
  if (wave) for (let i = 0; i < n; i++) { const y = p[i * 3 + 1]; p[i * 3] += wave * 0.13 * Math.sin(y * 9 + t * 6); p[i * 3 + 1] += wave * 0.05 * Math.sin(p[i * 3] * 11 + t * 5) }
  if (tiny) { const k = 1 - tiny * (0.62 + 0.06 * Math.sin(t * 8)), a = tiny * 0.25 * Math.sin(t * 3.2), c = Math.cos(a) * k, d = Math.sin(a) * k; for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1]; p[i * 3] = x * c - y * d; p[i * 3 + 1] = x * d + y * c } }
  if (flip) { const a = Math.PI * flip, c = Math.cos(a), d = Math.sin(a); for (let i = 0; i < n; i++) { const x = p[i * 3], y = p[i * 3 + 1]; p[i * 3] = x * c - y * d; p[i * 3 + 1] = x * d + y * c } }
}
