'use client'

// 손금 촬영 — 실시간 손 따라 그리기(2026-12-08 사용자 지시: 손금이 잘 찍히게 손 모양을 실시간으로).
// 카메라 화면을 초당 약 12번 MediaPipe 손 모델(21점)에 넣어, 손 뼈대를 금실처럼 카메라 위에 그리고 상태(손 없음 · 멀다 · 손가락 모음 · 손등 · 좋음)를 알린다.
// 엔진은 찍은 사진을 읽는 것과 같은 것(kx-vision 'hand', IMAGE 모드)을 같이 쓴다 — 두 벌 올리지 않는다. 화면은 기기 안에서만 본다.

import { useEffect, useRef } from 'react'
import type { HandLandmarker } from '@mediapipe/tasks-vision'
import { loadVision } from '@/app/kiosk/experience/kx-vision'

export type HandState = 'none' | 'far' | 'closed' | 'back' | 'ok'

export const HAND_STATE_TEXT: Record<HandState, string> = {
  none: '손바닥을 카메라에 보여 주세요',
  far: '손을 조금 더 가까이 보여 주세요',
  closed: '손가락을 활짝 펴 주세요',
  back: '손바닥이 보이게 돌려 주세요',
  ok: '좋아요, 손금이 잘 보여요',
}

interface Pt { x: number; y: number }

/** 뼈대 — 손목(0)에서 손가락 끝까지 다섯 줄 + 손바닥 가로줄 */
const FINGERS = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20]]
const KNUCKLES = [5, 9, 13, 17]
const PALM = [0, 1, 5, 9, 13, 17]

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * 점(0~1 · 화면 비율)과 손 방향으로 상태를 정한다.
 * 손바닥 · 손등: 손목 → 검지 뿌리, 손목 → 새끼 뿌리 외적의 부호는 손바닥이냐 손등이냐로, 왼손이냐 오른손이냐로 뒤집힌다.
 * 사진을 거울로 뒤집으면 MediaPipe 의 왼손 · 오른손 이름과 외적 부호가 함께 뒤집혀 둘의 짝은 그대로다.
 * 실제 손바닥 사진(왼손 · 오른손 둘 다)에서 '오른손'이면 외적 < 0, '왼손'이면 외적 > 0 이었다(2026-12-08 사용자 화면으로 잼) — 짝이 반대면 손등.
 */
export function handStateOf(marks: Pt[], right: boolean, aspect: number): HandState {
  const p = marks.map((m) => ({ x: m.x * aspect, y: m.y }))
  const span = dist(p[0], p[9])
  if (span < 0.12) return 'far'
  const v1 = { x: p[5].x - p[0].x, y: p[5].y - p[0].y }, v2 = { x: p[17].x - p[0].x, y: p[17].y - p[0].y }
  const cross = v1.x * v2.y - v1.y * v2.x
  // 옆으로 선 손(외적이 아주 작다)은 손바닥 · 손등을 가리지 않는다
  if (Math.abs(cross) > span * span * 0.08 && right === cross > 0) return 'back'
  const open = [[6, 8], [10, 12], [14, 16], [18, 20]].filter(([pip, tip]) => dist(p[0], p[tip]) > dist(p[0], p[pip]) * 1.15).length
  return open >= 3 ? 'ok' : 'closed'
}

export function HandTrack({ source, mirrored, onState, goodColor }: {
  /** 지금 카메라 화면 — 웹캠 video 또는 DSLR 라이브뷰 canvas */
  source: () => HTMLVideoElement | HTMLCanvasElement | null
  /** 웹캠은 CSS 로 거울처럼 보이므로 그림도 같이 뒤집는다(DSLR 캔버스는 이미 거울) */
  mirrored: boolean
  onState: (state: HandState | null) => void
  /** 좋은 상태의 손 선 색 — 기본 금빛. SBS 로봇 쇼는 「손이 초록색이 되면」이라 말해서 초록(얼굴선과 같은 색) */
  goodColor?: string
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const report = useRef(onState)
  useEffect(() => { report.current = onState })
  const color = useRef(goodColor)
  useEffect(() => { color.current = goodColor })

  useEffect(() => {
    let alive = true, raf = 0, engine: HandLandmarker | null = null
    let next = 0, gap = 80
    let shown: Pt[] | null = null, target: Pt[] | null = null, lastSeen = 0, glow = 0
    let held: HandState | null = null, pending: HandState | null = null, runs = 0
    const work = document.createElement('canvas')

    loadVision('hand').then((made) => { if (alive) engine = made }).catch((cause) => console.warn('[booth] 손 모델을 불러오지 못했어요:', cause))

    const settle = (state: HandState) => {
      // 같은 상태가 세 번 이어져야 바꾼다 — 글이 깜빡이지 않게
      if (state === pending) runs++
      else { pending = state; runs = 1 }
      if (runs >= 3 && held !== state) { held = state; report.current(state) }
    }

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame)
      const src = source(), canvas = canvasRef.current
      if (!src || !canvas) return
      const w = src instanceof HTMLVideoElement ? src.videoWidth : src.width
      const h = src instanceof HTMLVideoElement ? src.videoHeight : src.height
      if (!w || !h || (src instanceof HTMLVideoElement && src.readyState < 2)) return
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h }

      if (engine && now >= next) {
        // 긴 변 480 으로 줄여서 본다 — 모델 입력은 어차피 작고, 1080p 영상과 같이 돌아도 화면이 버벅이지 않게
        const k = 480 / Math.max(w, h)
        work.width = Math.round(w * k); work.height = Math.round(h * k)
        work.getContext('2d')!.drawImage(src, 0, 0, work.width, work.height)
        const t0 = performance.now()
        try {
          const found = engine.detect(work)
          const marks = found.landmarks[0]
          if (marks) {
            target = marks.map((m) => ({ x: m.x, y: m.y }))
            lastSeen = now
            const right = (found.handedness[0]?.[0]?.categoryName ?? 'Right') === 'Right'
            settle(handStateOf(target, right, w / h))
          } else if (now - lastSeen > 300) { target = null; settle('none') }
        } catch { /* 한 프레임 놓쳐도 다음에 */ }
        // 느린 기기는 덜 자주 — 한 번 보는 데 걸린 시간의 두 배는 쉰다
        gap = Math.max(80, (performance.now() - t0) * 2)
        next = now + gap
      }

      // 점은 부드럽게 따라간다(지난 자리 → 새 자리 35%)
      if (target) shown = shown ? shown.map((s, i) => ({ x: s.x + (target![i].x - s.x) * 0.35, y: s.y + (target![i].y - s.y) * 0.35 })) : target.map((t) => ({ ...t }))
      glow += ((target ? 1 : 0) - glow) * 0.15
      const g = canvas.getContext('2d')!
      g.clearRect(0, 0, w, h)
      if (!shown || glow < 0.02) { if (!target) shown = null; return }
      draw(g, shown.map((s) => ({ x: s.x * w, y: s.y * h })), h, glow, held === 'ok', color.current)
    }
    raf = requestAnimationFrame(frame)
    return () => { alive = false; cancelAnimationFrame(raf); report.current(null) }
  }, [source])

  return <canvas ref={canvasRef} className="pg-hand" data-mirrored={mirrored || undefined} aria-hidden="true" />
}

/** 금실 뼈대 — 손바닥은 옅게 채우고, 손가락은 빛나는 실, 마디는 작은 매듭 */
function draw(g: CanvasRenderingContext2D, p: Pt[], h: number, alpha: number, good: boolean, goodColor = '#ffd27a') {
  const line = h * 0.007
  g.save()
  g.globalAlpha = alpha
  g.lineCap = 'round'; g.lineJoin = 'round'

  g.beginPath()
  PALM.forEach((i, n) => (n ? g.lineTo(p[i].x, p[i].y) : g.moveTo(p[i].x, p[i].y)))
  g.closePath()
  g.fillStyle = good ? 'rgba(255, 214, 150, 0.22)' : 'rgba(255, 236, 205, 0.12)'
  g.fill()

  const color = good ? goodColor : 'rgba(255, 240, 215, 0.9)'
  g.shadowColor = good ? (goodColor === '#ffd27a' ? 'rgba(255, 190, 90, 0.95)' : goodColor) : 'rgba(255, 220, 170, 0.6)'
  g.shadowBlur = line * (good ? 4 : 2.5)
  g.strokeStyle = color
  g.lineWidth = line
  for (const chain of [...FINGERS, KNUCKLES]) {
    g.beginPath()
    chain.forEach((i, n) => (n ? g.lineTo(p[i].x, p[i].y) : g.moveTo(p[i].x, p[i].y)))
    g.stroke()
  }
  g.shadowBlur = line * 2
  g.fillStyle = color
  for (let i = 0; i < p.length; i++) {
    g.beginPath()
    g.arc(p[i].x, p[i].y, line * ([4, 8, 12, 16, 20].includes(i) ? 1.5 : 1.1), 0, Math.PI * 2)
    g.fill()
  }
  g.restore()
}

/** 손바닥 자리 안내 — 점선 손 윤곽(화면에 보이는 모습 = 거울, 엄지 오른쪽 · 손가락을 편 손). 얼굴 타원 대신(2026-12-08 사용자 지시) */
const PALM_GUIDE = 'M 76 248 C 70 222 56 190 55.1 132.1 L 30.4 90.9 A 9.0 9.0 0 0 1 45.8 81.6 L 70.5 122.8 Q 76.1 123.8 75.1 108.1 L 61.8 45.5 A 10.0 10.0 0 0 1 81.3 41.3 L 94.7 103.9 Q 98.1 110.7 100.2 99.5 L 105.2 27.7 A 10.5 10.5 0 0 1 126.2 29.1 L 121.2 101.0 Q 121.4 113.3 125.4 108.0 L 146.6 49.7 A 10.0 10.0 0 0 1 165.4 56.6 L 144.2 114.8 C 141.2 144.8 118.9 164.2 132.9 158.2 L 175.4 125.0 A 12.0 12.0 0 0 1 190.2 143.9 L 147.6 177.1 C 143.6 199.1 144 228 140 248'

export function PalmGuide() {
  return (
    <div className="pg-guide pg-guide--hand" aria-hidden="true">
      <svg viewBox="0 0 210 250"><path d={PALM_GUIDE} /></svg>
    </div>
  )
}
