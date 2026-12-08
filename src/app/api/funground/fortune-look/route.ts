import { NextRequest, NextResponse } from 'next/server'
import { kioskEnabled } from '@/lib/kiosk/access'
import { takeKioskUsage } from '@/lib/kiosk/usage-cap'
import { IdolError } from '@/lib/booth/idol-generate'
import { generateFungroundFortuneLook } from '@/lib/booth/image-models'
import { fungroundFortuneLookPrompt, isElement, isGan } from '@/lib/funground/fortune-look'

// 펀그라운드 FORTUNE! 결과 「일간 풍경 + 행운색 옷」(2026-12-08) — 찍은 사진(3:4 로 잘라 보냄) + 일간 천간 · 행운 오행 → 같은 구도의 풍경 사진(JPEG).
// A안(engine=ai) 화면이 풀이를 시작할 때 한 번 부른다. 프롬프트는 서버 표(fortune-look.ts)에서만 꺼낸다. 키는 펀그라운드 전용만.
// 하루 상한은 키오스크 그림 몫(takeKioskUsage 'image'). 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다.

export const maxDuration = 90

const isPhoto = (value: unknown): value is string => typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(value) && value.length <= 2_500_000

export async function POST(request: NextRequest) {
  if (!kioskEnabled(request)) return NextResponse.json({ error: 'KIOSK_DISABLED' }, { status: 403 })
  const body = (await request.json().catch(() => null)) as { photo?: unknown; gan?: unknown; lucky?: unknown } | null
  if (!isPhoto(body?.photo)) return NextResponse.json({ error: '사진 형식이 올바르지 않아요.' }, { status: 400 })
  if (!isGan(body.gan) || !isElement(body.lucky)) return NextResponse.json({ error: '풀이 값이 올바르지 않아요.' }, { status: 400 })

  const capped = await takeKioskUsage(request, 'image')
  if (capped) return capped

  try {
    const made = await generateFungroundFortuneLook(body.photo, fungroundFortuneLookPrompt(body.gan, body.lucky), '3:4', `fortune ${body.gan}-${body.lucky}`)
    return NextResponse.json({ image: made.image, model: made.model })
  } catch (error) {
    const status = error instanceof IdolError ? error.status : 502
    const message = error instanceof Error ? error.message : '풍경 사진을 만들지 못했어요.'
    return NextResponse.json({ error: message }, { status })
  }
}
