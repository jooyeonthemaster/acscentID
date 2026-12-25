/**
 * 매장 PC 카메라 브리지(tools/booth-camera-bridge) 클라이언트.
 *
 * 매장 DSLR(Canon EOS 200D II)은 USB 테더링 상태라 브라우저에 웹캠으로 보이지 않는다.
 * 같은 PC 에서 도는 브리지가 캐논 EDSDK 로 카메라를 잡아 localhost 로 넘겨주면,
 * 부스는 여기서 라이브뷰 프레임을 받아 그리고 셔터를 눌러 원본을 받는다.
 *
 * 브리지가 없으면(웹 미리보기·다른 기기) 부스는 기존처럼 웹캠(getUserMedia)을 쓴다.
 */

// 「가상 손님 시험」이 켜져 있으면(별내 관리자 창 · 30분) 카메라 대신 가상 인물 사진을 준다 — src/lib/funground/fake-guest.ts
import { fakeGuestFrame, fakeGuestOn, fakeGuestStill } from '@/lib/funground/fake-guest'

// localhost 가 아니라 127.0.0.1 — 브리지는 IPv4 에만 뜨는데, localhost 는 IPv6(::1)부터 시도해
// 요청마다 수백 ms 가 새어 라이브뷰가 반토막 난다 (부스 앱에서 실측 14fps → 8fps)
export const DSLR_BRIDGE_URL = 'http://127.0.0.1:9120'

export interface BridgeHealth {
  /** 브리지 프로그램이 응답하는지 */
  reachable: boolean
  /** 카메라까지 붙어 있는지 (전원 꺼짐·다른 앱 점유면 false) */
  connected: boolean
  model?: string
  error?: string | null
}

/** 브리지가 떠 있고 카메라가 붙어 있는지 — 짧게 물어보고 없으면 바로 포기한다 */
export async function probeDslrBridge(timeoutMs = 900): Promise<BridgeHealth> {
  if (fakeGuestOn()) return { reachable: true, connected: true, model: '가상 손님 시험' }
  const controller = new AbortController()
  // 화면이 움직인 시간만 센다 — 인식 엔진을 켜느라 화면이 4~5초 굳으면 그사이 시계만 다 가서, 멀쩡한 카메라를 「없음」으로 봤다(2026-12-25 시험에서 두 번)
  let left = Math.ceil(timeoutMs / 100)
  const timer = setInterval(() => { if (--left <= 0) controller.abort() }, 100)
  try {
    const res = await fetch(`${DSLR_BRIDGE_URL}/health`, {
      signal: controller.signal,
      cache: 'no-store',
    })
    if (!res.ok) return { reachable: false, connected: false }
    const data = await res.json()
    if (data.connected) webcamInstead = false
    return { reachable: true, connected: !!data.connected, model: data.model, error: data.error }
  } catch {
    return { reachable: false, connected: false }
  } finally {
    clearInterval(timer)
  }
}

// 캐논 DSLR 이 아니라 웹캠(로지텍 C920 등)을 꽂은 부스 — 2026-12-24.
// 설치 파일이 캐논 부품(EDSDK)을 늘 넣어서 브리지는 떠 있는데 카메라만 없다(reachable · !connected).
// 매장 기본 화면은 이때 「카메라를 연결하고 있어요」에서 기다리기만 해 C920 부스가 촬영을 못 했다.
// 한 번(약 2.5초) 기다려도 DSLR 이 안 붙고 웹캠이 꽂혀 있으면 웹캠으로 찍고, 이 화면을 새로 열기 전까지는 바로 웹캠으로 간다.
// DSLR 이 다시 붙으면(health.connected) 다음 촬영부터 DSLR 이 먼저.
let webcamInstead = false
// 진짜 카메라가 아닌 가상 장치 — 캐논 EOS Webcam Utility · OBS 등은 DSLR 부스에도 깔려 있을 수 있어 웹캠으로 세지 않는다
const VIRTUAL_CAM_RE = /eos webcam|virtual|\bobs\b|snap camera|xsplit|nvidia broadcast|manycam/i

let webcamCheck: { at: number; ok: boolean } | null = null

/** 이 PC 에 꽂힌 웹캠이 있는지(가상 장치 빼고) — 캐논 DSLR 은 USB 테더링이라 여기 안 잡힌다 */
export async function hasRealWebcam(): Promise<boolean> {
  try {
    const cams = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput')
    if (!cams.length) return false
    if (cams.some((d) => d.label)) return cams.some((d) => d.label && !VIRTUAL_CAM_RE.test(d.label))
    // 카메라 권한 전에는 장치가 없어도 이름 없는 자리 하나가 보인다 — 한 번 열어 보고 30초 동안 기억한다
    if (webcamCheck && Date.now() - webcamCheck.at < 30_000) return webcamCheck.ok
    let ok = false
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
      const label = stream.getVideoTracks()[0]?.label ?? ''
      stream.getTracks().forEach((t) => t.stop())
      ok = !VIRTUAL_CAM_RE.test(label)
    } catch {
      ok = false
    }
    webcamCheck = { at: Date.now(), ok }
    return ok
  } catch {
    return false
  }
}

/**
 * 브리지는 있는데 DSLR 이 안 잡힐 때 웹캠으로 찍을지. waited = 이번에 이미 기다린 횟수.
 * 처음엔 캐논이 막 붙는 중일 수 있어 한 번 기다리고(false), 그 뒤 웹캠이 있으면 true.
 */
export async function preferWebcamOverDslr(waited: number): Promise<boolean> {
  if (!webcamInstead && waited < 1) return false
  if (!(await hasRealWebcam())) return false
  webcamInstead = true
  return true
}

/**
 * 최신 라이브뷰 프레임. 요청이 오는 동안 브리지가 라이브뷰를 켜둔다.
 * 라이브뷰가 막 켜지는 중이면 null, 브리지나 카메라가 사라졌으면 throw.
 */
export async function fetchDslrFrame(): Promise<ImageBitmap | null> {
  if (fakeGuestOn()) return fakeGuestFrame()
  const res = await fetch(`${DSLR_BRIDGE_URL}/frame.jpg`, { cache: 'no-store' })
  if (res.status === 204) return null
  if (!res.ok) throw new Error(`라이브뷰 실패 (${res.status})`)
  return createImageBitmap(await res.blob())
}

/**
 * 셔터를 눌러 원본을 받는다 (6000x4000, 약 4초).
 * 인화는 1200x1800 이면 충분하므로 긴 변 maxEdge 로 줄여 메모리·합성 속도를 아낀다.
 */
export async function captureDslrStill(maxEdge = 2400): Promise<ImageBitmap> {
  if (fakeGuestOn()) return fakeGuestStill(maxEdge)
  const res = await fetch(`${DSLR_BRIDGE_URL}/capture`, { method: 'POST', cache: 'no-store' })
  if (!res.ok) {
    const data = await res.json().catch(() => ({}))
    throw new Error(data.error || `촬영 실패 (${res.status})`)
  }
  const blob = await res.blob()
  const probe = await createImageBitmap(blob)
  const scale = Math.min(1, maxEdge / Math.max(probe.width, probe.height))
  if (scale >= 1) return probe
  const w = Math.round(probe.width * scale)
  const h = Math.round(probe.height * scale)
  probe.close()
  return createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: 'high' })
}

/**
 * 라이브뷰 자동초점 한 번 (약 1.2초). 브리지가 옛 버전(POST /af 없음)이거나 AF 가 안 되면 조용히 false.
 * 이용권 QR 처럼 가까이 댄 것은 손님 거리에 맞춘 초점으로는 흐려서 읽히지 않는다.
 */
export async function autofocusDslr(): Promise<boolean> {
  if (fakeGuestOn()) return true
  try {
    const res = await fetch(`${DSLR_BRIDGE_URL}/af`, { method: 'POST', cache: 'no-store' })
    if (!res.ok) return false
    const data = (await res.json()) as { ok?: boolean }
    return !!data.ok
  } catch {
    return false
  }
}
