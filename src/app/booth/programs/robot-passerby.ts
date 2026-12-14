'use client'

// 로봇 얼굴 — 카메라로 앞에 선 사람을 보고 말을 건다(2026-12-09 사용자 지시: 지나가는 사람을 감지해서 「한번 하고 가세요」).
//   카메라: 로봇 기기(데모가 아니면)는 프로그램이 떠 있는 동안 늘 켜 둔다(같은 날 실기 — 대기화면에서만 · 권한 상태를 물어 켜던 것이 기기에서 열리지 않았다).
//     촬영 화면(use-camera.ts)과 같은 순서로 고른다 — DSLR 브리지가 붙어 있으면 그 라이브뷰, 아니면 웹캠(같은 1920×1080 요청이라 촬영 화면 화질을 낮추지 않는다).
//     웹 데모는 카메라 권한이 이미 허락된 때만 켠다(첫 화면에서 권한 창이 갑자기 뜨지 않게).
//   보기: 첫 화면 · 대기화면에서만(look) 얼굴 모델(kx-vision 'faces', 관상 촬영과 같은 엔진)을 초당 두 번쯤 작은 그림(480px)에 돌려 가장 큰 얼굴의 자리 · 크기를 낸다.
//     얼굴 모델은 정면에 가까운 얼굴만 잡으니 「로봇 쪽을 본 사람」에게만 말을 건다. 화면은 기기 안에서만 보고 아무 데도 보내지 않는다.
//   주소 &call=0 끄기 · &call=1 데모에서도 권한을 묻지 않고 켜기 · &call=debug 왼쪽 아래에 카메라 · 얼굴 상태 글자.
import { useEffect, useRef, useState } from 'react'
import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { fetchDslrFrame, probeDslrBridge } from '@/lib/photobooth/dslr-bridge'
import { cameraVideoConstraint } from '@/lib/booth/device-prefs'

export interface Passerby {
  /** 손님이 보기에 왼쪽 -1 ~ 오른쪽 1 — 로봇 눈동자 x 와 같은 방향(그대로 넣으면 그 사람을 본다) */
  x: number
  /** 위 -1 ~ 아래 1 */
  y: number
  /** 얼굴 너비 ÷ 화면 너비 — 0.04 면 3m 안팎, 0.12 넘으면 화면 앞 */
  size: number
}

const EVERY_MS = 450
const WORK_W = 480
/** 이만큼 크게 보여야 부른다 · 화면 앞(눌러 주세요) */
export const CALL_SIZE = 0.04
const NEAR_SIZE = 0.12
/** 부른 뒤 쉬는 시간 · 같은 사람이 계속 있을 때 다시 부르는 시간 · 사람이 사라졌다고 보는 시간 · 켜진 뒤 처음 쉬는 시간 */
const CALL_REST_MS = 20000
const CALL_AGAIN_MS = 45000
const GONE_MS = 3000
const START_REST_MS = 3000

export function passerbyParam() {
  if (typeof window === 'undefined') return null
  return new URLSearchParams(window.location.search).get('call')
}

async function allowed(demo: boolean) {
  const p = passerbyParam()
  if (p === '0') return false
  if (!demo || p === '1' || p === 'debug') return true
  try {
    const state = await navigator.permissions?.query({ name: 'camera' as PermissionName })
    return state?.state === 'granted'
  } catch {
    return false
  }
}

/** 카메라를 켜 두고(on), look 일 때 가장 큰 얼굴을 낸다. status 는 &call=debug 글자 */
export function usePasserby({ on, look, demo }: { on: boolean; look: boolean; demo: boolean }): { seen: Passerby | null; status: string; watching: boolean } {
  const [seen, setSeen] = useState<Passerby | null>(null)
  const [status, setStatus] = useState('꺼짐')
  /** 카메라 · 얼굴 모델이 준비돼 실제로 보고 있나 — 「아무도 없다」와 「아직 못 본다」를 가린다 */
  const [watching, setWatching] = useState(false)
  const lookRef = useRef(look)
  useEffect(() => { lookRef.current = look }, [look])
  useEffect(() => {
    if (!on) return
    let alive = true
    let media: MediaStream | null = null
    let timer = 0
    const video = document.createElement('video')
    video.muted = true
    video.playsInline = true
    ;(async () => {
      if (!(await allowed(demo)) || !alive) { if (alive) setStatus('꺼짐(데모 · 권한 없음 또는 call=0)'); return }
      setStatus('카메라 여는 중')
      const dslr = (await probeDslrBridge()).connected
      if (!alive) return
      if (!dslr) {
        try {
          media = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1920 }, height: { ideal: 1080 }, ...cameraVideoConstraint() }, audio: false }) // 촬영 화면과 같은 카메라(「이 기기 설정」)
        } catch (cause) {
          if (alive) setStatus(`카메라 못 엶 — ${cause instanceof DOMException ? cause.name : String(cause)}`)
          return
        }
        if (!alive) { media.getTracks().forEach((t) => t.stop()); return }
        video.srcObject = media
        await video.play().catch(() => undefined)
      }
      setStatus(`${dslr ? 'DSLR' : '웹캠'} 켜짐 · 얼굴 모델 준비 중`)
      const engine = await loadVision('faces').catch(() => null)
      if (!alive) return
      if (!engine) { setStatus('얼굴 모델을 못 불러옴'); return }
      const work = document.createElement('canvas')
      const g = work.getContext('2d')!
      const step = async () => {
        if (!alive) return
        if (lookRef.current) {
          let w = 0, h = 0
          let frame: ImageBitmap | null = null
          if (dslr) {
            frame = await fetchDslrFrame().catch(() => null)
            if (frame) { w = frame.width; h = frame.height }
          } else if (video.videoWidth) {
            w = video.videoWidth; h = video.videoHeight
          }
          if (alive && w) {
            work.width = WORK_W
            work.height = Math.round((WORK_W * h) / w)
            g.drawImage(frame ?? video, 0, 0, work.width, work.height)
            frame?.close()
            let best: Passerby | null = null
            try {
              for (const marks of engine.detect(work).faceLandmarks ?? []) {
                let minX = 1, maxX = 0, sumX = 0, sumY = 0
                for (const m of marks) { minX = Math.min(minX, m.x); maxX = Math.max(maxX, m.x); sumX += m.x; sumY += m.y }
                const size = maxX - minX
                // 카메라 그림은 거울이 아니다 — 카메라 왼쪽(그림 왼쪽)에 선 사람은 손님이 보기에 화면 오른쪽에 있다
                if (!best || size > best.size) best = { x: (0.5 - sumX / marks.length) * 2, y: (sumY / marks.length - 0.5) * 2, size }
              }
            } catch {
              /* 한 번 못 읽어도 다음 차례에 */
            }
            if (alive && lookRef.current) {
              setSeen(best)
              setWatching(true)
              setStatus(`${dslr ? 'DSLR' : '웹캠'} ${w}×${h} · ${best ? `얼굴 ${(best.size * 100).toFixed(1)}% (부름 ${CALL_SIZE * 100}% 이상)` : '얼굴 없음'}`)
            }
          }
        }
        timer = window.setTimeout(() => void step(), EVERY_MS)
      }
      void step()
    })()
    return () => {
      alive = false
      window.clearTimeout(timer)
      media?.getTracks().forEach((t) => t.stop())
      video.srcObject = null
      setSeen(null)
      setWatching(false)
      setStatus('꺼짐')
    }
  }, [on, demo])
  // 체험 중(look 아님)에는 지난 얼굴을 내지 않는다
  return { seen: look ? seen : null, status, watching: look && watching }
}

/** 보이는 사람에게 말 걸 때 — 새로 온 사람에게 한 번, 계속 있으면 45초마다, 부른 뒤 20초는 쉼. near 면 화면 앞까지 온 사람에게 「화면을 한 번 눌러 주세요」.
 *  greeted 면 켜진 때를 이미 부른 때로 친다(첫 화면 — 방금 깨운 손님에게 바로 「거기 지나가시는 손님!」 하지 않게) */
export function useCallOut({ on, kind, seen, speak, busy, near = false, greeted = false }: {
  on: boolean
  kind: string | undefined
  seen: Passerby | null
  speak: (key: string) => void
  /** 지금 말하는 중인가 */
  busy: () => boolean
  near?: boolean
  greeted?: boolean
}) {
  const live = useRef({ seen, speak, busy })
  useEffect(() => { live.current = { seen, speak, busy } })
  useEffect(() => {
    if (!on || !kind) return
    const born = Date.now()
    let lastCall = greeted ? born : 0, lastSeen = 0, arrived = 0, nearSaid = false, alt = 0
    const tick = () => {
      const now = Date.now(), { seen: p, speak: say, busy: talking } = live.current
      if (!p || p.size < CALL_SIZE) {
        if (now - lastSeen > GONE_MS) { arrived = 0; nearSaid = false }
        return
      }
      if (!arrived) arrived = now
      lastSeen = now
      if (talking() || now - born < START_REST_MS) return
      const fresh = arrived > lastCall
      if (now - lastCall >= CALL_REST_MS && (fresh || now - lastCall >= CALL_AGAIN_MS)) {
        lastCall = now; nearSaid = false
        say(`${kind}-call-${(alt++ % 2) + 1}`)
      } else if (near && p.size >= NEAR_SIZE && !nearSaid && now - lastCall >= 6000) {
        nearSaid = true
        say('common-call-near')
      }
    }
    const id = window.setInterval(tick, 300)
    return () => window.clearInterval(id)
  }, [on, kind, near, greeted])
}

/** 자리가 이만큼 비어 있다가 온 사람만 「새 손님」 · 이만큼 이어서 보여야 부른다(지나가며 스친 얼굴 · 헛본 얼굴 거르기) */
const EMPTY_MS = 10_000
const STAY_MS = 700

/** 새로 온 손님에게만 한 번 인사(SBS 로봇 쇼, 2026-12-14 사용자: 「프로그램을 쓰는 중에도 인사말이 튀어나온다」).
 *  대기화면이 켜질 때 이미 앞에 있던 사람은 방금까지 쓰던 손님으로 보고 인사하지 않는다. 계속 서 있는 사람에게 되풀이하지도 않는다.
 *  same() — 지금 앞에 있는 사람이 그 손님인가(자리가 한 번도 비지 않았다). 카메라를 못 쓰면 알 수 없으니 false */
export function useGreetArrival({ on, seen, watching, speak, busy }: { on: boolean; seen: Passerby | null; watching: boolean; speak: () => void; busy: () => boolean }) {
  const live = useRef({ seen, watching, speak, busy })
  useEffect(() => { live.current = { seen, watching, speak, busy } })
  const st = useRef({ looked: false, emptied: false })
  useEffect(() => {
    if (!on) return
    let lastSeen = Date.now(), since = 0, armed = false
    const id = window.setInterval(() => {
      const now = Date.now(), { seen: p, watching: looking, speak: say, busy: talking } = live.current
      if (!looking) { lastSeen = now; return }
      st.current.looked = true
      if (!p || p.size < CALL_SIZE) {
        since = 0
        if (now - lastSeen > EMPTY_MS) { armed = true; st.current.emptied = true }
        return
      }
      lastSeen = now
      since ||= now
      if (!armed || talking() || now - since < STAY_MS) return
      armed = false
      say()
    }, 300)
    return () => window.clearInterval(id)
  }, [on])
  return () => st.current.looked && !st.current.emptied
}

/** 사람이 보이면 그 사람 쪽 눈길(눈동자 이동 폭 안에서) */
export function gazeAt(p: Passerby | null) {
  if (!p || p.size < CALL_SIZE) return null
  return { x: Math.max(-1, Math.min(1, p.x * 1.4)), y: Math.max(-0.4, Math.min(0.5, p.y * 0.6 + 0.1)) }
}
