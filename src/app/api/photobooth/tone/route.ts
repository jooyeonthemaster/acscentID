import { NextRequest, NextResponse } from 'next/server'
import { eventKey } from '@/lib/booth/event-key'
import { IdolError, spendIdolTicket } from '@/lib/booth/idol-generate'
import { TONE_CHILD_RULE, storyFrom } from '@/lib/booth/programs/tone'
import { TONE_EVENT_ID } from '@/lib/booth/programs/tone-event'
import { basisLine, contrastNote, judgeToneAs, judgeToneMixed, readRecent, readReference } from '@/lib/booth/programs/tone-judge'
import { PICK_MODE } from '@/lib/booth/modes'
import { buildColorPrompt, diagnoseFromMeasure, parseColorResponse, readColorMeasure } from '@/lib/kiosk/color-analysis'
import { generateParsed } from '@/lib/kiosk/program-core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** 짧은 글을 손님이 기다리는 동안 — 부스 새해 이야기(reading)와 같은 빠른 모델 */
const MODEL = process.env.BOOTH_TONE_MODEL || process.env.BOOTH_READING_MODEL || 'google/gemini-3.5-flash-lite'
const MAX_PHOTO = 1_500_000
/** 부스 한 대가 몰아 누르는 일 막기 — 인스턴스 안에서 1분 · 하루 */
const PER_MINUTE = 20
const PER_DAY = 1500
let minuteStart = 0, minuteCount = 0, dayStart = 0, dayCount = 0

/**
 * 포토부스 TONE! 퍼스널 컬러 — 풀이 글. POST /api/photobooth/tone { ticket, photo, focused, measure? } → { typeId, story } · 얼굴이 없으면 422
 * 유형은 기기가 사진에서 잰 색(measure)으로 정하고 AI 는 글만 쓴다. 머리카락을 못 재는 등 유형까지 못 정한 사진만 AI 가 고른다.
 * photo 는 기기가 옷 · 배경을 회색으로 지운 얼굴 사진(focused) — 못 만들었을 때만 찍은 사진. 이 요청에만 쓰고 저장 · 기록하지 않는다.
 * 실패하면 오류로 답하고, 화면이 미리 쓴 문장(tone.ts)으로 잇는다.
 * 키: COLOR!(program 'color' — 에이프로 광교 행사 PJ-2612-21)는 그 행사 전용 OPENROUTER_APRO_API_KEY(B2B_APRO_PROD_DONGJU)만 — 없으면 503(다른 키를 빌리지 않는다).
 *   TONE! 은 사이트 기본 키(OPENROUTER_API_KEY), 셋 중 고르기 행사(body.show)는 그 행사 전용 키만(event-key.ts).
 */
export async function POST(request: NextRequest) {
  const requestId = `BOOTH-TONE-${Date.now().toString(36)}`
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_PHOTO + 20_000) return NextResponse.json({ error: '사진이 너무 커요.' }, { status: 413 })
    const body = await request.json().catch(() => null)
    const photo = typeof body?.photo === 'string' && /^data:image\/jpeg;base64,/.test(body.photo) && body.photo.length <= MAX_PHOTO ? body.photo as string : null
    if (!photo) return NextResponse.json({ error: '사진을 확인해 주세요.' }, { status: 400 })
    spendIdolTicket(body?.ticket)
    const now = Date.now()
    if (now - minuteStart > 60_000) { minuteStart = now; minuteCount = 0 }
    if (now - dayStart > 86_400_000) { dayStart = now; dayCount = 0 }
    const apiKey = body?.program === TONE_EVENT_ID ? process.env.OPENROUTER_APRO_API_KEY || '' : eventKey(body?.show) ?? (process.env.OPENROUTER_API_KEY || '')
    if (!apiKey || minuteCount >= PER_MINUTE || dayCount >= PER_DAY) return NextResponse.json({ error: '지금은 풀이를 쓸 수 없어요.' }, { status: 503 })
    minuteCount++; dayCount++

    const measure = readColorMeasure(body?.measure)
    // COLOR! 는 조사한 진단 기준(tone-judge.ts)과 그 부스의 기준으로 — 기기도 같은 값으로 정한다
    const event = body?.program === TONE_EVENT_ID
    // 셋 중 고르기 행사의 TONE! 은 기기가 정한 유형(typeId — judgeToneGuest)으로 글을 쓴다
    const near = !event && body?.show === PICK_MODE
    const measured = event ? judgeToneMixed(measure, readReference(body?.reference), readRecent(body?.recent))
      : near ? judgeToneAs(measure, readReference(body?.reference), body?.typeId) : diagnoseFromMeasure(measure)
    const prompt = `${buildColorPrompt({ name: '손님', gender: '', lang: 'ko', focused: body?.focused === true, measure, measured })}
${(event || near) && measured ? `\n# 판정 근거 (summary 는 이것과 어긋나지 않게)\n- ${basisLine(measured)}\n- ${contrastNote(measured)}\n` : ''}
# 길이와 말투 (위 안내보다 먼저)
- 모든 문장은 "~해요", "~이에요", "~해 보세요"로 끝냅니다. "~합니다", "~입니다", "~습니다"로 끝나는 문장은 하나도 쓰지 않습니다. 이름이나 "손님"이라고 부르지 않습니다.
- summary 는 이 사람에게 어떤 색이 왜 어울리는지, 어떤 색을 피하면 좋은지를 쉬운 말로. "느낌을 줘요" 같은 뻔한 마무리는 쓰지 않습니다.
- title 18자 이내, summary 두세 문장 120자 이내, styling 네 칸은 각각 한 문장 60자 이내.${near ? `\n${TONE_CHILD_RULE}` : ''}`
    const started = Date.now()
    const result = await generateParsed({ requestId, prompt, image: photo, temperature: 0, lang: 'ko', model: MODEL, parse: (t) => parseColorResponse(t, measured), deadlineMs: 18_000, minAttemptMs: 4_000, attempts: 2, apiKey })
    console.log(`[${requestId}] ${body?.program === TONE_EVENT_ID ? 'COLOR! · ' : ''}${result ? result.colorDiagnosis.typeId : '얼굴 없음'} · 측정 ${measured ? measured.typeId ?? measured.undertone : '없음'} · ${Date.now() - started}ms`)
    if (!result) return NextResponse.json({ error: '얼굴이 잘 보이지 않아요.' }, { status: 422 })
    return NextResponse.json({ typeId: result.colorDiagnosis.typeId, story: storyFrom(result) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error(`[${requestId}] 오류:`, error instanceof Error ? error.message.slice(0, 300) : error)
    return NextResponse.json({ error: '풀이를 만들지 못했어요.' }, { status: 500 })
  }
}
