'use client'

// 앞에 선 사람만(롯데시네마 사주 + 손금, 2026-12-25) — 줄이 부스 뒤로 길게 서서, 얼굴을 찍을 때 뒤에 선 낯선 사람이 같이 찍힌다.
//   앞사람 = 가장 큰 얼굴 폭의 FRONT_RATIO 배 이상인 얼굴(카메라 가까이 나란히 선 둘도 둘 다 앞사람). 나머지는 뒷사람.
//   frontPeopleSource: 앞사람(들)의 머리 · 어깨 타원만 또렷하게, 바깥은 흐리고 옅게, 타원 안에 걸린 뒷사람 얼굴은 한 번 더 흐리게.
//     · AI 초상에 보낼 사진 — 뒷사람 얼굴이 흐려져 있어 지시문(saju-portrait.ts frontOnly)과 함께 AI 가 뒷사람을 그리지 않게
//     · 「찍은 사진 그대로」 인화 — 뒷사람이 또렷하게 인화되지 않게(얼굴 크기로 앞사람만 남기기 + 배경 흐림)
// 크기는 원본 그대로. 뒷사람이 없으면 원본을 그대로 돌려준다(혼자 · 둘이 찍은 손님은 지금까지와 같게). 관상(face-scan.ts soloPhoto)의 여러 사람판.

import { loadVision, photoCanvas } from '@/app/kiosk/experience/kx-vision'

export interface Box { x0: number; y0: number; x1: number; y1: number }
export interface FrontRead { front: Box[]; back: Box[] }

/** 가장 큰 얼굴 폭에 견줘 이만큼 이상이면 앞사람 — 나란히 선 둘은 0.8~1.0, 한두 걸음 뒤 사람은 0.5 아래 */
export const FRONT_RATIO = 0.6

/** 조각 찾기 — 얼굴 찾기는 그림을 작게 줄여 보므로 줄 뒤에 선 작은 얼굴(폭 10% 아래)을 놓친다.
 *  화면 전체를 한 번 본 뒤, 겹치는 3×3 조각(한 변 0.4 · 2.5배 확대)으로 한 번 더 본다. 조각에서 찾은 얼굴은 이미 찾은 얼굴 안이면 버린다 */
const TILE = 0.4, TILE_STEP = 0.3

type Landmarker = { detect: (image: HTMLCanvasElement) => { faceLandmarks: { x: number; y: number }[][] } }

function boxesIn(lm: Landmarker, canvas: HTMLCanvasElement, at: { x: number; y: number; w: number; h: number }): Box[] {
  return lm.detect(canvas).faceLandmarks.map((f) => ({
    x0: at.x + Math.min(...f.map((p) => p.x)) * at.w, y0: at.y + Math.min(...f.map((p) => p.y)) * at.h,
    x1: at.x + Math.max(...f.map((p) => p.x)) * at.w, y1: at.y + Math.max(...f.map((p) => p.y)) * at.h,
  }))
}

const inside = (b: Box, of: Box) => { const cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; return cx >= of.x0 && cx <= of.x1 && cy >= of.y0 && cy <= of.y1 }

/** 찍은 사진의 얼굴들(0~1 상자) → 앞사람 · 뒷사람. 얼굴을 못 찾으면 null */
export async function readFront(src: string): Promise<FrontRead | null> {
  const canvas = await photoCanvas(src, 1600)
  const tile = document.createElement('canvas')
  try {
    const lm = await loadVision('faces')
    const boxes = boxesIn(lm, canvas, { x: 0, y: 0, w: 1, h: 1 })
    const tw = Math.round(canvas.width * TILE), th = Math.round(canvas.height * TILE)
    tile.width = tw; tile.height = th
    const t = tile.getContext('2d')!
    for (const ty of [0, TILE_STEP, TILE_STEP * 2]) for (const tx of [0, TILE_STEP, TILE_STEP * 2]) {
      t.clearRect(0, 0, tw, th)
      t.drawImage(canvas, Math.round(tx * canvas.width), Math.round(ty * canvas.height), tw, th, 0, 0, tw, th)
      for (const b of boxesIn(lm, tile, { x: tx, y: ty, w: TILE, h: TILE })) if (!boxes.some((o) => inside(b, o) || inside(o, b))) boxes.push(b)
    }
    if (!boxes.length) return null
    const widest = Math.max(...boxes.map((b) => b.x1 - b.x0))
    const front = boxes.filter((b) => b.x1 - b.x0 >= widest * FRONT_RATIO).sort((a, b) => a.x0 - b.x0)
    return { front, back: boxes.filter((b) => !front.includes(b)) }
  } catch {
    return null
  } finally {
    canvas.width = canvas.height = 0
    tile.width = tile.height = 0
  }
}

/** 앞사람들을 감싼 상자(0~1) — 인화 원판에서 얼굴 가운데로 자를 때 */
export function frontBoxOf(read: FrontRead | null): Box | null {
  if (!read?.front.length) return null
  return { x0: Math.min(...read.front.map((b) => b.x0)), y0: Math.min(...read.front.map((b) => b.y0)), x1: Math.max(...read.front.map((b) => b.x1)), y1: Math.max(...read.front.map((b) => b.y1)) }
}

function blurredOf(src: CanvasImageSource, w: number, h: number, k: number): HTMLCanvasElement {
  const small = document.createElement('canvas')
  small.width = Math.max(1, Math.round(w / k)); small.height = Math.max(1, Math.round(h / k))
  const s = small.getContext('2d')!
  s.imageSmoothingQuality = 'high'
  s.drawImage(src, 0, 0, small.width, small.height)
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const o = out.getContext('2d')!
  o.imageSmoothingQuality = 'high'
  o.drawImage(small, 0, 0, w, h)
  small.width = small.height = 0
  return out
}

/** 앞사람 한 명의 머리 · 어깨 타원(사진 픽셀) */
function oval(box: Box, w: number, h: number) {
  const fw = (box.x1 - box.x0) * w, fh = (box.y1 - box.y0) * h
  const top = box.y0 * h - fh * 0.6, bottom = box.y1 * h + fh * 1.2
  return { cx: ((box.x0 + box.x1) / 2) * w, cy: (top + bottom) / 2, rx: fw * 1.4, ry: (bottom - top) / 2 }
}

/** 뒷사람을 흐린 사진(원본 크기 캔버스). 뒷사람이 없으면 원본 그대로 */
export function frontPeopleSource(src: HTMLCanvasElement | HTMLImageElement, read: FrontRead | null): HTMLCanvasElement | HTMLImageElement {
  if (!read || !read.back.length) return src
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width
  const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const g = out.getContext('2d')!
  const soft = blurredOf(src, w, h, Math.max(18, Math.round(Math.max(w, h) / 60)))
  g.drawImage(soft, 0, 0)
  soft.width = soft.height = 0
  g.fillStyle = 'rgba(214, 206, 192, 0.3)'; g.fillRect(0, 0, w, h)

  // 또렷한 앞사람들 — 타원 가장자리는 번지게
  const sharp = document.createElement('canvas')
  sharp.width = w; sharp.height = h
  const s = sharp.getContext('2d')!
  s.drawImage(src, 0, 0)
  s.globalCompositeOperation = 'destination-in'
  const mask = document.createElement('canvas')
  mask.width = w; mask.height = h
  const m = mask.getContext('2d')!
  for (const b of read.front) {
    const o = oval(b, w, h)
    m.save(); m.translate(o.cx, o.cy); m.scale(1, o.ry / o.rx)
    const grad = m.createRadialGradient(0, 0, o.rx * 0.78, 0, 0, o.rx)
    grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)')
    m.fillStyle = grad; m.beginPath(); m.arc(0, 0, o.rx, 0, Math.PI * 2); m.fill(); m.restore()
  }
  s.drawImage(mask, 0, 0)
  mask.width = mask.height = 0
  g.drawImage(sharp, 0, 0)
  sharp.width = sharp.height = 0

  // 타원 안에 걸린 뒷사람 얼굴 — 앞사람 얼굴 자리는 빼고 아주 흐리게
  const heavy = blurredOf(src, w, h, Math.max(30, Math.round(Math.max(w, h) / 30)))
  const pad = 0.03
  for (const b of read.back) {
    const bw = (b.x1 - b.x0) * w, bh = (b.y1 - b.y0) * h
    g.save()
    g.beginPath()
    g.rect(0, 0, w, h)
    for (const f of read.front) g.rect((f.x0 - pad) * w, (f.y0 - pad) * h, (f.x1 - f.x0 + pad * 2) * w, (f.y1 - f.y0 + pad * 2) * h)
    g.clip('evenodd')
    g.beginPath()
    g.ellipse(((b.x0 + b.x1) / 2) * w, ((b.y0 + b.y1) / 2) * h - bh * 0.1, bw * 0.9, bh * 0.9, 0, 0, Math.PI * 2)
    g.clip()
    g.drawImage(heavy, 0, 0)
    g.restore()
  }
  heavy.width = heavy.height = 0
  return out
}
