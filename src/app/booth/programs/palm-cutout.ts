'use client'

// PALM! 손금 — 찍은 사진에서 손만 오려 낸다(2026-12-08 사용자 지시: 인화물 사진은 정말 내 손만 남긴 사진으로 → 「누끼 품질이 좋지 않다」로 다시 짬).
//   1. 손 둘레만 원본 해상도로 잘라 낸다 — 사람 분할 모델(256×256 입력)을 화면 전체에 돌리면 손이 작아 가장자리가 뭉개졌다
//   2. 손 21점으로 손 모양 틀 세 겹: 속(손바닥 · 손가락 가운데 — 반드시 손), 꼭 맞는 틀, 넉넉한 틀(이 밖은 반드시 배경)
//   3. 손일 확률 = 분할 모델의 「몸 피부」와 이 손의 피부색(손바닥 가운데에서 배운 Cr · Cb 분포) 가운데 큰 쪽 — 그늘진 손가락도 살린다.
//      「얼굴 피부」로 잡힌 곳은 피부색이 같아도 뺀다(손가락 사이로 비친 얼굴). 넉넉한 틀(부드럽게)로 곱하고 속은 1
//   4. 가장자리를 원본 사진 결에 붙인다 — 유도 필터(guided filter, 밝기를 길잡이로)
//   5. 손목 → 가운뎃손가락이 위로 서게 돌리고, 손 밝기를 고르게(그늘진 손이 거뭇하게 찍히지 않게), 손목 아래는 한지에 번지게
// 분할 모델을 못 쓰면 피부색 + 틀만으로. 사진은 기기 밖으로 보내지 않는다.

import { loadVision } from '@/app/kiosk/experience/kx-vision'
import type { PalmScan } from './palm-scan'

type Pt = { x: number; y: number }

export interface HandCutout {
  /** 손만 남은 그림(투명 바탕), 손목이 아래 · 가운뎃손가락이 위 */
  canvas: HTMLCanvasElement
  /** 손 사진(스캔 좌표 · scan.width 기준) 점 → 오린 그림 점 */
  map: (p: Pt) => Pt
}

const FINGERS = [[1, 2, 3, 4], [5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [17, 18, 19, 20]] as const
const PALM = [0, 1, 2, 5, 9, 13, 17] as const
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)
const clamp01 = (v: number) => (v < 0 ? 0 : v > 1 ? 1 : v)
const smooth = (e0: number, e1: number, v: number) => { const t = clamp01((v - e0) / (e1 - e0)); return t * t * (3 - 2 * t) }

/** 손가락 끝 — 끝점(손톱 가운데쯤)보다 조금 더 */
const tipOf = (m: Pt[], i: number) => ({ x: m[i].x + (m[i].x - m[i - 1].x) * 0.2, y: m[i].y + (m[i].y - m[i - 1].y) * 0.2 })
const wristOf = (m: Pt[], palmW: number) => {
  const d = { x: m[0].x - m[9].x, y: m[0].y - m[9].y }, l = Math.hypot(d.x, d.y) || 1
  return { x: m[0].x + (d.x / l) * palmW * 0.2, y: m[0].y + (d.y / l) * palmW * 0.2 }
}

/** 손 모양 틀 — 손가락 굵기는 손바닥 너비(검지 뿌리 ~ 새끼 뿌리)에 비례, grow 로 넓히고 좁힌다 */
function drawHand(ctx: CanvasRenderingContext2D, m: Pt[], grow: number) {
  const palmW = dist(m[5], m[17])
  const finger = palmW * 0.29 * grow
  ctx.fillStyle = '#fff'; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'; ctx.lineJoin = 'round'
  // 손바닥 — 속 틀(grow < 1)은 다각형을 가운데 쪽으로 오므린다
  const c = PALM.reduce((a, i) => ({ x: a.x + m[i].x / PALM.length, y: a.y + m[i].y / PALM.length }), { x: 0, y: 0 })
  const shrink = grow < 1 ? 0.82 : 1
  ctx.beginPath()
  PALM.forEach((i, k) => { const p = { x: c.x + (m[i].x - c.x) * shrink, y: c.y + (m[i].y - c.y) * shrink }; if (k) ctx.lineTo(p.x, p.y); else ctx.moveTo(p.x, p.y) })
  ctx.closePath(); ctx.fill()
  if (grow >= 1) { ctx.lineWidth = finger * 1.15; ctx.stroke() }
  const wrist = wristOf(m, palmW)
  ctx.lineWidth = palmW * 0.8 * Math.min(1.1, grow)
  ctx.beginPath(); ctx.moveTo(m[0].x, m[0].y); ctx.lineTo(wrist.x, wrist.y); ctx.stroke()
  FINGERS.forEach((chain, k) => {
    ctx.lineWidth = finger * (k === 0 ? 1.12 : k === 4 ? 0.86 : 1)
    const tip = grow < 1 ? m[chain[chain.length - 1]] : tipOf(m, chain[chain.length - 1])
    ctx.beginPath()
    ctx.moveTo(m[chain[0]].x, m[chain[0]].y)
    chain.slice(1).forEach((i) => ctx.lineTo(m[i].x, m[i].y))
    ctx.lineTo(tip.x, tip.y)
    ctx.stroke()
  })
}

/** 틀 한 겹 — 0~1 */
function maskOf(w: number, h: number, m: Pt[], grow: number, blur: number): Float32Array {
  const c = document.createElement('canvas')
  c.width = w; c.height = h
  const ctx = c.getContext('2d', { willReadFrequently: true })!
  if (blur > 0) ctx.filter = `blur(${blur}px)`
  drawHand(ctx, m, grow)
  const d = ctx.getImageData(0, 0, w, h).data
  c.width = c.height = 0
  const out = new Float32Array(w * h)
  for (let i = 0; i < out.length; i++) out[i] = d[i * 4 + 3] / 255
  return out
}

/** 분할 확률 두 갈래(몸 피부 · 얼굴 피부)를 자른 그림 크기로 — 쌍선형 */
async function segOf(canvas: HTMLCanvasElement): Promise<{ body: Float32Array; face: Float32Array } | null> {
  try {
    const seg = (await loadVision('hair')).segment(canvas)
    // selfie multiclass: 0 배경 · 1 머리카락 · 2 몸 피부 · 3 얼굴 피부 · 4 옷 · 5 그 밖
    const masks = seg.confidenceMasks
    const body = masks?.[2], face = masks?.[3]
    if (!body || !face) { seg.close(); return null }
    const W = canvas.width, H = canvas.height
    const up = (mk: typeof body) => {
      const src = mk.getAsFloat32Array(), mw = mk.width, mh = mk.height
      const out = new Float32Array(W * H)
      for (let y = 0; y < H; y++) {
        const fy = Math.min(mh - 1, Math.max(0, ((y + 0.5) * mh) / H - 0.5)), y0 = Math.floor(fy), y1 = Math.min(mh - 1, y0 + 1), ty = fy - y0
        for (let x = 0; x < W; x++) {
          const fx = Math.min(mw - 1, Math.max(0, ((x + 0.5) * mw) / W - 0.5)), x0 = Math.floor(fx), x1 = Math.min(mw - 1, x0 + 1), tx = fx - x0
          const a = src[y0 * mw + x0] * (1 - tx) + src[y0 * mw + x1] * tx
          const b = src[y1 * mw + x0] * (1 - tx) + src[y1 * mw + x1] * tx
          out[y * W + x] = a * (1 - ty) + b * ty
        }
      }
      return out
    }
    const out = { body: up(body), face: up(face) }
    seg.close()
    return out
  } catch (error) {
    console.warn('[palm-cutout] 분할', error instanceof Error ? error.message : error)
    return null
  }
}

/** 상자 평균(적분 영상) — 반지름 r */
function box(src: Float32Array, w: number, h: number, r: number): Float32Array {
  const ii = new Float64Array((w + 1) * (h + 1))
  for (let y = 0; y < h; y++) {
    let row = 0
    for (let x = 0; x < w; x++) { row += src[y * w + x]; ii[(y + 1) * (w + 1) + x + 1] = ii[y * (w + 1) + x + 1] + row }
  }
  const out = new Float32Array(w * h)
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r), y1 = Math.min(h, y + r + 1)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r), x1 = Math.min(w, x + r + 1)
      const s = ii[y1 * (w + 1) + x1] - ii[y0 * (w + 1) + x1] - ii[y1 * (w + 1) + x0] + ii[y0 * (w + 1) + x0]
      out[y * w + x] = s / ((y1 - y0) * (x1 - x0))
    }
  }
  return out
}

/** 유도 필터 — 길잡이 I(밝기 0~1)의 가장자리에 p 를 붙인다 */
function guided(I: Float32Array, p: Float32Array, w: number, h: number, r: number, eps: number): Float32Array {
  const n = w * h
  const Ip = new Float32Array(n), II = new Float32Array(n)
  for (let i = 0; i < n; i++) { Ip[i] = I[i] * p[i]; II[i] = I[i] * I[i] }
  const mI = box(I, w, h, r), mp = box(p, w, h, r), mIp = box(Ip, w, h, r), mII = box(II, w, h, r)
  const a = new Float32Array(n), b = new Float32Array(n)
  for (let i = 0; i < n; i++) { const v = mII[i] - mI[i] * mI[i]; a[i] = (mIp[i] - mI[i] * mp[i]) / (v + eps); b[i] = mp[i] - a[i] * mI[i] }
  const ma = box(a, w, h, r), mb = box(b, w, h, r)
  const q = new Float32Array(n)
  for (let i = 0; i < n; i++) q[i] = ma[i] * I[i] + mb[i]
  return q
}

export async function cutHand(photo: HTMLImageElement | HTMLCanvasElement, scan: PalmScan): Promise<HandCutout | null> {
  if (scan.marks.length < 21) return null
  const PW = photo instanceof HTMLImageElement ? photo.naturalWidth : photo.width
  const PH = photo instanceof HTMLImageElement ? photo.naturalHeight : photo.height
  const s = PW / scan.width
  const mp = scan.marks.map((p) => ({ x: p.x * s, y: p.y * s }))
  const palmW = dist(mp[5], mp[17])

  // 1. 손 둘레(원본 해상도, 긴 변 1000 까지)
  const ext = [...mp, wristOf(mp, palmW), ...[4, 8, 12, 16, 20].map((i) => tipOf(mp, i))]
  const pad = palmW * 0.45
  const x0 = Math.max(0, Math.floor(Math.min(...ext.map((p) => p.x)) - pad)), y0 = Math.max(0, Math.floor(Math.min(...ext.map((p) => p.y)) - pad))
  const x1 = Math.min(PW, Math.ceil(Math.max(...ext.map((p) => p.x)) + pad)), y1 = Math.min(PH, Math.ceil(Math.max(...ext.map((p) => p.y)) + pad))
  if (x1 - x0 < 16 || y1 - y0 < 16) return null
  const k = Math.min(1, 1000 / Math.max(x1 - x0, y1 - y0))
  const W = Math.round((x1 - x0) * k), H = Math.round((y1 - y0) * k)
  const crop = document.createElement('canvas')
  crop.width = W; crop.height = H
  const cctx = crop.getContext('2d', { willReadFrequently: true })!
  cctx.drawImage(photo, x0, y0, x1 - x0, y1 - y0, 0, 0, W, H)
  const m = mp.map((p) => ({ x: (p.x - x0) * k, y: (p.y - y0) * k }))
  const pw = palmW * k
  const img = cctx.getImageData(0, 0, W, H)
  const d = img.data
  const n = W * H

  // 2. 틀 세 겹
  const core = maskOf(W, H, m, 0.55, 0)
  const loose = maskOf(W, H, m, 1.5, Math.max(2, pw * 0.06))

  // 3. 손일 확률 — 피부색(손바닥 · 손가락 속에서 배운 Cr · Cb) · 분할
  const Y = new Float32Array(n), Cr = new Float32Array(n), Cb = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2]
    Y[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    Cr[i] = 0.5 * r - 0.4187 * g - 0.0813 * b
    Cb[i] = -0.1687 * r - 0.3313 * g + 0.5 * b
  }
  let cnt = 0, mr = 0, mb = 0
  for (let i = 0; i < n; i++) if (core[i] > 0.5) { cnt++; mr += Cr[i]; mb += Cb[i] }
  mr /= cnt || 1; mb /= cnt || 1
  let srr = 0, sbb = 0, srb = 0
  for (let i = 0; i < n; i++) if (core[i] > 0.5) { const a = Cr[i] - mr, b = Cb[i] - mb; srr += a * a; sbb += b * b; srb += a * b }
  // 분산이 너무 작으면(고른 조명) 조금 넓혀 준다
  srr = srr / (cnt || 1) + 4; sbb = sbb / (cnt || 1) + 4; srb /= cnt || 1
  const det = srr * sbb - srb * srb || 1
  const seg = await segOf(crop)
  // 분할이 손 속을 절반 넘게 잡았을 때만 믿는다(장갑 · 조명 · 피부색으로 못 잡는 때)
  let segIn = 0
  if (seg) for (let i = 0; i < n; i++) if (core[i] > 0.5 && seg.body[i] > 0.5) segIn++
  const useSeg = Boolean(seg) && cnt > 0 && segIn / cnt > 0.5
  const p = new Float32Array(n)
  for (let i = 0; i < n; i++) {
    if (loose[i] <= 0.01) continue
    if (core[i] > 0.5) { p[i] = 1; continue }
    const a = Cr[i] - mr, b = Cb[i] - mb
    const maha = Math.sqrt(Math.max(0, (sbb * a * a - 2 * srb * a * b + srr * b * b) / det))
    // 너무 어둡거나(그림자 속 배경) 하얗게 날아간 곳은 색으로 가리지 않는다
    const lum = Y[i] < 0.08 || Y[i] > 0.97 ? 0 : 1
    const col = (1 - smooth(2.2, 4.2, maha)) * lum
    // 분할 · 피부색이 함께 손이라 해야 손 — 한쪽만으로는 번진다(분할은 256 칸이라 둘레로 번지고, 피부색은 나무 · 얼굴에도 맞는다).
    // 얼굴 피부로 잡힌 곳은 뺀다
    p[i] = (useSeg ? 0.5 * (seg!.body[i] + col) * (1 - smooth(0.3, 0.6, seg!.face[i])) : col) * loose[i]
  }

  // 4. 가장자리를 사진 결에
  const r = Math.max(3, Math.round(pw * 0.035))
  const q = guided(Y, p, W, H, r, 1.5e-3)
  // 넉넉한 틀 밖은 0, 속은 1, 그 사이는 또렷하게
  const alpha = new Uint8ClampedArray(n)
  for (let i = 0; i < n; i++) alpha[i] = core[i] > 0.5 ? 255 : loose[i] <= 0.01 ? 0 : Math.round(smooth(0.42, 0.68, q[i]) * Math.min(1, loose[i] * 1.6) * 255)
  // 손에서 떨어진 작은 섬을 지운다 — 속(손)에서 이어진 곳만 남긴다
  const keep = new Uint8Array(n)
  const stack: number[] = []
  for (let i = 0; i < n; i++) if (core[i] > 0.5) { keep[i] = 1; stack.push(i) }
  while (stack.length) {
    const i = stack.pop()!
    const x = i % W, y = (i - x) / W
    for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, y > 0 ? i - W : -1, y < H - 1 ? i + W : -1]) {
      if (j >= 0 && !keep[j] && alpha[j] > 40) { keep[j] = 1; stack.push(j) }
    }
  }
  // 5-1. 밝기 고르게 — 거뭇하게 찍힌 손만 밝게. 세 빛깔에 같은 배율을 곱해(빛깔 비율 그대로) 채도가 튀지 않게, 밝은 쪽 90% 가 0.9 를 넘지 않게
  const lums: number[] = []
  for (let i = 0; i < n; i += 3) if (keep[i] && alpha[i] > 200) lums.push(Y[i])
  lums.sort((a, b) => a - b)
  const mid = lums[Math.floor(lums.length * 0.5)] ?? 0.6, top = lums[Math.floor(lums.length * 0.9)] ?? 0.8
  const gain = Math.max(1, Math.min(1.45, 0.62 / Math.max(0.1, mid), 0.9 / Math.max(0.1, top)))
  for (let i = 0; i < n; i++) {
    const a = keep[i] ? alpha[i] : 0
    d[i * 4 + 3] = a
    if (!a || gain === 1) continue
    for (let c = 0; c < 3; c++) d[i * 4 + c] = Math.min(255, d[i * 4 + c] * gain)
  }
  cctx.putImageData(img, 0, 0)

  // 5-2. 세우기 — 손목(0) → 가운뎃손가락 뿌리(9)가 위쪽을 보게
  const ang = Math.atan2(m[9].y - m[0].y, m[9].x - m[0].x)
  const rot = -Math.PI / 2 - ang
  const cos = Math.cos(rot), sin = Math.sin(rot)
  const turn = (pt: Pt) => ({ x: pt.x * cos - pt.y * sin, y: pt.x * sin + pt.y * cos })
  const extC = [...m, wristOf(m, pw), ...[4, 8, 12, 16, 20].map((i) => tipOf(m, i))].map(turn)
  const padC = pw * 0.3
  const ox0 = Math.min(...extC.map((pt) => pt.x)) - padC, ox1 = Math.max(...extC.map((pt) => pt.x)) + padC
  const oy0 = Math.min(...extC.map((pt) => pt.y)) - padC, oy1 = Math.max(...extC.map((pt) => pt.y)) + padC * 0.2
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(ox1 - ox0)); out.height = Math.max(1, Math.round(oy1 - oy0))
  const octx = out.getContext('2d')!
  octx.imageSmoothingQuality = 'high'
  octx.translate(-ox0, -oy0)
  octx.rotate(rot)
  octx.drawImage(crop, 0, 0)
  crop.width = crop.height = 0
  // 손목 아래는 한지에 번지듯
  octx.setTransform(1, 0, 0, 1, 0, 0)
  octx.globalCompositeOperation = 'destination-out'
  const fadeTop = turn(m[0]).y - oy0 - pw * 0.08
  const g = octx.createLinearGradient(0, fadeTop, 0, out.height)
  g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,1)')
  octx.fillStyle = g; octx.fillRect(0, fadeTop, out.width, out.height - fadeTop)
  octx.globalCompositeOperation = 'source-over'
  return { canvas: out, map: (pt) => { const c = turn({ x: (pt.x * s - x0) * k, y: (pt.y * s - y0) * k }); return { x: c.x - ox0, y: c.y - oy0 } } }
}
