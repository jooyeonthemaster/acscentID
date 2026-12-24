import { NextRequest, NextResponse } from 'next/server'
import { DEMO_TICKET_OWNER, takeDemoGeneration } from '@/lib/booth/demo-server'
import { eventKey } from '@/lib/booth/event-key'
import { IdolError, readIdolTicket } from '@/lib/booth/idol-generate'
import { generateWithModels } from '@/lib/booth/image-models'
import { toneStudioPrompt, type StudioWall } from '@/lib/booth/programs/tone-studio'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const MAX_PHOTO = 1_500_000
/** 한 손님(표 하나)이 만들 수 있는 장수 — 「다시 찍기」까지 넉넉히. 넘으면 화면이 기기에서 오린 사람을 쓴다 */
const PER_TICKET = 12
const made = new Map<string, number>()

/**
 * TONE!(셋 중 고르기 행사 PJ-2612-23) 스튜디오 사진 — POST /api/photobooth/tone/studio { ticket, show, wall: 'green' | 'blue', cut, photo(세로 3:4 JPEG) } → { image }
 * 찍은 컷 한 장을 단색 벽 앞 스튜디오 사진으로(tone-studio.ts). 화면이 벽을 지우고 손님 색을 놓는다.
 * 키: 그 행사 전용 키만(event-key.ts) — 행사 요청이 아니면 404, 키가 없으면 503. 어느 쪽이든 화면은 기기에서 오린 사람으로 잇는다.
 * 데모 표는 데모 상한을 한 손님에 한 번 쓴다(cut 0 에서 — 거절되면 화면이 그만둔다). 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다.
 */
export async function POST(request: NextRequest) {
  try {
    if (Number(request.headers.get('content-length') ?? 0) > MAX_PHOTO + 20_000) return NextResponse.json({ error: '사진이 너무 커요.' }, { status: 413 })
    const body = await request.json().catch(() => null)
    const key = eventKey(body?.show)
    if (key === null) return NextResponse.json({ error: '행사 부스에서만 만들어요.' }, { status: 404 })
    if (!key) return NextResponse.json({ error: '이 부스의 AI 키가 아직 설정되지 않았어요.' }, { status: 503 })
    const photo = typeof body?.photo === 'string' && /^data:image\/jpeg;base64,/.test(body.photo) && body.photo.length <= MAX_PHOTO ? body.photo as string : null
    if (!photo) return NextResponse.json({ error: '사진을 확인해 주세요.' }, { status: 400 })
    const { payload, pass } = readIdolTicket(body?.ticket)
    const used = made.get(payload) ?? 0
    if (used >= PER_TICKET) return NextResponse.json({ error: '이번 손님의 사진은 이미 만들었어요.' }, { status: 429 })
    made.set(payload, used + 1)
    if (made.size > 2000) for (const k of [...made.keys()].slice(0, 1000)) made.delete(k)
    const cut = Math.max(0, Math.min(3, Math.floor(Number(body?.cut) || 0)))
    if (pass === DEMO_TICKET_OWNER && cut === 0) await takeDemoGeneration('tone')
    const wall: StudioWall = body?.wall === 'blue' ? 'blue' : 'green'
    const result = await generateWithModels({
      key: { value: key, title: "AC'SCENT photobooth tone studio" }, log: 'tone-studio',
      // 보통 11~16초. 한 번만 — 다시 맡길지는 남은 시간을 아는 화면이 정한다(studio-retake.ts STUDIO_WAIT_MS 34초)
      attempts: [['seedream-5-flash', 32_000]],
      prompt: toneStudioPrompt(wall), photos: [photo], label: `${wall} #${cut + 1}`, aspect: '3:4',
    })
    return NextResponse.json({ image: result.image }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[tone-studio] 오류:', error instanceof Error ? error.message.slice(0, 300) : error)
    return NextResponse.json({ error: '사진을 만들지 못했어요.' }, { status: 500 })
  }
}
