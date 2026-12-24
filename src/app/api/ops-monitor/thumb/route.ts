import { NextResponse, type NextRequest } from 'next/server'
import { readDeviceKey } from '@/lib/demo-clean-server'
import { readBytes, writeBytes } from '@/lib/device-remote/store'
import { hasMonitor } from '@/lib/ops-monitor/auth'
import { BOOTH_UNIT, isBoothTarget, MONITOR_TARGETS, THUMB_DIR, THUMB_FILE, THUMB_MAX_BYTES, screenThumbFile } from '@/lib/ops-monitor/shared'

// 사무실 상황판 기기 썸네일(2026-12-23 사용자 「현장 기기 상황판에 기기별로 썸네일」)
//   POST — 현장 기기가 1분마다 자기 화면을 작게 찍어 올린다(lib/ops-monitor/screen-thumb.ts). 한 기기 한 장, 늘 덮어쓴다.
//          별내 { key: 설치 기기 키(dv-…), img }  ·  JIMFFLEX { role: stage|touch|desk, dev, img }  ·  일반 포토부스 { booth: 상황판 기기, unit, img }  — img 는 JPEG data URL
//   GET ?f=<파일> — 상황판(로그인 쿠키)만. 사이니지 그림(sg-…)은 크론이 PC 에서 받아 둔다(lib/ops-monitor/watch.ts)

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const JIMFF_ROLES = new Set(['stage', 'touch', 'desk'])

export async function POST(request: NextRequest) {
  const text = await request.text().catch(() => '')
  if (text.length > THUMB_MAX_BYTES * 1.4 + 2048) return NextResponse.json({ error: '그림이 너무 커요.' }, { status: 413 })
  let body: Record<string, unknown> | null = null
  try { body = JSON.parse(text) as Record<string, unknown> } catch { /* 아래에서 */ }
  if (!body) return NextResponse.json({ error: '모양이 맞지 않아요.' }, { status: 400 })

  let target: string | null = null
  if (typeof body.key === 'string') {
    const device = readDeviceKey(body.key)
    if (device && MONITOR_TARGETS.some((t) => t.id === device && t.type === 'funground')) target = device
  } else if (typeof body.role === 'string' && JIMFF_ROLES.has(body.role)) {
    // JIMFFLEX 기기는 따로 키가 없다 — 기기 이름 모양만 본다(상황판에서만 보이는 그림 한 장이라 꾸며도 해가 작다)
    const role = body.role
    if (typeof body.dev === 'string' && new RegExp(`^${role}-[a-z0-9]{3,12}$`).test(body.dev)) target = `jimff-${role}`
  } else if (typeof body.booth === 'string' && isBoothTarget(body.booth) && typeof body.unit === 'string' && BOOTH_UNIT.test(body.unit)) {
    // 일반 포토부스(2026-12-25) — JIMFFLEX 와 같은 판단(키 없음 · 모양만)
    target = body.booth
  }
  if (!target) return NextResponse.json({ error: '상황판에 없는 기기예요.' }, { status: 403 })

  const m = /^data:image\/jpeg;base64,([A-Za-z0-9+/=]+)$/.exec(typeof body.img === 'string' ? body.img : '')
  const bytes = m ? Buffer.from(m[1], 'base64') : null
  if (!bytes || bytes.length < 200 || bytes.length > THUMB_MAX_BYTES || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[2] !== 0xff) {
    return NextResponse.json({ error: 'JPEG 그림이 아니에요.' }, { status: 400 })
  }
  try {
    await writeBytes(`${THUMB_DIR}/${screenThumbFile(target)}`, bytes, 'image/jpeg')
    return NextResponse.json({ ok: true })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : '저장하지 못했어요.' }, { status: 503 })
  }
}

export async function GET(request: NextRequest) {
  if (!hasMonitor(request)) return new NextResponse(null, { status: 401 })
  const f = request.nextUrl.searchParams.get('f') ?? ''
  if (!THUMB_FILE.test(f)) return new NextResponse(null, { status: 400 })
  const bytes = await readBytes(`${THUMB_DIR}/${f}`).catch(() => null)
  if (!bytes) return new NextResponse(null, { status: 404, headers: { 'Cache-Control': 'no-store' } })
  // 주소에 올라온 때(v)가 붙는다 — 같은 주소는 같은 그림이라 브라우저에 하루 둔다
  return new NextResponse(new Uint8Array(bytes), { headers: { 'Content-Type': 'image/jpeg', 'Cache-Control': 'private, max-age=86400' } })
}
