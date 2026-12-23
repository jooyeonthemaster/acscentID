// FACE! 관상 — 찍은 사진을 기기 안에서 읽는다: 얼굴 478점 · 표정 · 자세(MediaPipe) → 머리털 선(머리카락 분할) → 눈썹 짙기(밝기) → 비율(face-measure.ts).
// 사진 · 점은 기기 밖으로 보내지 않는다(관상 풀이에만 쓰고 버린다).

import { measureFace, LM, type Blend, type FaceMeasure, type Pt } from '@/lib/booth/programs/face-measure'
import { loadVision, preloadVision } from '@/app/kiosk/experience/kx-vision'

export interface FaceScan {
  measure: FaceMeasure
  /** 사진 픽셀 478점(가장 큰 얼굴) — 상도(相圖) 그리기 */
  marks: Pt[]
  width: number
  height: number
  /** 찾은 얼굴 수 */
  people: number
  /** 가장 큰 얼굴(맨 앞 사람) 상자(0~1) */
  box: { x0: number; y0: number; x1: number; y1: number }
  /** 그 밖의 얼굴 상자(0~1) — 뒤에 걸린 사람. 재지 않고, 결과 그림에서 흐린다(soloPhoto) */
  others: { x0: number; y0: number; x1: number; y1: number }[]
  /** 머리카락이 이마를 덮었나(앞머리) · 이마가 드러났나 · 머리털 선을 못 찾았나 — 로봇 쇼 관상 보완법 */
  hair: 'bangs' | 'seen' | 'none'
}

/** 첫 화면에서 미리 받는다(얼굴 엔진 · 머리카락 분할 모델) */
export function preloadFaceScan(): () => void {
  const stops = [preloadVision('faces'), preloadVision('hair')]
  return () => stops.forEach((stop) => stop())
}

/**
 * 미리 한 번 돌려 둔다 — preloadFaceScan 은 파일만 받아 두고, 엔진은 처음 잴 때 만들어져(2~4초) 첫 손님 결과지가 그만큼 늦었다(2026-12-23 흐름 시험).
 * 빈 회색 그림이라 결과는 버린다
 */
export async function warmFaceScan(): Promise<void> {
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!; g.fillStyle = '#808080'; g.fillRect(0, 0, 64, 64)
  try { (await loadVision('faces')).detect(c) } catch { /* 처음 잴 때 다시 */ }
  try { (await loadVision('hair')).segment(c).close?.() } catch { /* 처음 잴 때 다시 */ }
}

function toCanvas(src: HTMLCanvasElement | HTMLImageElement, maxEdge = 1280): HTMLCanvasElement {
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width
  const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const k = Math.min(1, maxEdge / Math.max(w, h))
  const c = document.createElement('canvas')
  c.width = Math.round(w * k); c.height = Math.round(h * k)
  c.getContext('2d', { willReadFrequently: true })!.drawImage(src, 0, 0, c.width, c.height)
  return c
}

/**
 * 머리털 선 — 이마 가운데 세로줄들을 미간(9)에서 위로 훑어 머리카락이 처음 나오는 곳. 다섯 줄의 가운데 값.
 * 위까지 머리카락이 없거나(none — 민머리 · 모자) 눈썹 바로 위에서 나오면(bangs — 앞머리) 상정을 재지 않는다.
 */
function hairOf(hair: Float32Array, mw: number, mh: number, marks: Pt[], w: number, h: number): { hair: 'seen'; y: number } | { hair: 'bangs' | 'none' } {
  const glab = marks[LM.glabella], top = marks[LM.foreheadTop]
  const eyeW = Math.hypot(marks[LM.eyeOutR].x - marks[LM.eyeInR].x, marks[LM.eyeOutR].y - marks[LM.eyeInR].y)
  const found: number[] = []
  for (const dx of [-0.5, -0.25, 0, 0.25, 0.5]) {
    const x = top.x + dx * eyeW
    const mx = Math.min(mw - 1, Math.max(0, Math.round((x / w) * mw)))
    let hit: number | null = null
    // 미간에서 위로 — 연속 세 칸이 머리카락이면 그 첫 칸
    let run = 0
    for (let y = glab.y; y > 0; y -= 2) {
      const my = Math.min(mh - 1, Math.max(0, Math.round((y / h) * mh)))
      if (hair[my * mw + mx] > 0.5) { run++; if (run >= 3) { hit = y + 4; break } } else run = 0
    }
    if (hit != null) found.push(hit)
  }
  if (found.length < 3) return { hair: 'none' }
  found.sort((a, b) => a - b)
  const y = found[Math.floor(found.length / 2)]
  // 앞머리 — 머리털 선이 미간에서 눈 길이 0.9 배보다 가까우면 이마를 덮은 것으로 본다
  if (glab.y - y < eyeW * 0.9) return { hair: 'bangs' }
  return { hair: 'seen', y }
}

/** 눈썹 짙기 0~1 — 눈썹 안(윗선 · 아랫선 사이)과 바로 위 이마 피부의 밝기 차 */
export function browDenseOf(ctx: CanvasRenderingContext2D, marks: Pt[]): number | null {
  const lum = (pts: Pt[]) => {
    let sum = 0, n = 0
    for (const p of pts) {
      const d = ctx.getImageData(Math.round(p.x) - 1, Math.round(p.y) - 1, 3, 3).data
      for (let i = 0; i < d.length; i += 4) { sum += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]; n++ }
    }
    return n ? sum / n : 0
  }
  const samples = (up: readonly number[], lo: readonly number[]) => {
    const inside: Pt[] = [], skin: Pt[] = []
    for (let i = 1; i < 4; i++) {
      const a = marks[up[i]], b = marks[lo[i]]
      inside.push({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
      const t = Math.abs(b.y - a.y)
      skin.push({ x: a.x, y: a.y - Math.max(6, t * 1.4) })
    }
    return { inside, skin }
  }
  const r = samples(LM.browUpR, LM.browLoR), l = samples(LM.browUpL, LM.browLoL)
  const brow = lum([...r.inside, ...l.inside]), skin = lum([...r.skin, ...l.skin])
  if (skin < 30) return null
  return Math.max(0, Math.min(1, (skin - brow) / skin))
}

const BLEND_KEYS = ['mouthSmileLeft', 'mouthSmileRight', 'jawOpen', 'eyeBlinkLeft', 'eyeBlinkRight', 'browInnerUp', 'browOuterUpLeft', 'browOuterUpRight'] as const

/** 사진 한 장을 읽는다. 얼굴이 없으면 null */
export async function scanFace(src: HTMLCanvasElement | HTMLImageElement): Promise<FaceScan | null> {
  const canvas = toCanvas(src)
  const w = canvas.width, h = canvas.height
  try {
    const engine = await loadVision('faces')
    const result = engine.detect(canvas)
    if (!result.faceLandmarks.length) return null
    // 가장 큰 얼굴 — 맨 앞 사람(뒤에 걸린 사람은 재지 않는다)
    const boxes = result.faceLandmarks.map((f) => ({ x0: Math.min(...f.map((p) => p.x)), x1: Math.max(...f.map((p) => p.x)), y0: Math.min(...f.map((p) => p.y)), y1: Math.max(...f.map((p) => p.y)) }))
    let pick = 0
    boxes.forEach((b, i) => { if ((b.x1 - b.x0) * (b.y1 - b.y0) > (boxes[pick].x1 - boxes[pick].x0) * (boxes[pick].y1 - boxes[pick].y0)) pick = i })
    const marks: Pt[] = result.faceLandmarks[pick].map((p) => ({ x: p.x * w, y: p.y * h, z: p.z * w }))
    // 같은 사진을 조금 줄이고 밀어 두 번 더 읽어 점을 평균한다 — 모델의 점 떨림을 줄여 다시 찍어도 같은 칸이 나오게(시험 얼굴로 확인)
    const box = boxes[pick]
    const cx = ((box.x0 + box.x1) / 2) * w, cy = ((box.y0 + box.y1) / 2) * h
    // 첫 판의 코끝 — 다시 읽을 때 같은 사람을 고르는 기준(더해 가는 marks 로 재면 두 번째 판부터 자리가 틀려 뒤 사람 얼굴이 섞였다, 2026-12-15 현장)
    const tip0 = { x: marks[1].x, y: marks[1].y }
    for (const [k, dx, dy] of [[0.86, 0.03, -0.02], [0.93, -0.03, 0.02]] as const) {
      const c2 = document.createElement('canvas'); c2.width = w; c2.height = h
      const g = c2.getContext('2d')!
      g.fillStyle = '#808080'; g.fillRect(0, 0, w, h)
      // (cx, cy) 를 기준으로 k 배 줄이고 (dx · w, dy · h) 만큼 민다
      const ox = cx - cx * k + dx * w, oy = cy - cy * k + dy * h
      g.drawImage(canvas, ox, oy, w * k, h * k)
      const again = engine.detect(c2).faceLandmarks
      c2.width = c2.height = 0
      // 같은 얼굴 — 코끝이 가장 가까운 것
      const tipX = (tip0.x * k + ox) / w, tipY = (tip0.y * k + oy) / h
      const face = again.sort((a, b) => Math.hypot(a[1].x - tipX, a[1].y - tipY) - Math.hypot(b[1].x - tipX, b[1].y - tipY))[0]
      // 같은 사람이 아니면(코끝이 얼굴 폭의 1/4 넘게 떨어짐) 섞지 않는다
      if (!face || Math.hypot(face[1].x - tipX, face[1].y - tipY) > (box.x1 - box.x0) * k * 0.25) continue
      face.forEach((p, i) => { marks[i].x += (p.x * w - ox) / k; marks[i].y += (p.y * h - oy) / k; marks[i].z = (marks[i].z ?? 0) + (p.z * w) / k })
      ;(marks as Pt[] & { n?: number }).n = ((marks as Pt[] & { n?: number }).n ?? 1) + 1
    }
    const n = (marks as Pt[] & { n?: number }).n ?? 1
    if (n > 1) marks.forEach((p) => { p.x /= n; p.y /= n; p.z = (p.z ?? 0) / n })
    const blend: Blend = {}
    for (const c of result.faceBlendshapes?.[pick]?.categories ?? []) if ((BLEND_KEYS as readonly string[]).includes(c.categoryName)) blend[c.categoryName as keyof Blend] = c.score
    const matrix = result.facialTransformationMatrixes?.[pick]?.data ?? null

    let hairlineY: number | null = null
    let hair: FaceScan['hair'] = 'none'
    try {
      const seg = (await loadVision('hair')).segment(canvas)
      const mask = seg.confidenceMasks?.[1]
      if (mask) {
        const line = hairOf(mask.getAsFloat32Array(), mask.width, mask.height, marks, w, h)
        hair = line.hair
        if (line.hair === 'seen') hairlineY = line.y
        seg.close()
      }
    } catch (error) { console.warn('[face-scan] 머리카락 분할', error instanceof Error ? error.message : error) }
    const browDense = browDenseOf(canvas.getContext('2d', { willReadFrequently: true })!, marks)

    return { measure: measureFace({ marks, blend, matrix, hairlineY, browDense }), marks, width: w, height: h, people: result.faceLandmarks.length, box: boxes[pick], others: boxes.filter((_, i) => i !== pick), hair }
  } finally {
    canvas.width = canvas.height = 0
  }
}

// ─────────── 맨 앞 한 사람만(2026-12-15 사용자 지시: 뒤에 사람이 걸려도 맨 앞 한 사람만 분석하고 결과 화면에도 그 사람만) ───────────

type Box = FaceScan['box']

/** 작게 줄였다 늘려 흐린 사진(캔버스 filter 가 없는 브라우저에서도 같게) */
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

/** 맨 앞 사람(가장 큰 얼굴)의 머리 · 어깨 타원(사진 픽셀) */
function mainOval(box: Box, w: number, h: number) {
  const fw = (box.x1 - box.x0) * w, fh = (box.y1 - box.y0) * h
  const cx = ((box.x0 + box.x1) / 2) * w
  const top = box.y0 * h - fh * 0.55, bottom = box.y1 * h + fh * 1.1
  return { cx, cy: (top + bottom) / 2, rx: fw * 1.35, ry: (bottom - top) / 2 }
}

/**
 * 뒤 사람을 흐린 사진 — 맨 앞 사람의 머리 · 어깨 타원만 또렷하게 두고 바깥은 흐리고 옅게, 타원 안에 걸린 다른 얼굴은 한 번 더 흐린다.
 * 크기는 원본 그대로(잰 점 · 상도가 그대로 맞는다). 다른 얼굴이 없으면 null(원본 그대로 쓴다).
 */
export function soloPhoto(src: HTMLCanvasElement | HTMLImageElement, scan: FaceScan): HTMLCanvasElement | null {
  if (!scan.others.length) return null
  const w = src instanceof HTMLImageElement ? src.naturalWidth : src.width
  const h = src instanceof HTMLImageElement ? src.naturalHeight : src.height
  const out = document.createElement('canvas')
  out.width = w; out.height = h
  const g = out.getContext('2d')!
  const soft = blurredOf(src, w, h, Math.max(18, Math.round(Math.max(w, h) / 60)))
  g.drawImage(soft, 0, 0)
  g.fillStyle = 'rgba(214, 206, 192, 0.35)'; g.fillRect(0, 0, w, h)

  // 또렷한 맨 앞 사람 — 가장자리는 번지게
  const o = mainOval(scan.box, w, h)
  const sharp = document.createElement('canvas')
  sharp.width = w; sharp.height = h
  const s = sharp.getContext('2d')!
  s.drawImage(src, 0, 0)
  s.globalCompositeOperation = 'destination-in'
  s.save(); s.translate(o.cx, o.cy); s.scale(1, o.ry / o.rx)
  const grad = s.createRadialGradient(0, 0, o.rx * 0.78, 0, 0, o.rx)
  grad.addColorStop(0, 'rgba(0,0,0,1)'); grad.addColorStop(1, 'rgba(0,0,0,0)')
  s.fillStyle = grad; s.beginPath(); s.arc(0, 0, o.rx, 0, Math.PI * 2); s.fill(); s.restore()
  g.drawImage(sharp, 0, 0)
  sharp.width = sharp.height = 0

  // 타원 안에 걸린 다른 얼굴 — 맨 앞 얼굴은 빼고 아주 흐리게
  const heavy = blurredOf(src, w, h, Math.max(30, Math.round(Math.max(w, h) / 30)))
  const m = scan.box, pad = 0.04
  for (const b of scan.others) {
    const bw = (b.x1 - b.x0) * w, bh = (b.y1 - b.y0) * h
    g.save()
    // 맨 앞 얼굴 자리는 빼고(캔버스 전체 − 그 얼굴 상자) …
    g.beginPath()
    g.rect(0, 0, w, h)
    g.rect((m.x0 - pad) * w, (m.y0 - pad) * h, (m.x1 - m.x0 + pad * 2) * w, (m.y1 - m.y0 + pad * 2) * h)
    g.clip('evenodd')
    // … 다른 얼굴의 머리 둘레 타원만
    g.beginPath()
    g.ellipse(((b.x0 + b.x1) / 2) * w, ((b.y0 + b.y1) / 2) * h - bh * 0.1, bw * 0.85, bh * 0.85, 0, 0, Math.PI * 2)
    g.clip()
    g.drawImage(heavy, 0, 0)
    g.fillStyle = 'rgba(214, 206, 192, 0.35)'; g.fillRect(0, 0, w, h)
    g.restore()
  }
  soft.width = soft.height = heavy.width = heavy.height = 0
  return out
}

/**
 * AI 초상에 보낼 사진 — 맨 앞 사람의 머리 · 가슴께만 세로(3:4)로 자른다. 뒤 사람이 들어오지 않게(들어오면 흐린 채로).
 * 다른 얼굴이 없으면 원본 그대로(혼자 찍은 손님의 초상은 지금까지와 같게).
 */
export function soloPortraitSource(src: HTMLCanvasElement | HTMLImageElement, scan: FaceScan): HTMLCanvasElement | HTMLImageElement {
  const solo = soloPhoto(src, scan)
  if (!solo) return src
  const w = solo.width, h = solo.height
  const fw = (scan.box.x1 - scan.box.x0) * w
  const cx = ((scan.box.x0 + scan.box.x1) / 2) * w, cy = ((scan.box.y0 + scan.box.y1) / 2) * h
  let cw = Math.min(w, fw * 3.2), ch = cw * 4 / 3
  if (ch > h) { ch = h; cw = Math.min(w, ch * 3 / 4) }
  const x = Math.max(0, Math.min(w - cw, cx - cw / 2)), y = Math.max(0, Math.min(h - ch, cy - ch * 0.4))
  const out = document.createElement('canvas')
  out.width = Math.round(cw); out.height = Math.round(ch)
  out.getContext('2d')!.drawImage(solo, x, y, cw, ch, 0, 0, out.width, out.height)
  solo.width = solo.height = 0
  return out
}
