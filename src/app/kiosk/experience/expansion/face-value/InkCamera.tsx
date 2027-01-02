'use client'

// 거울을 1비트 잉크로 — 카메라를 감열지에 찍힌 것처럼 검은 점으로만 그린다. 점 자리를 고정한 무늬(8×8)라 움직여도 지글거리지 않는다.

import { useEffect, useRef, type ReactNode } from 'react'
import { drawMirror, type Box, type LiveFace } from './fv-face'

const BAYER = (() => {
  let m = [[0]]
  for (let n = 0; n < 3; n++) {
    const s = m.length, next = Array.from({ length: s * 2 }, () => new Array<number>(s * 2).fill(0))
    for (let y = 0; y < s; y++) for (let x = 0; x < s; x++) { const v = m[y][x] * 4; next[y][x] = v; next[y][x + s] = v + 2; next[y + s][x] = v + 3; next[y + s][x + s] = v + 1 }
    m = next
  }
  return m.map((row) => row.map((v) => (v + 0.5) / 64))
})()

const W = 252, H = 336

export function InkCamera({ element, live, marks = [], children }: {
  element: () => HTMLVideoElement | null
  live: React.RefObject<LiveFace | null>
  /** 형광펜을 칠할 부위 */
  marks?: { key: string; box: Box }[]
  children?: ReactNode
}) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const out = canvas.current
    if (!out) return
    const src = document.createElement('canvas'); src.width = W; src.height = H
    const sg = src.getContext('2d', { willReadFrequently: true })!, og = out.getContext('2d')!
    const ink = og.createImageData(W, H), lum = new Float32Array(W * H)
    let raf = 0, last = 0, lo = 40, hi = 200
    // 사람 둘레 타원(부드럽게 따라간다) — 바깥은 종이로 바랜다
    const oval = { x: 0.5, y: 0.45, w: 0.5, on: 0 }
    const draw = (now: number) => {
      raf = requestAnimationFrame(draw)
      if (now - last < 45) return
      last = now
      const video = element()
      if (!video?.videoWidth) return
      drawMirror(sg, video, W, H)
      const px = sg.getImageData(0, 0, W, H).data, hist = new Uint32Array(256)
      for (let i = 0; i < lum.length; i++) { const v = 0.299 * px[i * 4] + 0.587 * px[i * 4 + 1] + 0.114 * px[i * 4 + 2]; lum[i] = v; hist[v | 0]++ }
      let acc = 0, a = 0, b = 255
      for (let v = 0; v < 256; v++) { acc += hist[v]; if (acc > lum.length * 0.04) { a = v; break } }
      acc = 0
      for (let v = 255; v >= 0; v--) { acc += hist[v]; if (acc > lum.length * 0.12) { b = v; break } }
      const f = live.current
      // 밝기는 얼굴이 있을 때만 맞춘다 — 민무늬 벽만 비칠 때 맞추면 벽 전체가 새까매진다
      if (f) { lo += (a - lo) * 0.12; hi += (Math.max(a + 40, b) - hi) * 0.12 }
      if (f) { const k = 0.25; oval.x += ((f.box.x0 + f.box.x1) / 2 - oval.x) * k; oval.y += ((f.box.y0 + f.box.y1) / 2 - oval.y) * k; oval.w += (f.box.x1 - f.box.x0 - oval.w) * k }
      oval.on += ((f ? 1 : 0) - oval.on) * 0.12
      const cx = oval.x * W, cy = oval.y * H, rx = oval.w * W
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
        const i = y * W + x
        let v = Math.pow(Math.max(0, Math.min(1, (lum[i] - lo) / (hi - lo))), 0.85)
        // 머리는 타원, 어깨 아래로는 넓어진다
        const dy = y - cy, spread = dy > rx * 0.7 ? 1 + (dy - rx * 0.7) / rx : 1
        const d = Math.hypot((x - cx) / (rx * 0.98 * spread), dy > 0 ? dy / (rx * 3) : dy / (rx * 1.25))
        const fade = Math.max(0, Math.min(1, (d - 0.8) / 0.35)) * oval.on
        v = v + (1.05 - v) * fade
        // 아래 끝은 종이로 풀어 준다
        v += Math.max(0, (y / H - 0.86) / 0.14) * 1.1
        ink.data[i * 4] = ink.data[i * 4 + 1] = 17; ink.data[i * 4 + 2] = 20
        ink.data[i * 4 + 3] = v < BAYER[y & 7][x & 7] ? 255 : 0
      }
      og.putImageData(ink, 0, 0)
    }
    raf = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(raf)
  }, [element, live])
  return (
    <div className="fv-ink">
      {marks.map(({ key, box }) => (
        <i key={key} className="fv-marker" style={{ left: `${box.x0 * 100}%`, top: `${box.y0 * 100}%`, width: `${(box.x1 - box.x0) * 100}%`, height: `${(box.y1 - box.y0) * 100}%` }} />
      ))}
      <canvas ref={canvas} width={W} height={H} />
      {children}
    </div>
  )
}
