import { after, NextRequest, NextResponse } from 'next/server'
import { IdolError, spendIdolTicket } from '@/lib/booth/idol-generate'
import { DEMO_TICKET_OWNER, takeDemoGeneration } from '@/lib/booth/demo-server'
import { isAiModel, isSeason, PEOPLE_IN_PROMPT } from '@/lib/booth/jimff/awards'
import { jimffConfigured, makeJimffAwards } from '@/lib/booth/jimff/generate'
import { JIMFF_MODE } from '@/lib/booth/jimff/mode'
import { readJson, removeJson, removeOlder, writeJson } from '@/lib/device-remote/store'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 180

const isPhoto = (v: unknown): v is string => typeof v === 'string' && /^data:image\/(jpeg|png|webp);base64,/.test(v) && v.length <= 1_500_000
/** 부스가 만든 요청 번호(crypto.randomUUID) — 응답을 못 받았을 때 같은 결과를 다시 받는다 */
const isRid = (v: unknown): v is string => typeof v === 'string' && /^[A-Za-z0-9-]{16,64}$/.test(v)
/** 다시 받기용 결과 — 기기 저장소(비공개). 부스가 받으면 지운다 */
const resultPath = (rid: string) => `jimff/ai/${rid}.json`

type Made = Awaited<ReturnType<typeof makeJimffAwards>>

/**
 * 「JIMFFLEX」 AI 시상식(제천국제음악영화제 겨울 홍보부스) — 부스 전용, 비로그인
 * POST /api/photobooth/jimff  { ticket, season: 'xmas' | 'newyear', model?: 'best' | 'mid' | 'fast', photos: ['data:image/jpeg;base64,…' (1~4장, 세로 2:3)], faces?: [얼굴 확대 | null], wide?: true(가로 3:2 컷),
 *                               rid?: 요청 번호, stream?: true, people?: 고른 인원 }
 * → { images: (string | null)[], award: { title, review }, awardAi }  — 못 만든 컷은 null(부스가 그 칸에 평상복 원본)
 *   stream 이면 한 줄씩(NDJSON): {t:'start'} → 컷마다 {t:'cut', k, image|null} → {t:'done', award, awardAi} (오류면 {t:'error', error})
 *   rid 가 있으면 끝난 결과를 저장해 둔다 — 응답을 받다 끊기면 GET ?rid= 로 다시 받는다(다시 만들지 않는다, 2026-12-25 20:04 건)
 * GET ?rid=  → 200 결과 | 404 { pending: true }     DELETE ?rid=  → 받았으니 지운다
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
    const rid = isRid(body?.rid) ? body.rid : null
    const people = PEOPLE_IN_PROMPT && Number.isInteger(body?.people) && body.people >= 1 && body.people <= 12 ? body.people as number : 0
    const model = isAiModel(body?.model) ? body.model : 'mid'
    const wide = body?.wide === true

    if (body?.stream !== true) {
      const made = await makeJimffAwards(photos, body.season, model, request.nextUrl.origin, wide, faces, undefined, people)
      if (rid) await keep(rid, made)
      return NextResponse.json(made, { headers: { 'Cache-Control': 'no-store' } })
    }

    // 컷마다 끝나는 대로 흘려보낸다 — 부스는 먼저 온 컷부터 얼굴을 확인한다. 부스가 끊겨도 만들기 · 저장은 끝까지(after)
    const encoder = new TextEncoder()
    let send: (line: object) => void = () => undefined
    let close: () => void = () => undefined
    const stream = new ReadableStream<Uint8Array>({
      start(controller) {
        let open = true
        send = (line) => { if (!open) return; try { controller.enqueue(encoder.encode(`${JSON.stringify(line)}\n`)) } catch { open = false } }
        close = () => { if (!open) return; open = false; try { controller.close() } catch { /* 이미 닫힘 */ } }
      },
      cancel() { send = () => undefined; close = () => undefined },
    })
    const work = (async () => {
      send({ t: 'start' })
      try {
        const made = await makeJimffAwards(photos, body.season, model, request.nextUrl.origin, wide, faces, (k, image) => send({ t: 'cut', k, image }), people)
        if (rid) await keep(rid, made)
        send({ t: 'done', award: made.award, awardAi: made.awardAi })
      } catch (error) {
        console.error('[jimff] 오류:', error instanceof Error ? error.message : error)
        send({ t: 'error', error: error instanceof IdolError ? error.message : 'AI 시상식 사진을 만들지 못했어요.' })
      } finally {
        close()
      }
    })()
    after(() => work)
    return new Response(stream, { headers: { 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-store', 'X-Accel-Buffering': 'no' } })
  } catch (error) {
    if (error instanceof IdolError) return NextResponse.json({ error: error.message }, { status: error.status })
    console.error('[jimff] 오류:', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'AI 시상식 사진을 만들지 못했어요.' }, { status: 500 })
  }
}

/** 다시 받기용 결과는 부스가 받으면 지운다. 부스가 꺼져 못 지운 것은 1시간 뒤 다음 요청 때 지운다(손님 사진을 오래 두지 않는다) */
const KEEP_MS = 60 * 60 * 1000
async function keep(rid: string, made: Made) {
  try { await writeJson(resultPath(rid), { ...made, at: Date.now() }) } catch (error) { console.warn('[jimff] 다시 받기용 저장 실패:', error instanceof Error ? error.message : error) }
  if (Math.random() < 0.2) await removeOlder('jimff/ai', KEEP_MS).then((n) => { if (n) console.log('[jimff] 지난 다시 받기용 결과 지움', n) }).catch(() => undefined)
}

export async function GET(request: NextRequest) {
  const rid = request.nextUrl.searchParams.get('rid')
  if (!isRid(rid)) return NextResponse.json({ error: '잘못된 요청입니다' }, { status: 400 })
  try {
    const made = await readJson<Made & { at?: number }>(resultPath(rid))
    if (!made) return NextResponse.json({ pending: true }, { status: 404, headers: { 'Cache-Control': 'no-store' } })
    console.log('[jimff] 다시 받기', `${made.images.filter(Boolean).length}/${made.images.length}장`)
    return NextResponse.json(made, { headers: { 'Cache-Control': 'no-store' } })
  } catch {
    return NextResponse.json({ error: '결과를 읽지 못했어요.' }, { status: 503 })
  }
}

export async function DELETE(request: NextRequest) {
  const rid = request.nextUrl.searchParams.get('rid')
  if (!isRid(rid)) return NextResponse.json({ error: '잘못된 요청입니다' }, { status: 400 })
  await removeJson(resultPath(rid)).catch(() => undefined)
  return NextResponse.json({ ok: true })
}
