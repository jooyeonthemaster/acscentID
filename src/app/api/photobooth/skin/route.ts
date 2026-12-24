import { NextRequest, NextResponse } from 'next/server'
import { eventKey } from '@/lib/booth/event-key'
import { IdolError, spendIdolTicket } from '@/lib/booth/idol-generate'
import { SKIN_CONCERNS, SKIN_CONCERN_MAX, SKIN_FEELS, type SkinConcern, type SkinFeel } from '@/lib/booth/programs/skin'
import { buildSkinPrompt, parseSkinResponse } from '@/lib/booth/programs/skin-analysis'
import { generateParsed } from '@/lib/kiosk/program-core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** 사진을 보고 다섯 항목을 재야 해서 TONE! 의 짧은 글 모델보다 눈이 좋은 모델 */
const MODEL = process.env.BOOTH_SKIN_MODEL || 'google/gemini-3-flash-preview'
const MAX_PHOTO = 1_500_000
/** 부스 한 대가 몰아 누르는 일 막기 — 인스턴스 안에서 1분 · 하루 */
const PER_MINUTE = 20
const PER_DAY = 1500
let minuteStart = 0, minuteCount = 0, dayStart = 0, dayCount = 0

/**
 * 포토부스 SKIN! AI 스킨케어 분석(2026-12-23) — POST /api/photobooth/skin { ticket, photo, feel, concerns } → { report } · 얼굴이 없으면 422
 * photo 는 찍은 얼굴 사진(세로 3:4 JPEG). 이 요청에만 쓰고 저장 · 기록하지 않는다.
 * 실패하면 오류로 답하고, 화면이 답으로 만든 결과(skin.ts fallbackReport)로 잇는다. 키는 사이트 기본 키(OPENROUTER_API_KEY — TONE! 과 같게),
 * 셋 중 고르기 행사(body.show)는 그 행사 전용 키만(event-key.ts).
 */
export async function POST(request: NextRequest) {
  const requestId = `BOOTH-SKIN-${Date.now().toString(36)}`
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_PHOTO + 20_000) return NextResponse.json({ error: '사진이 너무 커요.' }, { status: 413 })
    const body = await request.json().catch(() => null)
    const photo = typeof body?.photo === 'string' && /^data:image\/jpeg;base64,/.test(body.photo) && body.photo.length <= MAX_PHOTO ? body.photo as string : null
    const feel = SKIN_FEELS.find((f) => f.id === body?.feel)?.id as SkinFeel | undefined
    const concerns = (Array.isArray(body?.concerns) ? body.concerns : []).filter((c: unknown): c is SkinConcern => SKIN_CONCERNS.some((x) => x.id === c)).slice(0, SKIN_CONCERN_MAX)
    if (!photo || !feel) return NextResponse.json({ error: '사진과 답을 확인해 주세요.' }, { status: 400 })
    spendIdolTicket(body?.ticket)
    const now = Date.now()
    if (now - minuteStart > 60_000) { minuteStart = now; minuteCount = 0 }
    if (now - dayStart > 86_400_000) { dayStart = now; dayCount = 0 }
    const apiKey = eventKey(body?.show) ?? (process.env.OPENROUTER_API_KEY || '')
    if (!apiKey || minuteCount >= PER_MINUTE || dayCount >= PER_DAY) return NextResponse.json({ error: '지금은 분석할 수 없어요.' }, { status: 503 })
    minuteCount++; dayCount++

    const started = Date.now()
    const report = await generateParsed({
      requestId, prompt: buildSkinPrompt(feel, concerns), image: photo, temperature: 0.3, lang: 'ko', model: MODEL,
      parse: (t) => parseSkinResponse(t, feel, concerns), deadlineMs: 22_000, minAttemptMs: 5_000, attempts: 2, apiKey,
    })
    console.log(`[${requestId}] ${report ? `${report.skinType} ${report.score}` : '얼굴 없음'} · ${Date.now() - started}ms`)
    // 422 는 AI 가 faceFound:false 라고 답했을 때만(parseSkinResponse 가 null) — 다른 실패는 generateParsed 가 던져 아래 503 으로 간다
    if (!report) return NextResponse.json({ error: '얼굴이 잘 보이지 않아요.' }, { status: 422 })
    return NextResponse.json({ report }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error(`[${requestId}] 오류:`, error instanceof Error ? error.message.slice(0, 300) : error)
    // 시간 초과 · 답 깨짐은 얼굴 탓이 아니다 — 422(다시 찍기)가 아니라 503 으로 답해 화면이 답으로 만든 결과를 보이게(2026-12-23 어사이드 점검 B5)
    return NextResponse.json({ error: '분석하지 못했어요.' }, { status: 503 })
  }
}
