import { NextRequest, NextResponse } from 'next/server'
import { DEMO_TICKET_OWNER, takeDemoGeneration } from '@/lib/booth/demo-server'
import { IdolError, readIdolTicket } from '@/lib/booth/idol-generate'
import { generateWithModels } from '@/lib/booth/image-models'
import { TONE_TYPES } from '@/lib/booth/programs/tone'
import { TONE_EVENT_ID, tonePortraitPrompt } from '@/lib/booth/programs/tone-event'
import type { PersonalColorTypeId } from '@/types/analysis'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

const MAX_PHOTO = 1_500_000
/** 한 손님(표 하나)이 만들 수 있는 화보 수 — 진단을 다시 해도 두 장까지 */
const PER_TICKET = 2
/** 만들지도 못하고 이 안에 거절되면 RETRY_GAP_MS 뒤 다시, 시작하고 RETRY_UNTIL_MS 까지만 */
const REFUSED_MS = 6_000
const RETRY_GAP_MS = 3_000
const RETRY_UNTIL_MS = 24_000
const made = new Map<string, number>()

/**
 * COLOR!(에이프로 광교 행사 PJ-2612-21) AI 「베스트 컬러 화보」 — POST /api/photobooth/tone/portrait { ticket, typeId, photo(세로 3:4 JPEG) } → { image }
 * 찍은 첫 컷의 나를 그 유형의 옷 · 배경 · 조명으로 다시 찍은 사진(tone-event.ts tonePortraitPrompt). 결과지 아치 사진이 된다.
 * Seedream 5.0 Flash 먼저(2026-12-16 시험 17초 · $0.018 · 얼굴 그대로), 실패 · 시간 초과면 GPT Image 2.6(17초 · $0.03~0.05).
 * 키: 이 행사 전용 OPENROUTER_APRO_API_KEY(B2B_APRO_PROD_DONGJU)만 — 없으면 503, 화면은 찍은 사진으로 결과지를 만든다.
 * 데모 표는 데모 하루 상한을 한 번 쓴다. 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다.
 */
export async function POST(request: NextRequest) {
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_PHOTO + 20_000) return NextResponse.json({ error: '사진이 너무 커요.' }, { status: 413 })
    const body = await request.json().catch(() => null)
    const photo = typeof body?.photo === 'string' && /^data:image\/jpeg;base64,/.test(body.photo) && body.photo.length <= MAX_PHOTO ? body.photo as string : null
    const typeId = body?.typeId as PersonalColorTypeId
    if (!photo || !TONE_TYPES[typeId]) return NextResponse.json({ error: '사진과 유형을 확인해 주세요.' }, { status: 400 })
    const key = process.env.OPENROUTER_APRO_API_KEY || ''
    if (!key) return NextResponse.json({ error: '이 부스의 AI 키가 아직 설정되지 않았어요.' }, { status: 503 })
    const { payload, pass } = readIdolTicket(body?.ticket)
    const used = made.get(payload) ?? 0
    if (used >= PER_TICKET) return NextResponse.json({ error: '이번 손님의 화보는 이미 만들었어요.' }, { status: 429 })
    made.set(payload, used + 1)
    if (made.size > 2000) for (const k of [...made.keys()].slice(0, 1000)) made.delete(k)
    if (pass === DEMO_TICKET_OWNER) await takeDemoGeneration(TONE_EVENT_ID)
    const started = Date.now()
    const make = () => generateWithModels({
      key: { value: key, title: "AC'SCENT photobooth color portrait" }, log: 'color-portrait',
      attempts: [['seedream-5-flash', 45_000], ['gpt-image-2.6-sunburst', 60_000]],
      prompt: tonePortraitPrompt(typeId), photos: [photo], label: typeId, aspect: '3:4',
    })
    let result: Awaited<ReturnType<typeof make>> | null = null
    while (!result) {
      const asked = Date.now()
      try { result = await make() } catch (error) {
        // 두 모델이 곧바로 거절되면(계정 잔액을 다른 작업이 미리 잡아 둔 402 — 2026-12-17 부스에서 두 번) 잠깐 뒤 다시. 화면은 45초까지 기다린다
        const refused = error instanceof IdolError && error.status === 502 && Date.now() - asked < REFUSED_MS
        if (!refused || Date.now() - started > RETRY_UNTIL_MS) throw error
        await new Promise((resolve) => setTimeout(resolve, RETRY_GAP_MS))
      }
    }
    return NextResponse.json({ image: result.image }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[color-portrait] 오류:', error instanceof Error ? error.message.slice(0, 300) : error)
    return NextResponse.json({ error: '화보를 만들지 못했어요.' }, { status: 500 })
  }
}
