import { NextResponse, type NextRequest } from 'next/server'
import { cleanAlerts } from '@/lib/device-remote/shared'
import { hasMonitor, monitorConfigured, setMonitorCookie, tryMonitorPassword } from '@/lib/ops-monitor/auth'
import { randomBytes } from 'node:crypto'
import { BOOTH_CMD_LABEL, boothCmdPath, DISMISS_MEMO_MAX, isBoothCmd, isBoothTarget, MONITOR_TARGETS, SIGNAGE_CODE, type BoothCmdFile, type MonitorConfig } from '@/lib/ops-monitor/shared'
import { writeJson } from '@/lib/device-remote/store'
import { appendLog, LOG_DAY, logDayOf, readConfig, readDayLog, readDismissals, readSnapshot, writeConfig, writeDismissals } from '@/lib/ops-monitor/store'
import { runWatch, sendTestAlert } from '@/lib/ops-monitor/watch'

// 사무실 상황판(/ops-monitor) API — 2026-12-23
//   GET ?day=YYYY-MM-DD(기본 오늘) &full=1 → { snapshot(1분마다 크론이 만든 지금 상태), log(그날 기록 — full 이 아니면 끝 1000줄), logDay, logTotal,
//        config(감시 켬 · 알림 시간 · 원격 코드는 앞 4자리만) }
//   POST { action: 'login', password } · { action: 'logout' } · { action: 'check' }(지금 확인) · { action: 'config', config } · { action: 'test' }(노션 시험)
//        { action: 'dismiss', target, key, since, memo }(메모 남기고 알림 해제) · { action: 'undismiss', target, key, since }(해제 취소) — 저장 뒤 바로 한 번 확인한다
//        { action: 'show', targets: [기기 id], shown }(상황판에 보이기 켜고 끄기, 2026-12-28) — 다른 설정은 그대로, 기록에 한 줄 남기고 바로 한 번 확인한다
//        { action: 'boothCmd', target, cmd }(포토부스 원격 명령, 2026-12-30) — 부스가 다음 1분 신호에서 받아 한 번만 한다(10분 지나면 버림)

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const NO_STORE = { 'Cache-Control': 'no-store' }
/** 15초마다 읽는 화면에 보내는 기록 줄 수(하루 전부는 「이 날 전부」로) */
const LOG_PAGE = 1000

function publicConfig(c: MonitorConfig) {
  return {
    targets: c.targets,
    signage: Object.fromEntries(Object.entries(c.signage).map(([id, s]) => [id, { code: `${s.code.slice(0, 4)}-····` }])),
  }
}

export async function GET(request: NextRequest) {
  if (!hasMonitor(request)) return NextResponse.json({ in: false, ready: monitorConfigured() }, { status: 401, headers: NO_STORE })
  try {
    const want = request.nextUrl.searchParams.get('day') ?? ''
    const day = LOG_DAY.test(want) ? want : logDayOf(Date.now())
    const full = request.nextUrl.searchParams.get('full') === '1'
    const [snapshot, log, config] = await Promise.all([readSnapshot(), readDayLog(day), readConfig()])
    return NextResponse.json({
      in: true, now: Date.now(), targets: MONITOR_TARGETS, snapshot, log: full ? log : log.slice(-LOG_PAGE), logDay: day, logTotal: log.length, config: publicConfig(config),
    }, { headers: NO_STORE })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '읽지 못했어요.' }, { status: 503, headers: NO_STORE })
  }
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  const action = body?.action
  if (action === 'login') {
    const r = await tryMonitorPassword(body?.password)
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status, headers: NO_STORE })
    const res = NextResponse.json({ ok: true }, { headers: NO_STORE })
    setMonitorCookie(res, true)
    return res
  }
  if (action === 'logout') {
    const res = NextResponse.json({ ok: true }, { headers: NO_STORE })
    setMonitorCookie(res, false)
    return res
  }
  if (!hasMonitor(request)) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401, headers: NO_STORE })

  try {
    if (action === 'check') {
      const r = await runWatch()
      return NextResponse.json({ ok: true, sent: r.sent, failed: r.failed, snapshot: r.snapshot }, { headers: NO_STORE })
    }
    if (action === 'dismiss' || action === 'undismiss') {
      const target = String(body?.target ?? '')
      const key = String(body?.key ?? '')
      const since = Number(body?.since)
      if (!MONITOR_TARGETS.some((t) => t.id === target) || !/^[a-zA-Z0-9-]{1,40}$/.test(key) || !Number.isFinite(since)) {
        return NextResponse.json({ error: '해제할 문제를 찾지 못했어요.' }, { status: 400, headers: NO_STORE })
      }
      const memo = String(body?.memo ?? '').replace(/\s+/g, ' ').trim().slice(0, DISMISS_MEMO_MAX)
      if (action === 'dismiss' && !memo) return NextResponse.json({ error: '메모를 적어 주세요.' }, { status: 400, headers: NO_STORE })
      const now = Date.now()
      const list = (await readDismissals(now)).filter((d) => !(d.target === target && d.key === key && d.since === since))
      if (action === 'dismiss') list.push({ target, key, since, at: now, memo })
      await writeDismissals(list)
      const r = await runWatch()
      return NextResponse.json({ ok: true, snapshot: r.snapshot }, { headers: NO_STORE })
    }
    if (action === 'show') {
      const ids = Array.isArray(body?.targets) ? body.targets.map(String) : []
      const defs = MONITOR_TARGETS.filter((t) => ids.includes(t.id))
      if (!defs.length || typeof body?.shown !== 'boolean') return NextResponse.json({ error: '켜고 끌 기기를 찾지 못했어요.' }, { status: 400, headers: NO_STORE })
      const shown = body.shown
      const config = await readConfig()
      const changed = defs.filter((t) => config.targets[t.id].shown !== shown)
      for (const t of changed) config.targets[t.id] = { ...config.targets[t.id], shown }
      await writeConfig(config)
      const now = Date.now()
      await appendLog(changed.map((t) => ({
        id: now.toString(36) + randomBytes(3).toString('hex'), at: now, target: t.id, level: 'info' as const, kind: 'shown',
        title: shown ? '상황판에 다시 켬' : '상황판에서 끔', message: shown ? '다음 확인부터 다시 감시하고 알려요.' : '카드를 숨기고 감시 · 경고 · 노션 알림을 멈춰요. 기록 · 결과물은 그대로예요.',
      })))
      const r = await runWatch()
      return NextResponse.json({ ok: true, config: publicConfig(config), snapshot: r.snapshot }, { headers: NO_STORE })
    }
    if (action === 'boothCmd') {
      const target = String(body?.target ?? '')
      const cmd = body?.cmd
      if (!isBoothTarget(target) || !isBoothCmd(cmd)) return NextResponse.json({ error: '보낼 부스나 명령을 찾지 못했어요.' }, { status: 400, headers: NO_STORE })
      const now = Date.now()
      const file: BoothCmdFile = { id: now.toString(36) + randomBytes(4).toString('hex'), cmd, at: now }
      await writeJson(boothCmdPath(target), file)
      await appendLog([{
        id: now.toString(36) + randomBytes(3).toString('hex'), at: now, target, level: 'info', kind: 'remote',
        title: `원격 명령 보냄 · ${BOOTH_CMD_LABEL[cmd]}`, message: '부스가 1분 안에 받아서 해요. 10분 안에 못 받으면 버려요.',
      }])
      return NextResponse.json({ ok: true, cmd: file }, { headers: NO_STORE })
    }
    if (action === 'test') {
      const r = await sendTestAlert()
      return NextResponse.json(r, { status: r.ok ? 200 : 502, headers: NO_STORE })
    }
    if (action === 'config') {
      const want = (body?.config ?? {}) as Partial<MonitorConfig>
      const config = await readConfig()
      for (const t of MONITOR_TARGETS) {
        const c = want.targets?.[t.id]
        if (c) config.targets[t.id] = { enabled: c.enabled !== false, shown: c.shown !== false, alerts: cleanAlerts(c.alerts) }
      }
      // 원격 코드는 새로 넣을 때만(화면에는 가린 값만 보낸다)
      for (const t of MONITOR_TARGETS.filter((x) => x.type === 'signage')) {
        const code = String(want.signage?.[t.id]?.code ?? '').trim().toUpperCase()
        if (SIGNAGE_CODE.test(code)) config.signage[t.id] = { code }
        else if (code && !code.includes('·')) return NextResponse.json({ error: '원격 코드는 사이니지 앱 설정 탭의 8자리(예: ABCD-EF23)예요.' }, { status: 400, headers: NO_STORE })
      }
      await writeConfig(config)
      return NextResponse.json({ ok: true, config: publicConfig(config) }, { headers: NO_STORE })
    }
    return NextResponse.json({ error: '모르는 일이에요.' }, { status: 400, headers: NO_STORE })
  } catch (error) {
    console.error('[ops-monitor]', action, error instanceof Error ? error.message : error)
    return NextResponse.json({ error: error instanceof Error ? error.message : '실패했어요.' }, { status: 503, headers: NO_STORE })
  }
}
