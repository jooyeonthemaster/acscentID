import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { hasJimffAdmin } from '@/lib/booth/jimff/admin-auth'
import { isOpsCmd, isOpsDev, type OpsCommand } from '@/lib/booth/jimff/ops'
import { OPS_BUCKET, OPS_CMD_DIR, opsCmdPath } from '@/lib/booth/jimff/ops-server'
import { createServiceRoleClient } from '@/lib/supabase/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * POST { dev, cmd, arg? } → { id } — 로그인한 관리자만. 명령 몸통을 저장소에 두고, 관리자 화면이 채널로 초인종(bell { id, dev })을 울린다.
 * 기기는 초인종을 들으면 /api/jimff-ops/cmd/<id> 에서 몸통을 받아(2분 안의 것만) 한다.
 */
export async function POST(request: NextRequest) {
  if (!hasJimffAdmin(request)) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
  const body = await request.json().catch(() => null)
  if (!isOpsDev(body?.dev) || !isOpsCmd(body?.cmd)) return NextResponse.json({ error: '명령을 확인해 주세요.' }, { status: 400 })
  const arg = body.arg === undefined ? undefined : body.arg
  if (arg !== undefined && JSON.stringify(arg).length > 4000) return NextResponse.json({ error: '값이 너무 커요.' }, { status: 400 })
  const id = randomBytes(12).toString('hex')
  const c: OpsCommand = { id, dev: body.dev, cmd: body.cmd, arg, at: Date.now() }
  try {
    const sb = createServiceRoleClient()
    const { error } = await sb.storage.from(OPS_BUCKET).upload(opsCmdPath(id), new Blob([JSON.stringify(c)], { type: 'application/json' }), { contentType: 'application/json', upsert: false })
    if (error) throw new Error(error.message)
  } catch (cause) {
    console.error('[jimff-admin] 명령 저장 실패:', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: '명령을 저장하지 못했어요.' }, { status: 500 })
  }
  // 지난 명령 치우기 — 가끔(스무 번에 한 번) 하루 넘은 것을
  if (Math.random() < 0.05) void sweep()
  return NextResponse.json({ id }, { headers: { 'Cache-Control': 'no-store' } })
}

async function sweep() {
  try {
    const sb = createServiceRoleClient()
    const { data } = await sb.storage.from(OPS_BUCKET).list(OPS_CMD_DIR, { limit: 1000, sortBy: { column: 'created_at', order: 'asc' } })
    const old = (data ?? []).filter((f) => f.created_at && Date.now() - Date.parse(f.created_at) > 86_400_000).map((f) => `${OPS_CMD_DIR}/${f.name}`)
    if (old.length) await sb.storage.from(OPS_BUCKET).remove(old)
  } catch { /* 다음에 */ }
}
