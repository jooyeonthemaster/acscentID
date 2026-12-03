import { NextRequest, NextResponse } from 'next/server'
import { generateWithModels } from '@/lib/booth/image-models'
import { IdolError, readIdolTicket } from '@/lib/booth/idol-generate'
import { DEMO_TICKET_OWNER, takeDemoGeneration } from '@/lib/booth/demo-server'
import { PORTRAIT_ATTEMPTS, PORTRAIT_USES } from '@/lib/booth/programs/portrait'
import { readTojeongAnswers } from '@/lib/booth/programs/housing-tojeong'
import { buildTojeongScenePrompt, tojeongPeople } from '@/lib/booth/programs/housing-tojeong-scene'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** 키 — HOME FIT! 합성(/api/photobooth/home-scene)과 같다: 주거복지대전 전용 키가 있으면 그것, 없으면 부스 공통 키 */
const sceneKey = () => process.env.OPENROUTER_HOUSING_API_KEY || process.env.OPENROUTER_ITAEWONPHOTOBOOTH_API_KEY || process.env.OPENROUTER_PHOTOBOOTH_API_KEY || ''

/** 표마다 만든 사진 수(인스턴스 안) — 글(/api/photobooth/housing-tojeong)이 쓰는 표 횟수와 따로 센다 */
const made = new Map<string, number>()

/**
 * 로봇 AI 주거복지 토정비결 — 찍은 사진을 「명당 우리 집」(고른 풍수 터에 선 집 앞) 장면에 넣은 사진 한 장(부스 전용, 비로그인)
 * POST /api/photobooth/tojeong-scene  { ticket, answers: { zodiac, age, household, concern, site }, photo: 'data:image/jpeg;base64,…'(긴 변 1024), people?: 기기가 센 얼굴 수 }
 * → { image: 'data:image/jpeg;base64,…'(가로 3:2) }
 *
 * 부스는 손님이 「이 사진으로」를 누르면 이 요청을 보낸다. 실패하면 부스는 찍은 사진으로 카드를 만든다(손님을 막지 않는다 — HOME FIT! 과 같다).
 * 손님 사진 · 답은 생성에만 쓰고 저장 · 기록하지 않는다(로그는 인원 · 모델 · 시간 · 비용만).
 */
export async function POST(request: NextRequest) {
  try {
    if (Number(request.headers.get('content-length') ?? 0) > 2_500_000) return NextResponse.json({ error: '사진이 너무 커요.' }, { status: 413 })
    const body = await request.json().catch(() => null)
    const answers = readTojeongAnswers(body?.answers)
    if (!answers) return NextResponse.json({ error: '다섯 가지 질문에 모두 답해 주세요.' }, { status: 400 })
    const photo = typeof body?.photo === 'string' && /^data:image\/jpeg;base64,/.test(body.photo) && body.photo.length <= 2_000_000 ? body.photo as string : null
    if (!photo) return NextResponse.json({ error: '사진이 필요해요.' }, { status: 400 })
    const { payload, pass } = readIdolTicket(body?.ticket)
    const used = made.get(payload) ?? 0
    if (used >= PORTRAIT_USES) throw new IdolError('이번 이용권으로 만들 수 있는 사진을 다 만들었어요.', 429)
    if (!sceneKey()) throw new IdolError('AI 사진 키가 아직 설정되지 않았어요.', 503)
    if (pass === DEMO_TICKET_OWNER) await takeDemoGeneration('housing-tojeong')
    made.set(payload, used + 1)
    if (made.size > 2000) for (const key of [...made.keys()].slice(0, 1000)) made.delete(key)

    const people = tojeongPeople(body?.people)
    const result = await generateWithModels({
      key: { value: sceneKey(), title: "AC'SCENT photobooth housing-tojeong" }, log: 'tojeong-scene',
      attempts: PORTRAIT_ATTEMPTS, prompt: buildTojeongScenePrompt(answers, people), photos: [photo], label: `${people}명`, aspect: '3:2',
    })
    return NextResponse.json({ image: result.image }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[tojeong-scene] 오류:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'AI 사진을 만들지 못했어요.' }, { status: 500 })
  }
}
