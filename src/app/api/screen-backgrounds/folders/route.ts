import { NextRequest, NextResponse } from 'next/server'
import { BackgroundError } from '@/lib/screen-backgrounds/store'
import { readBoothFolders, saveBoothFolders } from '@/lib/booth/folders-store'
import { deviceDenied, deviceFailure, deviceHeaders } from '../device-guard'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** 포토부스 프로그램 묶음(모든 부스 공통) — 부스 관리자(우측 하단 길게 → PIN, 10분 세션)만. src/lib/booth/folders.ts */
export async function GET(request: NextRequest) {
  const denied = deviceDenied(request); if (denied) return denied
  try {
    return NextResponse.json(await readBoothFolders(), { headers: deviceHeaders })
  } catch (error) { return deviceFailure(error, '묶음 목록을 불러오지 못했습니다.') }
}

/** PUT { folders, version } — 목록 통째로. version 은 받아 둔 목록의 것(다른 부스가 먼저 고쳤으면 409) */
export async function PUT(request: NextRequest) {
  const denied = deviceDenied(request); if (denied) return denied
  try {
    const raw = await request.text()
    if (raw.length > 40000) throw new BackgroundError('묶음이 너무 많아요.')
    let body: { folders?: unknown; version?: unknown }
    try { body = JSON.parse(raw) } catch { throw new BackgroundError('잘못된 요청입니다.') }
    if (!body || !Array.isArray(body.folders)) throw new BackgroundError('잘못된 요청입니다.')
    return NextResponse.json(await saveBoothFolders(body.folders, body.version), { headers: deviceHeaders })
  } catch (error) { return deviceFailure(error, '묶음을 저장하지 못했습니다.') }
}
