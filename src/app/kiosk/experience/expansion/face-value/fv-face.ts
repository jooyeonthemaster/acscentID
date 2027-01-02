// 얼굴값 — 카메라에서 얼굴 자리 찾기(초당 6~7번) · 찍은 사진 읽기 · 배경 지우기 · 부위 자르기. 사진과 얼굴 점은 기기 안에서만 본다.

import { useEffect, useState } from 'react'
import type { FaceLandmarkerResult } from '@mediapipe/tasks-vision'
import { LM, type Pt } from '@/lib/booth/programs/face-measure'
import { scanFace, soloPhoto, type FaceScan } from '@/app/booth/programs/face-scan'
import { straighten } from '@/lib/kiosk/expansion/face-pose'
import type { FaceBand } from '@/lib/kiosk/expansion/face-value'
import { loadVision } from '../../kx-vision'
import { KX_PHOTO_RATIO } from '../../kx'

export type Box = { x0: number; y0: number; x1: number; y1: number }
export interface LiveFace {
  /** 화면(거울) 좌표 0~1 */
  box: Box
  /** 고개 — 화면 오른쪽이 +, 정면 0, 옆모습에 가까울수록 ±1 */
  turn: number
  smile: number
  jaw: number
  /** 옆에 비슷하게 큰 얼굴이 하나 더 있다 */
  crowd: boolean
  /** 형광펜을 칠할 자리 */
  parts: { brow: Box; eye: Box; nose: Box; mouth: Box }
}

/** 카메라 가운데를 3:4 로 잘라 거울처럼 그린다(미리보기 · 찍기가 같은 자리) */
export function drawMirror(g: CanvasRenderingContext2D, video: HTMLVideoElement, w: number, h: number) {
  const vw = video.videoWidth, vh = video.videoHeight
  const sw = Math.min(vw, vh * KX_PHOTO_RATIO), sh = sw / KX_PHOTO_RATIO
  g.save()
  g.translate(w, 0); g.scale(-1, 1)
  g.drawImage(video, (vw - sw) / 2, (vh - sh) / 2, sw, sh, 0, 0, w, h)
  g.restore()
}

export function grabFrame(video: HTMLVideoElement | null, edge = 1600): HTMLCanvasElement | null {
  if (!video?.videoWidth) return null
  const h = Math.min(edge, video.videoHeight, Math.round(video.videoWidth / KX_PHOTO_RATIO))
  const c = document.createElement('canvas')
  c.width = Math.round(h * KX_PHOTO_RATIO); c.height = h
  drawMirror(c.getContext('2d', { willReadFrequently: true })!, video, c.width, c.height)
  return c
}

const boxOf = (f: Pt[], ids: readonly number[], padX = 0, padY = padX): Box => {
  const xs = ids.map((i) => f[i].x), ys = ids.map((i) => f[i].y)
  return { x0: Math.min(...xs) - padX, x1: Math.max(...xs) + padX, y0: Math.min(...ys) - padY, y1: Math.max(...ys) + padY }
}

function liveOf(f: Pt[], shapes: { categoryName: string; score: number }[], crowd: boolean): LiveFace {
  const box = { x0: Math.min(...f.map((p) => p.x)), x1: Math.max(...f.map((p) => p.x)), y0: Math.min(...f.map((p) => p.y)), y1: Math.max(...f.map((p) => p.y)) }
  // 거울 그림이라 왼쪽 · 오른쪽 볼 점의 차례가 바뀔 수 있다 — x 로 정한다
  const a = Math.min(f[LM.cheekR].x, f[LM.cheekL].x), b = Math.max(f[LM.cheekR].x, f[LM.cheekL].x)
  const turn = Math.max(-1, Math.min(1, (f[LM.noseTip].x - (a + b) / 2) / Math.max(1e-6, (b - a) / 2)))
  const score = (name: string) => shapes.find((s) => s.categoryName === name)?.score ?? 0
  const w = box.x1 - box.x0
  return {
    box, turn, crowd, smile: Math.max(score('mouthSmileLeft'), score('mouthSmileRight')), jaw: score('jawOpen'),
    parts: {
      brow: boxOf(f, [...LM.browUpR, ...LM.browLoR, ...LM.browUpL, ...LM.browLoL], w * 0.03, w * 0.015),
      eye: boxOf(f, [LM.eyeOutR, LM.eyeOutL, LM.eyeTopR, LM.eyeBotR, LM.eyeTopL, LM.eyeBotL], w * 0.04, w * 0.025),
      nose: boxOf(f, [LM.nasion, LM.alarR, LM.alarL, LM.subnasale], w * 0.03),
      mouth: boxOf(f, [LM.mouthR, LM.mouthL, LM.lipTop, LM.lipBot], w * 0.04, w * 0.03),
    },
  }
}

/** 얼굴을 찾을 때마다 — marks 는 478점(없으면 null, 잠깐 놓쳤으면 undefined), picture 는 바로 그 점을 잰 거울 그림(3:4). 화면이 이 그림을 그리면 선이 얼굴에서 떨어지지 않는다 */
export type OnMarks = (marks: Pt[] | null | undefined, picture: HTMLCanvasElement | null) => void

/** 지금 앞에 선 사람(가장 큰 얼굴) — 못 찾으면 null */
export function useLiveFace(element: () => HTMLVideoElement | null, active: boolean, ref: React.RefObject<LiveFace | null>, every = 150, onMarks?: OnMarks): LiveFace | null {
  const [face, setFace] = useState<LiveFace | null>(null)
  useEffect(() => {
    if (!active) return
    let alive = true
    let timer: number | undefined
    const c = document.createElement('canvas'); c.width = 360; c.height = 480
    const g = c.getContext('2d', { willReadFrequently: true })!
    // 보던 얼굴은 그 둘레만 크게 잘라 다시 본다 — 전체를 줄여 볼 때보다 윤곽이 2.5배 정확하고 걸리는 시간은 같다(lines-check.cjs)
    const near = document.createElement('canvas'); near.width = near.height = 512
    const ng = near.getContext('2d', { willReadFrequently: true })!
    // 재는 그림 — 화면도 이 그림을 그린다. 그리는 중인 것을 덮지 않게 두 장을 번갈아 쓴다
    const pads = [0, 1].map(() => document.createElement('canvas')); let flip = 0
    const hold = (video: HTMLVideoElement) => {
      const pad = pads[(flip ^= 1)], h = Math.round(Math.min(1440, video.videoHeight, video.videoWidth / KX_PHOTO_RATIO)), w = Math.round(h * KX_PHOTO_RATIO)
      if (pad.width !== w || pad.height !== h) { pad.width = w; pad.height = h }
      drawMirror(pad.getContext('2d')!, video, w, h)
      return pad
    }
    const closeUp = (pad: HTMLCanvasElement, b: Box, find: (c: HTMLCanvasElement) => FaceLandmarkerResult) => {
      const cw = pad.width, ch = pad.height
      const s = Math.max((b.x1 - b.x0) * cw, (b.y1 - b.y0) * ch) * 1.6, x = ((b.x0 + b.x1) / 2) * cw - s / 2, y = ((b.y0 + b.y1) / 2) * ch - s / 2
      ng.fillStyle = '#888'; ng.fillRect(0, 0, 512, 512)
      ng.drawImage(pad, x, y, s, s, 0, 0, 512, 512)
      const r = find(near); if (!r.faceLandmarks.length) return null
      const off = (f: Pt[]) => Math.hypot(f[LM.noseTip].x - 0.5, f[LM.noseTip].y - 0.5), i = r.faceLandmarks.reduce((a, f, k) => (off(f) < off(r.faceLandmarks[a]) ? k : a), 0)
      return { marks: r.faceLandmarks[i].map((p) => ({ x: (p.x * s + x) / cw, y: (p.y * s + y) / ch, z: ((p.z ?? 0) * s) / cw })) as Pt[], shapes: r.faceBlendshapes?.[i]?.categories ?? [] }
    }
    let missed = 0, turnNo = 0, crowd = false, seenAt = -1
    const tick = async () => {
      const began = performance.now()
      try {
        const video = element()
        if (video?.videoWidth) {
          const engine = await loadVision('faces')
          if (!alive) return
          // 여럿인지 · 누가 큰지는 다섯 번에 한 번 전체를 보고, 그 사이에는 보던 얼굴만 따라간다
          if (video.currentTime === seenAt) return
          seenAt = video.currentTime
          const pad = hold(video)
          const last = ref.current?.box
          if (last && turnNo++ % 5) {
            const seen = closeUp(pad, last, (x) => engine.detect(x))
            if (seen) { missed = 0; ref.current = liveOf(seen.marks, seen.shapes, crowd); setFace(ref.current); onMarks?.(seen.marks, pad); return }
          }
          g.drawImage(pad, 0, 0, c.width, c.height)
          const r = engine.detect(c)
          const areas = r.faceLandmarks.map((f) => { const b = boxOf(f, [LM.cheekR, LM.cheekL, LM.chin, LM.foreheadTop]); return (b.x1 - b.x0) * (b.y1 - b.y0) })
          // 보던 사람을 이어 본다 — 옆 사람이 1.2배는 커야 바꾼다(둘이 나란히 서면 왔다 갔다 하지 않게)
          const big = areas.indexOf(Math.max(...areas)), was = ref.current?.box
          const kept = was ? r.faceLandmarks.findIndex((f) => { const n = f[LM.noseTip]; return n.x > was.x0 && n.x < was.x1 && n.y > was.y0 && n.y < was.y1 }) : -1
          const pick = kept >= 0 && areas[big] < areas[kept] * 1.2 ? kept : big
          if (pick >= 0) {
            missed = 0; crowd = areas.some((a, i) => i !== pick && a > areas[pick] * 0.45)
            const wide = r.faceLandmarks[pick], sharp = closeUp(pad, liveOf(wide, [], crowd).box, (x) => engine.detect(x))
            const marks = sharp?.marks ?? wide
            ref.current = liveOf(marks, sharp?.shapes ?? r.faceBlendshapes?.[pick]?.categories ?? [], crowd); setFace(ref.current); onMarks?.(marks, pad)
          }
          // 한두 번 놓친 것은 넘어간다(깜빡임)
          else if (++missed >= 3) { ref.current = null; setFace(null); onMarks?.(null, null) }
          else onMarks?.(undefined, pad)
        }
      } catch (error) { console.warn('[face-value] 얼굴 찾기', error instanceof Error ? error.message : error) }
      finally { // 느린 기기에서도 그릴 틈을 남긴다 — 재는 데 걸린 시간의 절반은 쉰다
        const took = performance.now() - began; if (alive) timer = window.setTimeout(tick, Math.max(every < 100 ? 8 : 40, took / 2, every - took)) }
    }
    void tick()
    return () => { alive = false; window.clearTimeout(timer); ref.current = null; setFace(null); onMarks?.(null, null) }
  }, [active, element, ref, every, onMarks])
  return face
}

// ───────── 찍은 사진 ─────────

export interface FaceShot {
  /** 배경을 지운 사진(흰 바탕) */
  photo: HTMLCanvasElement
  scan: FaceScan
  /** 사진 픽셀 ÷ 잰 픽셀 */
  k: number
  /** 배경 자리(불투명 = 배경) — 분할 엔진이 없으면 null */
  mask: HTMLCanvasElement | null
}

/** 배경을 희게 — 사람만 남긴다. 분할 엔진이 없으면 원본 그대로 */
export async function cutOut(src: HTMLCanvasElement, onMask?: (mask: HTMLCanvasElement) => void): Promise<HTMLCanvasElement> {
  const out = document.createElement('canvas'); out.width = src.width; out.height = src.height
  const g = out.getContext('2d', { willReadFrequently: true })!
  g.drawImage(src, 0, 0)
  try {
    const seg = (await loadVision('hair')).segment(src)
    const mask = seg.confidenceMasks?.[0]
    if (mask) {
      const bg = mask.getAsFloat32Array(), m = document.createElement('canvas'); m.width = mask.width; m.height = mask.height
      const mg = m.getContext('2d')!, data = mg.createImageData(mask.width, mask.height)
      for (let i = 0; i < bg.length; i++) {
        data.data[i * 4] = data.data[i * 4 + 1] = data.data[i * 4 + 2] = 255
        data.data[i * 4 + 3] = Math.round(255 * Math.max(0, Math.min(1, (bg[i] - 0.35) / 0.3)))
      }
      mg.putImageData(data, 0, 0)
      g.imageSmoothingQuality = 'high'
      g.drawImage(m, 0, 0, out.width, out.height)
      seg.close()
      onMask?.(m)
    }
  } catch (error) { console.warn('[face-value] 배경 지우기', error instanceof Error ? error.message : error) }
  return out
}

export async function readShot(raw: HTMLCanvasElement): Promise<FaceShot | null> {
  const read = await scanFace(raw)
  if (!read) return null
  const scan = { ...read, measure: straighten(read.measure, read.marks) }
  let mask: HTMLCanvasElement | null = null
  const photo = await cutOut(soloPhoto(raw, scan) ?? raw, (m) => { mask = m })
  return { photo, scan, k: raw.width / scan.width, mask }
}

export type Crop = { x: number; y: number; w: number; h: number }

function landmarks({ scan, k }: FaceShot) {
  const P = (i: number) => ({ x: scan.marks[i].x * k, y: scan.marks[i].y * k })
  const ys = (ids: readonly number[]) => ids.map((i) => P(i).y)
  const left = Math.min(P(LM.cheekR).x, P(LM.cheekL).x), right = Math.max(P(LM.cheekR).x, P(LM.cheekL).x)
  const fw = right - left
  return {
    fw, left, right, cx: P(LM.glabella).x, nx: P(LM.subnasale).x, mx: P(LM.lipTop).x, chx: P(LM.chin).x,
    hair: scan.measure.points.hairline ? scan.measure.points.hairline.y * k : P(LM.foreheadTop).y - fw * 0.06,
    browTop: Math.min(...ys([...LM.browUpR, ...LM.browUpL])), browBot: Math.max(...ys([...LM.browLoR, ...LM.browLoL])),
    eyeTop: Math.min(...ys([LM.eyeTopR, LM.eyeTopL])), eyeBot: Math.max(...ys([LM.eyeBotR, LM.eyeBotL])),
    nasion: P(LM.nasion).y, sub: P(LM.subnasale).y, lipTop: P(LM.lipTop).y, lipBot: P(LM.lipBot).y, chin: P(LM.chin).y,
  }
}

/** 결과지 칸마다 크게 넣을 자리 */
export function bandCrop(shot: FaceShot, band: FaceBand): Crop {
  const m = landmarks(shot), f = m.fw
  const at = (cx: number, half: number, y0: number, y1: number): Crop => ({ x: cx - half, y: y0, w: half * 2, h: y1 - y0 })
  switch (band) {
    case 'forehead': return at((m.left + m.right) / 2, f * 0.6, m.hair - f * 0.16, m.browTop + f * 0.02)
    case 'brow': return at((m.left + m.right) / 2, f * 0.5, m.browTop - f * 0.07, m.browBot + f * 0.01)
    case 'glabella': return at(m.cx, f * 0.22, m.browTop - f * 0.06, m.eyeTop - f * 0.02)
    case 'eye': return at((m.left + m.right) / 2, f * 0.5, m.eyeTop - f * 0.07, m.eyeBot + f * 0.08)
    case 'nose': return at(m.nx, f * 0.32, m.nasion + f * 0.08, m.sub + f * 0.07)
    case 'philtrum': return at(m.nx, f * 0.3, m.sub - f * 0.07, m.lipTop + f * 0.06)
    case 'mouth': return at(m.mx, f * 0.36, m.lipTop - f * 0.07, m.lipBot + f * 0.07)
    case 'chin': return at(m.chx, f * 0.5, m.lipBot + f * 0.01, m.chin + f * 0.09)
  }
}

/** 화면에서 얼굴이 종이처럼 늘어나는 여섯 조각 — 빈틈없이 이어진다 */
export const SLICES = ['이마', '눈썹', '눈', '코', '입', '턱'] as const
/** 조각마다 옆에 적는 잰 값 */
export function scanReads(shot: FaceShot): string[] {
  const v = shot.scan.measure.values
  return [
    v.upper != null ? `얼굴의 ${Math.round(v.upper * 100)}%` : '머리카락에 가림', v.browTilt != null ? `꼬리 ${v.browTilt.toFixed(1)}°` : '재는 중',
    v.eyeTilt != null ? `꼬리 ${v.eyeTilt.toFixed(1)}°` : '재는 중', v.noseW != null ? `눈 사이의 ${v.noseW.toFixed(2)}배` : '재는 중',
    v.mouthW != null ? `눈동자 사이의 ${v.mouthW.toFixed(2)}배` : '웃는 입', v.jawCheek != null ? `광대의 ${Math.round(v.jawCheek * 100)}%` : '재는 중',
  ]
}
export function sliceCrops(shot: FaceShot): Crop[] {
  const m = landmarks(shot), f = m.fw
  const x = (m.left + m.right) / 2 - f * 0.72, w = f * 1.44
  const cut = [m.hair - f * 0.34, m.browTop - f * 0.03, (m.browBot + m.eyeTop) / 2, m.eyeBot + f * 0.06, (m.sub * 2 + m.lipTop) / 3, m.lipBot + f * 0.04, m.chin + f * 0.16]
  return SLICES.map((_, i) => ({ x, y: cut[i], w, h: cut[i + 1] - cut[i] }))
}

/** 얼굴 전체(머리 끝 ~ 목) — 결과지 머리 그림 */
export function headCrop(shot: FaceShot, ratio: number): Crop {
  const m = landmarks(shot), f = m.fw
  const w = f * 1.7, h = w * ratio
  return { x: (m.left + m.right) / 2 - w / 2, y: (m.hair + m.chin) / 2 - h * 0.52, w, h }
}

export function cropCanvas(photo: HTMLCanvasElement, c: Crop, w: number): HTMLCanvasElement {
  const out = document.createElement('canvas'); out.width = Math.round(w); out.height = Math.max(1, Math.round((c.h / c.w) * w))
  const g = out.getContext('2d', { willReadFrequently: true })!
  g.fillStyle = '#fff'; g.fillRect(0, 0, out.width, out.height)
  g.imageSmoothingQuality = 'high'
  g.drawImage(photo, c.x, c.y, c.w, c.h, 0, 0, out.width, out.height)
  return out
}
