'use client'

// 「JIMFFLEX」 무대 카메라 — 매장 DSLR 브리지(src/lib/photobooth/dslr-bridge.ts, EDSDK 127.0.0.1:9120)가 있으면 그 라이브뷰 · 원본,
// 없으면 웹캠으로 미리 본다(프로그램 공용 use-camera.ts 와 같은 순서).
// 공용 훅과 다른 점 — 무대 카메라는 세로로 넣는다:
//   · 라이브뷰 · 원본을 설정한 각도(0 · 90 · 270, 시계 방향)로 돌려 세로 2:3 으로 자른다.
//   · 찍힌 사진은 거울로 뒤집지 않는다(빨간 백월의 CINEMA JEBERIA 글씨가 뒤집히지 않게). 라이브뷰만 설정으로 좌우 반전.
//   · 원본이 이미 세로로 오면(카메라가 EXIF 방향을 넣어 브라우저가 돌려 준 경우) 다시 돌리지 않는다.
// 라이브뷰는 늘 캔버스에 그린다 — 웹캠 · DSLR 이 같은 회전 · 자르기를 쓴다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { captureDslrStill, fetchDslrFrame, probeDslrBridge } from '@/lib/photobooth/dslr-bridge'
import { cameraVideoConstraint } from '@/lib/booth/device-prefs'
import type { JimffRotation } from '@/lib/booth/jimff/settings'

export type StageCameraState = 'starting' | 'ready' | 'error'

/** 인화 · 저장용 한 컷 크기(세로 2:3, 4×6 300dpi 의 한 면) */
export const SHOT_W = 1200
export const SHOT_H = 1800
/** 라이브뷰 캔버스(세로 2:3) */
const LIVE_W = 720
const LIVE_H = 1080
/** DSLR 라이브뷰가 이만큼 잇달아 안 오면 끊긴 것으로 */
const DSLR_FAIL_LIMIT = 40

/** src(가로 sw × 세로 sh)를 rotation 만큼 돌려 W×H 를 빈틈없이 채운다(가운데 자르기). mirror 는 돌린 뒤 화면 기준 좌우 반전 */
export function drawRotatedCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, W: number, H: number, rotation: JimffRotation, mirror = false) {
  const turned = rotation === 90 || rotation === 270
  const rw = turned ? sh : sw
  const rh = turned ? sw : sh
  const scale = Math.max(W / rw, H / rh)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.translate(W / 2, H / 2)
  if (mirror) ctx.scale(-1, 1)
  ctx.rotate((rotation * Math.PI) / 180)
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(src, (-sw * scale) / 2, (-sh * scale) / 2, sw * scale, sh * scale)
  ctx.restore()
}

export interface StageCamera {
  state: StageCameraState
  source: 'dslr' | 'webcam' | null
  /** DSLR 기종 · 웹캠 이름 */
  name: string | null
  error: string | null
  /** 라이브뷰를 그리는 캔버스 — 화면에 그대로 붙인다(세로 2:3) */
  liveRef: React.RefObject<HTMLCanvasElement | null>
  retry: () => void
  /** 지금 장면 한 컷(세로 2:3, SHOT_W×SHOT_H, 거울 아님) */
  still: () => Promise<HTMLCanvasElement>
}

const errorText = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return '카메라 권한이 꺼져 있어요.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '연결된 카메라를 찾지 못했어요.'
  if (name === 'NotReadableError') return '다른 프로그램이 카메라를 쓰고 있어요.'
  return '카메라를 켜지 못했어요.'
}

export function useStageCamera({ rotation, mirror }: { rotation: JimffRotation; mirror: boolean }): StageCamera {
  const liveRef = useRef<HTMLCanvasElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const viewRef = useRef({ rotation, mirror })
  useEffect(() => { viewRef.current = { rotation, mirror } }, [rotation, mirror])
  const [state, setState] = useState<StageCameraState>('starting')
  const [source, setSource] = useState<'dslr' | 'webcam' | null>(null)
  const [name, setName] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    let timer = 0
    let raf = 0
    let media: MediaStream | null = null
    const paint = (src: CanvasImageSource, sw: number, sh: number) => {
      const canvas = liveRef.current
      if (!canvas || !sw || !sh) return
      if (canvas.width !== LIVE_W) { canvas.width = LIVE_W; canvas.height = LIVE_H }
      const ctx = canvas.getContext('2d')
      if (ctx) drawRotatedCover(ctx, src, sw, sh, LIVE_W, LIVE_H, viewRef.current.rotation, viewRef.current.mirror)
    }
    ;(async () => {
      await Promise.resolve()
      if (!alive) return
      setState('starting'); setError(null); setSource(null); setName(null)
      const health = await probeDslrBridge()
      if (!alive) return
      if (health.connected) {
        setSource('dslr'); setName(health.model ?? 'Canon DSLR'); setState('ready')
        let fails = 0
        const loop = async () => {
          if (!alive) return
          try {
            const frame = await fetchDslrFrame()
            if (frame && alive) { paint(frame, frame.width, frame.height); fails = 0 }
            frame?.close()
          } catch {
            fails += 1
            if (fails === DSLR_FAIL_LIMIT && alive) { setError('DSLR 라이브뷰가 끊겼어요.'); setState('error') }
          }
          timer = window.setTimeout(loop, 60)
        }
        void loop()
        return
      }
      try {
        media = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...cameraVideoConstraint() }, audio: false })
        if (!alive) { media.getTracks().forEach((t) => t.stop()); return }
        const video = document.createElement('video')
        video.muted = true; video.playsInline = true; video.srcObject = media
        await video.play().catch(() => undefined)
        videoRef.current = video
        const track = media.getVideoTracks()[0]
        track?.addEventListener('ended', () => { if (alive) { setError('카메라 연결이 끊겼어요.'); setState('error') } })
        setSource('webcam'); setName(track?.label || '웹캠'); setState('ready')
        const loop = () => {
          if (!alive) return
          if (video.videoWidth) paint(video, video.videoWidth, video.videoHeight)
          raf = window.requestAnimationFrame(loop)
        }
        loop()
      } catch (cause) {
        if (!alive) return
        setError(errorText(cause)); setState('error')
      }
    })()
    return () => {
      alive = false
      window.clearTimeout(timer)
      window.cancelAnimationFrame(raf)
      media?.getTracks().forEach((t) => t.stop())
      if (videoRef.current) videoRef.current.srcObject = null
      videoRef.current = null
    }
  }, [attempt])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const still = useCallback(async () => {
    const out = document.createElement('canvas')
    out.width = SHOT_W; out.height = SHOT_H
    const ctx = out.getContext('2d')!
    const { rotation: rot, mirror: mir } = viewRef.current
    if (source === 'dslr') {
      try {
        const bitmap = await captureDslrStill(2400)
        // 이미 세로로 왔으면(EXIF 방향) 그대로, 가로로 왔으면 설정 각도만큼
        const turn: JimffRotation = bitmap.width > bitmap.height ? rot : 0
        drawRotatedCover(ctx, bitmap, bitmap.width, bitmap.height, SHOT_W, SHOT_H, turn)
        bitmap.close()
        return out
      } catch (cause) {
        // 원본을 못 받으면 라이브뷰 한 장으로라도(손님 흐름이 멈추지 않게) — 거울로 그렸으면 되돌린다
        console.error('[jimff] DSLR 원본 실패 — 라이브뷰로 대신:', cause)
        const live = liveRef.current
        if (!live) throw cause
        drawRotatedCover(ctx, live, live.width, live.height, SHOT_W, SHOT_H, 0, mir)
        return out
      }
    }
    const video = videoRef.current
    if (!video || !video.videoWidth) throw new Error('카메라 화면이 아직 준비되지 않았어요.')
    drawRotatedCover(ctx, video, video.videoWidth, video.videoHeight, SHOT_W, SHOT_H, rot)
    return out
  }, [source])

  return { state, source, name, error, liveRef, retry, still }
}
