import { NextRequest, NextResponse } from 'next/server'
import { findProgram } from '@/lib/booth/programs/catalog'
import { LOTTE_YEAR } from '@/lib/booth/programs/lotte-saju-lines'
import { buildComboReadingPrompt, buildReadingPrompt, isFaceTopic, isReadingProgram, localComboStory, localStory, parseComboStory, parseStory, readFacts, sajuViewOf, type ReadingInput, type ReadingStory } from '@/lib/booth/programs/reading'
import { EAR_PROMPT, faceReportOf, faceStoryOf, isAgeBand, isMood, isPalace, parseEar, readFaceMeasure, type EarTraits } from '@/lib/booth/programs/face-reading'
import { palmReportOf, palmStoryOf, readPalmMeasure } from '@/lib/booth/programs/palm-reading'
import { parseFgBirth } from '@/lib/funground/saju-reading'
import { IdolError, spendIdolTicket } from '@/lib/booth/idol-generate'
import { extractJsonObject, generateParsed } from '@/lib/kiosk/program-core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

/** AI 를 이만큼만 기다린다 — 넘으면 미리 쓴 문장(손님 한 명 2분 안팎, docs/nh-awards-demo.md '처리량') */
const AI_WAIT_MS = 10_000
/** 글 모델 — 손님이 기다리는 동안 받는 짧은 글이라 빠른 모델. 2026-11-17 같은 손금 요청 비교: gemini-3-flash-preview(사이트 기본) 7.8~9.2초 · 3번 중 1번 10초 넘어 미리 쓴 문장,
 *  gemini-2.5-flash 2.2~2.6초(글 질 비슷), 2.5-flash-lite 2.1~4.5초(글이 뻔해짐). BOOTH_READING_MODEL 로 바꿀 수 있다.
 *  2026-12-02 gemini-2.5-flash 가 OpenRouter 에서 내려가(404) 2026-12-08 3.5-flash-lite(1.1~1.6초)로 바꿨다 */
const MODEL = process.env.BOOTH_READING_MODEL || 'google/gemini-3.5-flash-lite'
/** 관상 귀 고르기 — 측정은 기기, AI 는 귀(정면 특징점에 없다)만. 늦으면 귀 없이 */
const EAR_WAIT_MS = 6_000
/** 부스 한 대가 몰아 누르는 일 막기(과금 폭주 방지) — 인스턴스 안에서 1분 · 하루 */
const PER_MINUTE = 20
const PER_DAY = 1500
let minuteStart = 0, minuteCount = 0, dayStart = 0, dayCount = 0

/**
 * 포토부스 「2027 정미년 새해 이야기」(관상 FACE! · 사주 SAJU! · 손금 PALM!, 연말 시상식) — 부스 전용, 비로그인
 * POST /api/photobooth/reading  { ticket, program, topic?(관상), birth?(사주), facts?(기기 측정값), photo?(관상 · 손금, 긴 변 640 JPEG) }
 * → { story, engine: 'ai' | 'local', saju? }
 *
 * 글만 받는다(그림은 부스가 기기 안에서 합성). 텍스트 모델 · 키는 부스 AI 코멘트와 같은 사이트 기본 설정(generateParsed · OPENROUTER_API_KEY).
 * 표는 사진 프로그램과 같은 생성 표(이용권 · 무료 · 데모) — 표 하나로 2번. AI 가 10초 안에 오지 않거나 규칙에 어긋나면 미리 쓴 문장(engine 'local').
 * 사진은 이 요청에만 쓰고 저장 · 기록하지 않는다. 사주는 사진을 보내지 않는다(생일만).
 */
export async function POST(request: NextRequest) {
  const requestId = `BOOTH-READING-${Date.now().toString(36)}`
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 1_200_000) return NextResponse.json({ error: '사진이 너무 커요.' }, { status: 413 })
    const body = await request.json().catch(() => null)
    const found = findProgram(body?.program)
    // 사주 + 손금 이어 하기(롯데시네마, reading.combo) — 글은 사주(nh-saju)와 같은 길(손금은 기기가 같은 규칙표로 푼다 · 서버에 안 보낸다)
    const program = found?.reading?.combo ? findProgram('nh-saju') : found
    if (!program || program.kind !== 'reading' || !isReadingProgram(program.id)) return NextResponse.json({ error: '프로그램을 확인해 주세요.' }, { status: 400 })
    const facts = readFacts(body?.facts)
    const input: ReadingInput = { program: program.id, facts, photo: false }
    if (program.id === 'nh-face') {
      if (!isFaceTopic(body?.topic)) return NextResponse.json({ error: '이야기 주제를 골라 주세요.' }, { status: 400 })
      input.topic = body.topic
    }
    const combo = Boolean(found?.reading?.combo)
    let birth: ReturnType<typeof parseFgBirth> | null = null
    if (program.id === 'nh-saju') {
      try { birth = parseFgBirth(body?.birth); input.saju = sajuViewOf(birth) } catch (error) {
        return NextResponse.json({ error: error instanceof Error ? error.message : '생년월일을 확인해 주세요.' }, { status: 400 })
      }
    }
    const photo = program.id !== 'nh-saju' && typeof body?.photo === 'string' && /^data:image\/jpeg;base64,/.test(body.photo) && body.photo.length <= 1_000_000 ? body.photo as string : null
    input.photo = Boolean(photo)
    spendIdolTicket(body?.ticket)

    // 관상 감정서(2026-12-08) — 기기가 잰 비율로 규칙표가 풀고(face-reading.ts), AI 는 사진에서 귀만 고른다
    const face = program.id === 'nh-face' ? readFaceMeasure(body?.face) : null
    if (face && input.topic && isPalace(input.topic)) {
      const age = isAgeBand(body?.age) ? body.age : null
      const mood = isMood(body?.mood) ? body.mood : null
      let ear: EarTraits | null = null
      const now = Date.now()
      if (now - minuteStart > 60_000) { minuteStart = now; minuteCount = 0 }
      if (now - dayStart > 86_400_000) { dayStart = now; dayCount = 0 }
      if (photo && process.env.OPENROUTER_API_KEY && minuteCount < PER_MINUTE && dayCount < PER_DAY) {
        minuteCount++
        dayCount++
        const started = Date.now()
        const ai = generateParsed<EarTraits>({ requestId, prompt: EAR_PROMPT, image: photo, temperature: 0, lang: 'ko', model: MODEL, parse: parseEar, deadlineMs: EAR_WAIT_MS + 2_000, minAttemptMs: 2_500, attempts: 2 })
        const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), EAR_WAIT_MS))
        ear = await Promise.race([ai.catch((error) => { console.error(`[${requestId}] 귀 AI 실패:`, error instanceof Error ? error.message.slice(0, 300) : error); return null }), late])
        console.log(`[${requestId}] nh-face 귀 ${ear ? JSON.stringify(ear) : '없음'} · ${Date.now() - started}ms`)
      }
      const report = faceReportOf({ measure: face, palace: input.topic, age, ear, mood })
      // 나온 유형 · 잰 값(숫자만, 사진 · 점 없음) — 행사 뒤 유형이 고루 나왔는지 보려고(2026-12-15 현장: 사람마다 비슷하다)
      const typeOf = (o: keyof typeof report.offices) => report.offices[o].type?.hanja ?? report.offices[o].label
      console.log(`[${requestId}] nh-face 관상 ${report.hero.type?.hanja ?? report.hero.label}(${report.hero.office}) · 眉 ${typeOf('brow')} · 目 ${typeOf('eye')} · 鼻 ${typeOf('nose')} · 口 ${typeOf('mouth')} · ${report.shape.zi}${report.shape.wx} · ${input.topic} · ${JSON.stringify(Object.fromEntries(Object.entries(face.values).map(([k, v]) => [k, typeof v === 'number' ? Math.round(v * 1000) / 1000 : v])))}`)
      return NextResponse.json({ story: faceStoryOf(report), engine: ear ? 'ai' : 'local', ear }, { headers: { 'Cache-Control': 'no-store' } })
    }

    // 손금 감정(2026-12-08) — 기기가 잰 손 · 손금 선 값으로 규칙표가 푼다(palm-reading.ts). AI · 사진 없음
    const palm = program.id === 'nh-palm' ? readPalmMeasure(body?.palm) : null
    if (palm) {
      const report = palmReportOf({ values: palm.values, hand: palm.hand, count: palm.count }, palm.fate)
      console.log(`[${requestId}] nh-palm 손금 ${report.hero.key} · ${report.shape.hanja}`)
      return NextResponse.json({ story: palmStoryOf(report), engine: 'local' }, { headers: { 'Cache-Control': 'no-store' } })
    }

    // 롯데(combo)는 미리 쓴 문장도 생년월일로 갈래를 늘리고, AI 지시 · 검사를 더한다(2026-12-28 다양성 점검, reading.ts 「롯데시네마 … 전용」)
    const local = combo && input.saju && birth ? localComboStory(input.saju, birth) : localStory(input)
    const reply = (story: ReadingStory, engine: 'ai' | 'local') => NextResponse.json({ story, engine, ...(input.saju ? { saju: input.saju } : {}) }, { headers: { 'Cache-Control': 'no-store' } })
    const now = Date.now()
    if (now - minuteStart > 60_000) { minuteStart = now; minuteCount = 0 }
    if (now - dayStart > 86_400_000) { dayStart = now; dayCount = 0 }
    // 롯데시네마(combo)는 행사 전용 키 OPENROUTER_LOTTECINE_API_KEY(오픈라우터 B2B_LOTTECINE_PROD_DONGJU)만 — 없으면 다른 키를 빌리지 않고 미리 쓴 문장(2026-12-29 사용자 「롯데 전용키를 붙여」)
    const textKey = combo ? process.env.OPENROUTER_LOTTECINE_API_KEY || '' : process.env.OPENROUTER_API_KEY || ''
    if (!textKey || minuteCount >= PER_MINUTE || dayCount >= PER_DAY) return reply(local, 'local')
    minuteCount++
    dayCount++

    const started = Date.now()
    const ai = generateParsed<ReadingStory>({
      requestId, prompt: combo ? buildComboReadingPrompt(input) : buildReadingPrompt(input), image: photo ?? undefined, temperature: 0.8, lang: 'ko', model: MODEL, ...(combo ? { apiKey: textKey } : {}),
      parse: (text) => (combo ? parseComboStory(extractJsonObject(text), input.saju ? LOTTE_YEAR[input.saju.sipseong].keyword[Math.floor(Math.random() * 3)] : undefined) : parseStory(extractJsonObject(text), input.program)),
    })
    const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), AI_WAIT_MS))
    const story = await Promise.race([ai.catch((error) => { console.error(`[${requestId}] AI 실패:`, error instanceof Error ? error.message.slice(0, 300) : error); return null }), late])
    console.log(`[${requestId}] ${found?.id ?? program.id} · 사진 ${photo ? '있음' : '없음'} · ${story ? 'AI' : '미리 쓴 문장'} · ${Date.now() - started}ms`)
    return story ? reply(story, 'ai') : reply(local, 'local')
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error(`[${requestId}] 오류:`, error instanceof Error ? error.message : error)
    return NextResponse.json({ error: '새해 이야기를 만들지 못했어요.' }, { status: 500 })
  }
}
