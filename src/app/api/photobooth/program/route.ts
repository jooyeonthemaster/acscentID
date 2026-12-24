import { NextRequest, NextResponse } from 'next/server'
import { findProgram, validChoices } from '@/lib/booth/programs/catalog'
import { buildProgramPrompt, programImageOptions, fungroundRules } from '@/lib/booth/programs/prompts'
import sharp from 'sharp'
import { FUNGROUND_PRIMARY, generateFungroundImage } from '@/lib/booth/image-models'
import { eventKey } from '@/lib/booth/event-key'
import { generateBoothImage, IdolError, spendIdolTicket } from '@/lib/booth/idol-generate'
import { generateIdolEvent } from '@/lib/booth/programs/idol-event'
import { DEMO_TICKET_OWNER, takeDemoGeneration } from '@/lib/booth/demo-server'
import { deviceOfReferer } from '@/lib/demo-clean-server'
import { FG_DEVICE_MAKES } from '@/lib/funground/demo'
import { buildCommentPrompt, fallbackComment, hasComment, parseComment } from '@/lib/booth/programs/comment'
import { extractJsonObject, generateParsed } from '@/lib/kiosk/program-core'
import { blendMoveIn } from '@/lib/booth/programs/movein-blend'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 120

/**
 * 그림을 새로 만들지 않는 프로그램 — 부스가 기기 안에서 만든 사진(MOVE IN!: 찍은 사람을 오려 고른 집 배경에 얹은 것, movein-composite.ts)을
 * 그대로 인화 원판으로 쓰고 한 줄 축하만 쓴다. 2026-12-07 사용자 결정(1안): AI 가 얼굴을 다시 그리면 조금씩 달라진다.
 * (같은 날 앞서 Seedream 5.0 Flash 로 바꿨던 것 — 비교 design-review/movein-model-test-20261207 — 을 대신한다)
 */
const COMPOSITE_PROGRAMS = new Set(['housing-movein'])
const isJpegLike = (v: string) => /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length <= 3_000_000

/**
 * 포토부스 프로그램(런웨이·한복·웨딩 등 사진 12종) AI 사진 — 부스 전용, 비로그인
 * POST /api/photobooth/program  { ticket, program, choices: { 그룹id: 옵션id }, photos: ['data:image/jpeg;base64,…' (1~2장)], people?: 얼굴 수 }
 * → { image: 'data:image/jpeg;base64,…', comment?: '한 줄 코멘트' }  (comment — 주거복지대전 제안서의 '코멘트 및 사진 인쇄' 프로그램만)
 *   MOVE IN! 은 body.webcam(찍은 원본)이 있으면 blend?: AI 로 다시 찍은 사진도(src/lib/booth/programs/movein-blend.ts)
 *
 * ticket 은 AI 아이돌과 같은 생성 표(이용권 확인·이용권 없는 모드·영업용 데모가 준다) — 표 하나로 2번(첫 생성 + 재시도).
 * 데모 표는 데모 상한(1분 3장·하루 40장, 모든 데모 생성이 함께 센다)을 따른다. 프롬프트는 서버가 옵션 id 로 만든다.
 * 손님 사진은 생성에만 쓰고 저장·기록하지 않는다.
 *
 * 펀그라운드 별내 데모(2026-11-14): 부스 화면 주소에 site=funground 가 있으면 body.site='funground' 가 온다. 그 데모 표이고 펀그라운드 모델 표
 * (src/lib/booth/image-models.ts FUNGROUND_PRIMARY)에 있는 프로그램이면 Seedream 5.0 Flash → Gemini 2.5 Flash Image 로, 펀그라운드 키로 만들고
 * 나이 · 안경 규칙(fungroundRules — 타임캡슐은 나이 들기용)을 붙인다. 펀그라운드 전용 프로그램(QUEST! · MVP!, catalog 의 site)은 데모 표로만 만든다.
 * 그 밖의 요청은 예전 그대로다.
 *
 * 셋 중 고르기 행사(body.show=PICK_MODE)의 IDOL! 은 손님이 고른 나이(body.adult)와 얼굴의 가로 자리(body.faceX)도 같이 온다 — idol-event.ts
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const program = findProgram(body?.program)
    if (!program || program.kind !== 'photo') return NextResponse.json({ error: '프로그램을 확인해 주세요.' }, { status: 400 })
    const choices = validChoices(program, body?.choices)
    if (!choices) return NextResponse.json({ error: '옵션을 다시 골라 주세요.' }, { status: 400 })
    const photos = Array.isArray(body?.photos) ? body.photos.filter((p: unknown): p is string => typeof p === 'string') : []
    if (photos.length !== program.capture.shots) {
      return NextResponse.json({ error: `사진 ${program.capture.shots}장이 필요해요.` }, { status: 400 })
    }
    // 여럿 프로그램(capture.group)은 부스가 센 얼굴 수도 보낸다 — DRAW! 캐리커처가 세로(혼자) · 가로(여럿) 그림을 고른다. 못 세면 -1
    const people = typeof body?.people === 'number' && Number.isFinite(body.people) ? Math.max(-1, Math.min(9, Math.round(body.people))) : undefined
    // 설치 기기 키를 단 화면(펀그라운드 별내 체험기, 2026-12-18)은 데모 상한(1분 3장 · 하루 40장)을 세지 않는다 — 키의 월 한도로만 묶인다.
    //   손님 한 명(생성 표 하나)이 만들 수 있는 수도 2장 대신 FG_DEVICE_MAKES(10장, 2026-12-23 사용자 결정)
    const device = deviceOfReferer(request)
    // 셋 중 고르기 행사(body.show)는 그 행사 전용 키만 — 없으면 부스 전용 키를 빌리지 않고 503(event-key.ts)
    const ownKey = eventKey(body?.show)
    if (ownKey === '') throw new IdolError('지금은 AI 사진을 만들 수 없어요.', 503)
    const owner = spendIdolTicket(body?.ticket, device ? FG_DEVICE_MAKES : undefined)
    const demo = owner === DEMO_TICKET_OWNER
    if (program.site && !demo) return NextResponse.json({ error: '데모에서만 쓰는 프로그램이에요.' }, { status: 403 })
    if (demo && !device) await takeDemoGeneration(program.id)
    const funground = demo && (program.site === 'funground' || body?.site === 'funground') && Boolean(FUNGROUND_PRIMARY[program.id])
    if (funground) {
      const prompt = `${buildProgramPrompt(program, choices, photos.length, people)}\n\n${fungroundRules(program.id)}`
      const made = await generateFungroundImage(program.id, prompt, photos, `${program.id} ${Object.values(choices).join('/')} 얼굴${people ?? '-'}`)
      return NextResponse.json({ image: made.image }, { headers: { 'Cache-Control': 'no-store' } })
    }
    let image: string
    if (COMPOSITE_PROGRAMS.has(program.id)) {
      if (!isJpegLike(photos[0])) throw new IdolError('사진 형식이 올바르지 않아요.', 400)
      // 받은 사진을 인화 원판 크기(긴 변 1800 이하) JPEG 로만 다듬는다 — 사람 · 배경은 바꾸지 않는다
      const jpeg = await sharp(Buffer.from(photos[0].slice(photos[0].indexOf(',') + 1), 'base64')).rotate()
        .resize({ width: 1800, height: 1800, fit: 'inside', withoutEnlargement: true }).jpeg({ quality: 90 }).toBuffer()
      image = `data:image/jpeg;base64,${jpeg.toString('base64')}`
      // MOVE IN!(2026-12-09) — 웹캠 원본이 같이 오면 합성을 AI 로 다시 찍은 사진(blend)도 준다. 한 줄 축하는 합성으로 동시에 쓴다.
      //   blend 가 없으면(키 없음 · 실패 · 시간 초과) 부스는 합성을 그대로 쓴다. 부스가 원본 얼굴 세부를 다시 덮는다(movein-blend.ts)
      const webcam = typeof body?.webcam === 'string' && isJpegLike(body.webcam) ? body.webcam : null
      if (program.id === 'housing-movein' && webcam) {
        const [blend, comment] = await Promise.all([
          blendMoveIn(image, webcam, choices.home ?? ''),
          hasComment(program) ? writeComment(program, choices, image) : Promise.resolve(undefined),
        ])
        return NextResponse.json({ image, ...(blend ? { blend: blend.image } : {}), ...(comment ? { comment } : {}) }, { headers: { 'Cache-Control': 'no-store' } })
      }
    } else if (program.id === 'idol-makeup' && ownKey) {
      // 셋 중 고르기 행사 IDOL! — 얼굴 보정 · 메이크업을 살린 행사 전용 지시문, 19세 미만은 배경 · 조명만(idol-event.ts)
      image = await generateIdolEvent(program, choices, photos[0], { adult: body?.adult === true, faceX: body?.faceX }, ownKey)
    } else {
      // SBS 로봇 쇼(2026-12-12, body.show='robot') — 키가 따로 있으면 그 키로(로컬은 R&D 키). 없으면 부스 전용 키
      const showKey = ownKey ?? (body?.show === 'robot' ? process.env.OPENROUTER_ROBOT_SHOW_API_KEY : undefined)
      image = await generateBoothImage(buildProgramPrompt(program, choices, photos.length, people), photos[0], photos.slice(1), { ...programImageOptions(program, people, choices), ...(showKey ? { key: showKey } : {}) })
    }
    const comment = hasComment(program) ? await writeComment(program, choices, image) : undefined
    return NextResponse.json({ image, ...(comment ? { comment } : {}) }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[program] 오류:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'AI 사진을 만들지 못했어요.' }, { status: 500 })
  }
}

/** 만든 사진을 보고 한 줄 코멘트 — 20초 안에 못 받으면 기본 문구(사진은 이미 나왔으니 손님을 오래 기다리게 하지 않는다) */
async function writeComment(program: NonNullable<ReturnType<typeof findProgram>>, choices: Record<string, string>, image: string): Promise<string> {
  const labels = Object.fromEntries(program.options.groups.map((g) => [g.id, g.options.find((o) => o.id === choices[g.id])?.label ?? '']))
  const fallback = fallbackComment(program, labels)
  if (!process.env.OPENROUTER_API_KEY) return fallback
  const ai = generateParsed<string>({
    requestId: `BOOTH-COMMENT-${Date.now().toString(36)}`, prompt: buildCommentPrompt(program, labels), image, temperature: 0.8, lang: 'ko',
    parse: (text) => parseComment(extractJsonObject(text)),
  })
  const timeout = new Promise<string>((resolve) => setTimeout(() => resolve(fallback), 20_000))
  return Promise.race([ai.catch((error) => { console.error('[program] 코멘트 실패:', error instanceof Error ? error.message : error); return fallback }), timeout])
}
