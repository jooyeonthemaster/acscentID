// 안경 반사 걷어 내기 — 반사는 눈 위에 고르게 얹힌 밝고 색이 옅은 빛이다. 그 자리에서 가장 어두운 값(얹힌 빛)을 빼고 남은 눈의 명암을 살색 폭으로 되살린다.
// 눈 둘레만 작게 본다. 눈 흰자 · 번들거림처럼 좁은 곳은 반사로 치지 않는다.
import type { Pt } from '@/lib/booth/programs/face-measure'

const EYES = [[33, 133, 159, 145], [263, 362, 386, 374]] as const
const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t) }
/** 네모 흐리기(가로 · 세로) — 마스크용 */
function blur(src: Float32Array, w: number, h: number, r: number) {
  const mid = new Float32Array(src.length), out = new Float32Array(src.length)
  for (let y = 0; y < h; y++) { let s = 0, n = 0; for (let x = -r; x < w; x++) { if (x + r < w) { s += src[y * w + x + r]; n++ } if (x - r - 1 >= 0) { s -= src[y * w + x - r - 1]; n-- } if (x >= 0) mid[y * w + x] = s / n } }
  for (let x = 0; x < w; x++) { let s = 0, n = 0; for (let y = -r; y < h; y++) { if (y + r < h) { s += mid[(y + r) * w + x]; n++ } if (y - r - 1 >= 0) { s -= mid[(y - r - 1) * w + x]; n-- } if (y >= 0) out[y * w + x] = s / n } }
  return out
}

/** canvas 를 그 자리에서 고친다. 돌려주는 값은 반사가 눈을 다 덮어 되살리지 못한 정도(0~1) */
export function clearGlare(canvas: HTMLCanvasElement, m: Pt[], { skin, lum, light }: { skin: [number, number, number]; lum: number; light: [number, number, number, number] }): number {
  const g = canvas.getContext('2d', { willReadFrequently: true })!, S = canvas.width; let lost = 0
  for (const [a, b] of EYES) {
    const ew = Math.hypot(m[a].x - m[b].x, m[a].y - m[b].y) * S; if (ew < 14) continue
    const cx = ((m[a].x + m[b].x) / 2) * S, cy = ((m[a].y + m[b].y) / 2) * S, x0 = Math.max(0, Math.round(cx - ew * 1.05)), y0 = Math.max(0, Math.round(cy - ew * 0.75)), w = Math.min(S - x0, Math.round(ew * 2.1)), h = Math.min(S - y0, Math.round(ew * 1.5)); if (w < 8 || h < 8) continue
    const im = g.getImageData(x0, y0, w, h), d = im.data, n = w * h, hot = new Float32Array(n), skinTint = skin[2] / Math.max(0.05, skin[0])
    // 살색보다 밝은데 색이 옅은(푸른 쪽인) 곳
    for (let i = 0; i < n; i++) { const r = d[i * 4] / 255, gg = d[i * 4 + 1] / 255, bb = d[i * 4 + 2] / 255, l = (r * 0.3 + gg * 0.59 + bb * 0.11) / lum, tint = bb / Math.max(0.05, r); hot[i] = smooth(0.98, 1.14, l) * smooth(skinTint * 1.14, skinTint * 1.45, tint) }
    // 좁은 것(눈 흰자 · 번들거림)은 깎았다 넓히면 사라지고, 반사 안의 눈동자는 넓혔다 깎으면 메워진다
    const grow = (v: Float32Array, r: number) => blur(v, w, h, r).map((x) => (x > 1e-4 ? 1 : 0)), trim = (v: Float32Array, r: number) => blur(v, w, h, r).map((x) => (x > 1 - 1e-4 ? 1 : 0))
    const thin = Math.max(2, Math.round(ew * 0.08)), iris = Math.max(3, Math.round(ew * 0.2)), base = blur(hot, w, h, 1).map((x) => (x > 0.5 ? 1 : 0)), big = grow(trim(base, thin), thin); let sum = 0; for (let i = 0; i < n; i++) sum += big[i]
    if (sum < ew * ew * 0.08) continue
    const full = grow(big, iris); for (let i = 0; i < n; i++) { const x = i % w; if (x === 0 || x === w - 1 || i < w || i >= n - w) full[i] = 0 /* 잘라 낸 네모의 끝에서 번지지 않게 */ }
    const shut = trim(full, iris); let open = 0, over = 0
    for (let i = 0; i < n; i++) { const dx = (i % w) + x0 - cx, dy = Math.floor(i / w) + y0 - cy; if (Math.abs(dx) < ew * 0.45 && Math.abs(dy) < ew * 0.2) { open++; over += shut[i] } }
    // 눈을 안 덮은 밝은 곳(콧등 · 볼에 떨어진 창빛)은 건드리지 않는다
    if (over < open * 0.3) continue
    // 밝기의 바닥은 안쪽에서만 잰다 — 둘레에 낀 어두운 살이 바닥을 끌어내리지 않게
    const deep = trim(shut, thin), mask = blur(grow(shut, 2), w, h, 2), rim = Math.max(2, Math.round(ew * 0.045)), core = blur(trim(shut, rim), w, h, rim)
    // 얹힌 빛 = 그 자리의 가장 어두운 쪽, 살 = 가운데 값
    const cols = [0, 1, 2].map((c) => { const v: number[] = []; for (let i = 0; i < n; i += 2) if (deep[i]) v.push(d[i * 4 + c]); v.sort((p, q) => p - q); return v }); if (cols[0].length < 20) continue
    const at = (c: number, q: number) => cols[c][Math.min(cols[c].length - 1, Math.floor(q * cols[c].length))] / 255, low = [0, 1, 2].map((c) => at(c, 0.05)), mid = [0, 1, 2].map((c) => at(c, 0.6)), span = (mid[0] - low[0]) * 0.3 + (mid[1] - low[1]) * 0.59 + (mid[2] - low[2]) * 0.11
    // 얹힌 빛이 있으면 가장 어두운 곳(눈동자 · 속눈썹)까지 밝다. 어두운 곳이 그대로 있으면 반사가 아니라 옆빛 · 푸른 조명이다
    const veil = smooth(0.4, 0.58, (low[0] * 0.3 + low[1] * 0.59 + low[2] * 0.11) / lum); if (veil <= 0.01) continue
    // 명암이 거의 없으면 눈이 안 비친다 — 억지로 키우지 않고 살색으로 눌러 둔다
    const alive = smooth(0.03, 0.09, span), even = Math.exp(light[0] * (cx / S - light[2]) * 0.85 + light[1] * (cy / S - light[3]) * 0.85); let cover = 0
    const keep = new Float32Array(n), floor = low[0] * 0.3 + low[1] * 0.59 + low[2] * 0.11
    // 바닥보다 훨씬 어두운 곳은 빛이 얹히지 않은 맨살 · 안경테다 — 안쪽이면 그대로 둔다
    for (let i = 0; i < n; i++) keep[i] = 1 - (1 - smooth(floor - 0.09, floor - 0.04, (d[i * 4] * 0.3 + d[i * 4 + 1] * 0.59 + d[i * 4 + 2] * 0.11) / 255)) * (shut[i] && core[i] > 0.5 ? 1 : 0)
    const kept = blur(keep, w, h, 1)
    for (let i = 0; i < n; i++) {
      const k = mask[i] * veil * kept[i]; if (k <= 0.003) continue; cover += k
      const t = (d[i * 4] / 255 - low[0]) * 0.3 + (d[i * 4 + 1] / 255 - low[1]) * 0.59 + (d[i * 4 + 2] / 255 - low[2]) * 0.11, raw = Math.max(0, Math.min(1.25, t / Math.max(0.035, span))) ** 1.35, v = raw + Math.max(0, 0.96 - raw) * (1 - core[i]) /* 반사의 끝자락은 빛이 옅어져 셈이 안 맞는다 — 살로 잇는다 */
      for (let c = 0; c < 3; c++) { const to = skin[c] * even * (0.94 * (1 - alive) + alive * (0.14 + 0.82 * v)); d[i * 4 + c] += (to * 255 - d[i * 4 + c]) * k }
    }
    g.putImageData(im, x0, y0); lost = Math.max(lost, (1 - alive) * Math.min(1, cover / (ew * ew * 0.35)))
  }
  return lost
}
