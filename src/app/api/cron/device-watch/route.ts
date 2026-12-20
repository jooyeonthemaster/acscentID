import { NextResponse, type NextRequest } from 'next/server'
import { judgeOffline, sendToErp } from '@/lib/device-remote/alerts'
import { listDevices, readAlertState, readControl, readStatus, writeAlertState } from '@/lib/device-remote/store'

// 매장 기기 꺼짐 살피기(2026-12-21) — Vercel 크론 5분마다(vercel.json). 신호가 알림 설정의 offlineMin 분 넘게 없는 기기를 ERP(노션)로 알린다.
// 다시 켜졌다는 알림은 신호를 받을 때(/api/device/beat) 보낸다. CRON_SECRET 이 맞아야 한다.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const now = Date.now()
  const result: Record<string, string> = {}
  for (const device of await listDevices()) {
    try {
      const [status, control, state] = await Promise.all([readStatus(device), readControl(device), readAlertState(device)])
      if (!status) { result[device] = 'no-status'; continue }
      const alert = judgeOffline({ device, status, settings: control.alerts, state, now })
      if (!alert) { result[device] = 'ok'; continue }
      // 먼저 열린 문제로 적어 두고 보낸다 — 보내다 실패해도 5분마다 거듭 알리지 않게(실패는 로그로)
      await writeAlertState(device, state)
      const sent = await sendToErp(alert)
      result[device] = sent.ok ? 'alerted' : `alert-failed: ${sent.error}`
      if (!sent.ok) console.error('[device-watch] 알림 못 보냄', device, sent.error)
    } catch (error) {
      result[device] = `error: ${error instanceof Error ? error.message : String(error)}`
    }
  }
  return NextResponse.json({ ok: true, result })
}
