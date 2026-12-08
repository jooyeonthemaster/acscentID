import { NextRequest, NextResponse } from 'next/server'
import { kioskEnabled } from '@/lib/kiosk/access'
import { takeKioskUsage } from '@/lib/kiosk/usage-cap'
import { IdolError } from '@/lib/booth/idol-generate'
import { generateFungroundNewsPhoto } from '@/lib/booth/image-models'
import { fungroundNewsPhotoPrompt } from '@/lib/funground/news-photo'
import { NEWS_DREAM_BY_ID, NEWS_WISH_BY_ID, type NewsDreamId, type NewsWishId } from '@/lib/funground/news-template'

// 펀그라운드 FUTURE NEWS! 「현장 사진」(2026-12-08) — 찍은 사진(가로 16:9) + 고른 꿈 · 해 보고 싶은 일(목록 id) → 2046년 보도 현장 사진(JPEG).
// A안(engine=ai) 화면이 신문을 만들 때 한 번 부른다. 프롬프트는 서버 표(news-photo.ts)에서만 꺼낸다 — 손님이 보낸 글은 넣지 않는다.
// 키는 펀그라운드 전용만. 하루 상한은 키오스크 그림 몫(takeKioskUsage 'image'). 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다.

export const maxDuration = 90

const isPhoto = (value: unknown): value is string => typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(value) && value.length <= 2_500_000
const isDream = (value: unknown): value is NewsDreamId => typeof value === 'string' && Object.hasOwn(NEWS_DREAM_BY_ID, value)
const isWish = (value: unknown): value is NewsWishId => typeof value === 'string' && Object.hasOwn(NEWS_WISH_BY_ID, value)

export async function POST(request: NextRequest) {
  if (!kioskEnabled(request)) return NextResponse.json({ error: 'KIOSK_DISABLED' }, { status: 403 })
  const body = (await request.json().catch(() => null)) as { photo?: unknown; dream?: unknown; wish?: unknown } | null
  if (!isPhoto(body?.photo)) return NextResponse.json({ error: '사진 형식이 올바르지 않아요.' }, { status: 400 })
  if (!isDream(body.dream) || !isWish(body.wish)) return NextResponse.json({ error: '대답이 올바르지 않아요.' }, { status: 400 })

  const capped = await takeKioskUsage(request, 'image')
  if (capped) return capped

  try {
    const made = await generateFungroundNewsPhoto(body.photo, fungroundNewsPhotoPrompt(body.dream, body.wish), '16:9', `news ${body.dream}-${body.wish}`)
    return NextResponse.json({ image: made.image, model: made.model })
  } catch (error) {
    const status = error instanceof IdolError ? error.status : 502
    const message = error instanceof Error ? error.message : '현장 사진을 만들지 못했어요.'
    return NextResponse.json({ error: message }, { status })
  }
}
