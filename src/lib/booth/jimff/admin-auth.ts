// 「JIMFFLEX」 통합 관리자(jimfflex.vercel.app/admin) 로그인 — 비밀번호 하나(JIMFF_ADMIN_PASSWORD) · 12시간 쿠키.
// 쿠키 값은 만료 시각 + 서명. 서명 열쇠는 비밀번호와 서버 비밀(서비스 키)로 만든다 — 비밀번호를 바꾸면 모든 로그인이 풀린다.
import { createHash, createHmac, timingSafeEqual } from 'crypto'
import type { NextRequest, NextResponse } from 'next/server'

export const JIMFF_ADMIN_COOKIE = 'jimff_admin'
const TTL_S = 12 * 60 * 60

const password = () => process.env.JIMFF_ADMIN_PASSWORD || ''
/** 2026-12-21 사용자 「관리자 비번 2580 으로 단순하게」 — 네 자리부터 받는다. 짧은 대신 틀린 횟수를 모든 접속을 합쳐 막는다(login route) */
export const jimffAdminConfigured = () => password().length >= 4

function secret() {
  return createHash('sha256').update(`jimff-admin:${password()}:${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`).digest()
}
const sign = (exp: number) => createHmac('sha256', secret()).update(`jimff-admin:v1:${exp}`).digest('base64url')

function same(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function isJimffAdminPassword(v: unknown): boolean {
  if (!jimffAdminConfigured() || typeof v !== 'string') return false
  // 길이가 달라도 시간 차이가 안 나게 해시끼리 비교
  return same(createHash('sha256').update(v).digest('hex'), createHash('sha256').update(password()).digest('hex'))
}

export function hasJimffAdmin(request: NextRequest): boolean {
  if (!jimffAdminConfigured()) return false
  const v = request.cookies.get(JIMFF_ADMIN_COOKIE)?.value ?? ''
  const [expS, sig] = v.split('.')
  const exp = Number(expS)
  if (!Number.isFinite(exp) || exp * 1000 < Date.now() || !sig) return false
  return same(sig, sign(exp))
}

export function setJimffAdminCookie(response: NextResponse) {
  const exp = Math.floor(Date.now() / 1000) + TTL_S
  response.cookies.set({ name: JIMFF_ADMIN_COOKIE, value: `${exp}.${sign(exp)}`, httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: TTL_S })
}

export function clearJimffAdminCookie(response: NextResponse) {
  response.cookies.set({ name: JIMFF_ADMIN_COOKIE, value: '', httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/', maxAge: 0 })
}
