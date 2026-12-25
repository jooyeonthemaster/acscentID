import crypto from 'node:crypto'
import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { sameOrigin } from '@/lib/screen-backgrounds/device-auth'
import { TEST_SETUP_BUCKET, TEST_SETUP_FILENAME, TEST_SETUP_META, TEST_SETUP_PATH, TEST_SETUP_PIN_SHA256 } from '@/lib/booth/test-setup-store'

// 「포토부스 테스트」 설치 파일 받기(2026-12-25) — /boothtest 화면이 부른다.
// POST { pin } → 비밀번호가 맞으면 10분짜리 서명 주소(받으면 파일 이름 그대로 저장) + 판 정보.
// 설치 파일에 캐논 EDSDK 가 들어 있어 공개 주소에 두지 않는다(src/lib/booth/test-setup-store.ts).

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const headers = { 'Cache-Control': 'no-store' }
const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })

function pinOk(pin: string) {
  const got = crypto.createHash('sha256').update(pin).digest()
  const want = Buffer.from(TEST_SETUP_PIN_SHA256, 'hex')
  return got.length === want.length && crypto.timingSafeEqual(got, want)
}

export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return bad('허용되지 않은 요청입니다.', 403)
  const body = await request.json().catch(() => null)
  const pin = String(body?.pin ?? '').trim()
  if (!/^\d{4,8}$/.test(pin) || !pinOk(pin)) {
    // 마구 넣어 보기를 느리게
    await new Promise((r) => setTimeout(r, 1200))
    return bad('비밀번호가 맞지 않아요.', 401)
  }
  try {
    const store = createServiceRoleClient().storage.from(TEST_SETUP_BUCKET)
    const signed = await store.createSignedUrl(TEST_SETUP_PATH, 600, { download: TEST_SETUP_FILENAME })
    if (signed.error || !signed.data) return bad('설치 파일이 아직 올라가 있지 않아요.', 404)
    let meta: Record<string, unknown> = {}
    const m = await store.download(TEST_SETUP_META)
    if (m.data) meta = JSON.parse(await m.data.text()) as Record<string, unknown>
    return NextResponse.json({ url: signed.data.signedUrl, filename: TEST_SETUP_FILENAME, version: meta.version ?? '', builtAt: meta.builtAt ?? '', size: meta.size ?? 0 }, { headers })
  } catch (e) {
    console.error('[booth-app-test setup]', e)
    return bad('잠시 뒤 다시 해 주세요.', 500)
  }
}
