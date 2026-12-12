import { NextRequest, NextResponse } from 'next/server'
import { kioskEnabled } from '@/lib/kiosk/access'
import { localBlessing } from '@/lib/kiosk/expansion/fortune'
import { buildFortuneLinePrompt, parseFortuneLine, readFortuneLineRequest } from '@/lib/kiosk/expansion/fortune-ai'
import { extractJsonObject, generateParsed } from '@/lib/kiosk/program-core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 15

/** 손님은 3초까지만 기다린다(화면이 3초에 미리 쓴 덕담으로 넘어간다) — 서버도 그 안에서 끊는다 */
const AI_WAIT_MS = 2_700
/** 글 모델 — 짧은 글을 빨리(토정비결 덕담과 같은 기본 모델). 바꾸려면 KIOSK_FORTUNE_MODEL */
const MODEL = process.env.KIOSK_FORTUNE_MODEL || process.env.BOOTH_POLICY_MODEL || 'google/gemini-3.5-flash-lite'
/** 키오스크 한 대가 몰아 누르는 일 막기(과금 폭주 방지) — 인스턴스 안에서 1분 · 하루. 넘으면 미리 쓴 덕담 */
const PER_MINUTE = 30
const PER_DAY = Number(process.env.KIOSK_FORTUNE_DAILY_LIMIT) || 3000
let minuteStart = 0, minuteCount = 0, dayStart = 0, dayCount = 0

/**
 * 운세 뽑기(studio-fortune) 덕담 한 줄 — 키오스크 전용, 비로그인
 * POST /api/kiosk/experience/fortune  { no(막대 번호 1~100), topic } → { line, engine: 'ai' | 'local' }
 * 받는 것은 번호와 주제뿐(자유 입력 · 사진 없음). 늦거나 규칙에 어긋나면 미리 쓴 덕담 — 손님 체험이 멈추지 않게 실패도 200 으로 돌려준다.
 */
export async function POST(request: NextRequest) {
  if (!kioskEnabled(request)) return NextResponse.json({ error: 'Not found' }, { status: 404 })
  const requestId = `KIOSK-FORTUNE-${Date.now().toString(36)}`
  if (Number(request.headers.get('content-length') ?? 0) > 2_000) return NextResponse.json({ error: '요청이 너무 커요.' }, { status: 413 })
  const req = readFortuneLineRequest(await request.json().catch(() => null))
  if (!req) return NextResponse.json({ error: '잘못된 요청입니다' }, { status: 400 })
  const local = localBlessing(req.stick, req.topic)
  const reply = (line: string, engine: 'ai' | 'local') => NextResponse.json({ line, engine }, { headers: { 'Cache-Control': 'no-store' } })

  const now = Date.now()
  if (now - minuteStart > 60_000) { minuteStart = now; minuteCount = 0 }
  if (now - dayStart > 86_400_000) { dayStart = now; dayCount = 0 }
  if (!process.env.OPENROUTER_API_KEY || minuteCount >= PER_MINUTE || dayCount >= PER_DAY) return reply(local, 'local')
  minuteCount++
  dayCount++

  const started = Date.now()
  const ai = generateParsed<string>({
    requestId, prompt: buildFortuneLinePrompt(req), temperature: 0.9, lang: 'ko', model: MODEL,
    // 한 번 시도에 2.8초까지(generateParsed 는 남은 기한 - 2초를 한 번의 상한으로 쓴다). 늦으면 뒤에서 더 부르지 않는다
    deadlineMs: 4_800, minAttemptMs: 900, attempts: 2,
    parse: (text) => parseFortuneLine(extractJsonObject(text)),
  })
  const late = new Promise<null>((resolve) => setTimeout(() => resolve(null), AI_WAIT_MS))
  const line = await Promise.race([ai.catch((error) => { console.error(`[${requestId}] AI 실패:`, error instanceof Error ? error.message.slice(0, 200) : error); return null }), late])
  console.log(`[${requestId}] ${req.stick.no}번 · ${req.topic} · ${line ? 'AI' : '미리 쓴 덕담'} · ${Date.now() - started}ms`)
  return line ? reply(line, 'ai') : reply(local, 'local')
}
