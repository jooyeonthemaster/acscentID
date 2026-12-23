import { after, NextResponse, type NextRequest } from 'next/server'
import { readDeviceKey } from '@/lib/demo-clean-server'
import { normalizeFgStats } from '@/lib/funground/stats-core'
import { cleanFgSettings } from '@/lib/funground/device-settings-core'
import { judgeBeat, offSpanEvent, sendToErp } from '@/lib/device-remote/alerts'
import { EVENT_KINDS, mergeFgStats, type DeviceEvent, type DeviceStatus, type StoredStatus } from '@/lib/device-remote/shared'
import { cleanActs } from '@/lib/ops-monitor/shared'
import {
  appendActs, appendEvents, readAlertState, readControl, readEvents, readStats, readStatus, writeAlertState, writeStats, writeStatus,
} from '@/lib/device-remote/store'

// 매장 기기 신호(2026-12-21) — 별내 체험기 시작 화면이 1분마다(그리고 문제가 생긴 때 바로) 보낸다(lib/funground/device-beat.ts).
//   POST { key: 설치 기기 키(dv-…), status, stats?(이 기기 통계 전부 — 바뀐 때만), events?(아직 안 보낸 문제 기록), needStats?(기기 통계가 비었음),
//          acts?(상황판 기록 — 기기가 한 일, 성공 · 실패 모두, 2026-12-23) }
//   화면이 닫힐 때 마지막 신호는 status.closing { at, reason } 을 싣는다(관리자 창 「앱 종료」 · 화면 닫힘 — 2026-12-23)
//   → { now, control(맡겨 둔 원격 명령), web(지금 운영 배포 번호), stats?(서버에 모아 둔 통계 — needStats 일 때), ackActs?(받아 둔 마지막 일의 at) }
// 설치 기기 키가 맞아야 한다(키 없이 꾸밀 수 없다). 알림 판단 · ERP 보내기는 답한 뒤에(after).

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const BODY_LIMIT = 256 * 1024
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function cleanStatus(raw: unknown): DeviceStatus | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const cam = s.camera && typeof s.camera === 'object' ? s.camera as Record<string, unknown> : null
  const notice = s.notice && typeof s.notice === 'object' ? s.notice as Record<string, unknown> : {}
  const closing = s.closing && typeof s.closing === 'object' ? s.closing as Record<string, unknown> : null
  const applied: Record<string, number> = {}
  if (s.applied && typeof s.applied === 'object') for (const [k, v] of Object.entries(s.applied)) if (/^[a-z]{2,12}$/.test(k) && num(v) !== null) applied[k] = v as number
  return {
    at: num(s.at) ?? 0,
    bootAt: num(s.bootAt) ?? 0,
    app: str(s.app, 20) || null,
    web: str(s.web, 60) || null,
    inApp: s.inApp === true,
    screen: str(s.screen, 20) || 'start',
    notice: { active: notice.active === true, kind: str(notice.kind, 12), title: str(notice.title, 60), resumeAt: num(notice.resumeAt) },
    hidden: Array.isArray(s.hidden) ? s.hidden.filter((h): h is string => typeof h === 'string').map((h) => h.slice(0, 30)).slice(0, 12) : [],
    camera: cam ? { reachable: cam.reachable === true, connected: cam.connected === true, model: str(cam.model, 60) || null, error: str(cam.error, 160) || null } : null,
    printer: str(s.printer, 80) || null,
    printerState: s.printerState === 'ok' || s.printerState === 'offline' || s.printerState === 'missing' || s.printerState === 'error' ? s.printerState : null,
    printerDetail: str(s.printerDetail, 120) || null,
    fakeGuest: s.fakeGuest === true,
    lastGuestAt: num(s.lastGuestAt),
    lastPrintAt: num(s.lastPrintAt),
    applied,
    screenSize: str(s.screenSize, 20) || undefined,
    settings: s.settings && typeof s.settings === 'object' ? cleanFgSettings(s.settings) : null,
    closing: closing && num(closing.at) ? { at: num(closing.at)!, reason: str(closing.reason, 80) || '화면 닫힘', ...(closing.admin === true ? { admin: true } : {}) } : null,
  }
}

function cleanEvents(raw: unknown, now: number): DeviceEvent[] {
  if (!Array.isArray(raw)) return []
  return raw.slice(-60).flatMap((e) => {
    if (!e || typeof e !== 'object') return []
    const v = e as Record<string, unknown>
    const at = num(v.at)
    if (!at || at > now + 3600_000 || now - at > 14 * 86400_000 || !EVENT_KINDS.includes(v.kind as DeviceEvent['kind'])) return []
    return [{ at, kind: v.kind as DeviceEvent['kind'], program: str(v.program, 20) || null, detail: str(v.detail, 300) }]
  })
}

export async function POST(request: NextRequest) {
  const text = await request.text().catch(() => '')
  if (text.length > BODY_LIMIT) return NextResponse.json({ error: 'too large' }, { status: 413 })
  let body: Record<string, unknown>
  try { body = JSON.parse(text) } catch { return NextResponse.json({ error: 'bad json' }, { status: 400 }) }
  const device = readDeviceKey(body.key)
  if (!device) return NextResponse.json({ error: '설치 기기 키가 맞지 않아요.' }, { status: 403 })
  const status = cleanStatus(body.status)
  if (!status) return NextResponse.json({ error: 'status 가 없어요.' }, { status: 400 })

  const now = Date.now()
  try {
    const stored: StoredStatus = { ...status, receivedAt: now }
    const events = cleanEvents(body.events, now)
    const sentByDevice = events.length
    // 새 화면의 첫 신호(켜짐 기록) — 그 전에 앱이 꺼져 있었으면 「앱 꺼져 있었음」 한 줄(2026-12-23)
    if (events.some((e) => e.kind === 'boot')) {
      const off = offSpanEvent(await readStatus(device).catch(() => null), status, now)
      if (off) events.unshift(off)
    }
    const [control] = await Promise.all([
      readControl(device),
      writeStatus(device, stored),
    ])
    let merged = null
    if (body.stats || body.needStats) {
      const server = await readStats(device)
      merged = body.stats ? mergeFgStats(server, normalizeFgStats(body.stats)) : server
      if (body.stats && JSON.stringify(merged) !== JSON.stringify(server)) await writeStats(device, merged)
    }
    const allEvents = events.length ? await appendEvents(device, events) : null
    const acts = cleanActs(body.acts, now, 'fg')
    const ackActs = acts.length ? await appendActs(device, acts) : null

    after(async () => {
      try {
        const [state, list] = await Promise.all([readAlertState(device), allEvents ? Promise.resolve(allEvents) : readEvents(device)])
        const judged = judgeBeat({ device, status: stored, events: list, settings: control.alerts, state, now })
        if (judged.changed) await writeAlertState(device, judged.state)
        for (const alert of judged.alerts) {
          const sent = await sendToErp(alert)
          if (!sent.ok) console.error('[device-beat] 알림 못 보냄', device, alert.kind, sent.error)
        }
      } catch (error) {
        console.error('[device-beat] 알림 판단 실패', device, error instanceof Error ? error.message : error)
      }
    })

    const { alerts: _alerts, ...commands } = control
    void _alerts
    return NextResponse.json({
      now,
      control: commands,
      web: process.env.VERCEL_DEPLOYMENT_ID ?? null,
      ...(body.needStats && merged ? { stats: merged } : {}),
      ...(sentByDevice ? { ackEvents: sentByDevice } : {}),
      ...(ackActs ? { ackActs } : {}),
    })
  } catch (error) {
    console.error('[device-beat]', device, error instanceof Error ? error.message : error)
    return NextResponse.json({ error: '기록을 저장하지 못했어요.' }, { status: 503 })
  }
}
