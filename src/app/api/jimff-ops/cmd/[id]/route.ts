import { NextRequest, NextResponse } from 'next/server'
import { isOpsId, type OpsCommand } from '@/lib/booth/jimff/ops'
import { OPS_BUCKET, OPS_CMD_TTL_MS, opsCmdPath } from '@/lib/booth/jimff/ops-server'
import { createServiceRoleClient } from '@/lib/supabase/service'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 현장 기기가 초인종을 듣고 명령 몸통을 받는다 — id 는 24자 무작위라 맞혀 볼 수 없다. 2분 지난 것은 없는 것으로 */
export async function GET(_request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!isOpsId(id)) return NextResponse.json({ error: '없는 명령' }, { status: 404 })
  const sb = createServiceRoleClient()
  const { data, error } = await sb.storage.from(OPS_BUCKET).download(opsCmdPath(id))
  if (error || !data) return NextResponse.json({ error: '없는 명령' }, { status: 404 })
  const c = JSON.parse(await data.text()) as OpsCommand
  if (!c || Date.now() - c.at > OPS_CMD_TTL_MS) return NextResponse.json({ error: '지난 명령' }, { status: 410 })
  return NextResponse.json(c, { headers: { 'Cache-Control': 'no-store' } })
}
