import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { kioskEnabled } from '@/lib/kiosk/access'
import { takeKioskUsage } from '@/lib/kiosk/usage-cap'
import { IdolError } from '@/lib/booth/idol-generate'
import { generateFungroundOutfit, type ImageAspect } from '@/lib/booth/image-models'

// 펀그라운드 COLOR! 결과의 추천 색 옷 사진(2026-12-08, 12-17부터 한 사람 한 장) — 찍은 사진 + 추천 색 → 그 색 옷을 입은 같은 사진(JPEG).
// 화면(ColorReport)이 결과가 뜨면 1등 색 한 벌을 바로, 다른 색은 누를 때 부른다(색마다 한 번). 받은 그림 위에 원본 얼굴을 기기에서 다시 얹는다.
// 키는 펀그라운드 전용(OPENROUTER_FUNGROUND_API_KEY)만. 하루 상한은 키오스크 그림 몫(takeKioskUsage 'image', 데모 화면이면 demo 몫) — 넘으면 429.
// 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다(로그는 모델 · 색 · 걸린 시간 · 비용만).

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
  const body = (await request.json().catch(() => null)) as { photo?: unknown; hex?: unknown; name?: unknown } | null
  if (!isPhoto(body?.photo)) return NextResponse.json({ error: '사진 형식이 올바르지 않아요.' }, { status: 400 })
  const hex = typeof body.hex === 'string' && /^#[0-9a-f]{6}$/i.test(body.hex) ? body.hex.toUpperCase() : null
  if (!hex) return NextResponse.json({ error: '색이 올바르지 않아요.' }, { status: 400 })
  const name = typeof body.name === 'string' ? body.name.replace(/["\n\r]/g, '').trim().slice(0, 24) || null : null

  const capped = await takeKioskUsage(request, 'image')
  if (capped) return capped

  try {
    const aspect = await aspectOf(body.photo)
    const made = await generateFungroundOutfit(body.photo, { hex, name }, aspect, `outfit ${hex} ${aspect}`)
    return NextResponse.json({ image: made.image, model: made.model })
  } catch (error) {
    const status = error instanceof IdolError ? error.status : 502
    const message = error instanceof Error ? error.message : '옷을 입히지 못했어요.'
    return NextResponse.json({ error: message }, { status })
  }
}
