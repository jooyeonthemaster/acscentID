// 「가상 손님 시험」(2026-12-20 사용자 지시 — 현장에 못 가는 날 매장 기기를 원격(파섹)으로 처음부터 끝까지 돌려 보기).
// 켜면 캐논 카메라 브리지(dslr-bridge.ts) 대신 가상 인물 사진을 라이브뷰 · 셔터 원본으로 돌려준다 — 정면 인식 · 자동 촬영 · AI · QR · 인쇄를
// 실제 매장 PC 에서 확인할 수 있다. 실제 카메라(렌즈 · 초점 · 조명)는 시험하지 못한다.
// 별내 관리자 창(FgDeviceAdmin)에서만 켠다. 이 기기에만(localStorage) · 30분 뒤 저절로 꺼진다 — 끄는 것을 잊어도 손님이 가상 인물로 찍히지 않게.
// 켜져 있는 동안 화면 구석에 「가상 손님 시험 중」 띠가 뜬다(FgFakeGuestBadge).

import { useSyncExternalStore } from 'react'

const KEY = 'acs-fake-guest-until'
const EVENT = 'acs-fake-guest'
export const FAKE_GUEST_MINUTES = 30
const IMAGE = '/assets/funground-video/test/fake-guest.jpg'
/** 캐논 EOS 200D II 와 같은 3:2 — 라이브뷰 960×640, 원본은 긴 변을 부르는 쪽이 정한다 */
const LIVE = { w: 960, h: 640 }

const until = () => {
  try { return Number(window.localStorage.getItem(KEY)) || 0 } catch { return 0 }
}

/** 지금 켜져 있나 — 카메라 브리지가 요청마다 본다 */
export const fakeGuestOn = () => typeof window !== 'undefined' && until() > Date.now()

/** 켜기(분) · 끄기(0) */
export function setFakeGuest(minutes: number) {
  try {
    if (minutes > 0) window.localStorage.setItem(KEY, String(Date.now() + minutes * 60_000))
    else window.localStorage.removeItem(KEY)
  } catch { /* 저장 못 하면 꺼진 채 */ }
  window.dispatchEvent(new Event(EVENT))
}

/** 남은 분(꺼져 있으면 0) — 관리자 창 · 띠가 30초마다 다시 읽는다 */
export function useFakeGuestLeft(): number {
  return useSyncExternalStore(
    (notify) => {
      const timer = window.setInterval(notify, 30_000)
      window.addEventListener(EVENT, notify)
      window.addEventListener('storage', notify) // 시작 화면 ↔ 프로그램 창(iframe)
      return () => { window.clearInterval(timer); window.removeEventListener(EVENT, notify); window.removeEventListener('storage', notify) }
    },
    () => Math.max(0, Math.ceil((until() - Date.now()) / 60_000)),
    () => 0,
  )
}

let source: Promise<ImageBitmap> | null = null
const load = () => (source ??= fetch(IMAGE, { cache: 'force-cache' })
  .then((r) => { if (!r.ok) throw new Error(`가상 손님 사진을 받지 못했어요 (${r.status})`); return r.blob() })
  .then((b) => createImageBitmap(b))
  .catch((error) => { source = null; throw error }))

/** 3:2 칸에 꽉 차게(cover) 그린다. 라이브뷰는 아주 조금씩 흔들어 멈춘 화면이 아닌 것처럼 */
async function draw(w: number, h: number, sway: boolean): Promise<ImageBitmap> {
  const img = await load()
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('그림판을 만들지 못했어요')
  const scale = Math.max(w / img.width, h / img.height) * (sway ? 1.02 : 1)
  const t = Date.now() / 1000
  const dx = sway ? Math.sin(t * 0.9) * w * 0.004 : 0
  const dy = sway ? Math.cos(t * 0.7) * h * 0.003 : 0
  const dw = img.width * scale, dh = img.height * scale
  ctx.drawImage(img, (w - dw) / 2 + dx, (h - dh) / 2 + dy, dw, dh)
  return createImageBitmap(canvas)
}

export const fakeGuestFrame = () => draw(LIVE.w, LIVE.h, true)
/** 셔터 원본 — 실제 카메라처럼 약간 기다렸다 준다 */
export async function fakeGuestStill(maxEdge = 2400): Promise<ImageBitmap> {
  await new Promise((resolve) => window.setTimeout(resolve, 600))
  const w = Math.min(maxEdge, 2400)
  return draw(w, Math.round((w * 2) / 3), false)
}
