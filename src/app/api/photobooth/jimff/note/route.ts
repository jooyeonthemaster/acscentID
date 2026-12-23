import { after, NextRequest, NextResponse } from 'next/server'
import { noteMonitorEvent } from '@/lib/ops-monitor/store'
import { writeJson } from '@/lib/device-remote/store'
import { cleanJimffTimes, jimffTimesPath } from '@/lib/booth/jimff/times'
import { isResultToken } from '@/lib/photobooth/result-photo'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * JIMFFLEX 부스 — AI 레드카펫이 원본으로 넘어간 이유를 서버 기록(Vercel 로그)에 남긴다.
 * 2026-12-22 15:44: 서버는 4/4 완료인데 부스가 받지 못해 원본으로 인화됐고, 그 이유는 부스 화면에만 있어 알 수 없었다.
 * 손님 사진 · 개인 정보는 받지 않는다 — 짧은 이유 글과 컷 수만.
 * 2026-12-23: 현장 앱이 보낸 것은 사무실 상황판(/ops-monitor) 상자에도 — 15분에 세 번이면 노션으로 알린다(lib/ops-monitor/watch.ts)
 */
export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { note?: unknown; made?: unknown; cuts?: unknown; kind?: unknown; token?: unknown; ms?: unknown } | null
  // 시간 기록은 컷마다 한 줄이 붙어 길다(2026-12-23) — 1500자까지
  const note = typeof body?.note === 'string' ? body.note.replace(/[\r\n]+/g, ' ').slice(0, body?.kind === 'time' ? 1500 : 400) : ''
  if (!note) return NextResponse.json({ ok: false }, { status: 400 })
  const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v) : '?')
  const ua = (request.headers.get('user-agent') ?? '').match(/ACSCENTWOWBooth\/[\d.]+/)?.[0] ?? 'browser'
  // 단계별 걸린 시간(2026-12-23 사용자 「기기에서 합성이 1분 30초」 — 서버 AI 는 15초, 나머지가 부스 PC 어디서 드는지) — 로그 한 줄만, 상황판에는 세지 않는다
  // 팀마다 남겨 관리자 「최근 결과」에 「사진까지 n초」로(2026-12-23 사용자 「최종 결과물이 나오기까지 얼마나 걸렸는지 기록」)
  if (body?.kind === 'time') {
    console.log('[jimff-booth] 시간', ua, '·', note)
    const token = typeof body.token === 'string' ? body.token : ''
    const ms = cleanJimffTimes(body.ms)
    if (isResultToken(token) && ms) {
      after(() => writeJson(jimffTimesPath(token), { at: Date.now(), ua, ...ms }).catch((cause) => console.warn('[jimff-booth] 시간 저장 실패', cause)))
    }
    return NextResponse.json({ ok: true })
  }
  console.warn('[jimff-booth] AI 원본으로', `${num(body?.made)}/${num(body?.cuts)}컷`, ua, '·', note)
  // 브라우저로 연 데모 · 시험 화면은 세지 않는다. 한 컷도 못 입힌 것만 실패로 센다(한 번 더 · 일부 컷만 원본은 기록만)
  if (ua !== 'browser') {
    const failed = body?.made === 0 && !note.startsWith('첫 요청 실패')
    after(() => noteMonitorEvent({ target: 'jimff-stage', kind: failed ? 'api-fail' : 'error', detail: `${num(body?.made)}/${num(body?.cuts)}컷 합성 · ${note}` }))
  }
  return NextResponse.json({ ok: true })
}
