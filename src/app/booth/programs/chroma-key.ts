// TONE! 스튜디오 사진(2026-12-24 사용자 「AI 합성을 배경 없이 하고 그다음에 배경을 입히자」) — 단색 벽 앞 사진 → 사람만 → 손님 색 종이 위의 사람. 모두 기기 안, 색 계산만.
//   얼굴 · 머리 · 옷은 초록이 빨강 · 파랑보다 센 일이 없다 — 「이 점이 얼마나 초록인가」가 곧 「벽이 얼마나 섞였나」다. 그래서 머리카락 한 올 ·
//   손가락 사이 · 옷 가장자리가 윤곽선 없이 나온다. 옷 · 모자에 초록이 있는 손님만 파란 벽(같은 계산에서 초록과 파랑을 맞바꾼다).
//   시험(2026-12-24, 가상 인물 — 긴 머리 · 금발 · 백발 · 비니 · 패딩 · 안경 · 둘이 · 손 포즈): design-review/tone-print-1224
type F = Float32Array
const clamp = (v: number, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v)
const ramp = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t) }
function box(src: F, w: number, h: number, r: number): F {
  const t = new Float32Array(w * h), o = new Float32Array(w * h), k = 1 / (2 * r + 1)
  for (let y = 0; y < h; y++) { const q = y * w; let s = 0; for (let x = -r; x <= r; x++) s += src[q + clamp(x, 0, w - 1)]; for (let x = 0; x < w; x++) { t[q + x] = s * k; s += src[q + Math.min(w - 1, x + r + 1)] - src[q + Math.max(0, x - r)] } }
  const s = new Float32Array(w)
  for (let y = -r; y <= r; y++) { const q = clamp(y, 0, h - 1) * w; for (let x = 0; x < w; x++) s[x] += t[q + x] }
  for (let y = 0; y < h; y++) { const q = y * w, a = Math.min(h - 1, y + r + 1) * w, b = Math.max(0, y - r) * w; for (let x = 0; x < w; x++) { o[q + x] = s[x] * k; s[x] += t[a + x] - t[b + x] } }
  return o
}
const blur = (s: F, w: number, h: number, r: number) => { const k = Math.max(1, Math.round(r)); return box(box(s, w, h, k), w, h, k) }
/** 그림 전체를 덮는 작은 지도에서 (u, v) 자리의 값 */
function at(map: F, mw: number, mh: number, u: number, v: number) {
  const x = clamp(u * mw - 0.5, 0, mw - 1.001), y = clamp(v * mh - 0.5, 0, mh - 1.001), x0 = x | 0, y0 = y | 0, fx = x - x0, fy = y - y0, i = y0 * mw + x0
  return (map[i] * (1 - fx) + map[i + 1] * fx) * (1 - fy) + (map[i + mw] * (1 - fx) + map[i + mw + 1] * fx) * fy
}

export interface Keyed {
  /** 투명 배경의 사람 */
  person: HTMLCanvasElement
  /** 깨끗한 벽이 차지한 비율 */
  wall: number
  /** 가장자리가 아닌데도 반쯤 벽 색인 비율 — HALF_MAX 를 넘으면 벽 색 옷(사람 자리 mask 를 주고 다시) */
  half: number
  /** false: 단색 벽 앞의 사람이 아니다 — 다른 방법으로 */
  ok: boolean
}

export const HALF_MAX = 0.035
export type Wall = 'green' | 'blue'
/** 찍은 사진에서 사람이 어디 있나 — back: 점마다 배경일 확률(0~1), 크기는 w × h */
export interface Body { back: F; w: number; h: number }

/**
 * 어느 색 벽 앞에 세울까 — 벽 색이 손님에게 없어야 깨끗이 지워진다. 보통은 초록, 초록 옷 · 모자 · 리본 · 손톱이 있으면 파랑.
 * 초록과 새파랑을 같이 입었으면 파랑이고 mixed — 벽을 지울 때 사람 자리를 알려 줘야 옷이 벽과 같이 지워지지 않는다.
 * 카키 · 노랑 · 금발은 초록 벽이 더 깨끗했다(2026-12-24 비교). 분명히 사람인 점만 센다(뒤의 트리 · 화분은 빼고). 사람 자리를 모르면(body 없음) 아래쪽 가운데 옷만 본다
 */
export function wallFor(shot: HTMLCanvasElement, body?: Body | null): { wall: Wall; mixed: boolean } {
  if (body) {
    const c = document.createElement('canvas'); c.width = body.w; c.height = body.h
    const g = c.getContext('2d', { willReadFrequently: true })!; g.imageSmoothingQuality = 'high'; g.drawImage(shot, 0, 0, c.width, c.height)
    const d = g.getImageData(0, 0, c.width, c.height).data; let all = 0, green = 0, blue = 0
    for (let i = 0; i < body.back.length; i++) if (body.back[i] < 0.2) {
      const r = d[i * 4], v = d[i * 4 + 1], b = d[i * 4 + 2]; all++
      if (v - Math.max(r, b) > 14) green++
      if (b - Math.max(r, v) > 25) blue++
    }
    if (all > body.back.length * 0.05) {
      green /= all; blue /= all
      const wall = green > 0.02 || (green > 0.001 && green > blue) ? 'blue' : 'green'
      return { wall, mixed: wall === 'blue' ? blue > 0.004 : green > 0.001 }
    }
  }
  const c = document.createElement('canvas'); c.width = 48; c.height = 24
  const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(shot, shot.width * 0.14, shot.height * 0.7, shot.width * 0.72, shot.height * 0.3, 0, 0, 48, 24)
  const d = g.getImageData(0, 0, 48, 24).data; let n = 0
  for (let i = 0; i < d.length; i += 4) if (d[i + 1] - Math.max(d[i], d[i + 2]) > 9) n++
  return { wall: n / (48 * 24) > 0.06 ? 'blue' : 'green', mixed: false }
}

/** photo: 단색 벽 앞 사진 · mask: 같은 크기의 사람 자리(알파) — 옷이 벽 색일 때만(half 가 크다) */
export function keyWall(photo: HTMLCanvasElement, wallColor: Wall = 'green', mask?: HTMLCanvasElement | null): Keyed {
  const w = photo.width, h = photo.height, n = w * h, S = Math.min(w, h)
  const img = photo.getContext('2d', { willReadFrequently: true })!.getImageData(0, 0, w, h), px = img.data
  const swap = () => { if (wallColor === 'blue') for (let i = 1; i < px.length; i += 4) { const g = px[i]; px[i] = px[i + 1]; px[i + 1] = g } }
  swap()
  // 벽 — 구석마다 색이 조금씩 달라 작은 지도로 갖고 있는다
  const MW = 27, MH = Math.round(MW * h / w), sum = [new Float32Array(MW * MH), new Float32Array(MW * MH), new Float32Array(MW * MH)], cnt = new Float32Array(MW * MH)
  let wall = 0, seen = 0
  for (let y = 0; y < h; y += 3) for (let x = 0; x < w; x += 3) {
    const i = (y * w + x) * 4, r = px[i], g = px[i + 1], b = px[i + 2]; seen++
    if (g > 110 && g - Math.max(r, b) > 70) { const c = Math.min(MH - 1, (y / h * MH) | 0) * MW + Math.min(MW - 1, (x / w * MW) | 0); sum[0][c] += r; sum[1][c] += g; sum[2][c] += b; cnt[c]++; wall++ }
  }
  wall /= seen
  const full = (n / MW / MH) / 9, sure = new Float32Array(MW * MH), W: F[] = []
  for (let c = 0; c < MW * MH; c++) sure[c] = cnt[c] > full * 0.6 ? 1 : 0
  const k1 = blur(sure, MW, MH, 2), k2 = blur(sure, MW, MH, 8), k3 = blur(sure, MW, MH, 26)
  for (let q = 0; q < 3; q++) {
    const v = new Float32Array(MW * MH); for (let c = 0; c < MW * MH; c++) v[c] = sure[c] ? sum[q][c] / cnt[c] : 0
    const v1 = blur(v, MW, MH, 2), v2 = blur(v, MW, MH, 8), v3 = blur(v, MW, MH, 26), o = new Float32Array(MW * MH)
    for (let c = 0; c < MW * MH; c++) o[c] = k1[c] > 0.08 ? v1[c] / k1[c] : k2[c] > 0.03 ? v2[c] / k2[c] : k3[c] > 1e-4 ? v3[c] / k3[c] : [10, 176, 64][q]
    W.push(o)
  }
  const keep = new Float32Array(n)
  if (mask) {
    const c = document.createElement('canvas'); c.width = w; c.height = h
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(mask, 0, 0, w, h)
    const md = g.getImageData(0, 0, w, h).data; for (let i = 0; i < n; i++) keep[i] = md[i * 4 + 3] / 255
    const s = blur(keep, w, h, S / 270); for (let i = 0; i < n; i++) keep[i] = ramp(0.9, 0.995, s[i])
  }
  // 벽과 얼마나 가까운가(1/4 크기) — 먼 곳은 건드리지 않는다
  const Q = 4, qw = Math.ceil(w / Q), qh = Math.ceil(h / Q), open = new Float32Array(qw * qh)
  for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) { const i = (Math.min(h - 1, y * Q + 1) * w + Math.min(w - 1, x * Q + 1)) * 4; open[y * qw + x] = px[i + 1] - Math.max(px[i], px[i + 2]) > 60 ? 1 : 0 }
  const near = blur(open, qw, qh, S / Q / 26)
  // 그 사람 본래 색 — 벽에서 몇 점 떨어진 자리의 색을 가장자리까지 번지게 한다(반씩 줄여 가며, 모르는 자리는 더 성긴 단계로 채운다).
  // 금발 한 올은 금발을, 소매 끝은 그 옷감 색을 찾는다
  const tight = blur(open, qw, qh, S / Q / 130)
  type Level = { w: number; h: number; k: F; c: F[] }
  const first: Level = { w: qw, h: qh, k: new Float32Array(qw * qh), c: [0, 1, 2].map(() => new Float32Array(qw * qh)) }
  for (let y = 0; y < qh; y++) for (let x = 0; x < qw; x++) {
    const c = y * qw + x, i = (Math.min(h - 1, y * Q + 1) * w + Math.min(w - 1, x * Q + 1)) * 4
    // 벽 색에서 멀수록 무겁게 — 벽 빛이 이미 묻은 자리는 본래 색을 덜 말해 준다
    const top = Math.max(px[i], px[i + 2]), own = (top * 0.985 - 1 - px[i + 1]) / (top * 0.13 + 2)
    // 올리브 · 카키 · 청록 옷은 초록이 빨강 · 파랑과 비슷하다 — 조금만 믿는다(그 옷감 색을 못 찾아 어깨에 살색 띠가 생기던 것)
    const sureness = tight[c] < 0.01 ? Math.max(clamp(own), 0.15 * clamp(1 - (px[i + 1] - top) / 24)) : 0
    if (sureness > 0) { first.k[c] = sureness; for (let q = 0; q < 3; q++) first.c[q][c] = px[i + q] }
  }
  const pyramid = [first]
  while (pyramid[pyramid.length - 1].w > 3) {
    const f = pyramid[pyramid.length - 1], pw = Math.ceil(f.w / 2), ph = Math.ceil(f.h / 2), o: Level = { w: pw, h: ph, k: new Float32Array(pw * ph), c: [0, 1, 2].map(() => new Float32Array(pw * ph)) }
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const c = y * f.w + x, d = (y >> 1) * pw + (x >> 1), k = f.k[c]; if (k > 0) { o.k[d] += k; for (let q = 0; q < 3; q++) o.c[q][d] += f.c[q][c] * k } }
    for (let d = 0; d < pw * ph; d++) if (o.k[d] > 0) { for (let q = 0; q < 3; q++) o.c[q][d] /= o.k[d]; o.k[d] = Math.min(1, o.k[d]) }
    pyramid.push(o)
  }
  for (let l = pyramid.length - 2; l >= 0; l--) {
    const f = pyramid[l], o = pyramid[l + 1]
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) { const c = y * f.w + x; if (f.k[c] < 1) { const u = (x + 0.5) / f.w, v = (y + 0.5) / f.h; for (let q = 0; q < 3; q++) f.c[q][c] = f.c[q][c] * f.k[c] + at(o.c[q], o.w, o.h, u, v) * (1 - f.k[c]); f.k[c] = 1 } }
  }
  const mine = first.c.map((c) => blur(c, qw, qh, 2))
  let half = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x, p = i * 4, r = px[p], g = px[p + 1], b = px[p + 2], u = (x + 0.5) / w, v = (y + 0.5) / h
    const wr = at(W[0], MW, MH, u, v), wg = at(W[1], MW, MH, u, v), wb = at(W[2], MW, MH, u, v)
    const plain = (g - Math.max(r, b)) / (wg - Math.max(wr, wb))
    if (plain > 0.24 && plain < 0.78) half++
    const by = ramp(0.004, 0.1, at(near, qw, qh, u, v))
    if (by <= 0 || keep[i] >= 1) { px[p + 3] = 255; if (keep[i] < 0.5 && g > Math.max(r, b)) px[p + 1] = Math.max(r, b); continue }
    // 가장자리의 색 = 회색 조금 + 본래 색 조금 + 벽 조금. 숫자 셋 · 식 셋이라 벽의 몫이 바로 나온다
    const or = at(mine[0], qw, qh, u, v), og = at(mine[1], qw, qh, u, v), ob = at(mine[2], qw, qh, u, v)
    let lr = ob - og, lg = or - ob, lb = og - or
    if (lr * wr + lg * wg + lb * wb < 0) { lr = -lr; lg = -lg; lb = -lb }
    lr -= 7; lg += 14; lb -= 7
    let q = (lr * r + lg * g + lb * b) / (lr * wr + lg * wg + lb * wb)
    // 벽을 뺀 나머지가 사람 색으로 말이 되는 만큼만(어두운 머리 옆의 흰 셔츠는 비친 머리카락이 아니다). 회색보다 뚜렷이 초록이면 밝아도 벽 앞의 머리카락
    const over = (2 * g - r - b) / (2 * wg - wr - wb), room = Math.max(1 - r / Math.max(r, or * 1.25 + 24), (over + 0.3) * ramp(0.02, 0.1, over))
    if (q > room) q = room
    q *= by
    const a = Math.max(clamp((1 - q - 0.055) / 0.92), keep[i])
    if (a <= 0) { px[p + 3] = 0; continue }
    // 색에서 벽을 뺀다. 그래도 남은 초록은 벽이 비친 빛 — 어두운 것일수록 엄하게
    const e = Math.min(1 - a, 0.97), k = 1 / (1 - e)
    const cr = clamp((r - e * wr) * k, 0, 255), cb = clamp((b - e * wb) * k, 0, 255)
    let cg = clamp((g - e * wg) * k, 0, 255)
    const l = cr * 0.299 + cg * 0.587 + cb * 0.114
    if (keep[i] < 0.5 || l < 90) { const top = Math.max(cr, cb), d = (1 - ramp(70, 150, l)) * by, own = top * Math.min(1, og / Math.max(1, or, ob)); cg = Math.min(cg, Math.max(own, top * (1 - d) + Math.min(top, (cr + cb) / 2) * d)) }
    // 가는 머리카락일수록 색을 읽을 수 없다 — 밝기는 그대로 두고 색만 본래 색으로
    const s = ramp(0.1, 0.75, a), j = l / Math.max(20, or * 0.299 + og * 0.587 + ob * 0.114)
    px[p] = or * j + (cr - or * j) * s; px[p + 1] = og * j + (cg - og * j) * s; px[p + 2] = ob * j + (cb - ob * j) * s; px[p + 3] = Math.round(a * 255)
  }
  half /= n
  swap()
  const person = document.createElement('canvas'); person.width = w; person.height = h
  person.getContext('2d')!.putImageData(img, 0, 0)
  return { person, wall, half, ok: wall > 0.12 && wall < 0.93 }
}

let grain: HTMLCanvasElement | null = null
/** 고운 종이 결(부드러운 그림자의 계단도 가린다) */
function grainTile() {
  if (grain) return grain
  const c = document.createElement('canvas'); c.width = c.height = 256
  const g = c.getContext('2d')!, img = g.createImageData(256, 256)
  let s = 7
  for (let i = 0; i < 65536; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; const v = (s >> 16) & 1 ? 255 : 0; img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = (s >> 8) & 7 }
  g.putImageData(img, 0, 0)
  return (grain = c)
}

/** 이 색 종이에 조명과 부드러운 그림자, 그 위에 사람 — 종이 색은 손님 색 그대로(조명은 왼쪽 위에서) */
export function onPaper(person: HTMLCanvasElement, hex: string, { shadow = 1, wrap = 0.14 } = {}): HTMLCanvasElement {
  const w = person.width, h = person.height, S = Math.min(w, h), v = parseInt(hex.slice(1), 16), T = [(v >> 16) & 255, (v >> 8) & 255, v & 255]
  const dark = 1 - ramp(0.25, 0.6, (T[0] * 0.299 + T[1] * 0.587 + T[2] * 0.114) / 255)
  const tone = (k: number, a = 1) => `rgba(${T.map((x) => Math.round(Math.min(255, x * k))).join(',')},${a})`
  const make = () => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c }
  const c = make(), g = c.getContext('2d')!
  g.fillStyle = hex; g.fillRect(0, 0, w, h)
  const lit = g.createRadialGradient(w * 0.38, h * 0.24, 0, w * 0.38, h * 0.24, S * 1.3), up = 1.05 + 0.13 * dark, down = 0.93 - 0.1 * dark
  lit.addColorStop(0, tone(up)); lit.addColorStop(0.5, tone(1)); lit.addColorStop(1, tone(down))
  g.fillStyle = lit; g.fillRect(0, 0, w, h)
  // 종이에 지는 그림자 둘 — 넓은 것과 가까운 것
  const sh = make(), s = sh.getContext('2d')!
  s.drawImage(person, 0, 0); s.globalCompositeOperation = 'source-in'; s.fillStyle = tone(0.25); s.fillRect(0, 0, w, h)
  for (const [d, r, o] of [[0.07, 0.065, 0.26], [0.026, 0.022, 0.2]]) { g.save(); g.globalAlpha = o * shadow; g.filter = `blur(${Math.round(S * r)}px)`; g.drawImage(sh, S * d, S * d * 0.6); g.restore() }
  g.fillStyle = g.createPattern(grainTile(), 'repeat')!; g.fillRect(0, 0, w, h)
  g.drawImage(person, 0, 0)
  if (wrap > 0) {
    // 종이 색이 사람 가장자리에 살짝 비친다(스튜디오에서처럼)
    const e = make(), q = e.getContext('2d')!, o = make(), k = o.getContext('2d')!
    k.fillStyle = hex; k.fillRect(0, 0, w, h); k.globalCompositeOperation = 'destination-out'; k.drawImage(person, 0, 0)
    q.filter = `blur(${Math.round(S * 0.022)}px)`; q.drawImage(o, 0, 0); q.filter = 'none'; q.globalCompositeOperation = 'destination-in'; q.drawImage(person, 0, 0)
    g.save(); g.globalAlpha = wrap; g.drawImage(e, 0, 0); g.restore()
  }
  return c
}
