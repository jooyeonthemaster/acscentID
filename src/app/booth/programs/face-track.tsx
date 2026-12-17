'use client'

// 관상 촬영 — 실시간 얼굴 따라 보기(2026-12-08 사용자 지시: 정면을 보고 있으면 초록색으로 올바른 자세라고 알려 준다).
// 카메라 화면을 초당 약 10번 MediaPipe 얼굴 모델(478점 · 표정 · 자세 행렬)에 넣어, 얼굴 둘레 · 눈썹 · 눈 · 코 · 입을 가는 선으로 카메라 위에 그리고
// 상태(얼굴 없음 · 멀다 · 가깝다 · 가운데 아님 · 고개 돌림 · 기울임 · 웃음 · 눈 감음 · 좋음)를 알린다.
// 자세 · 표정 기준은 찍은 뒤 다시 찍기를 권하는 기준(face-measure GATE)과 같다 — 초록이면 찍은 뒤 「다시 찍어 주세요」가 나오지 않는다.
// 엔진은 찍은 사진을 읽는 것과 같은 것(kx-vision 'faces', IMAGE 모드)을 같이 쓴다. 화면은 기기 안에서만 본다.

import { useEffect, useRef } from 'react'
import type { FaceLandmarker, HandLandmarker } from '@mediapipe/tasks-vision'
import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { GATE, handOnFace, poseOf, type Pt } from '@/lib/booth/programs/face-measure'

export type FaceState = 'none' | 'far' | 'near' | 'off' | 'hand' | 'turned' | 'tilted' | 'smile' | 'blink' | 'ok'

export const FACE_STATE_TEXT: Record<FaceState, string> = {
  none: '얼굴을 타원 안에 맞춰 주세요',
  far: '조금 더 가까이 와 주세요',
  near: '조금 뒤로 물러나 주세요',
  off: '얼굴을 타원 가운데로 옮겨 주세요',
  hand: '손을 얼굴에서 내려 주세요',
  turned: '고개를 카메라 정면으로 돌려 주세요',
  tilted: '고개를 똑바로 세워 주세요',
  smile: '입을 편히 다물어 주세요',
  blink: '눈을 떠 주세요',
  ok: '좋아요, 정면이에요 · 이대로 찍어요',
}

/** 그릴 선 — 얼굴 둘레 · 눈썹 · 눈 · 콧마루 · 입(face-chart.ts 와 같은 차례) */
const LINES: { pts: number[]; closed: boolean }[] = [
  { pts: [10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109], closed: true },
  { pts: [70, 63, 105, 66, 107], closed: false },
  { pts: [336, 296, 334, 293, 300], closed: false },
  { pts: [33, 7, 163, 144, 145, 153, 154, 155, 133, 173, 157, 158, 159, 160, 161, 246], closed: true },
  { pts: [263, 249, 390, 373, 374, 380, 381, 382, 362, 398, 384, 385, 386, 387, 388, 466], closed: true },
  { pts: [168, 6, 197, 195, 5, 4], closed: false },
  { pts: [61, 146, 91, 181, 84, 17, 314, 405, 321, 375, 291, 409, 270, 269, 267, 0, 37, 39, 40, 185], closed: true },
]

/** 화면마다 다른 안내 타원 — w 는 칸 너비 비율, cy 는 타원 가운데의 칸 높이 비율. 없으면 programs.css .pg-guide 자리 */
export type GuideOval = { w: number; cy: number }

/** 안내 타원(programs.css .pg-guide i — 카메라 칸 너비의 30%, 3:4, 가운데에서 너비 3% 위) 안에서 얼굴 자리 · 크기를 본다. 점은 칸 비율(0~1) */
export function faceStateOf(p: Pt[], box: { w: number; h: number }, blend: Record<string, number>, matrix: ArrayLike<number> | null, oval?: GuideOval): FaceState {
  const px = p.map((q) => ({ x: q.x * box.w, y: q.y * box.h, z: (q.z ?? 0) * box.w }))
  const ovalW = box.w * (oval?.w ?? 0.3), ovalH = ovalW * 4 / 3
  const ox = box.w / 2, oy = oval ? box.h * oval.cy : box.h / 2 - box.w * 0.03
  const faceW = Math.hypot(px[454].x - px[234].x, px[454].y - px[234].y)
  // 크기는 넉넉히 — 타원보다 조금 커도 재는 데 문제없다(너무 작거나 화면을 꽉 채울 때만 알린다)
  if (faceW < ovalW * 0.5) return 'far'
  if (faceW > ovalW * 1.9) return 'near'
  const cx = (px[234].x + px[454].x) / 2, cy = (px[10].y + px[152].y) / 2
  if (Math.abs(cx - ox) > Math.max(ovalW, faceW) * 0.32 || Math.abs(cy - oy) > Math.max(ovalH, faceW * 4 / 3) * 0.28) return 'off'
  const pose = poseOf(px, matrix)
  if (Math.abs(pose.yaw) > GATE.yaw || Math.abs(pose.pitch) > GATE.pitch) return 'turned'
  if (Math.abs(pose.roll) > GATE.roll) return 'tilted'
  if (Math.max(blend.mouthSmileLeft ?? 0, blend.mouthSmileRight ?? 0) > GATE.smile || (blend.jawOpen ?? 0) > GATE.jawOpen) return 'smile'
  if (Math.max(blend.eyeBlinkLeft ?? 0, blend.eyeBlinkRight ?? 0) > GATE.blink) return 'blink'
  return 'ok'
}

export function FaceTrack({ source, mirrored, onState, hands = false, oval }: {
  /** 지금 카메라 화면 — 웹캠 video 또는 DSLR 라이브뷰 canvas */
  source: () => HTMLVideoElement | HTMLCanvasElement | null
  /** 웹캠은 CSS 로 거울처럼 보이므로 그림도 같이 뒤집는다(DSLR 캔버스는 이미 거울) */
  mirrored: boolean
  onState: (state: FaceState | null) => void
  /** 얼굴 위의 손도 본다(손 모델을 같이 돌린다) — 손이 얼굴에 있으면 'hand' */
  hands?: boolean
  /** 안내 타원이 기본 자리(.pg-guide)와 다를 때 */
  oval?: GuideOval
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null)
  const report = useRef(onState)
  const ovalRef = useRef(oval)
  useEffect(() => { report.current = onState; ovalRef.current = oval })

  useEffect(() => {
    let alive = true, raf = 0, engine: FaceLandmarker | null = null, handEngine: HandLandmarker | null = null
    let next = 0, handNext = 0, handOn = false
    let shown: Pt[] | null = null, target: Pt[] | null = null, lastSeen = 0, glow = 0, good = 0
    let held: FaceState | null = null, pending: FaceState | null = null, runs = 0
    const work = document.createElement('canvas')

    loadVision('faces').then((made) => { if (alive) engine = made }).catch((cause) => console.warn('[booth] 얼굴 모델을 불러오지 못했어요:', cause))
    // 손 모델을 못 불러오면 손은 안 보고 예전처럼
    if (hands) loadVision('hand').then((made) => { if (alive) handEngine = made }).catch((cause) => console.warn('[booth] 손 모델을 불러오지 못했어요:', cause))

    const settle = (state: FaceState) => {
      // 같은 상태가 세 번 이어져야 바꾼다 — 글 · 색이 깜빡이지 않게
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
        // 긴 변 480 으로 줄여서 본다 — 1080p 영상과 같이 돌아도 화면이 버벅이지 않게
        const k = 480 / Math.max(w, h)
        work.width = Math.round(w * k); work.height = Math.round(h * k)
        work.getContext('2d')!.drawImage(src, 0, 0, work.width, work.height)
        const t0 = performance.now()
        try {
          const found = engine.detect(work)
          // 가장 큰 얼굴
          const faces = found.faceLandmarks
          let pick = -1, best = 0
          faces.forEach((f, i) => { const s = Math.abs(f[454].x - f[234].x); if (s > best) { best = s; pick = i } })
          if (pick >= 0) {
            target = faces[pick].map((m) => ({ x: m.x, y: m.y, z: m.z }))
            lastSeen = now
            // 보이는 칸(object-fit: cover 로 잘린 카메라 칸) 비율로 바꿔 타원과 견준다
            const cw = canvas.clientWidth || w, ch = canvas.clientHeight || h
            const s = Math.max(cw / w, ch / h), dx = (w * s - cw) / 2, dy = (h * s - ch) / 2
            const seen = target.map((m) => ({ x: (m.x * w * s - dx) / cw, y: (m.y * h * s - dy) / ch, z: m.z }))
            const blend: Record<string, number> = {}
            for (const c of found.faceBlendshapes?.[pick]?.categories ?? []) blend[c.categoryName] = c.score
            // 손은 0.2초마다(같은 줄인 그림) — 얼굴이 멀거나 가운데가 아니면 그 안내가 먼저
            if (handEngine && now >= handNext) {
              handNext = now + 200
              try { handOn = handOnFace(target, handEngine.detect(work).landmarks) } catch { handOn = false }
            }
            const st = faceStateOf(seen, { w: cw, h: ch }, blend, found.facialTransformationMatrixes?.[pick]?.data ?? null, ovalRef.current)
            settle(handOn && st !== 'far' && st !== 'near' && st !== 'off' ? 'hand' : st)
          } else if (now - lastSeen > 300) { target = null; settle('none') }
        } catch { /* 한 프레임 놓쳐도 다음에 */ }
        // 느린 기기는 덜 자주 — 한 번 보는 데 걸린 시간의 두 배는 쉰다
        next = now + Math.max(90, (performance.now() - t0) * 2)
      }

      // 점은 부드럽게 따라간다(지난 자리 → 새 자리 35%), 초록은 서서히
      if (target) shown = shown ? shown.map((q, i) => ({ x: q.x + (target![i].x - q.x) * 0.35, y: q.y + (target![i].y - q.y) * 0.35 })) : target.map((t) => ({ ...t }))
      glow += ((target ? 1 : 0) - glow) * 0.15
      good += ((held === 'ok' ? 1 : 0) - good) * 0.12
      const g = canvas.getContext('2d')!
      g.clearRect(0, 0, w, h)
      if (!shown || glow < 0.02) { if (!target) shown = null; return }
      draw(g, shown.map((q) => ({ x: q.x * w, y: q.y * h })), h, glow, good)
    }
    raf = requestAnimationFrame(frame)
    return () => { alive = false; cancelAnimationFrame(raf); report.current(null) }
  }, [source, hands])

  return <canvas ref={canvasRef} className="pg-hand pg-face-track" data-mirrored={mirrored || undefined} aria-hidden="true" />
}

/** 가는 선 — 맞춰 가는 동안은 흰 선, 정면이 잡히면 초록 */
function draw(g: CanvasRenderingContext2D, p: Pt[], h: number, alpha: number, good: number) {
  const line = h * 0.0035
  const mix = (a: number, b: number) => Math.round(a + (b - a) * good)
  const color = `rgb(${mix(255, 74)}, ${mix(250, 222)}, ${mix(240, 128)})`
  g.save()
  g.globalAlpha = alpha * (0.55 + 0.35 * good)
  g.lineCap = 'round'; g.lineJoin = 'round'
  g.strokeStyle = color
  g.lineWidth = line * (1 + good * 0.6)
  g.shadowColor = good > 0.5 ? 'rgba(60, 220, 120, 0.9)' : 'rgba(0, 0, 0, 0.35)'
  g.shadowBlur = line * (2 + good * 3)
  for (const { pts, closed } of LINES) {
    g.beginPath()
    pts.forEach((i, n) => (n ? g.lineTo(p[i].x, p[i].y) : g.moveTo(p[i].x, p[i].y)))
    if (closed) g.closePath()
    g.stroke()
  }
  g.restore()
}
