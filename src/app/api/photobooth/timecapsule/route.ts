import { NextRequest, NextResponse } from 'next/server'
import { IdolError, readIdolTicket, spendIdolTicket } from '@/lib/booth/idol-generate'
import { DEMO_TICKET_OWNER, takeDemoGeneration } from '@/lib/booth/demo-server'
import { ALL_STRIP_YEARS, generateSteps, planStrip, StripRetakeError, stripKey } from '@/lib/booth/programs/timecapsule-server'
import { isStripYears, type StripResponse, type StripRetakeResponse, type StripYears } from '@/lib/booth/programs/timecapsule-strip'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * ANSAN 타임캡슐(2026 안산사이언스밸리 과학축제 AI 포토존) — 부스 전용, 비로그인
 * POST /api/photobooth/timecapsule  { ticket, photo: 'data:image/jpeg;base64,…'(가로 3:2), years?: [10, 20, 30], program?: 'later' }
 * program 'later'(LATER! 일반판)는 사이트 기본 키로 만든다(stripKey) — ANSAN 은 부스 전용 키. show: 'robot'(SBS 로봇 쇼)은 OPENROUTER_ROBOT_SHOW_API_KEY
 * birthYear?(태어난 해 · 혼자일 때만) — 사람 읽기의 나이 어림 대신 그 해로 나이를 정한다(SBS 로봇 쇼 시대여행)
 * program 'housing-family'(주거복지대전 미래가족 상상)는 years [10] 한 장 · 우리 집 거실 장면(timecapsule-prompt.ts HOME_SCENE)
 * → { people, images: [{ years, image: 'data:image/jpeg;base64,…' | null }] }  (못 만든 칸은 null — 부스가 그 칸만 다시 부탁)
 *
 * 사람 읽기(나이·얼굴 자리) → 사람마다 얼굴 클로즈업 → 고른 햇수를 동시에 생성(src/lib/booth/programs/timecapsule-server.ts).
 * 표(ticket)는 다른 프로그램과 같은 생성 표 — 요청 한 번에 1회(세 장을 함께 만든다), 표 하나로 2번(첫 생성 + 못 만든 칸 다시).
 * 5명 이상이거나 개인별 얼굴을 안전하게 분리하지 못하면 표를 쓰지 않고 422 { error, retake: { reason, people } }(이유별 다시 찍기 안내).
 * 사람 읽기 모델이 아예 답하지 않으면 표를 쓰지 않고 503(같은 사진으로 다시 시도). 데모 표는 데모 상한을 요청 한 번에 한 번 센다.
 * 손님 사진은 생성에만 쓰고 저장·기록하지 않는다.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const photo = typeof body?.photo === 'string' ? body.photo : ''
    if (!/^data:image\/jpeg;base64,/.test(photo) || photo.length > 3_000_000) {
      return NextResponse.json({ error: '사진 형식이 올바르지 않아요.' }, { status: 400 })
    }
    const asked: unknown[] = Array.isArray(body?.years) ? body.years : ALL_STRIP_YEARS
    const years = [...new Set(asked.filter(isStripYears))] as StripYears[]
    if (!years.length) return NextResponse.json({ error: '만들 장면을 확인해 주세요.' }, { status: 400 })

    // 표는 먼저 확인만 — 인원이 넘쳐 다시 찍게 되는 경우엔 쓰지 않는다
    readIdolTicket(body?.ticket)
    // SBS 로봇 쇼 시대여행(robot-show, show: 'robot')은 이 쇼 키로 — 없으면 LATER! 키
    const key = (body?.show === 'robot' && process.env.OPENROUTER_ROBOT_SHOW_API_KEY) || stripKey(body?.program)
    const plan = await planStrip(photo, key)
    // SBS 로봇 쇼 시대여행 — 손님이 고른 태어난 해(birthYear)가 있으면 혼자 찍은 사진의 나이를 그것으로(AI 나이 어림이 빗나가면 세 장이 다 어긋난다, 2026-12-13)
    const born = Number(body?.birthYear), thisYear = new Date().getFullYear()
    if (Number.isInteger(born) && born >= 1920 && born <= thisYear && plan.people?.length === 1) plan.people[0].age = thisYear - born
    if (spendIdolTicket(body?.ticket) === DEMO_TICKET_OWNER) await takeDemoGeneration(typeof body?.program === 'string' ? body.program : undefined)
    // 주거복지대전 미래가족 상상 — 10년 뒤 한 장, 우리 집 거실 장면
    const family = body?.program === 'housing-family'
    const images = await generateSteps(plan, family ? years.filter((y) => y === 10) : years, key, family ? 'home' : 'festival')
    if (images.every((image) => !image)) throw new IdolError('AI 사진을 만들지 못했어요.', 502)
    const made = family ? years.filter((y) => y === 10) : years
    const response: StripResponse = {
      people: plan.people?.length ?? 0, images: made.map((y, i) => ({ years: y, image: images[i] })),
      // FAMILY! — 부스가 어른 얼굴에 원본 얼굴을 섞으려고(family-faceblend.ts). 머리 상자 · 나이만(묘사 · 사진은 보내지 않는다)
      ...(family ? { heads: (plan.people ?? []).map((p) => ({ box: p.box, age: p.age })) } : {}),
    }
    return NextResponse.json(response, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof StripRetakeError) {
      return NextResponse.json({ error: error.message, retake: error.retake } satisfies StripRetakeResponse, { status: 422 })
    }
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[timecapsule] 오류:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'AI 사진을 만들지 못했어요.' }, { status: 500 })
  }
}
