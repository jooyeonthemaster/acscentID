// 펀그라운드 설치 기기(캐논 카메라 · 웹캠 없음) — 카메라 브리지의 라이브뷰를 웹캠과 같은 MediaStream 으로 바꿔 준다(2026-12-17).
// 웹캠(getUserMedia)만 알던 화면(COLOR! KioskClassic · NEXT! useKxCamera)이 미리보기 코드를 그대로 쓰게 하려는 것. 찍을 때는 라이브뷰가 아니라
// 셔터를 눌러 원본을 받는다(fgDslrStill). 주소에 camera=dslr 이 있을 때만 — 다른 매장 · 행사 · 데모 화면은 브리지를 찾지 않는다.

import { captureDslrStill, fetchDslrFrame, probeDslrBridge } from '@/lib/photobooth/dslr-bridge'

/** 주소에 camera=dslr — 설치 기기. 시작 화면(FungroundStart)이 부스 앱 안이면 붙여 준다 */
export const fgDslrWanted = () => typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('camera') === 'dslr'

const feeds = new WeakSet<MediaStream>()
const FRAME_GAP_MS = 60
const FIRST_FRAME_MS = 6000

/** 브리지 라이브뷰 → MediaStream(좌우 그대로 — 화면이 CSS 로 뒤집는다). 설치 기기가 아니거나 카메라가 없으면 null → 부르는 쪽이 웹캠으로 */
export async function openFgDslrStream(): Promise<MediaStream | null> {
  if (!fgDslrWanted()) return null
  if (!(await probeDslrBridge()).connected) return null
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d')
  if (!ctx) return null
  const draw = async () => {
    const frame = await fetchDslrFrame().catch(() => null)
    if (!frame) return false
    if (canvas.width !== frame.width || canvas.height !== frame.height) { canvas.width = frame.width; canvas.height = frame.height }
    ctx.drawImage(frame, 0, 0)
    frame.close()
    return true
  }
  // 첫 장이 온 뒤에 넘긴다 — 라이브뷰가 켜지는 동안은 빈 응답(204)이라 빈 화면을 찍게 된다
  const until = Date.now() + FIRST_FRAME_MS
  while (!(await draw())) {
    if (Date.now() > until) return null
    await new Promise((resolve) => window.setTimeout(resolve, 150))
  }
  const stream = canvas.captureStream()
  const track = stream.getVideoTracks()[0]
  const loop = async () => {
    if (track.readyState === 'ended') return // 화면이 카메라를 놓았다(track.stop)
    await draw()
    window.setTimeout(loop, FRAME_GAP_MS)
  }
  void loop()
  feeds.add(stream)
  return stream
}

export const isFgDslrStream = (stream: MediaStream | null | undefined) => Boolean(stream && feeds.has(stream))

/** 셔터를 눌러 받은 원본(좌우 그대로, 긴 변 2400) — 약 4초 */
export const fgDslrStill = () => captureDslrStill(2400)
