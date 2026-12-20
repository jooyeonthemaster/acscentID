import { NextRequest, NextResponse } from 'next/server'
import { readDeviceKey } from '@/lib/demo-clean-server'
import { pinAttemptAllowed } from '@/lib/screen-backgrounds/device-auth'
import { correctPinFor, readDevicePin, writeDevicePin } from '@/lib/screen-backgrounds/device-pin'
import { deviceBody, deviceDenied, deviceFailure, deviceHeaders } from '../device-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 이 기기에 제 비밀번호가 있나 — 관리자 세션 + 설치 기기 키(?device=) */
export async function GET(request: NextRequest) {
  const denied = deviceDenied(request); if (denied) return denied
  const device = readDeviceKey(request.nextUrl.searchParams.get('device'))
  if (!device) return NextResponse.json({ error: '이 기기의 설치 키를 찾지 못했어요.' }, { status: 400, headers: deviceHeaders })
  try {
    const saved = await readDevicePin(device)
    return NextResponse.json({ own: Boolean(saved), updatedAt: saved?.updatedAt ?? null }, { headers: deviceHeaders })
  } catch (error) { return deviceFailure(error, '기기 설정을 읽지 못했어요.') }
}

/** 이 기기 비밀번호 바꾸기 · 되돌리기 — 관리자 세션 + 설치 기기 키 + 지금 비밀번호. { device, current, next } 또는 { device, current, reset: true } */
export async function POST(request: NextRequest) {
  const denied = deviceDenied(request); if (denied) return denied
  if (!pinAttemptAllowed(request)) return NextResponse.json({ error: '입력이 너무 많아요. 1분 뒤 다시 해 주세요.' }, { status: 429, headers: deviceHeaders })
  try {
    const body = await deviceBody(request)
    const device = readDeviceKey(body.device)
    if (!device) return NextResponse.json({ error: '이 기기의 설치 키를 찾지 못했어요.' }, { status: 400, headers: deviceHeaders })
    if (!(await correctPinFor(body.device, body.current))) return NextResponse.json({ error: '지금 비밀번호가 맞지 않아요.' }, { status: 401, headers: deviceHeaders })
    if (body.reset === true) {
      await writeDevicePin(device, null)
      return NextResponse.json({ own: false }, { headers: deviceHeaders })
    }
    if (typeof body.next !== 'string' || !/^\d{6}$/.test(body.next)) return NextResponse.json({ error: '새 비밀번호는 숫자 6자리예요.' }, { status: 400, headers: deviceHeaders })
    await writeDevicePin(device, body.next)
    return NextResponse.json({ own: true }, { headers: deviceHeaders })
  } catch (error) { return deviceFailure(error, '비밀번호를 바꾸지 못했어요.') }
}
