import { NextResponse, type NextRequest } from 'next/server'
import { hasMonitor } from '@/lib/ops-monitor/auth'
import { MONITOR_TARGETS } from '@/lib/ops-monitor/shared'
import { devicePickupResults, jimffResults } from '@/lib/ops-monitor/results'

// 사무실 상황판 「결과물」 — 기기 카드를 누르면 그 기기 결과(날짜별) 미리보기 · 내려받기(2026-12-23). 상황판 로그인 쿠키만.
// GET ?target=<기기 id>&day=YYYY-MM-DD

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  if (!hasMonitor(request)) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
  const q = request.nextUrl.searchParams
  const def = MONITOR_TARGETS.find((t) => t.id === q.get('target'))
  if (!def || def.type === 'signage') return NextResponse.json({ error: '결과물이 없는 기기예요.' }, { status: 400 })
  const want = /^\d{4}-\d{2}-\d{2}$/.test(q.get('day') ?? '') ? q.get('day') : null
  try {
    const body = def.type === 'jimff' ? await jimffResults(want) : await devicePickupResults(def.id, want, def.type === 'booth')
    return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '결과를 읽지 못했어요.' }, { status: 500 })
  }
}
