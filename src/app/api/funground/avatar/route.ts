import { NextRequest, NextResponse } from 'next/server'
import { kioskEnabled } from '@/lib/kiosk/access'
import { takeKioskUsage } from '@/lib/kiosk/usage-cap'
import { IdolError } from '@/lib/booth/idol-generate'
import { generateFungroundAvatar } from '@/lib/booth/image-models'

// 펀그라운드 별내 A안 결과 카드의 아바타 스티커(2026-11-26) — 찍은 사진 한 장 → 귀여운 캐릭터 그림(흰 바탕 JPEG).
// 화면(src/lib/funground/fg-sticker.ts)이 바탕을 지우고 흰 테두리를 둘러 카드 앞에 붙인다. 실패하면 화면이 오린 사진 스티커로 대신한다.
// 키는 펀그라운드 전용(OPENROUTER_FUNGROUND_API_KEY)만. 하루 상한은 키오스크 그림 몫(takeKioskUsage 'image', 데모 화면이면 demo 몫) — 넘으면 429.
// 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다(로그는 모델 · 걸린 시간 · 비용만).

export const maxDuration = 90

const isPhoto = (value: unknown): value is string => typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(value) && value.length <= 2_500_000

export async function POST(request: NextRequest) {
  if (!kioskEnabled(request)) return NextResponse.json({ error: 'KIOSK_DISABLED' }, { status: 403 })
  const body = (await request.json().catch(() => null)) as { photo?: unknown } | null
  if (!isPhoto(body?.photo)) return NextResponse.json({ error: '사진 형식이 올바르지 않아요.' }, { status: 400 })

  const capped = await takeKioskUsage(request, 'image')
  if (capped) return capped

  try {
    const made = await generateFungroundAvatar(body.photo, 'avatar')
    return NextResponse.json({ image: made.image, model: made.model })
  } catch (error) {
    const status = error instanceof IdolError ? error.status : 502
    const message = error instanceof Error ? error.message : '캐릭터를 만들지 못했어요.'
    return NextResponse.json({ error: message }, { status })
  }
}
