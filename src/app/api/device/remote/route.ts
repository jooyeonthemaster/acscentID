import { NextResponse, type NextRequest } from 'next/server'
import { sameOrigin } from '@/lib/screen-backgrounds/device-auth'
import { fungroundPlanPrograms } from '@/lib/funground/demo'
import { remoteSessionOk, setRemoteSession, tryRemotePin } from '@/lib/device-remote/auth'
import { sendToErp } from '@/lib/device-remote/alerts'
import { cleanAlerts, DEVICE_NAME, deviceLabel, REMOTE_DEVICES, remoteDeviceKnown, type DeviceControl, type NoticeCommand } from '@/lib/device-remote/shared'
import { cleanFgSettings } from '@/lib/funground/device-settings-core'
import {
  appendEvents, DeviceStoreError, readAlertState, readControl, readEvents, readStats, readStatus, writeControl,
} from '@/lib/device-remote/store'

// 원격 관리 화면(/device-remote) 뒤 — 2026-12-21 사용자 지시 「원격으로 관리하기 편하게」.
//   GET  ?d=<기기>  상태 · 통계 · 문제 기록 · 맡긴 명령 · 알림 설정(로그인 필요 — 아니면 401 needPin)
//   POST { d, action, … }
//     unlock { pin }     그 기기 관리자 비밀번호(기기 전용이 있으면 그것) → 12시간
//     logout
//     programs { hidden } 시작 화면에서 내릴 체험(적어도 하나는 켜 둔다)
//     notice { notice }   운영 안내 화면 띄우기 · 내리기
//     reload · update     화면 다시 불러오기 · 앱 업데이트(손님이 없을 때 기기가 한다)
//     alerts { alerts }   알림 켜기 · 영업 시간 · 쉬는 요일 · 꺼짐 기준(분)
//     test-alert          노션 알림 시험
// 기기는 1분마다 신호(/api/device/beat)에서 명령을 받아 간다.

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const NOTICE_KINDS = ['break', 'check', 'meal', 'closed', 'custom']
const s = (v: unknown, max: number) => (typeof v === 'string' ? v.trim().slice(0, max) : '')

function cleanNotice(raw: unknown): NoticeCommand | null {
  if (!raw || typeof raw !== 'object') return null
  const v = raw as Record<string, unknown>
  const kind = NOTICE_KINDS.includes(v.kind as string) ? v.kind as string : 'break'
  const resumeAt = typeof v.resumeAt === 'number' && Number.isFinite(v.resumeAt) && kind !== 'closed' && v.resumeAt > Date.now() && v.resumeAt < Date.now() + 12 * 3600_000 ? v.resumeAt : null
  return { active: v.active === true, kind, title: s(v.title, 40), message: s(v.message, 200), resumeAt, autoResume: v.autoResume !== false }
}

async function latestAppVersion(request: NextRequest): Promise<string | null> {
  try {
    const res = await fetch(new URL('/booth-app/latest.json', request.nextUrl.origin), { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    const version = (JSON.parse((await res.json() as { payload: string }).payload) as { version?: string }).version
    return typeof version === 'string' ? version : null
  } catch { return null }
}

const deviceOf = (raw: unknown) => {
  const d = s(raw, 24)
  return DEVICE_NAME.test(d) && remoteDeviceKnown(d) ? d : null
}
const fail = (error: string, status: number, extra: Record<string, unknown> = {}) => NextResponse.json({ error, ...extra }, { status })

export async function GET(request: NextRequest) {
  const device = deviceOf(request.nextUrl.searchParams.get('d'))
  if (!device) return fail('모르는 기기예요.', 404)
  if (!remoteSessionOk(request, device)) return fail('비밀번호를 넣어 주세요.', 401, { needPin: true, label: deviceLabel(device) })
  try {
    const [status, stats, events, control, alerts, latestApp] = await Promise.all([
      readStatus(device), readStats(device), readEvents(device), readControl(device), readAlertState(device), latestAppVersion(request),
    ])
    return NextResponse.json({
      device, label: deviceLabel(device), place: REMOTE_DEVICES[device]?.place ?? '시험', now: Date.now(),
      status, stats, events: events.slice(-120).reverse(), control, alerts,
      liveWeb: process.env.VERCEL_DEPLOYMENT_ID ?? null, latestApp,
      programs: fungroundPlanPrograms('a').map((p) => ({ key: p.key, tag: p.tag, name: p.name })),
      erp: Boolean(process.env.ERP_DEVICE_ALERT_URL && process.env.ERP_DEVICE_ALERT_TOKEN),
    }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    return fail(error instanceof DeviceStoreError ? error.message : '기기 기록을 읽지 못했어요.', 503)
  }
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return fail('다른 사이트의 요청이에요.', 403)
  let body: Record<string, unknown>
  try { body = JSON.parse((await request.text()).slice(0, 4000)) } catch { return fail('본문을 읽지 못했어요.', 400) }
  const device = deviceOf(body.d)
  if (!device) return fail('모르는 기기예요.', 404)
  const action = s(body.action, 20)

  if (action === 'unlock') {
    try {
      const result = await tryRemotePin(device, body.pin)
      if (!result.ok) return fail(result.error, result.status)
      const response = NextResponse.json({ ok: true })
      setRemoteSession(request, response, device)
      return response
    } catch { return fail('서버에 연결하지 못했어요. 잠시 뒤 다시 해 주세요.', 503) }
  }
  if (action === 'logout') {
    const response = NextResponse.json({ ok: true })
    setRemoteSession(request, response, null)
    return response
  }
  if (!remoteSessionOk(request, device)) return fail('비밀번호를 다시 넣어 주세요.', 401, { needPin: true })

  try {
    const now = Date.now()
    const control: DeviceControl = await readControl(device)
    let note = ''
    if (action === 'programs') {
      const all = fungroundPlanPrograms('a').map((p) => p.key)
      const hidden = Array.isArray(body.hidden) ? [...new Set(body.hidden.filter((k): k is string => typeof k === 'string' && all.includes(k)))] : null
      if (!hidden) return fail('내릴 체험 목록이 없어요.', 400)
      if (hidden.length >= all.length) return fail('적어도 한 가지는 켜 두어야 해요.', 400)
      control.programs = { id: now, hidden }
      note = hidden.length ? `체험 내림: ${hidden.map((k) => fungroundPlanPrograms('a').find((p) => p.key === k)?.tag ?? k).join(' · ')}` : '체험 모두 켬'
    } else if (action === 'notice') {
      const notice = cleanNotice(body.notice)
      if (!notice) return fail('안내 내용이 없어요.', 400)
      control.notice = { id: now, notice }
      note = notice.active ? `운영 안내 띄움: ${notice.title || notice.kind}` : '운영 안내 내림'
    } else if (action === 'settings') {
      if (!body.settings || typeof body.settings !== 'object') return fail('바꿀 설정이 없어요.', 400)
      const value = cleanFgSettings(body.settings)
      control.settings = { id: now, value }
      note = `촬영 · 인쇄 자동: 자동 촬영 ${value.autoShot ? '켬' : '끔'} · 자동 인쇄 ${value.autoPrint ? `${value.autoPrintSec}초` : '끔'} · 인쇄 뒤 처음으로 ${value.autoHome ? '켬' : '끔'} · 시작 화면 음악 ${value.lobbyBgm ? '켬' : '끔'} · 음악 ${Math.round(value.bgmLevel * 100)}% · 목소리 ${Math.round(value.voiceLevel * 100)}%`
    } else if (action === 'reload') {
      control.reload = { id: now }
      note = '화면 다시 불러오기'
    } else if (action === 'update') {
      control.update = { id: now }
      note = '앱 업데이트'
    } else if (action === 'alerts') {
      control.alerts = cleanAlerts(body.alerts)
      note = `알림 설정: ${control.alerts.enabled ? `켬 · ${control.alerts.open}~${control.alerts.close} · ${control.alerts.offlineMin}분` : '끔'}`
    } else if (action === 'test-alert') {
      const sent = await sendToErp({ device, kind: 'test', state: 'problem', at: now, title: `${deviceLabel(device)} 알림 시험`, message: `원격 관리 화면에서 보낸 시험 알림이에요. 기기에 문제가 생기면 이렇게 와요.` })
      return sent.ok ? NextResponse.json({ ok: true }) : fail(sent.error ?? '알림을 보내지 못했어요.', 502)
    } else {
      return fail('모르는 명령이에요.', 400)
    }
    await writeControl(device, control)
    await appendEvents(device, [{ at: now, kind: 'remote', program: null, detail: `원격: ${note}` }]).catch(() => undefined)
    return NextResponse.json({ ok: true, control })
  } catch (error) {
    return fail(error instanceof DeviceStoreError ? error.message : '저장하지 못했어요.', 503)
  }
}
