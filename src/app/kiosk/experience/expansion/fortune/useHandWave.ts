'use client'

// 웹캠 손 흔들기(관리자 설정 「손 흔들기」 · 미리보기 ?wave=1) — kx-vision 의 손 특징점(MediaPipe HandLandmarker, 네일과 같은 모델 7.8MB · 엔진 9.5MB)으로
// 손바닥 가운데(특징점 9)의 좌우 위치를 초당 6~7번 읽어, 방향이 바뀔 때마다(한 번에 화면 폭 7% 이상 움직였으면) 한 번 흔든 것으로 센다.
// 영상은 기기 안에서만 보고 찍거나 올리지 않는다. 첫 화면에 있는 동안만 카메라를 켠다(손님이 뽑으면 끈다).
// 무게: 엔진 · 모델을 받아 두면(첫 화면에서 천천히) 한 번 읽는 데 매장 PC 에서 30~60ms — 그래서 매 프레임이 아니라 150ms 마다.

import { useEffect, useRef, useState } from 'react'
import { loadVision, preloadVision } from '../../kx-vision'

export type WaveState = 'off' | 'loading' | 'ready' | 'error'

const EVERY_MS = 150
const SWING = 0.07

export function useHandWave(active: boolean, onSwing: (strength: number) => void): { state: WaveState; seen: boolean; attach: (el: HTMLVideoElement | null) => void } {
  const [state, setState] = useState<WaveState>('loading')
  const [seen, setSeen] = useState(false)
  const video = useRef<HTMLVideoElement | null>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const swing = useRef(onSwing)
  useEffect(() => { swing.current = onSwing }, [onSwing])

  // 꺼져 있어도 첫 화면에서 파일만 천천히 받아 둔다(켜는 순간 빨리 준비되게) — 켜진 경우에만
  useEffect(() => {
    if (!active) return
    const stop = preloadVision('hand')
    return stop
  }, [active])

  useEffect(() => {
    if (!active) return
    let alive = true
    let stream: MediaStream | null = null
    let timer: number | undefined
    void (async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 640 }, height: { ideal: 480 } }, audio: false })
        if (!alive) { stream.getTracks().forEach((t) => t.stop()); return }
        streamRef.current = stream
        const el = video.current
        if (el) { el.srcObject = stream; void el.play().catch(() => {}) }
        const hands = await loadVision('hand')
        if (!alive) return
        setState('ready')
        let lastX: number | null = null, dir = 0, from = 0, lastSeen = false
        const tick = () => {
          if (!alive) return
          const v = video.current
          if (v && v.readyState >= 2 && v.videoWidth) {
            try {
              const found = hands.detect(v).landmarks[0]
              const now = Boolean(found)
              if (now !== lastSeen) { lastSeen = now; setSeen(now) }
              if (found) {
                const x = found[9].x
                if (lastX !== null) {
                  const d = Math.sign(x - lastX)
                  if (d && dir && d !== dir) {
                    // 방향이 바뀌었다 — 이번 한 번의 폭이 충분하면 흔든 것
                    const amp = Math.abs(lastX - from)
                    if (amp >= SWING) swing.current(Math.min(1.6, amp / 0.18))
                    from = lastX
                  }
                  if (d) dir = d
                } else from = x
                lastX = x
              } else { lastX = null; dir = 0 }
            } catch { /* 이번 한 장은 건너뛴다 */ }
          }
          timer = window.setTimeout(tick, EVERY_MS)
        }
        tick()
      } catch (error) {
        console.warn('[kiosk] 손 흔들기를 켜지 못했어요:', error)
        if (alive) setState('error')
      }
    })()
    return () => {
      alive = false
      window.clearTimeout(timer)
      stream?.getTracks().forEach((t) => t.stop())
      streamRef.current = null
      if (video.current) video.current.srcObject = null
      setSeen(false)
      setState('loading')
    }
  }, [active])

  const attach = (el: HTMLVideoElement | null) => {
    video.current = el
    if (el && streamRef.current && el.srcObject !== streamRef.current) { el.srcObject = streamRef.current; void el.play().catch(() => {}) }
  }
  return { state: active ? state : 'off', seen: active && seen, attach }
}
