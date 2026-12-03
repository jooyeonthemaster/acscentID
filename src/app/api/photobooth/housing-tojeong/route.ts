import { NextRequest, NextResponse } from 'next/server'
import { buildTojeongPrompt, localTojeongText, parseTojeongText, readTojeongAnswers, tojeongPolicies, type TojeongText } from '@/lib/booth/programs/housing-tojeong'
import { IdolError, readIdolTicket } from '@/lib/booth/idol-generate'
import { extractJsonObject, generateParsed } from '@/lib/kiosk/program-core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** AI 를 이만큼만 기다린다 — HOME FIT!(/api/photobooth/housing-policy)과 같다. 넘으면 미리 쓴 문장 */
const AI_WAIT_MS = 10_000
/** 글 모델 — HOME FIT! 과 같은 모델 · 같은 환경 변수(BOOTH_POLICY_MODEL) */
const MODEL = process.env.BOOTH_POLICY_MODEL || 'google/gemini-3.5-flash-lite'
/** 부스 한 대가 몰아 누르는 일 막기(과금 폭주 방지) — 인스턴스 안에서 1분 · 하루 */
const PER_MINUTE = 20
const PER_DAY = 1500
let minuteStart = 0, minuteCount = 0, dayStart = 0, dayCount = 0
/** 표 하나로 받을 수 있는 풀이 수 — 다시 찍기 · 다시 만들기를 해도 막히지 않게. 합성 사진 횟수(tojeong-scene)와 따로 센다 */
const TEXT_USES = 4
const used = new Map<string, number>()

/**
 * 포토부스 「로봇 AI 주거복지 토정비결」(주거복지대전 로봇 부스) — 부스 전용, 비로그인
 * POST /api/photobooth/housing-tojeong  { ticket, answers: { zodiac, age, household, concern, site } }
 * → { policies: string[](규칙이 고른 정책 id 3개), text: { fortune, advice }, engine: 'ai' | 'local' }
 *
 * 정책은 서버가 HOME FIT! 규칙(prescribe)으로 다시 고른다 — 부스가 보낸 목록을 믿지 않는다. AI 는 글 두 줄만(좋은 운세 말 · 정책 이름 · 숫자 · 자격 단정 · 돈 · 집값 금지, 어긋나면 이유를 붙여 다시).
 * 10초 안에 못 받으면 미리 쓴 문장. 답은 이 요청에만 쓰고 기록하지 않는다(로그에도 답을 남기지 않는다). 사진은 받지 않는다.
 */
export async function POST(request: NextRequest) {
  const requestId = `BOOTH-TOJEONG-${Date.now().toString(36)}`
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 20_000) return NextResponse.json({ error: '요청이 너무 커요.' }, { status: 413 })
    const body = await request.json().catch(() => null)
    const answers = readTojeongAnswers(body?.answers)
    if (!answers) return NextResponse.json({ error: '다섯 가지 질문에 모두 답해 주세요.' }, { status: 400 })
    const { payload } = readIdolTicket(body?.ticket)
    const n = used.get(payload) ?? 0
    if (n >= TEXT_USES) throw new IdolError('이번 이용권으로 만들 수 있는 횟수를 다 썼어요. 처음부터 다시 해 주세요.', 429)
    used.set(payload, n + 1)
    if (used.size > 2000) for (const key of [...used.keys()].slice(0, 1000)) used.delete(key)

    const policies = tojeongPolicies(answers)
    const local = localTojeongText(answers)
    const reply = (text: TojeongText, engine: 'ai' | 'local') => NextResponse.json({ policies, text, engine }, { headers: { 'Cache-Control': 'no-store' } })
    const now = Date.now()
    if (now - minuteStart > 60_000) { minuteStart = now; minuteCount = 0 }
    if (now - dayStart > 86_400_000) { dayStart = now; dayCount = 0 }
    if (!process.env.OPENROUTER_API_KEY || minuteCount >= PER_MINUTE || dayCount >= PER_DAY) return reply(local, 'local')
    minuteCount++
    dayCount++

    const started = Date.now()
    const ai = generateParsed<TojeongText>({
      requestId, prompt: buildTojeongPrompt(answers), temperature: 0.8, lang: 'ko', model: MODEL,
      // 10초 창 안에서만 다시 받는다 — 미리 쓴 문장으로 넘어간 뒤 뒤에서 계속 부르지 않게
      deadlineMs: AI_WAIT_MS + 500, minAttemptMs: 1_500,
      parse: (text) => parseTojeongText(extractJsonObject(text)),
    })
    const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), AI_WAIT_MS))
    const text = await Promise.race([ai.catch((error) => { console.error(`[${requestId}] AI 실패:`, error instanceof Error ? error.message.slice(0, 300) : error); return null }), late])
    console.log(`[${requestId}] ${text ? 'AI' : '미리 쓴 문장'} · ${Date.now() - started}ms`)
    return text ? reply(text, 'ai') : reply(local, 'local')
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error(`[${requestId}] 오류:`, error instanceof Error ? error.message : error)
    return NextResponse.json({ error: '토정비결을 만들지 못했어요.' }, { status: 500 })
  }
}
