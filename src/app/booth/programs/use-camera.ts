'use client'

// 프로그램 화면 카메라 — 매장 DSLR 브리지(src/lib/photobooth/dslr-bridge.ts)가 있으면 그 라이브뷰·원본 촬영, 없으면 웹캠.
// 영상 녹화(뮤직비디오)는 웹캠+마이크만 쓴다(DSLR 라이브뷰는 프레임이 띄엄띄엄이라).
// 화면을 떠나면 카메라·마이크·라이브뷰 반복을 모두 끈다.
import { useCallback, useEffect, useRef, useState } from 'react'
import { autofocusDslr, captureDslrStill, fetchDslrFrame, probeDslrBridge } from '@/lib/photobooth/dslr-bridge'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { cameraVideoConstraint } from '@/lib/booth/device-prefs'

export type CameraState = 'starting' | 'ready' | 'error'

export interface CameraHandle {
  state: CameraState
  error: string | null
  /** 웹캠일 때 미리보기 video 에 붙인다 */
  videoRef: React.RefObject<HTMLVideoElement | null>
  /** DSLR 라이브뷰를 그리는 캔버스 */
  liveRef: React.RefObject<HTMLCanvasElement | null>
  source: 'webcam' | 'dslr' | null
  stream: MediaStream | null
  retry: () => void
  /** 지금 장면을 캔버스로 — 웹캠 · DSLR 모두 미리보기처럼 거울 방향(손님이 본 그대로). edge 는 캐논 사진의 긴 변(잘라 쓸 때는 크게) */
  still: (edge?: number) => Promise<HTMLCanvasElement>
}

/** 찍은 사진에서 한 명을 당겨 자르는 프로그램(TONE! · SKIN! · IDOL!) — 당겨도 또렷하게 캐논 사진을 크게 받는다 */
export const CANON_EDGE = 3600

/** 캐논 화면이 이만큼 새로 안 오면 끊긴 것으로 — 브리지가 5초마다 스스로 다시 붙이고, 라이브뷰는 켜지는 데 1~2초 걸린다 */
const DSLR_LOST_MS = 8000

/** 라이브뷰 초점 다시 잡기 간격 — 캐논 라이브뷰는 셔터를 눌러야만 초점을 잡아, 촬영 화면에서는 흐리다가 찍힌 사진만 또렷했다(2026-12-30 롯데 사용자).
 *  첫 화면이 오면 한 번, 그 뒤 이 간격마다 브리지 POST /af(약 1.2초). liveAf 를 켠 화면만(롯데 cine SALON) */
const LIVE_AF_MS = 5000

const errorText = (error: unknown, audio = false) => {
  const name = error instanceof DOMException ? error.name : ''
  // 마이크도 쓰는 화면(뮤직비디오)은 마이크 권한까지 말한다
  if (name === 'NotAllowedError' || name === 'SecurityError') return audio ? '카메라 · 마이크 권한이 꺼져 있어요. 브라우저 주소창의 카메라 · 마이크 권한을 허용해 주세요.' : '카메라 권한이 꺼져 있어요. 브라우저 주소창의 카메라 권한을 허용해 주세요.'
  if (name === 'NotFoundError' || name === 'OverconstrainedError') return '연결된 카메라를 찾지 못했어요.'
  if (name === 'NotReadableError') return '다른 프로그램이 카메라를 쓰고 있어요.'
  return '카메라를 켜지 못했어요.'
}

export function useCamera({ enabled, audio = false, allowDslr = true, liveAf = false }: { enabled: boolean; audio?: boolean; allowDslr?: boolean; liveAf?: boolean }): CameraHandle {
  const videoRef = useRef<HTMLVideoElement | null>(null)
  /** 라이브뷰 초점을 잡는 중(POST /af) — 셔터는 이게 끝난 뒤에 누른다(초점 중에 누르면 카메라가 바쁘다고 거절할 수 있다) */
  const afBusy = useRef<Promise<unknown> | null>(null)
  /** 셔터를 누른 채 사진을 받는 중 — 그동안은 초점을 부르지 않는다 */
  const shooting = useRef(false)
  const liveRef = useRef<HTMLCanvasElement | null>(null)
  const [state, setState] = useState<CameraState>('starting')
  const [error, setError] = useState<string | null>(null)
  const [source, setSource] = useState<'webcam' | 'dslr' | null>(null)
  const [stream, setStream] = useState<MediaStream | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!enabled) return
    let alive = true
    let media: MediaStream | null = null
    let raf = 0
    let watch = 0
    let afTimer = 0
    const video = videoRef.current
    ;(async () => {
      await Promise.resolve()
      if (!alive) return
      setState('starting'); setError(null)
      if (allowDslr && !audio) {
        const health = await probeDslrBridge()
        if (!alive) return
        if (health.connected) {
          setSource('dslr'); setState('ready')
          // 캐논이 도중에 끊기면(전원 · USB) 까만 화면에 「얼굴이 다 보이게 서 주세요」만 떴다(2026-12-24) — 오류 안내를 띄우고, 화면이 다시 오면 저절로 돌아온다
          let seenAt = Date.now(), lost = false
          watch = window.setInterval(() => {
            if (lost || Date.now() - seenAt < DSLR_LOST_MS) return
            lost = true
            setError('카메라 연결이 끊겼어요.'); setState('error')
          }, 1000)
          const focus = () => {
            if (!alive || afBusy.current || shooting.current) return
            const run: Promise<unknown> = autofocusDslr().catch(() => false).finally(() => { if (afBusy.current === run) afBusy.current = null })
            afBusy.current = run
          }
          let firstFrame = true
          const loop = async () => {
            if (!alive) return
            const frame = await fetchDslrFrame().catch(() => null)
            if (frame && alive) {
              seenAt = Date.now()
              if (liveAf && firstFrame) { firstFrame = false; focus(); afTimer = window.setInterval(focus, LIVE_AF_MS) }
              if (lost) { lost = false; setError(null); setState('ready') }
            }
            const canvas = liveRef.current
            if (frame && canvas && alive) {
              // 라이브뷰도 거울처럼(2026-12-03 사용자 지시) — 웹캠 미리보기 · 매장 기본 화면(BoothClient bth-mirror)과 같은 방향
              canvas.width = frame.width; canvas.height = frame.height
              const ctx = canvas.getContext('2d')!
              ctx.setTransform(-1, 0, 0, 1, frame.width, 0)
              ctx.drawImage(frame, 0, 0)
              frame.close()
            }
            raf = window.setTimeout(loop, 60) as unknown as number
          }
          void loop()
          return
        }
      }
      try {
        media = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...cameraVideoConstraint() }, // 「이 기기 설정」에서 고른 카메라
          audio: audio ? { echoCancellation: true, noiseSuppression: true } : false,
        })
        if (!alive) { media.getTracks().forEach((t) => t.stop()); return }
        setStream(media); setSource('webcam')
        const target = videoRef.current
        if (target) {
          target.srcObject = media
          await target.play().catch(() => undefined)
        }
        setState('ready')
      } catch (cause) {
        if (!alive) return
        setError(errorText(cause, audio)); setState('error')
        // 부스 앱 — 캐논이 다시 보이면 손님이 누르지 않아도 저절로 돌아온다(브리지가 5초마다 다시 붙인다). 직원 없는 부스에서 한 번 놓치면 그 손님은 자동 촬영이 끝까지 안 됐다.
        //   휴대폰 사진 창이 열려 있는 동안은 두었다가 닫힌 뒤에(다시 켜면 창이 새로 서면서 손님이 보낸 사진이 지워진다)
        if (allowDslr && !audio && getBoothShell()) watch = window.setInterval(async () => {
          if ((await probeDslrBridge()).connected && alive && !document.querySelector('.pg-sheet-qr')) setAttempt((n) => n + 1)
        }, 3000)
      }
    })()
    return () => {
      alive = false
      window.clearTimeout(raf)
      window.clearInterval(watch)
      window.clearInterval(afTimer)
      media?.getTracks().forEach((t) => t.stop())
      setStream(null)
      if (video) video.srcObject = null
    }
  }, [enabled, audio, allowDslr, attempt, liveAf])

  // 미리보기 video 가 바뀌어도(두 사람 차례 촬영 등) 같은 카메라를 붙인다 — 매 렌더 확인
  useEffect(() => {
    const target = videoRef.current
    if (target && stream && target.srcObject !== stream) {
      target.srcObject = stream
      void target.play().catch(() => undefined)
    }
  })

  // 카메라가 뽑히면(트랙 종료) 오류로
  useEffect(() => {
    if (!stream) return
    const track = stream.getVideoTracks()[0]
    const onEnded = () => { setError('카메라 연결이 끊겼어요.'); setState('error') }
    track?.addEventListener('ended', onEnded)
    return () => track?.removeEventListener('ended', onEnded)
  }, [stream])

  const retry = useCallback(() => setAttempt((n) => n + 1), [])

  const still = useCallback(async (edge = 2400) => {
    const canvas = document.createElement('canvas')
    if (source === 'dslr') {
      shooting.current = true
      let bitmap: ImageBitmap
      try {
        if (afBusy.current) await afBusy.current
        bitmap = await captureDslrStill(edge)
      } finally { shooting.current = false }
      canvas.width = bitmap.width; canvas.height = bitmap.height
      // 찍힌 사진도 라이브뷰와 같은 거울 방향 — 매장 기본 화면(BoothClient mirroredJpeg)과 같다
      const ctx = canvas.getContext('2d')!
      ctx.translate(canvas.width, 0); ctx.scale(-1, 1)
      ctx.drawImage(bitmap, 0, 0)
      bitmap.close()
      return canvas
    }
    const video = videoRef.current
    if (!video || !video.videoWidth) throw new Error('카메라 화면이 아직 준비되지 않았어요.')
    canvas.width = video.videoWidth; canvas.height = video.videoHeight
    const ctx = canvas.getContext('2d')!
    ctx.translate(canvas.width, 0); ctx.scale(-1, 1)
    ctx.drawImage(video, 0, 0)
    return canvas
  }, [source])

  return { state, error, videoRef, liveRef, source, stream, retry, still }
}
