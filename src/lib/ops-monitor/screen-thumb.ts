'use client'

// 사무실 상황판 기기 썸네일(2026-12-23 사용자 「현장 기기 상황판에 기기별로 썸네일」) — 현장 기기 쪽.
//   포토부스 앱(일렉트론 1.2.5~)은 페이지가 화면을 달라 하면 묻지 않고 이 창 화면을 준다(main.js setDisplayMediaRequestHandler —
//   원격 「화면 녹화」(lib/booth/remote/screen-send.ts)가 쓰는 길). 켤 때 한 번 받아 1초에 한 장 이하로 두고, 1분마다 작게(긴 변 640) 떠서 올린다.
//   - 소리도 같이 청한다: 앱이 소리를 늘 붙여 주는데, 청하지 않은 소리를 주면 일렉트론이 앱 쪽에서 오류를 낼 수 있다 —
//     녹화에서 현장 확인된 모양 그대로 청하고 소리 트랙은 바로 끈다(부스 스피커는 그대로).
//   - 창 둘(무대 TV · 터치)이 거의 같이 켜져도 3초 안에 잇달아 청하지 않게(앱이 3초 안의 두 번째에는 창 소리를 붙여 스피커가 잠깐 꺼진다) 창끼리 간격을 둔다.
//   - 앱이 아닌 브라우저(크롬)에서는 아무것도 하지 않는다(누름 없이 청하면 막히고, 누르면 고르는 창이 뜬다).

import { THUMB_EVERY_MS } from './shared'

const REQ_KEY = 'acscent-display-req-at'
const SPACING_MS = 6000
const MAX_SIDE = 640
const QUALITY = 0.62

export type ThumbSend = (img: string) => Promise<void>

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))

/** 다른 창이 방금 화면을 청했으면 기다린다 — 자리를 잡으면 시각을 남긴다 */
async function takeTurn(stopped: () => boolean) {
  for (let i = 0; i < 20 && !stopped(); i++) {
    let last = 0
    try { last = Number(window.localStorage.getItem(REQ_KEY)) || 0 } catch { /* 없음 */ }
    const wait = last + SPACING_MS - Date.now()
    if (wait <= 0 || wait > 60_000) break
    await sleep(wait + Math.random() * 1500)
  }
  try { window.localStorage.setItem(REQ_KEY, String(Date.now())) } catch { /* 없음 */ }
}

function grab(): Promise<MediaStream> {
  return navigator.mediaDevices.getDisplayMedia({
    video: { width: { max: 1280 }, height: { max: 1280 }, frameRate: { max: 1 } },
    audio: { suppressLocalAudioPlayback: false, echoCancellation: false, noiseSuppression: false, autoGainControl: false } as MediaTrackConstraints,
    preferCurrentTab: true, selfBrowserSurface: 'include', surfaceSwitching: 'exclude', systemAudio: 'exclude',
  } as DisplayMediaStreamOptions)
}

/** 화면 한 장 → 작은 JPEG data URL(못 뜨면 null) */
function frameOf(video: HTMLVideoElement, canvas: HTMLCanvasElement): string | null {
  const w = video.videoWidth, h = video.videoHeight
  if (!w || !h) return null
  const k = Math.min(1, MAX_SIDE / Math.max(w, h))
  canvas.width = Math.max(1, Math.round(w * k))
  canvas.height = Math.max(1, Math.round(h * k))
  const g = canvas.getContext('2d')
  if (!g) return null
  g.drawImage(video, 0, 0, canvas.width, canvas.height)
  try { return canvas.toDataURL('image/jpeg', QUALITY) } catch { return null }
}

/**
 * 화면 썸네일을 켠다 — 끄는 함수를 돌려준다. 앱 안(getBoothShell() 이 있을 때)에서만 부른다.
 * 첫 장은 켠 뒤 10~25초(화면이 다 뜬 뒤), 그 뒤 1분마다.
 */
export function startScreenThumb(send: ThumbSend): () => void {
  if (typeof window === 'undefined' || !navigator.mediaDevices?.getDisplayMedia) return () => {}
  let stopped = false
  let stream: MediaStream | null = null
  let timer = 0
  const video = document.createElement('video')
  video.muted = true
  video.playsInline = true
  const canvas = document.createElement('canvas')

  const drop = () => {
    window.clearInterval(timer)
    stream?.getTracks().forEach((t) => t.stop())
    stream = null
    video.srcObject = null
  }

  const shoot = async () => {
    if (stopped || !stream) return
    const img = frameOf(video, canvas)
    if (img) await send(img).catch(() => {})
  }

  const open = async (tries: number) => {
    if (stopped) return
    await takeTurn(() => stopped)
    if (stopped) return
    try {
      const s = await grab()
      s.getAudioTracks().forEach((t) => t.stop())
      const track = s.getVideoTracks()[0]
      if (!track || stopped) { s.getTracks().forEach((t) => t.stop()); return }
      stream = s
      video.srcObject = new MediaStream([track])
      await video.play().catch(() => {})
      // 끊기면(앱 창이 바뀜 등) 5분 뒤 다시
      track.addEventListener('ended', () => { drop(); if (!stopped) window.setTimeout(() => void open(0), 5 * 60_000) }, { once: true })
      await sleep(1500)
      void shoot()
      timer = window.setInterval(() => void shoot(), THUMB_EVERY_MS)
    } catch (error) {
      // 크롬 등에서 막힘(NotAllowed · InvalidState) — 몇 번만 더 해 보고 그만
      console.warn('[screen-thumb]', error instanceof Error ? error.name : error)
      if (tries < 2 && !stopped) window.setTimeout(() => void open(tries + 1), 10 * 60_000)
    }
  }

  const first = window.setTimeout(() => void open(0), 10_000 + Math.random() * 15_000)
  return () => { stopped = true; window.clearTimeout(first); drop() }
}

/** 올리기 — 별내는 설치 기기 키, JIMFFLEX 는 역할 · 기기 이름, 일반 포토부스는 상황판 기기 · 화면 이름 */
export function thumbSender(who: { key: string } | { role: string; dev: string } | { booth: string; unit: string }): ThumbSend {
  return async (img) => {
    await fetch('/api/ops-monitor/thumb', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...who, img }),
      signal: AbortSignal.timeout(20_000), cache: 'no-store',
    })
  }
}
