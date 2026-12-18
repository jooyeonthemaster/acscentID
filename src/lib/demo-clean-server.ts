// 워터마크 없는 데모 링크의 서명(서버 전용) — '<만료 시각(초, 36진)>.<서명 32자>'. 관리자 비밀번호를 확인한 /api/demo/clean 만 만든다.
// 서명 비밀은 다른 부스 · 관리자 증표와 같은 SCREEN_BACKGROUND_SESSION_SECRET(없으면 서비스 키), 용도 이름(demo-clean)으로 섞이지 않게 나눈다.
// 내보낸 링크를 한꺼번에 무르려면 DEMO_CLEAN_LINK_VERSION 을 바꾼다(기본 '1') — 그 전에 만든 링크는 모두 워터마크가 다시 깔린다.

import { createHmac, timingSafeEqual } from 'node:crypto'
import type { DemoCleanDays } from './demo-clean'

/** 서명에 받아 주는 가장 먼 만료(만든 날부터) — 90일 링크 + 여유 */
const MAX_AHEAD_MS = 100 * 24 * 60 * 60 * 1000

function secret() {
  const value = process.env.SCREEN_BACKGROUND_SESSION_SECRET || process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!value) throw new Error('데모 링크 서명 설정이 없습니다.')
  return value
}
const version = () => process.env.DEMO_CLEAN_LINK_VERSION || '1'
const sign = (exp: number) => createHmac('sha256', secret()).update(`demo-clean:${version()}:${exp}`).digest('hex').slice(0, 32)

export function issueCleanDemoKey(days: DemoCleanDays, now = Date.now()): { key: string; expiresAt: number } {
  const exp = Math.floor(now / 1000) + days * 24 * 60 * 60
  return { key: `${exp.toString(36)}.${sign(exp)}`, expiresAt: exp * 1000 }
}

// ── 설치 기기 키(2026-12-18 사용자 지시 「별내 체험기: 데모 워터마크 없애고 상한 풀어」)
// 매장에 둔 우리 기기(펀그라운드 별내 체험기 앱)가 데모 화면을 그대로 쓰되, 워터마크 없이 · 데모 몫이 아닌 매장 몫(키오스크 하루 상한 main)으로 돌게 한다.
// 'dv-<기기 이름>.<서명 32자>' — 기간이 없다(앱 config 의 시작 주소에 넣어 둔다). 무르려면 DEVICE_KEY_VERSION 을 바꾸고 설치 파일을 다시 만든다.
// 비용은 그 기기가 쓰는 키(OPENROUTER_FUNGROUND_API_KEY)의 월 한도로 묶인다.
const DEVICE_KEY = /^dv-([a-z0-9-]{2,24})\.([0-9a-f]{32})$/
const signDevice = (device: string) => createHmac('sha256', secret()).update(`device-key:${process.env.DEVICE_KEY_VERSION || '1'}:${device}`).digest('hex').slice(0, 32)

export function issueDeviceKey(device: string): string {
  if (!/^[a-z0-9-]{2,24}$/.test(device)) throw new Error('기기 이름은 영문 소문자 · 숫자 · - 2~24자')
  return `dv-${device}.${signDevice(device)}`
}

/** 맞는 설치 기기 키면 기기 이름, 아니면 null */
export function readDeviceKey(key: unknown): string | null {
  if (typeof key !== 'string') return null
  const m = DEVICE_KEY.exec(key)
  if (!m) return null
  const want = Buffer.from(signDevice(m[1])), got = Buffer.from(m[2])
  return want.length === got.length && timingSafeEqual(want, got) ? m[1] : null
}

/** 요청을 보낸 화면이 설치 기기 키를 단 화면(demo=clean&k=dv-…)이면 기기 이름 — 정직한 요청을 가르는 용도(Referer). 키 없이는 꾸밀 수 없다 */
export function deviceOfReferer(request: Request): string | null {
  const referer = request.headers.get('referer')
  if (!referer) return null
  try {
    const url = new URL(referer)
    return url.searchParams.get('demo') === 'clean' ? readDeviceKey(url.searchParams.get('k')) : null
  } catch { return null }
}

/** 설치 기기 키는 기간이 없다 — 화면 확인(/api/demo/clean)에는 늘 30일 뒤를 만료로 알려 준다(화면은 최대 6시간 기억) */
const DEVICE_KEY_REPORT_MS = 30 * 24 * 60 * 60 * 1000

/** 맞는 서명이면 만료 시각(ms), 아니면(형식 · 서명 · 기간) null */
export function readCleanDemoKey(key: unknown, now = Date.now()): number | null {
  if (readDeviceKey(key)) return now + DEVICE_KEY_REPORT_MS
  if (typeof key !== 'string' || !/^[0-9a-z]{6,8}\.[0-9a-f]{32}$/.test(key)) return null
  const [head, signed] = key.split('.')
  const exp = parseInt(head, 36)
  if (!Number.isSafeInteger(exp)) return null
  const expiresAt = exp * 1000
  if (expiresAt <= now || expiresAt - now > MAX_AHEAD_MS) return null
  const want = Buffer.from(sign(exp)), got = Buffer.from(signed)
  return want.length === got.length && timingSafeEqual(want, got) ? expiresAt : null
}
