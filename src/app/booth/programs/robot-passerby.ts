'use client'

// 로봇 대기화면 — 카메라로 앞에 선 사람을 본다(2026-12-09 사용자 지시: 지나가는 사람을 감지해서 「한번 하고 가세요」 말 걸기).
// 얼굴 모델(kx-vision 'faces', 관상 촬영 · 사진 읽기와 같은 엔진)을 초당 두 번쯤 작은 그림(480px)에 돌려, 가장 큰 얼굴의 자리 · 크기를 알린다.
// 얼굴 모델은 정면에 가까운 얼굴만 잡으니 「로봇 쪽을 본 사람」이 잡힌다 — 등 돌리고 지나가는 사람에게는 말을 걸지 않는다.
// 화면은 기기 안에서만 보고 아무 데도 보내지 않는다. 카메라 권한이 이미 허락된 기기에서만 켠다(웹 데모에서 권한 창이 뜨지 않게).
//   카메라는 기본 웹캠(facingMode user) — 촬영 화면(use-camera.ts)과 같다.
//   주소 &call=0 은 끄기, &call=1 은 권한 상태를 묻지 않고 켜기(시험용).
import { useEffect, useState } from 'react'
import { loadVision } from '@/app/kiosk/experience/kx-vision'

export interface Passerby {
  /** 손님이 보기에 왼쪽 -1 ~ 오른쪽 1 — 로봇 눈동자 x 와 같은 방향(그대로 넣으면 그 사람을 본다) */
  x: number
  /** 위 -1 ~ 아래 1 */
  y: number
  /** 얼굴 너비 ÷ 화면 너비 — 0.05 면 2~3m, 0.12 넘으면 화면 앞 */
  size: number
}

const EVERY_MS = 450
const WORK_W = 480

function callParam() {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get('call')
}

async function allowed() {
  const p = callParam()
  if (p === '0') return false
  if (p === '1') return true
  try {
    const state = await navigator.permissions?.query({ name: 'camera' as PermissionName })
    return state?.state === 'granted'
  } catch {
    return false
  }
}

/** 지금 보이는 가장 큰 얼굴(없으면 null). on 이 꺼지면 카메라를 바로 끈다 */
export function usePasserby(on: boolean): Passerby | null {
  const [seen, setSeen] = useState<Passerby | null>(null)
  useEffect(() => {
    if (!on) return
    let alive = true
    let media: MediaStream | null = null
    let timer = 0
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    ;(async () => {
      if (!(await allowed()) || !alive) return
      try {
        media = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 960 }, height: { ideal: 540 }, facingMode: 'user' }, audio: false })
      } catch {
        return // 카메라가 없거나 다른 데서 쓰는 중 — 말 걸기 없이 대기화면만
      }
      if (!alive) { media.getTracks().forEach((t) => t.stop()); return }
      video.srcObject = media
      await video.play().catch(() => undefined)
      const engine = await loadVision('faces').catch(() => null)
      if (!engine || !alive) return
      const work = document.createElement('canvas')
      const look = () => {
        if (!alive) return
        if (video.videoWidth) {
          work.width = WORK_W
          work.height = Math.round((WORK_W * video.videoHeight) / video.videoWidth)
          work.getContext('2d')!.drawImage(video, 0, 0, work.width, work.height)
          let best: Passerby | null = null
          try {
            for (const marks of engine.detect(work).faceLandmarks ?? []) {
              let minX = 1, maxX = 0, sumX = 0, sumY = 0
              for (const m of marks) { minX = Math.min(minX, m.x); maxX = Math.max(maxX, m.x); sumX += m.x; sumY += m.y }
              const size = maxX - minX
              // 카메라 그림은 거울이 아니다 — 카메라 왼쪽(그림 왼쪽)에 선 사람은 손님이 보기에 화면 오른쪽 쪽에 있다
              if (!best || size > best.size) best = { x: (0.5 - sumX / marks.length) * 2, y: (sumY / marks.length - 0.5) * 2, size }
            }
          } catch {
            /* 한 번 못 읽어도 다음 차례에 */
          }
          setSeen(best)
        }
        timer = window.setTimeout(look, EVERY_MS)
      }
      look()
    })()
    return () => {
      alive = false
      window.clearTimeout(timer)
      media?.getTracks().forEach((t) => t.stop())
      video.srcObject = null
      setSeen(null)
    }
  }, [on])
  return seen
}
