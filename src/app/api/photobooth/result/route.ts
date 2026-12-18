import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { isDemoTicket } from '@/lib/booth/demo-server'
import { readIdolTicket } from '@/lib/booth/idol-generate'
import {
  RESULT_PHOTO_BUCKET,
  RESULT_PHOTO_DIR,
  RESULT_PHOTO_EVENT_DIR,
  createResultToken,
  isResultExpired,
  isResultToken,
  resultPhotoPagePath,
  resultPhotoPath,
  resultRetentionForSite,
  resultTokenCreatedAt,
  RESULT_PHOTO_SHORT_TTL_HOURS,
} from '@/lib/photobooth/result-photo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_SIZE_MB = 4
/** 부스 완성 직후에만 받는다 — 오래된 촬영 기록으로 아무 사진이나 올리는 걸 막는다 */
const SHOT_MAX_AGE_MS = 2 * 60 * 60 * 1000

/** 데모 사진 올리기 — 인스턴스 안에서 1분에 이만큼 */
const DEMO_UPLOADS_PER_MINUTE = 10
let demoWindowStart = 0
let demoWindowCount = 0
function takeDemoUpload(now = Date.now()) {
  if (now - demoWindowStart > 60_000) { demoWindowStart = now; demoWindowCount = 0 }
  return ++demoWindowCount <= DEMO_UPLOADS_PER_MINUTE
}

function validTicket(ticket: unknown) {
  try { readIdolTicket(ticket); return true } catch { return false }
}

/**
 * 부스 완성 사진을 "폰으로 받기"용으로 올린다 (부스 전용, 비로그인)
 * POST /api/photobooth/result  { shotId, imageBase64 } → { token, path }
 * 영업용 데모(/booth-demo)는 촬영 기록 대신 데모 표로: { demoTicket, imageBase64 } — 매장 통계에 남기지 않는다.
 * 포토부스 프로그램 14종은 생성 표로: { ticket, imageBase64 }.
 * site: 'funground' — 펀그라운드 별내 화면(주소 site=funground)에서 올린 결과는 24시간만 보관(토큰에 표시가 들어간다).
 * site: 'jimff' — JIMFFLEX 부스 결과는 행사 끝나고 30일(2027-03-01)까지 · 따로 폴더(result-photo.ts).
 *
 * 손님이 [폰으로 받기]를 누른 사진과 인화물 QR(행사 모드)용 사진을 7일(펀그라운드 24시간) 보관한다 (src/lib/photobooth/result-photo.ts).
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const shotId = typeof body?.shotId === 'string' ? body.shotId : ''
    const imageBase64 = typeof body?.imageBase64 === 'string' ? body.imageBase64 : ''
    // 포토부스 프로그램(src/app/booth/programs)은 이번 손님의 생성 표로 — 촬영 기록 없이(통계는 따로 남긴다)
    const programTicket = !isDemoTicket(body?.demoTicket) && validTicket(body?.ticket)
    const demo = isDemoTicket(body?.demoTicket) || programTicket
    if (demo && !takeDemoUpload()) {
      return NextResponse.json({ error: '잠시 후 다시 시도해 주세요' }, { status: 429 })
    }

    if (!demo && !/^[0-9a-f-]{36}$/i.test(shotId)) {
      return NextResponse.json({ error: '잘못된 요청입니다' }, { status: 400 })
    }
    if (!imageBase64.startsWith('data:image/jpeg;base64,')) {
      return NextResponse.json({ error: '올바른 이미지 형식이 아닙니다' }, { status: 400 })
    }
    const buffer = Buffer.from(imageBase64.slice('data:image/jpeg;base64,'.length), 'base64')
    // JPEG 시그니처(FF D8 FF) 확인 — 이름만 jpeg 인 다른 파일을 거른다
    if (buffer.length < 1024 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return NextResponse.json({ error: '이미지 데이터가 손상되었습니다' }, { status: 400 })
    }
    if (buffer.length > MAX_SIZE_MB * 1024 * 1024) {
      return NextResponse.json({ error: `이미지가 ${MAX_SIZE_MB}MB를 넘습니다` }, { status: 400 })
    }

    const serviceClient = createServiceRoleClient()

    let shot: { id: string; created_at: string } | null = null
    if (!demo) {
      const { data, error: shotError } = await serviceClient
        .from('photobooth_shots')
        .select('id, created_at')
        .eq('id', shotId)
        .maybeSingle()
      if (shotError) {
        console.error('Photobooth result shot fetch failed:', shotError)
        return NextResponse.json({ error: '기록 조회에 실패했습니다' }, { status: 500 })
      }
      if (!data || Date.now() - new Date(data.created_at).getTime() > SHOT_MAX_AGE_MS) {
        return NextResponse.json({ error: '촬영 기록을 찾을 수 없습니다' }, { status: 404 })
      }
      shot = data
    }

    const token = createResultToken(Date.now(), resultRetentionForSite(body?.site))
    const { error: uploadError } = await serviceClient.storage
      .from(RESULT_PHOTO_BUCKET)
      .upload(resultPhotoPath(token), buffer, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
        upsert: false,
      })
    if (uploadError) {
      console.error('Photobooth result upload failed:', uploadError)
      return NextResponse.json({ error: '사진을 올리지 못했습니다' }, { status: 500 })
    }

    // 통계: "저장" = 손님이 폰으로 받기를 요청한 건(데모는 기록이 없다)
    if (shot) {
      const { error: markError } = await serviceClient
        .from('photobooth_shots')
        .update({ downloaded: true })
        .eq('id', shot.id)
      if (markError) console.error('Photobooth result shot mark failed:', markError)
    }

    await removeExpired(serviceClient)

    return NextResponse.json({ success: true, token, path: resultPhotoPagePath(token) })
  } catch (error) {
    console.error('Photobooth result POST error:', error)
    return NextResponse.json({ error: '서버 오류가 발생했습니다' }, { status: 500 })
  }
}

const CLEANUP_PAGE = 200
/** 한 번에 훑는 최대 장수 — 24시간 파일이 아직 남은 7일 파일들 뒤에 있어도 지워지게 몇 쪽 더 본다 */
const CLEANUP_MAX_PAGES = 5

/**
 * 보관 기간이 지난 사진 정리 — 별도 스케줄러 없이 새 업로드가 올 때마다 오래된 것부터 지운다.
 * 7일 파일과 24시간(펀그라운드) 파일이 한 폴더에 섞여 있다: 오래된 순으로 훑다가 24시간이 안 된 파일에 닿으면 멈춘다
 * (그보다 새 파일은 어느 쪽이든 아직 만료 전).
 */
async function removeExpired(serviceClient: ReturnType<typeof createServiceRoleClient>) {
  try {
    const bucket = serviceClient.storage.from(RESULT_PHOTO_BUCKET)
    const expired: string[] = []
    const shortCutoff = Date.now() - RESULT_PHOTO_SHORT_TTL_HOURS * 60 * 60 * 1000
    for (let page = 0; page < CLEANUP_MAX_PAGES; page++) {
      const { data: files, error } = await bucket.list(RESULT_PHOTO_DIR, {
        limit: CLEANUP_PAGE,
        offset: page * CLEANUP_PAGE,
        sortBy: { column: 'created_at', order: 'asc' },
      })
      if (error || !files) break
      const tokens = files.map((file) => file.name.replace(/\.jpg$/, '')).filter(isResultToken)
      expired.push(...tokens.filter((token) => isResultExpired(token)).map((token) => resultPhotoPath(token)))
      const newest = tokens.length ? resultTokenCreatedAt(tokens[tokens.length - 1]) : 0
      if (files.length < CLEANUP_PAGE || newest > shortCutoff) break
    }
    // 행사 폴더(JIMFFLEX) — 만료 시각이 올린 순서를 따르므로 오래된 것부터 보다 안 지난 것에 닿으면 멈춘다
    const { data: eventFiles } = await bucket.list(RESULT_PHOTO_EVENT_DIR, { limit: CLEANUP_PAGE, sortBy: { column: 'created_at', order: 'asc' } })
    for (const file of eventFiles ?? []) {
      const token = file.name.replace(/\.jpg$/, '')
      if (!isResultToken(token)) continue
      if (!isResultExpired(token)) break
      expired.push(resultPhotoPath(token))
    }
    if (expired.length === 0) return
    const { error: removeError } = await bucket.remove(expired)
    if (removeError) console.error('Photobooth result cleanup failed:', removeError)
  } catch (error) {
    // 정리는 다음 업로드 때 다시 시도하면 된다 — 손님 흐름을 막지 않는다
    console.error('Photobooth result cleanup error:', error)
  }
}
