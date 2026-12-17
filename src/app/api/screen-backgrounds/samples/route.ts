import { NextRequest, NextResponse } from 'next/server'
import { readSampleSets } from '@/lib/print-samples/store'
import { deviceDenied, deviceFailure, deviceHeaders } from '../device-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 샘플 인쇄 목록 — 기기 관리자(PIN, 10분 세션)만. 그림은 1시간짜리 주소로 준다. src/lib/print-samples */
export async function GET(request: NextRequest) {
  const denied = deviceDenied(request); if (denied) return denied
  try {
    return NextResponse.json({ sets: await readSampleSets() }, { headers: deviceHeaders })
  } catch (error) { return deviceFailure(error, '샘플 목록을 불러오지 못했습니다.') }
}
