// 사무실 상황판 로그인(서버 전용) — 비밀번호 OPS_MONITOR_PASSWORD(없으면 JIMFFLEX 통합 관리자와 같은 JIMFF_ADMIN_PASSWORD).
// 사무실 모니터에 늘 켜 두는 화면이라 30일 쿠키. 틀린 수는 모든 접속을 합쳐 1시간 30번이면 막는다(저장소 login-fails).
import { createHash, createHmac, timingSafeEqual } from 'node:crypto'
import type { NextRequest, NextResponse } from 'next/server'
import { readLoginFails, writeLoginFails } from './store'

export const MONITOR_COOKIE = 'ops_monitor'
const TTL_S = 30 * 86400
const ALL_MAX = 30, ALL_WINDOW = 3_600_000

const password = () => process.env.OPS_MONITOR_PASSWORD || process.env.JIMFF_ADMIN_PASSWORD || ''
export const monitorConfigured = () => password().length >= 4

const secret = () => createHash('sha256').update(`ops-monitor:${password()}:${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`).digest()
const sign = (exp: number) => createHmac('sha256', secret()).update(`ops-monitor:v1:${exp}`).digest('base64url')
const same = (a: string, b: string) => {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

export function hasMonitor(request: NextRequest): boolean {
  if (!monitorConfigured()) return false
  const [expS, sig] = (request.cookies.get(MONITOR_COOKIE)?.value ?? '').split('.')
  const exp = Number(expS)
  return Number.isFinite(exp) && exp * 1000 > Date.now() && Boolean(sig) && same(sig, sign(exp))
}

export function setMonitorCookie(response: NextResponse, on: boolean) {
  const exp = Math.floor(Date.now() / 1000) + TTL_S
  response.cookies.set({ name: MONITOR_COOKIE, value: on ? `${exp}.${sign(exp)}` : '', httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/ops-monitor', maxAge: on ? TTL_S : 0 })
}

export async function tryMonitorPassword(v: unknown): Promise<{ ok: true } | { ok: false; status: 401 | 429 | 503; error: string }> {
  if (!monitorConfigured()) return { ok: false, status: 503, error: '상황판 비밀번호가 설정되지 않았어요.' }
  const now = Date.now()
  const fails = (await readLoginFails().catch(() => [])).filter((t) => now - t < ALL_WINDOW)
  if (fails.length >= ALL_MAX) return { ok: false, status: 429, error: '여러 번 틀려 한 시간 동안 막혔어요.' }
  const good = typeof v === 'string' && same(createHash('sha256').update(v).digest('hex'), createHash('sha256').update(password()).digest('hex'))
  if (good) return { ok: true }
  await writeLoginFails([...fails, now].slice(-ALL_MAX * 2)).catch(() => {})
  await new Promise((r) => setTimeout(r, 800))
  return { ok: false, status: 401, error: '비밀번호가 맞지 않아요.' }
}

// ───────────── AI 비용 칸(2026-12-25) — 상황판 비밀번호(현장 직원도 안다)와 따로, 사무실만 아는 OPS_MONITOR_COST_PASSWORD 로 한 번 더 연다
export const COST_COOKIE = 'ops_monitor_cost'
const costPassword = () => process.env.OPS_MONITOR_COST_PASSWORD || ''
export const costConfigured = () => costPassword().length >= 4
const costSign = (exp: number) => createHmac('sha256', createHash('sha256').update(`ops-cost:${costPassword()}:${process.env.SUPABASE_SERVICE_ROLE_KEY || ''}`).digest()).update(`ops-cost:v1:${exp}`).digest('base64url')

export function hasCost(request: NextRequest): boolean {
  if (!costConfigured() || !hasMonitor(request)) return false
  const [expS, sig] = (request.cookies.get(COST_COOKIE)?.value ?? '').split('.')
  const exp = Number(expS)
  return Number.isFinite(exp) && exp * 1000 > Date.now() && Boolean(sig) && same(sig, costSign(exp))
}
export function setCostCookie(response: NextResponse, on: boolean) {
  const exp = Math.floor(Date.now() / 1000) + TTL_S
  response.cookies.set({ name: COST_COOKIE, value: on ? `${exp}.${costSign(exp)}` : '', httpOnly: true, sameSite: 'strict', secure: process.env.NODE_ENV === 'production', path: '/api/ops-monitor', maxAge: on ? TTL_S : 0 })
}
export async function tryCostPassword(v: unknown): Promise<{ ok: true } | { ok: false; status: 401 | 429 | 503; error: string }> {
  if (!costConfigured()) return { ok: false, status: 503, error: '비용 비밀번호가 설정되지 않았어요.' }
  const now = Date.now()
  const fails = (await readLoginFails().catch(() => [])).filter((t) => now - t < ALL_WINDOW)
  if (fails.length >= ALL_MAX) return { ok: false, status: 429, error: '여러 번 틀려 한 시간 동안 막혔어요.' }
  const good = typeof v === 'string' && same(createHash('sha256').update(v).digest('hex'), createHash('sha256').update(costPassword()).digest('hex'))
  if (good) return { ok: true }
  await writeLoginFails([...fails, now].slice(-ALL_MAX * 2)).catch(() => {})
  await new Promise((r) => setTimeout(r, 800))
  return { ok: false, status: 401, error: '비용 비밀번호가 맞지 않아요.' }
}
