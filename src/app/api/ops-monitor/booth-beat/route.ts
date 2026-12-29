import { after, NextResponse, type NextRequest } from 'next/server'
import { appendActs, readJson, writeJson } from '@/lib/device-remote/store'
import { markDeviceResult } from '@/lib/ops-monitor/results'
import { BOOTH_CMD_TTL_MS, BOOTH_UNIT, boothBeatPath, boothCmdPath, cleanActs, isBoothTarget, type BoothBeatFile, type BoothBeatStatus, type BoothCmdFile } from '@/lib/ops-monitor/shared'

// 일반 포토부스 신호(2026-12-25 재능대 상상플랫폼 팝업 — 사용자 「현장 기기 상황판에도 추가」).
//   부스 화면(lib/ops-monitor/booth-beat.ts)이 1분마다 보낸다:
//   POST { target: 상황판 기기(jeiu-pick), unit: 이 화면 이름, status, acts?(기기가 한 일), results?([{ kind: photo|share, token }] 손님이 QR 로 받은 결과) }
//   → { now, ackActs?(받아 둔 마지막 일의 at) }
// 부스에는 설치 기기 키가 없다 — 상황판에 있는 기기 이름 · 화면 이름 모양만 본다(상황판에서만 보이는 상태라 꾸며도 해가 작다, 썸네일과 같은 판단).
// 저장은 device-config/ops-monitor/booth/<기기>.json(화면마다 마지막 상태), 기기 일은 device-config/<기기>/acts-<날짜>.json(별내와 같은 자리).

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const BODY_LIMIT = 256 * 1024
/** 이보다 오래 조용한 화면은 파일에서 뺀다 */
const UNIT_KEEP_MS = 6 * 3600_000
const str = (v: unknown, max: number) => (typeof v === 'string' ? v.slice(0, max) : '')
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)

function cleanStatus(raw: unknown): BoothBeatStatus | null {
  if (!raw || typeof raw !== 'object') return null
  const s = raw as Record<string, unknown>
  const cam = s.camera && typeof s.camera === 'object' ? s.camera as Record<string, unknown> : null
  const today = s.today && typeof s.today === 'object' ? s.today as Record<string, unknown> : {}
  const starts: Record<string, number> = {}
  if (today.starts && typeof today.starts === 'object') {
    for (const [k, v] of Object.entries(today.starts)) if (/^[a-z-]{2,24}$/.test(k) && num(v) !== null) starts[k] = Math.max(0, Math.min(9999, Math.round(v as number)))
  }
  const closing = s.closing && typeof s.closing === 'object' ? s.closing as Record<string, unknown> : null
  const paper = s.paper && typeof s.paper === 'object' ? s.paper as Record<string, unknown> : null
  const count = (v: unknown) => Math.max(0, Math.min(9999, Math.round(num(v) ?? 0)))
  const ps = s.printerState
  return {
    at: num(s.at) ?? 0,
    bootAt: num(s.bootAt) ?? 0,
    app: str(s.app, 20) || null,
    web: str(s.web, 60) || null,
    inApp: s.inApp === true,
    // 전용 앱 이름 · 하나만 여는 프로그램 — 빠져 있어 상황판에 「일반 포토부스 앱」으로 보였다(2026-12-30 고침)
    appName: str(s.appName, 40) || null,
    locked: str(s.locked, 40) || null,
    screen: str(s.screen, 24) || 'pick',
    camera: cam ? { reachable: cam.reachable === true, connected: cam.connected === true, model: str(cam.model, 60) || null, error: str(cam.error, 160) || null, seen: cam.seen === true } : null,
    printer: str(s.printer, 80) || null,
    printerState: ps === 'ok' || ps === 'offline' || ps === 'missing' || ps === 'error' ? ps : null,
    printerDetail: str(s.printerDetail, 120) || null,
    today: {
      day: /^\d{4}-\d{2}-\d{2}$/.test(str(today.day, 10)) ? str(today.day, 10) : '',
      starts,
      prints: Math.max(0, Math.min(9999, Math.round(num(today.prints) ?? 0))),
      printFails: Math.max(0, Math.min(9999, Math.round(num(today.printFails) ?? 0))),
      ...(num(today.ai) !== null ? { ai: count(today.ai), aiLocal: count(today.aiLocal) } : {}),
    },
    paper: paper ? { left: num(paper.left) === null ? null : count(paper.left), roll: str(paper.roll, 20) || null, why: str(paper.why, 120) || null, at: num(paper.at) ?? 0 } : null,
    screenSince: num(s.screenSince) ?? undefined,
    lastGuestAt: num(s.lastGuestAt),
    lastPrintAt: num(s.lastPrintAt),
    screenSize: str(s.screenSize, 20) || undefined,
    closing: closing && num(closing.at) ? { at: num(closing.at)!, reason: str(closing.reason, 80) || '화면 닫힘' } : null,
  }
}

export async function POST(request: NextRequest) {
  const text = await request.text().catch(() => '')
  if (text.length > BODY_LIMIT) return NextResponse.json({ error: 'too large' }, { status: 413 })
  let body: Record<string, unknown>
  try { body = JSON.parse(text) } catch { return NextResponse.json({ error: 'bad json' }, { status: 400 }) }
  const target = str(body.target, 24)
  const unit = str(body.unit, 16)
  if (!isBoothTarget(target) || !BOOTH_UNIT.test(unit)) return NextResponse.json({ error: '상황판에 없는 기기예요.' }, { status: 403 })
  const status = cleanStatus(body.status)
  if (!status) return NextResponse.json({ error: 'status 가 없어요.' }, { status: 400 })

  const now = Date.now()
  try {
    const old = await readJson<BoothBeatFile>(boothBeatPath(target))
    const units: BoothBeatFile['units'] = {}
    for (const [k, v] of Object.entries(old?.units ?? {})) if (v && now - (v.receivedAt ?? 0) < UNIT_KEEP_MS) units[k] = v
    units[unit] = { status, receivedAt: now }
    await writeJson(boothBeatPath(target), { units } satisfies BoothBeatFile)
    const acts = cleanActs(body.acts, now, 'booth')
    const ackActs = acts.length ? await appendActs(target, acts) : null
    // 손님이 QR 로 받은 결과 — 상황판 「결과물」에 표시만(그림은 원래 자리)
    const results = Array.isArray(body.results) ? body.results.slice(0, 20) : []
    if (results.length) {
      after(async () => {
        for (const r of results) {
          const v = r && typeof r === 'object' ? r as Record<string, unknown> : {}
          const kind = v.kind === 'share' ? 'share' : v.kind === 'photo' ? 'photo' : null
          if (kind && typeof v.token === 'string') await markDeviceResult(target, kind, v.token).catch(() => {})
        }
      })
    }
    // 상황판 원격 명령 — 부스가 했다고 알리면(ackCmd) 닫고, 아직이면 대답에 싣는다(10분 지난 것은 버림)
    let cmd: { id: string; cmd: BoothCmdFile['cmd'] } | null = null
    const pending = await readJson<BoothCmdFile>(boothCmdPath(target)).catch(() => null)
    if (pending && !pending.ackAt) {
      if (typeof body.ackCmd === 'string' && body.ackCmd === pending.id) await writeJson(boothCmdPath(target), { ...pending, ackAt: now, ackUnit: unit } satisfies BoothCmdFile)
      else if (now - pending.at < BOOTH_CMD_TTL_MS && status.inApp) cmd = { id: pending.id, cmd: pending.cmd }
    }
    return NextResponse.json({ now, ...(ackActs ? { ackActs } : {}), ...(results.length ? { ackResults: results.length } : {}), ...(cmd ? { cmd } : {}) })
  } catch (error) {
    console.error('[booth-beat]', target, error instanceof Error ? error.message : error)
    return NextResponse.json({ error: '기록을 저장하지 못했어요.' }, { status: 503 })
  }
}
