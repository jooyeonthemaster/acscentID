import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { kioskEnabled } from '@/lib/kiosk/access'
import { takeKioskUsage } from '@/lib/kiosk/usage-cap'
import { IdolError } from '@/lib/booth/idol-generate'
import { generateFungroundCareerLook, type ImageAspect } from '@/lib/booth/image-models'
import { fungroundCareerLookPrompt, isCareerId } from '@/lib/funground/career-look'

// 펀그라운드 NEXT! 결과 「직업 모습」(2026-12-08) — 찍은 사진 + 추천 직업 id → 그 직업 옷차림 · 일터의 같은 사진(JPEG).
// 화면(CareerMode)이 AI 풀이를 시작할 때 직업 셋을 한꺼번에 부른다. 받은 그림 위에 원본 얼굴을 기기에서 다시 얹는다.
// 프롬프트는 서버 표(career-look.ts)에서만 꺼낸다 — 손님이 보낸 글은 넣지 않는다. 키는 펀그라운드 전용만.
// 하루 상한은 키오스크 그림 몫(takeKioskUsage 'image'). 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다.

export const maxDuration = 90

const isPhoto = (value: unknown): value is string => typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(value) && value.length <= 2_500_000
const ASPECTS: [ImageAspect, number][] = [['3:4', 3 / 4], ['4:3', 4 / 3], ['9:16', 9 / 16], ['16:9', 16 / 9], ['1:1', 1], ['2:3', 2 / 3], ['3:2', 3 / 2]]

/** 찍은 사진에 가장 가까운 비율 — 구도를 지켜야 원본 얼굴을 다시 얹을 수 있다 */
async function aspectOf(photo: string): Promise<ImageAspect> {
  const meta = await sharp(Buffer.from(photo.slice(photo.indexOf(',') + 1), 'base64')).metadata()
  const r = (meta.width ?? 3) / (meta.height ?? 4)
  return ASPECTS.reduce((best, cur) => (Math.abs(Math.log(cur[1] / r)) < Math.abs(Math.log(best[1] / r)) ? cur : best))[0]
}

export async function POST(request: NextRequest) {
  if (!kioskEnabled(request)) return NextResponse.json({ error: 'KIOSK_DISABLED' }, { status: 403 })
  const body = (await request.json().catch(() => null)) as { photo?: unknown; career?: unknown } | null
  if (!isPhoto(body?.photo)) return NextResponse.json({ error: '사진 형식이 올바르지 않아요.' }, { status: 400 })
  if (!isCareerId(body.career)) return NextResponse.json({ error: '직업이 올바르지 않아요.' }, { status: 400 })

  const capped = await takeKioskUsage(request, 'image')
  if (capped) return capped

  try {
    const aspect = await aspectOf(body.photo)
    const made = await generateFungroundCareerLook(body.photo, fungroundCareerLookPrompt(body.career), aspect, `career ${body.career} ${aspect}`)
    return NextResponse.json({ image: made.image, model: made.model })
  } catch (error) {
    const status = error instanceof IdolError ? error.status : 502
    const message = error instanceof Error ? error.message : '직업 모습을 만들지 못했어요.'
    return NextResponse.json({ error: message }, { status })
  }
}
