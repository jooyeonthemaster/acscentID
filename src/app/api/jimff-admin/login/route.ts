import { NextRequest, NextResponse } from 'next/server'
import { clearJimffAdminCookie, hasJimffAdmin, isJimffAdminPassword, jimffAdminConfigured, setJimffAdminCookie } from '@/lib/booth/jimff/admin-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// 틀린 비밀번호 — 같은 서버 인스턴스에서 IP 마다 10분에 10번까지
const tries = new Map<string, number[]>()

/** GET → { in: 로그인했나, ready: 비밀번호가 설정됐나 } */
export async function GET(request: NextRequest) {
  return NextResponse.json({ in: hasJimffAdmin(request), ready: jimffAdminConfigured() }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST { password } → 쿠키 */
export async function POST(request: NextRequest) {
  if (!jimffAdminConfigured()) return NextResponse.json({ error: '관리자 비밀번호가 서버에 아직 설정되지 않았어요.' }, { status: 503 })
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  const now = Date.now(), list = (tries.get(ip) ?? []).filter((t) => now - t < 600_000)
  if (list.length >= 10) return NextResponse.json({ error: '여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.' }, { status: 429 })
  const body = await request.json().catch(() => null)
  if (!isJimffAdminPassword(body?.password)) {
    tries.set(ip, [...list, now])
    return NextResponse.json({ error: '비밀번호가 맞지 않아요.' }, { status: 401 })
  }
  tries.delete(ip)
  const res = NextResponse.json({ ok: true })
  setJimffAdminCookie(res)
  return res
}

export async function DELETE() {
  const res = NextResponse.json({ ok: true })
  clearJimffAdminCookie(res)
  return res
}
