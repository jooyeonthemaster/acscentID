import { NextRequest, NextResponse } from 'next/server'
import { IdolError, spendIdolTicket } from '@/lib/booth/idol-generate'
import { DEMO_TICKET_OWNER, takeDemoGeneration } from '@/lib/booth/demo-server'
import { isAiModel, isSeason } from '@/lib/booth/jimff/awards'
import { jimffConfigured, makeJimffAwards } from '@/lib/booth/jimff/generate'
import { JIMFF_MODE } from '@/lib/booth/jimff/mode'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 180

const isPhoto = (v: unknown): v is string => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length <= 1_500_000

/**
 * 「JIMFFLEX」 AI 시상식(제천국제음악영화제 겨울 홍보부스) — 부스 전용, 비로그인
 * POST /api/photobooth/jimff  { ticket, season: 'xmas' | 'newyear', model?: 'best' | 'mid' | 'fast', photos: ['data:image/jpeg;base64,…' (1~4장, 세로 2:3)], faces?: [얼굴 확대 | null], wide?: true(가로 3:2 컷) }
 * → { images: (string | null)[], award: { title, review }, awardAi }  — 못 만든 컷은 null(부스가 그 칸에 평상복 원본)
 *
 * 표는 부스 프로그램과 같은 생성 표(이용권 없는 모드 · 영업용 데모) — 손님 한 팀에 한 번(네 컷을 한 요청으로).
 * 데모 표는 데모 상한(모든 데모 생성이 함께 센다)을 한 번 쓴다. 키는 OPENROUTER_JIMFF_API_KEY(없으면 503).
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json().catch(() => null)
    const photos = Array.isArray(body?.photos) ? body.photos : []
    if (photos.length < 1 || photos.length > 4 || !photos.every(isPhoto)) return NextResponse.json({ error: '사진 1~4장이 필요해요.' }, { status: 400 })
    if (!isSeason(body?.season)) return NextResponse.json({ error: '시즌을 확인해 주세요.' }, { status: 400 })
    // 키가 없으면 표 · 데모 상한을 쓰기 전에 알린다
    if (!jimffConfigured()) return NextResponse.json({ error: '이 부스의 AI 키가 아직 설정되지 않았어요. 평상복 사진으로 인화해요.' }, { status: 503 })
    const owner = spendIdolTicket(body?.ticket)
    if (owner === DEMO_TICKET_OWNER) await takeDemoGeneration(JIMFF_MODE)
    // 컷마다 얼굴 확대 참고 사진(없으면 null) — 2026-12-20
    const faces: (string | null)[] = photos.map((_: unknown, i: number) => (Array.isArray(body?.faces) && isPhoto(body.faces[i]) ? body.faces[i] : null))
    const made = await makeJimffAwards(photos, body.season, isAiModel(body?.model) ? body.model : 'mid', request.nextUrl.origin, body?.wide === true, faces)
    return NextResponse.json(made, { headers: { 'Cache-Control': 'no-store' } })
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[jimff] 오류:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'AI 시상식 사진을 만들지 못했어요.' }, { status: 500 })
  }
}
