import { NextRequest, NextResponse } from 'next/server'
import { buildPolicyPrompt, localPolicyText, parsePolicyText, prescribe, readPolicyAnswers, type PolicyText } from '@/lib/booth/programs/housing-policy'
import { IdolError, readIdolTicket } from '@/lib/booth/idol-generate'
import { extractJsonObject, generateParsed } from '@/lib/kiosk/program-core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** AI 를 이만큼만 기다린다 — 새해 이야기(/api/photobooth/reading)와 같다. 넘으면 미리 쓴 문장 */
const AI_WAIT_MS = 10_000
/** 글 모델 — 짧은 글 두 줄을 빨리. 2026-12-02 같은 지시문 비교(R&D 키): gemini-3.1-flash-lite 1.3~1.7초 · gemini-3.5-flash-lite 1.1~1.6초 · gemini-3-flash-preview 1.3~1.6초,
 *  새해 이야기가 쓰던 gemini-2.5-flash 는 OpenRouter 에서 내려가 404(늘 미리 쓴 문장이 됨). BOOTH_POLICY_MODEL 로 바꿀 수 있다 */
const MODEL = process.env.BOOTH_POLICY_MODEL || 'google/gemini-3.5-flash-lite'
/** 부스 한 대가 몰아 누르는 일 막기(과금 폭주 방지) — 인스턴스 안에서 1분 · 하루 */
const PER_MINUTE = 20
const PER_DAY = 1500
let minuteStart = 0, minuteCount = 0, dayStart = 0, dayCount = 0
/** 표 하나로 받을 수 있는 처방 글 수 — 다시 찍기 · 다시 만들기를 해도 막히지 않게(글은 건당 $0.0003 남짓). 합성 사진 횟수(home-scene)와 따로 센다 */
const TEXT_USES = 4
const used = new Map<string, number>()

/**
 * 포토부스 「HOME FIT! 나의 주거 처방전」(주거복지대전) — 부스 전용, 비로그인
 * POST /api/photobooth/housing-policy  { ticket, answers: { age, household, concern, style } }
 * → { policies: string[](규칙이 고른 정책 id 3개), text: { typeLine, advice }, engine: 'ai' | 'local' }
 *
 * 정책은 서버가 규칙(prescribe)으로 다시 고른다 — 부스가 보낸 목록을 믿지 않는다. AI 는 글 두 줄만(정책 이름 · 숫자 · 자격 단정 금지, 어긋나면 이유를 붙여 다시).
 * 10초 안에 못 받으면 미리 쓴 문장. 답은 이 요청에만 쓰고 기록하지 않는다(로그에도 답을 남기지 않는다). 사진은 받지 않는다.
 */
export async function POST(request: NextRequest) {
  const requestId = `BOOTH-HOMEFIT-${Date.now().toString(36)}`
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 20_000) return NextResponse.json({ error: '요청이 너무 커요.' }, { status: 413 })
    const body = await request.json().catch(() => null)
    const answers = readPolicyAnswers(body?.answers)
    if (!answers) return NextResponse.json({ error: '네 가지 질문에 모두 답해 주세요.' }, { status: 400 })
    const { payload } = readIdolTicket(body?.ticket)
    const n = used.get(payload) ?? 0
    if (n >= TEXT_USES) throw new IdolError('이번 이용권으로 만들 수 있는 횟수를 다 썼어요. 처음부터 다시 해 주세요.', 429)
    used.set(payload, n + 1)
    if (used.size > 2000) for (const key of [...used.keys()].slice(0, 1000)) used.delete(key)

    const policies = prescribe(answers)
    const local = localPolicyText(answers)
    const reply = (text: PolicyText, engine: 'ai' | 'local') => NextResponse.json({ policies, text, engine }, { headers: { 'Cache-Control': 'no-store' } })
    const now = Date.now()
    if (now - minuteStart > 60_000) { minuteStart = now; minuteCount = 0 }
    if (now - dayStart > 86_400_000) { dayStart = now; dayCount = 0 }
    if (!process.env.OPENROUTER_API_KEY || minuteCount >= PER_MINUTE || dayCount >= PER_DAY) return reply(local, 'local')
    minuteCount++
    dayCount++

    const started = Date.now()
    const ai = generateParsed<PolicyText>({
      requestId, prompt: buildPolicyPrompt(answers), temperature: 0.7, lang: 'ko', model: MODEL,
      // 10초 창 안에서만 다시 받는다 — 미리 쓴 문장으로 넘어간 뒤 뒤에서 계속 부르지 않게
      deadlineMs: AI_WAIT_MS + 500, minAttemptMs: 1_500,
      parse: (text) => parsePolicyText(extractJsonObject(text)),
    })
    const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), AI_WAIT_MS))
    const text = await Promise.race([ai.catch((error) => { console.error(`[${requestId}] AI 실패:`, error instanceof Error ? error.message.slice(0, 300) : error); return null }), late])
    console.log(`[${requestId}] ${text ? 'AI' : '미리 쓴 문장'} · ${Date.now() - started}ms`)
    return text ? reply(text, 'ai') : reply(local, 'local')
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error(`[${requestId}] 오류:`, error instanceof Error ? error.message : error)
    return NextResponse.json({ error: '주거 처방전을 만들지 못했어요.' }, { status: 500 })
  }
}
