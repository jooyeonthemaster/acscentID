import { NextResponse, type NextRequest } from 'next/server'
import { costConfigured, hasCost, hasMonitor, setCostCookie, tryCostPassword } from '@/lib/ops-monitor/auth'
import { costView } from '@/lib/ops-monitor/cost'

// 상황판 AI 비용(2026-12-25) — 상황판 로그인 + 비용 비밀번호(OPS_MONITOR_COST_PASSWORD) 둘 다 있어야 숫자를 준다.
//   GET ?days=N(기본 31, 최대 400) → CostView(현장마다 날짜별 사용액 · 키 한도) · 401 { cost: false } = 비용 잠김
//   POST { action: 'unlock', password } · { action: 'lock' }

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
const NO_STORE = { 'Cache-Control': 'no-store' }

export async function GET(request: NextRequest) {
  if (!hasMonitor(request)) return NextResponse.json({ in: false }, { status: 401, headers: NO_STORE })
  if (!hasCost(request)) return NextResponse.json({ in: true, cost: false, ready: costConfigured() }, { status: 401, headers: NO_STORE })
  const n = Number(request.nextUrl.searchParams.get('days'))
  try {
    return NextResponse.json({ in: true, cost: true, ...(await costView(Number.isFinite(n) && n >= 1 ? Math.min(400, Math.floor(n)) : 31)) }, { headers: NO_STORE })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '읽지 못했어요.' }, { status: 503, headers: NO_STORE })
  }
}

export async function POST(request: NextRequest) {
  if (!hasMonitor(request)) return NextResponse.json({ error: '상황판 로그인이 필요해요.' }, { status: 401, headers: NO_STORE })
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (body?.action === 'lock') {
    const res = NextResponse.json({ ok: true }, { headers: NO_STORE })
    setCostCookie(res, false)
    return res
  }
  if (body?.action !== 'unlock') return NextResponse.json({ error: '알 수 없는 요청이에요.' }, { status: 400, headers: NO_STORE })
  const r = await tryCostPassword(body.password)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status, headers: NO_STORE })
  const res = NextResponse.json({ ok: true }, { headers: NO_STORE })
  setCostCookie(res, true)
  return res
}
