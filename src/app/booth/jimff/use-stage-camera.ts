'use client'

// 「JIMFFLEX」 무대 카메라 — 매장 DSLR 브리지(src/lib/photobooth/dslr-bridge.ts, EDSDK 127.0.0.1:9120)가 있으면 그 라이브뷰 · 원본,
// 없으면 웹캠으로 미리 본다(프로그램 공용 use-camera.ts 와 같은 순서).
// 공용 훅과 다른 점 — 무대 카메라는 세로로 넣는다:
//   · 라이브뷰 · 원본을 설정한 각도(0 · 90 · 270, 시계 방향)로 돌려 세로 2:3 으로 자른다.
//   · 찍힌 사진은 거울로 뒤집지 않는다(빨간 백월의 JIMFFLEX 글씨가 뒤집히지 않게). 라이브뷰만 설정으로 좌우 반전.
//   · 원본이 이미 세로로 오면(카메라가 EXIF 방향을 넣어 브라우저가 돌려 준 경우) 다시 돌리지 않는다.
// 라이브뷰는 늘 캔버스에 그린다 — 웹캠 · DSLR 이 같은 회전 · 자르기를 쓴다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { captureDslrStill, fetchDslrFrame, probeDslrBridge } from '@/lib/photobooth/dslr-bridge'
import { liveFaceBoxes } from '@/lib/booth/face-detect'
import { cameraVideoConstraint } from '@/lib/booth/device-prefs'
import type { JimffOrientation, JimffRotation } from '@/lib/booth/jimff/settings'

export type StageCameraState = 'starting' | 'ready' | 'error'

/** 인화 · 저장용 한 컷 크기(세로 2:3, 4×6 300dpi 의 한 면) — 사주 · 관상 얼굴 사진은 늘 이 크기 */
export const SHOT_W = 1200
export const SHOT_H = 1800
/** 세로 · 가로(설정 orientation, 2026-12-18)마다 — 한 컷 · 라이브뷰 · 얼굴 찾기 화면 크기. 가로는 3:2 */
export const DIMS: Record<JimffOrientation, { shot: [number, number]; live: [number, number]; track: [number, number] }> = {
  portrait: { shot: [SHOT_W, SHOT_H], live: [720, 1080], track: [480, 720] },
  landscape: { shot: [SHOT_H, SHOT_W], live: [1620, 1080], track: [720, 480] },
}
/** DSLR 라이브뷰가 이만큼 잇달아 안 오면 끊긴 것으로 */
const DSLR_FAIL_LIMIT = 40
/** 새 그림이 이만큼 안 오면 멈춘 것으로 · 안 됨이면 이만큼마다 저절로 다시 연결 */
const STALL_MS = 8000
const AUTO_RETRY_MS = 10_000
/** 막 연결했을 때는 라이브뷰가 켜지는 동안 더 기다린다 */
const START_GRACE_MS = 12_000

/** 확대해 보기(사주 · 관상) — k 배, x · y 는 화면 가운데에 올 자리(확대 전 화면 비율 0~1, 라이브뷰는 거울 반영 뒤) */
export interface StageZoom { k: number; x: number; y: number }
export const WIDE_VIEW: StageZoom = { k: 1, x: 0.5, y: 0.5 }
/** 확대한 화면이 원본 밖(빈 곳)을 보지 않게 */
export function clampView(v: StageZoom): StageZoom {
  const k = Math.max(1, v.k), m = 0.5 / k
  return { k, x: Math.min(1 - m, Math.max(m, v.x)), y: Math.min(1 - m, Math.max(m, v.y)) }
}

// 얼굴 따라 확대(2026-12-18 사용자: 「무대로 올라가세요」 뒤 카메라가 갑자기 커진다) — 고정 2배 대신 얼굴을 찾아 필요한 만큼만, 천천히.
/** 얼굴 폭(볼~볼)이 화면 폭에서 차지할 몫 — 안내 타원(폭 46%) 안에 들어오게 */
const FACE_FILL = 0.36
/** 얼굴 가운데가 올 높이 — 안내 타원 가운데(jimff-touch.css .jc-live-guide top 42%) */
const FACE_AT_Y = 0.42
/** 확대가 목표의 63% 까지 가는 시간 */
const EASE_MS = 420
/** 얼굴을 찾는 간격 · 얼굴이 이만큼 안 보이면 넓게 되돌림 */
const TRACK_MS = 200
const LOST_MS = 1500
/* 얼굴을 찾는 화면 크기(DIMS.track) — 무대 끝에 선 사람 얼굴도 잡히게 너무 줄이지 않는다 */

/** src(가로 sw × 세로 sh)를 rotation 만큼 돌려 W×H 를 빈틈없이 채운다(가운데 자르기). mirror 는 돌린 뒤 화면 기준 좌우 반전 */
export function drawRotatedCover(ctx: CanvasRenderingContext2D, src: CanvasImageSource, sw: number, sh: number, W: number, H: number, rotation: JimffRotation, mirror = false, zoom: StageZoom | null = null) {
  const turned = rotation === 90 || rotation === 270
  const rw = turned ? sh : sw
  const rh = turned ? sw : sh
  const z = zoom ? clampView(zoom) : WIDE_VIEW
  const scale = Math.max(W / rw, H / rh)
  ctx.save()
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  // 확대하면 (x, y) 자리가 화면 가운데로 온다
  ctx.translate(W / 2, H / 2)
  ctx.scale(z.k, z.k)
  ctx.translate((0.5 - z.x) * W, (0.5 - z.y) * H)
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
  /** 라이브뷰를 그리는 캔버스 — 화면에 그대로 붙인다(세로 2:3 · 가로 3:2) */
  liveRef: React.RefObject<HTMLCanvasElement | null>
  retry: () => void
  /** 지금 장면 한 컷(세로 1200×1800 · 가로 1800×1200, 거울 아님) */
  still: () => Promise<HTMLCanvasElement>
  /** still 과 같은 한 컷 + 같은 자리를 두 배 크기로(DSLR 일 때만, 웹캠은 null) — 첫 컷의 얼굴로 관상을 잰다(무대는 멀어 얼굴이 작다, 2026-12-20) */
  stillHi: () => Promise<{ shot: HTMLCanvasElement; hi: HTMLCanvasElement | null }>
  /** 지금 장면 전체(세로 2:3 · 가로 3:2, 원본 화소 그대로 — 큰 변 WIDE_EDGE 까지, 거울 아님). 사주 · 관상이 여기서 얼굴 둘레만 잘라 쓴다 */
  wide: () => Promise<HTMLCanvasElement>
  /** 지금 라이브뷰가 보는 자리(거울 반영 뒤) */
  view: () => StageZoom
}

/** wide() 의 큰 변 — 200D 원본(6000px)을 조금 줄인다(캔버스 한 장 60MB 안팎) */
const WIDE_EDGE = 4800

const errorText = (error: unknown) => {
  const name = error instanceof DOMException ? error.name : ''
  if (name === 'NotAllowedError' || name === 'SecurityError') return '카메라 권한이 꺼져 있어요.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '연결된 카메라를 찾지 못했어요.'
  if (name === 'NotReadableError') return '다른 프로그램이 카메라를 쓰고 있어요.'
  return '카메라를 켜지 못했어요.'
}

/** track: 얼굴을 따라 이 배율까지 키운다(사주 · 관상). null 이면 넓게(천천히 되돌아간다) */
export function useStageCamera({ rotation, mirror, orientation = 'portrait', track = null }: { rotation: JimffRotation; mirror: boolean; orientation?: JimffOrientation; track?: number | null }): StageCamera {
  const liveRef = useRef<HTMLCanvasElement | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const viewRef = useRef<{ rotation: JimffRotation; mirror: boolean; orientation: JimffOrientation }>({ rotation, mirror, orientation })
  useEffect(() => { viewRef.current = { rotation, mirror, orientation } }, [rotation, mirror, orientation])
  /** 지금 보는 자리 · 가려는 자리 · 얼굴 찾기에 쓸 넓은 화면(찾을 차례에만 그린다) */
  const nowRef = useRef<StageZoom>(WIDE_VIEW)
  const goalRef = useRef<StageZoom>(WIDE_VIEW)
  const paintedRef = useRef(0)
  /** 카메라에서 새 그림이 마지막으로 온 때 — 멈춤(같은 그림만 계속) 알아채기 */
  const freshRef = useRef(0)
  /** 셔터 중(약 4초, 그동안 라이브뷰가 안 올 수 있다) — 멈춤으로 보지 않는다 */
  const shootingRef = useRef(0)
  const shoot = useCallback(async (edge: number) => {
    shootingRef.current += 1
    try { return await captureDslrStill(edge) } finally { shootingRef.current -= 1; freshRef.current = performance.now() }
  }, [])
  const rawRef = useRef<{ canvas: HTMLCanvasElement | null; want: boolean; ready: boolean }>({ canvas: null, want: false, ready: false })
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
      const { rotation: rot, mirror: mir, orientation: shape } = viewRef.current
      const [LIVE_W, LIVE_H] = DIMS[shape].live, [TRACK_W, TRACK_H] = DIMS[shape].track
      if (canvas.width !== LIVE_W || canvas.height !== LIVE_H) { canvas.width = LIVE_W; canvas.height = LIVE_H }
      const ctx = canvas.getContext('2d')
      // 목표 쪽으로 천천히 — 프레임 간격이 달라도(DSLR ≈ 15장 · 웹캠 60장) 같은 빠르기
      const t = performance.now(), dt = paintedRef.current ? Math.min(200, t - paintedRef.current) : 0
      paintedRef.current = t
      const a = 1 - Math.exp(-dt / EASE_MS), now = nowRef.current, goal = goalRef.current
      nowRef.current = { k: now.k + (goal.k - now.k) * a, x: now.x + (goal.x - now.x) * a, y: now.y + (goal.y - now.y) * a }
      if (ctx) drawRotatedCover(ctx, src, sw, sh, LIVE_W, LIVE_H, rot, mir, nowRef.current)
      const raw = rawRef.current
      if (raw.want) {
        if (!raw.canvas || raw.canvas.width !== TRACK_W || raw.canvas.height !== TRACK_H) raw.canvas = Object.assign(document.createElement('canvas'), { width: TRACK_W, height: TRACK_H })
        drawRotatedCover(raw.canvas.getContext('2d')!, src, sw, sh, TRACK_W, TRACK_H, rot, mir)
        raw.want = false; raw.ready = true
      }
    }
    ;(async () => {
      await Promise.resolve()
      if (!alive) return
      setState('starting'); setError(null); setSource(null); setName(null)
      const health = await probeDslrBridge()
      if (!alive) return
      if (health.connected) {
        setSource('dslr'); setName(health.model ?? 'Canon DSLR'); freshRef.current = performance.now() + START_GRACE_MS; setState('ready')
        let fails = 0
        const loop = async () => {
          if (!alive) return
          try {
            const frame = await fetchDslrFrame()
            if (frame && alive) { paint(frame, frame.width, frame.height); fails = 0; freshRef.current = performance.now() }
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
        setSource('webcam'); setName(track?.label || '웹캠'); freshRef.current = performance.now() + START_GRACE_MS; setState('ready')
        let shown = -1
        const loop = () => {
          if (!alive) return
          if (video.videoWidth) paint(video, video.videoWidth, video.videoHeight)
          if (video.currentTime !== shown) { shown = video.currentTime; freshRef.current = performance.now() }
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

  // 멈춤 · 끊김 — 운영 중 카메라가 가끔 끊겼다(2026-12-22 사용자). 새 그림이 8초 넘게 안 오면 「안 됨」으로 바꾸고,
  //   안 됨이면 10초마다 저절로 다시 연결한다(운영자 화면의 「카메라 다시 연결」은 바로)
  useEffect(() => {
    if (state !== 'ready') return
    const id = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !shootingRef.current && performance.now() - freshRef.current > STALL_MS) { setError(`카메라 화면이 ${STALL_MS / 1000}초 넘게 멈췄어요.`); setState('error') }
    }, 2000)
    return () => window.clearInterval(id)
  }, [state])
  useEffect(() => {
    if (state !== 'error') return
    const id = window.setTimeout(() => setAttempt((n) => n + 1), AUTO_RETRY_MS)
    return () => window.clearTimeout(id)
  }, [state, attempt])

  // 얼굴 따라가기 — 가장 큰 얼굴이 안내 타원 자리 · 크기로 오게. 조금 움직인 것으로는 목표를 바꾸지 않는다(화면이 떨리지 않게)
  useEffect(() => {
    if (!track || state !== 'ready') { goalRef.current = WIDE_VIEW; return }
    let alive = true, busy = false, seenAt = performance.now()
    const raw = rawRef.current
    raw.want = true
    const timer = window.setInterval(async () => {
      if (busy || !raw.ready || !raw.canvas) return
      busy = true
      try {
        const boxes = await liveFaceBoxes(raw.canvas)
        if (!alive) return
        const box = boxes?.reduce<(typeof boxes)[number] | null>((b, f) => (!b || f.x1 - f.x0 > b.x1 - b.x0 ? f : b), null)
        const t = performance.now()
        if (box) {
          seenAt = t
          // 가로 화면은 폭이 1.5² 배 넓다 — 얼굴이 같은 크기(화면 높이 기준)로 오게 몫을 줄인다
          const fill = viewRef.current.orientation === 'landscape' ? FACE_FILL * (4 / 9) : FACE_FILL
          const k = Math.min(track, Math.max(1, fill / Math.max(0.01, box.x1 - box.x0)))
          const next = clampView({ k, x: (box.x0 + box.x1) / 2, y: (box.y0 + box.y1) / 2 + (0.5 - FACE_AT_Y) / k })
          const goal = goalRef.current
          if (Math.abs(next.k - goal.k) / goal.k > 0.08 || Math.abs(next.x - goal.x) * next.k > 0.04 || Math.abs(next.y - goal.y) * next.k > 0.04) goalRef.current = next
        } else if (t - seenAt > LOST_MS) goalRef.current = WIDE_VIEW
      } finally {
        busy = false
        raw.ready = false; raw.want = true
      }
    }, TRACK_MS)
    return () => { alive = false; window.clearInterval(timer); raw.want = false; goalRef.current = WIDE_VIEW }
  }, [track, state])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])
  const view = useCallback(() => nowRef.current, [])

  const still = useCallback(async () => {
    const out = document.createElement('canvas')
    const { rotation: rot, mirror: mir, orientation: shape } = viewRef.current
    const [SW, SH] = DIMS[shape].shot
    out.width = SW; out.height = SH
    const ctx = out.getContext('2d')!
    if (source === 'dslr') {
      try {
        const bitmap = await shoot(2400)
        // 이미 세로로 왔으면(EXIF 방향) 그대로, 가로로 왔으면 설정 각도만큼
        const turn: JimffRotation = bitmap.width > bitmap.height ? rot : 0
        drawRotatedCover(ctx, bitmap, bitmap.width, bitmap.height, SW, SH, turn)
        bitmap.close()
        return out
      } catch (cause) {
        // 원본을 못 받으면 라이브뷰 한 장으로라도(손님 흐름이 멈추지 않게) — 거울로 그렸으면 되돌린다
        console.error('[jimff] DSLR 원본 실패 — 라이브뷰로 대신:', cause)
        const live = liveRef.current
        if (!live) throw cause
        drawRotatedCover(ctx, live, live.width, live.height, SW, SH, 0, mir)
        return out
      }
    }
    const video = videoRef.current
    if (!video || !video.videoWidth) throw new Error('카메라 화면이 아직 준비되지 않았어요.')
    drawRotatedCover(ctx, video, video.videoWidth, video.videoHeight, SW, SH, rot)
    return out
  }, [source, shoot])

  const stillHi = useCallback(async () => {
    if (source !== 'dslr') return { shot: await still(), hi: null }
    const { rotation: rot, orientation: shape } = viewRef.current
    const [SW, SH] = DIMS[shape].shot
    let bitmap: ImageBitmap
    try { bitmap = await shoot(WIDE_EDGE) } catch (cause) {
      console.error('[jimff] DSLR 원본(크게) 실패 — 한 컷만:', cause)
      return { shot: await still(), hi: null }
    }
    const turn: JimffRotation = bitmap.width > bitmap.height ? rot : 0
    const make = (k: number) => {
      const out = document.createElement('canvas')
      out.width = SW * k; out.height = SH * k
      drawRotatedCover(out.getContext('2d')!, bitmap, bitmap.width, bitmap.height, out.width, out.height, turn)
      return out
    }
    const shot = make(1), hi = make(2)
    bitmap.close()
    return { shot, hi }
  }, [source, still, shoot])

  const wide = useCallback(async () => {
    const { rotation: rot, orientation: shape } = viewRef.current
    const draw = (src: CanvasImageSource, sw: number, sh: number, turn: JimffRotation) => {
      const rw = turn ? sh : sw, rh = turn ? sw : sh
      const out = document.createElement('canvas')
      if (shape === 'landscape') {
        const w = Math.round(Math.min(rw, rh * 1.5))
        out.width = w; out.height = Math.round(w / 1.5)
      } else {
        const h = Math.round(Math.min(rh, rw * 1.5))
        out.width = Math.round(h / 1.5); out.height = h
      }
      drawRotatedCover(out.getContext('2d')!, src, sw, sh, out.width, out.height, turn)
      return out
    }
    if (source === 'dslr') {
      const bitmap = await shoot(WIDE_EDGE)
      const out = draw(bitmap, bitmap.width, bitmap.height, bitmap.width > bitmap.height ? rot : 0)
      bitmap.close()
      return out
    }
    const video = videoRef.current
    if (!video || !video.videoWidth) throw new Error('카메라 화면이 아직 준비되지 않았어요.')
    return draw(video, video.videoWidth, video.videoHeight, rot)
  }, [source, shoot])

  return { state, source, name, error, liveRef, retry, still, stillHi, wide, view }
}
