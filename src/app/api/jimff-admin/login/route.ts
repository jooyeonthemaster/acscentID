import { NextRequest, NextResponse } from 'next/server'
import { clearJimffAdminCookie, hasJimffAdmin, isJimffAdminPassword, jimffAdminConfigured, setJimffAdminCookie } from '@/lib/booth/jimff/admin-auth'
import { OPS_BUCKET } from '@/lib/booth/jimff/ops-server'
import { createServiceRoleClient } from '@/lib/supabase/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// 틀린 비밀번호 — ① 같은 서버 인스턴스에서 IP 마다 10분에 5번 ② 모든 접속을 합쳐 1시간에 30번(저장소에 적어 서버가 여러 대여도 같이 센다).
// 비밀번호가 네 자리(2580)라 ②가 없으면 여러 곳에서 나눠 맞혀 볼 수 있다. 막히면 1시간 — 그동안은 이미 들어와 있는 관리자 창만 쓴다.
const tries = new Map<string, number[]>()
const IP_MAX = 5, IP_WINDOW = 600_000
const ALL_MAX = 30, ALL_WINDOW = 3_600_000
const FAILS_PATH = 'jimff-ops/login-fails.json'

async function readFails(): Promise<number[]> {
  try {
    const { data } = await createServiceRoleClient().storage.from(OPS_BUCKET).download(FAILS_PATH)
    const list = data ? (JSON.parse(await data.text()) as unknown) : []
    return Array.isArray(list) ? list.filter((t): t is number => typeof t === 'number' && Date.now() - t < ALL_WINDOW) : []
  } catch {
    return []
  }
}
async function addFail(list: number[]) {
  try {
    const next = [...list, Date.now()].slice(-ALL_MAX * 2)
    await createServiceRoleClient().storage.from(OPS_BUCKET).upload(FAILS_PATH, new Blob([JSON.stringify(next)], { type: 'application/json' }), { contentType: 'application/json', upsert: true })
  } catch (cause) {
    console.error('[jimff-admin] 틀린 횟수 저장 실패:', cause instanceof Error ? cause.message : cause)
  }
}

/** GET → { in: 로그인했나, ready: 비밀번호가 설정됐나 } */
export async function GET(request: NextRequest) {
  return NextResponse.json({ in: hasJimffAdmin(request), ready: jimffAdminConfigured() }, { headers: { 'Cache-Control': 'no-store' } })
}

/** POST { password } → 쿠키 */
export async function POST(request: NextRequest) {
  if (!jimffAdminConfigured()) return NextResponse.json({ error: '관리자 비밀번호가 서버에 아직 설정되지 않았어요.' }, { status: 503 })
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'local'
  const now = Date.now(), list = (tries.get(ip) ?? []).filter((t) => now - t < IP_WINDOW)
  if (list.length >= IP_MAX) return NextResponse.json({ error: '여러 번 틀렸어요. 10분 뒤에 다시 해 주세요.' }, { status: 429 })
  // 기다리기 전에 먼저 한 번으로 센다 — 한꺼번에 보낸 요청이 모두 「아직 0번」으로 통과하지 않게(5차 점검 K-2). 맞으면 지운다
  tries.set(ip, [...list, now])
  const all = await readFails()
  if (all.length >= ALL_MAX) return NextResponse.json({ error: '틀린 시도가 너무 많아 잠시 막았어요. 1시간 안에 풀려요.' }, { status: 429 })
  const body = await request.json().catch(() => null)
  if (!isJimffAdminPassword(body?.password)) {
    await addFail(all)
    // 한 번 틀릴 때마다 조금 늦게 답한다(빨리 여러 번 맞혀 보지 못하게)
    await new Promise((r) => setTimeout(r, 800))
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
