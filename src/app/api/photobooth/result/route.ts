import { NextRequest, NextResponse, after } from 'next/server'
import { deviceOfReferer } from '@/lib/demo-clean-server'
import { markDeviceResult } from '@/lib/ops-monitor/results'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { stampWatermark, watermarkOf } from '@/lib/photobooth/watermark-server'
import { isDemoTicket } from '@/lib/booth/demo-server'
import { readIdolTicket } from '@/lib/booth/idol-generate'
import {
  RESULT_PHOTO_BUCKET,
  RESULT_PHOTO_DIR,
  RESULT_PHOTO_EVENT_DIR,
  createResultToken,
  isResultExpired,
  isResultPart,
  isResultToken,
  resultFileOf,
  resultPartPath,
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
/** JIMFFLEX 는 한 팀에 사진 + 사주 · 관상 결과지(사람마다)까지 아홉 장까지 올린다 — 다른 부스와 따로 센다(2026-12-20) */
const JIMFF_UPLOADS_PER_MINUTE = 60
let jimffWindowStart = 0
let jimffWindowCount = 0
function takeJimffUpload(now = Date.now()) {
  if (now - jimffWindowStart > 60_000) { jimffWindowStart = now; jimffWindowCount = 0 }
  return ++jimffWindowCount <= JIMFF_UPLOADS_PER_MINUTE
}
/** 롯데시네마 사주 + 손금 — 사진 한 장에 자세한 풀이(사주 카드 · 손금 감정서 · 掌圖) 세 장을 덧붙인다 — 다른 부스와 따로 센다(2026-12-25) */
const LOTTE_PARTS_PER_MINUTE = 30
let lotteWindowStart = 0
let lotteWindowCount = 0
function takeLotteUpload(now = Date.now()) {
  if (now - lotteWindowStart > 60_000) { lotteWindowStart = now; lotteWindowCount = 0 }
  return ++lotteWindowCount <= LOTTE_PARTS_PER_MINUTE
}
/** 덧붙은 그림은 사진을 올리고 이만큼 안에만 */
const PART_MAX_AGE_MS = 10 * 60 * 1000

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
 *   { group: 사진 토큰, part: 's1'~'s4' · 'f1'~'f4' } — 그 사진에 덧붙은 사주 · 관상 결과지(사람마다). 새 토큰 없이 사진 토큰-part 로 둔다.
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
    const jimff = body?.site === 'jimff'
    // 롯데시네마 — 덧붙은 풀이(group · part)만 site 'lotte' 로 온다. 보관은 7일 그대로(resultRetentionForSite)
    const lotte = body?.site === 'lotte' && typeof body?.group === 'string'
    if (demo && !(jimff ? takeJimffUpload() : lotte ? takeLotteUpload() : takeDemoUpload())) {
      return NextResponse.json({ error: '잠시 후 다시 시도해 주세요' }, { status: 429 })
    }

    // 롯데시네마 자세한 결과지(2026-12-30 사용자 「QR 로 들어가면 사주 · 손금 자세한 결과지」) — 그림이 아니라 풀이 데이터(JSON) 한 칸 r1.
    //   사진 토큰-r1.jpg 이름으로 둬서 보관 기간 · 지우기(resultFileOf)를 그대로 따른다. 생년월일 · 사진은 넣지 않는다(부스가 기둥 · 풀이만 보낸다)
    if (lotte && body?.part === 'r1') {
      const group = body.group as string
      const report = body?.report
      const json = report && typeof report === 'object' && !Array.isArray(report) ? JSON.stringify(report) : ''
      if (!demo || group.length !== 28 || !isResultToken(group) || Date.now() - resultTokenCreatedAt(group) > PART_MAX_AGE_MS || !json || json.length > 64_000) {
        return NextResponse.json({ error: '잘못된 요청입니다' }, { status: 400 })
      }
      const store = createServiceRoleClient().storage.from(RESULT_PHOTO_BUCKET)
      // 버킷이 그림 형식만 받는다(application/json 은 415) — 이름표만 image/jpeg 로 두고, 휴대폰 페이지가 서버에서 글로 읽는다(page.tsx readReport)
      const putJson = () => store.upload(resultPartPath(group, 'r1'), Buffer.from(json, 'utf8'), { contentType: 'image/jpeg', cacheControl: '3600', upsert: false })
      const exists = (e: { message: string } | null) => Boolean(e && /already exists|duplicate|resource already/i.test(`${e.message} ${(e as { statusCode?: string }).statusCode ?? ''}`))
      let { error } = await putJson()
      if (error && !exists(error)) { await new Promise((resolve) => setTimeout(resolve, 600)); ({ error } = await putJson()) }
      if (error && !exists(error)) {
        console.error('Photobooth lotte report upload failed:', error)
        return NextResponse.json({ error: '결과지를 올리지 못했습니다' }, { status: 500 })
      }
      return NextResponse.json({ success: true, token: group, path: resultPhotoPagePath(group), part: 'r1' })
    }

    if (!demo && !/^[0-9a-f-]{36}$/i.test(shotId)) {
      return NextResponse.json({ error: '잘못된 요청입니다' }, { status: 400 })
    }
    if (!imageBase64.startsWith('data:image/jpeg;base64,')) {
      return NextResponse.json({ error: '올바른 이미지 형식이 아닙니다' }, { status: 400 })
    }
    let buffer: Buffer = Buffer.from(imageBase64.slice('data:image/jpeg;base64,'.length), 'base64')
    // JPEG 시그니처(FF D8 FF) 확인 — 이름만 jpeg 인 다른 파일을 거른다
    if (buffer.length < 1024 || buffer[0] !== 0xff || buffer[1] !== 0xd8 || buffer[2] !== 0xff) {
      return NextResponse.json({ error: '이미지 데이터가 손상되었습니다' }, { status: 400 })
    }
    if (buffer.length > MAX_SIZE_MB * 1024 * 1024) {
      return NextResponse.json({ error: `이미지가 ${MAX_SIZE_MB}MB를 넘습니다` }, { status: 400 })
    }

    // 전용 시험 앱(포토부스 테스트)이 보낸 사진 — 워터마크를 찍어 둔다(못 찍으면 올리지 않는다, src/lib/photobooth/watermark-server.ts)
    const watermark = watermarkOf(request)
    if (watermark) {
      try {
        buffer = await stampWatermark(buffer, watermark)
      } catch (e) {
        console.error('Photobooth result watermark failed:', e)
        return NextResponse.json({ error: '사진을 올리지 못했습니다' }, { status: 500 })
      }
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

    // 덧붙은 그림 — 방금 올린 JIMFFLEX 사진에만(행사 토큰 · 10분 안), 덮어쓰지 않는다
    const group = typeof body?.group === 'string' ? body.group : null
    const part = group !== null ? body?.part : null
    if (group !== null) {
      // JIMFFLEX: 행사 토큰(9번째 'j') · 사주 s / 관상 f / 레드카펫 r. 롯데시네마: 7일 토큰(표시 없음 28자) · 사주 s / 손금 p
      const okJimff = jimff && group[8] === 'j' && isResultPart(part) && !/^p/.test(part)
      const okLotte = lotte && group.length === 28 && isResultPart(part) && /^[sp][1-4]$/.test(part)
      if (!demo || !(okJimff || okLotte) || !isResultToken(group) || Date.now() - resultTokenCreatedAt(group) > PART_MAX_AGE_MS) {
        return NextResponse.json({ error: '잘못된 요청입니다' }, { status: 400 })
      }
    }
    const token = group ?? createResultToken(Date.now(), resultRetentionForSite(body?.site))
    const put = () => serviceClient.storage
      .from(RESULT_PHOTO_BUCKET)
      .upload(group && isResultPart(part) ? resultPartPath(group, part) : resultPhotoPath(token), buffer, {
        contentType: 'image/jpeg',
        cacheControl: '3600',
        upsert: false,
      })
    // 저장소가 가끔 HTML 오류 페이지를 돌려준다(2026-12-25 20:17 JIMFF 결과지 한 장이 그래서 빠짐) — 한 번 더.
    //   덧붙는 그림을 부스가 다시 보냈는데 첫 요청이 늦게 들어가 있었다면 「이미 있음」 — 같은 그림이니 성공으로 친다
    let { error: uploadError } = await put()
    const already = (e: typeof uploadError) => Boolean(e && /already exists|duplicate|resource already/i.test(`${e.message} ${(e as { statusCode?: string }).statusCode ?? ''}`))
    let retried = false
    if (uploadError && !already(uploadError)) {
      console.warn('Photobooth result upload retry:', uploadError.message)
      await new Promise((resolve) => setTimeout(resolve, 600))
      retried = true
      ;({ error: uploadError } = await put())
    }
    // 덧붙는 그림을 다시 보냈거나, 첫 시도가 오류로 답했지만 실제로는 들어가 있었다(같은 토큰 · 같은 그림) — 성공으로 친다
    if (uploadError && already(uploadError) && (group || retried)) uploadError = null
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

    // 사무실 상황판 「결과물」 — 별내 설치 기기에서 올린 사진이면 표시만(2026-12-23)
    const device = !group && body?.site === 'funground' ? deviceOfReferer(request) : null
    if (device) after(() => markDeviceResult(device, 'photo', token).catch(() => {}))

    return NextResponse.json({ success: true, token, path: resultPhotoPagePath(token), ...(group ? { part } : {}) })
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
      // 사진(token.jpg)과 덧붙은 풀이(token-s1.jpg — 롯데시네마 사주 + 손금, 2026-12-25) 모두 — 기간은 토큰을 따른다
      const named = files.map((file) => resultFileOf(file.name)).filter((f): f is { token: string; part: string | null } => Boolean(f))
      expired.push(...named.filter((f) => isResultExpired(f.token)).map((f) => (f.part ? resultPartPath(f.token, f.part) : resultPhotoPath(f.token))))
      const newest = named.length ? resultTokenCreatedAt(named[named.length - 1].token) : 0
      if (files.length < CLEANUP_PAGE || newest > shortCutoff) break
    }
    // 행사 폴더(JIMFFLEX) — 만료 시각이 올린 순서를 따르므로 오래된 것부터 보다 안 지난 것에 닿으면 멈춘다
    const { data: eventFiles } = await bucket.list(RESULT_PHOTO_EVENT_DIR, { limit: CLEANUP_PAGE, sortBy: { column: 'created_at', order: 'asc' } })
    for (const file of eventFiles ?? []) {
      // 사진(token.jpg)과 덧붙은 결과지(token-s1.jpg) 모두 — 기간은 토큰을 따른다
      const named = resultFileOf(file.name)
      if (!named) continue
      if (!isResultExpired(named.token)) break
      expired.push(named.part ? resultPartPath(named.token, named.part) : resultPhotoPath(named.token))
    }
    if (expired.length === 0) return
    const { error: removeError } = await bucket.remove(expired)
    if (removeError) console.error('Photobooth result cleanup failed:', removeError)
  } catch (error) {
    // 정리는 다음 업로드 때 다시 시도하면 된다 — 손님 흐름을 막지 않는다
    console.error('Photobooth result cleanup error:', error)
  }
}
