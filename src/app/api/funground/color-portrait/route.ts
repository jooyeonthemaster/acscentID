import { NextRequest, NextResponse } from 'next/server'
import sharp from 'sharp'
import { kioskEnabled } from '@/lib/kiosk/access'
import { takeKioskUsage } from '@/lib/kiosk/usage-cap'
import { IdolError } from '@/lib/booth/idol-generate'
import { generateFungroundColorPortrait } from '@/lib/booth/image-models'
import { TONE_TYPES } from '@/lib/booth/programs/tone'
import { fgHeroes, isFgLook } from '@/lib/funground/color-looks'
import type { PersonalColorTypeId } from '@/types/analysis'

// 펀그라운드 COLOR! 「퍼스널 컬러 화보」(2026-12-17, 한 사람 한 장) — POST { photo, typeId, look, hero(팔레트 자리) } → { image }
// 찍은 사진 + 진단 유형 + 콘셉트(color-looks.ts) → 그 옷차림 · 추천 색 배경 · 조명으로 새로 찍은 사진(수원 행사 COLOR! /api/photobooth/tone/portrait 와 같은 지시문).
// 키는 펀그라운드 전용(OPENROUTER_FUNGROUND_API_KEY)만. 하루 상한은 키오스크 그림 몫(takeKioskUsage 'image', 데모 화면이면 demo 몫) — 넘으면 429.
// 손님 사진은 생성에만 쓰고 저장 · 기록하지 않는다(로그는 모델 · 유형 · 걸린 시간 · 비용만).

export const maxDuration = 100

const isPhoto = (value: unknown): value is string => typeof value === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(value) && value.length <= 2_500_000

/** 화보는 3:4 — 찍은 사진의 가운데를 같은 비율로 잘라 보낸다(비율이 다르면 AI 가 얼굴을 늘리거나 여백을 지어낸다) */
async function cropPhoto(photo: string): Promise<string> {
  const { data, info } = await sharp(Buffer.from(photo.slice(photo.indexOf(',') + 1), 'base64')).rotate().toBuffer({ resolveWithObject: true })
  const width = Math.min(info.width, Math.round((info.height * 3) / 4)), height = Math.min(info.height, Math.round((width * 4) / 3))
  const cut = await sharp(data).extract({ left: (info.width - width) >> 1, top: (info.height - height) >> 1, width, height })
    .resize({ width: 1200, withoutEnlargement: true }).jpeg({ quality: 92 }).toBuffer()
  return `data:image/jpeg;base64,${cut.toString('base64')}`
}

export async function POST(request: NextRequest) {
  if (!kioskEnabled(request)) return NextResponse.json({ error: 'KIOSK_DISABLED' }, { status: 403 })
  const body = (await request.json().catch(() => null)) as { photo?: unknown; typeId?: unknown; look?: unknown; hero?: unknown } | null
  if (!isPhoto(body?.photo)) return NextResponse.json({ error: '사진 형식이 올바르지 않아요.' }, { status: 400 })
  if (typeof body.typeId !== 'string' || !Object.hasOwn(TONE_TYPES, body.typeId)) return NextResponse.json({ error: '유형이 올바르지 않아요.' }, { status: 400 })
  const typeId = body.typeId as PersonalColorTypeId, heroes = fgHeroes(typeId)
  const hero = heroes.includes(body.hero as number) ? body.hero as number : heroes[0]
  const photo = await cropPhoto(body.photo).catch(() => null)
  if (!photo) return NextResponse.json({ error: '사진을 읽지 못했어요.' }, { status: 400 })

  const capped = await takeKioskUsage(request, 'image')
  if (capped) return capped

  try {
    const made = await generateFungroundColorPortrait(photo, typeId, isFgLook(body.look) ? body.look : 'studio', hero)
    return NextResponse.json({ image: made.image, model: made.model }, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    const status = error instanceof IdolError ? error.status : 502
    const message = error instanceof Error ? error.message : '화보를 만들지 못했어요.'
    return NextResponse.json({ error: message }, { status })
  }
}
