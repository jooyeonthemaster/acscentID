import { NextResponse, type NextRequest } from 'next/server'
import { runWatch } from '@/lib/ops-monitor/watch'

// 사무실 상황판 감시(2026-12-23) — Vercel 크론 1분마다(vercel.json). 현장 기기에 직접 묻고 판단 · 노션 알림 · 상황판 저장(lib/ops-monitor/watch.ts).
// CRON_SECRET 이 맞아야 한다.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  try {
    const { snapshot, sent, failed } = await runWatch()
    return NextResponse.json({ ok: true, took: snapshot.took, sent, failed, errors: snapshot.errors, health: Object.fromEntries(snapshot.targets.map((t) => [t.id, t.health])) })
  } catch (error) {
    console.error('[ops-watch]', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: error instanceof Error ? error.message : String(error) }, { status: 500 })
  }
}
