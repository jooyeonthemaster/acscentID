import { NextRequest, NextResponse } from 'next/server'
import { readDeviceKey } from '@/lib/demo-clean-server'
import { readSampleSets } from '@/lib/print-samples/store'
import { deviceDenied, deviceFailure, deviceHeaders } from '../device-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 샘플 인쇄 목록 — 기기 관리자(PIN, 10분 세션)만. ?device= 설치 기기 키면 그 기기 몫만. 그림은 1시간짜리 주소로 준다. src/lib/print-samples */
export async function GET(request: NextRequest) {
  const denied = deviceDenied(request); if (denied) return denied
  try {
    // ?device=<설치 기기 키> — 그 기기 몫(별내 체험기 6종 등)만. 키가 없거나 틀리면 공용 몫
    return NextResponse.json({ sets: await readSampleSets(readDeviceKey(request.nextUrl.searchParams.get('device'))) }, { headers: deviceHeaders })
  } catch (error) { return deviceFailure(error, '샘플 목록을 불러오지 못했습니다.') }
}
