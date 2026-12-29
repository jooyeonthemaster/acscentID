// 프로그램 하나만 여는 전용 앱(2026-12-29 「시네살롱용 앱 — 딱 이 프로그램만 열리게, 관리자 비번은 4자리 2580」).
// 전용 앱의 시작 주소가 /booth?only=<운영 모드>&k=<설치 기기 키> 다(설치 파일 build-lotte-setup.mjs).
//   only — 이 앱은 늘 이 프로그램만 연다. 관리자 창의 「프로그램 바꾸기」 · 「내 묶음」 · 「최근에 쓴 프로그램」이 빠진다.
//   k    — 관리자 비밀번호를 서버가 이 기기 것으로 확인한다(device-pin.ts — 기기마다 따로 정한 비밀번호).
// 일반 포토부스 앱(주소에 only 가 없음)은 지금과 같다. 같은 웹을 실으므로 프로그램을 고치면 두 앱에 함께 들어간다.
// 화면 안에서 주소가 바뀌어도(진단 화면에 갔다 오기 등) 같은 창 안에서는 이어지게 sessionStorage 에도 적는다.
// 서버 라우트도 device-mode.ts 를 거쳐 이 파일을 실으므로 React 훅을 두지 않는다.

import { BOOTH_MODE_IDS } from './modes'

const KEY = 'acscent-booth-locked-v1'
const DEVICE_KEY = /^dv-[a-z0-9-]{2,24}\.[0-9a-f]{32}$/

/** 4자리 비밀번호를 쓰는 전용 앱 — 그 밖은 6자리 */
const SHORT_PIN_MODES = new Set(['lotte-cine-saju-palm'])

interface Locked { mode: string; key: string }

let cached: Locked | null | undefined

function read(): Locked | null {
  if (cached !== undefined) return cached
  if (typeof window === 'undefined') return null
  let value: Locked | null = null
  try {
    const query = new URLSearchParams(window.location.search)
    const only = query.get('only')
    if (only && BOOTH_MODE_IDS.includes(only)) {
      const k = query.get('k') ?? ''
      value = { mode: only, key: DEVICE_KEY.test(k) ? k : '' }
      try { sessionStorage.setItem(KEY, JSON.stringify(value)) } catch { /* 이 창만 */ }
    } else {
      const saved = JSON.parse(sessionStorage.getItem(KEY) || 'null') as Partial<Locked> | null
      if (saved && typeof saved.mode === 'string' && BOOTH_MODE_IDS.includes(saved.mode)) value = { mode: saved.mode, key: typeof saved.key === 'string' ? saved.key : '' }
    }
  } catch { value = null }
  cached = value
  return value
}

/** 이 앱이 하나만 여는 프로그램(일반 앱이면 null) */
export function lockedBoothMode(): string | null {
  return read()?.mode ?? null
}

/** 관리자 비밀번호를 확인할 때 서버에 함께 내는 설치 기기 키(없으면 null) */
export function lockedDeviceKey(): string | null {
  return read()?.key || null
}

/** 관리자 비밀번호 자릿수 */
export function adminPinLength(): number {
  const mode = lockedBoothMode()
  return mode && SHORT_PIN_MODES.has(mode) ? 4 : 6
}
