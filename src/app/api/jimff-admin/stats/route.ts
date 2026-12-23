import { NextRequest, NextResponse } from 'next/server'
import { hasJimffAdmin } from '@/lib/booth/jimff/admin-auth'
import { RESULT_PHOTO_BUCKET, RESULT_PHOTO_EVENT_DIR, resultFileOf, resultPhotoPagePath, resultTokenCreatedAt } from '@/lib/photobooth/result-photo'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { readJson } from '@/lib/device-remote/store'
import { jimffTimesPath, type JimffTimes } from '@/lib/booth/jimff/times'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** 한국 날짜 YYYY-MM-DD · 시 */
const kst = (ms: number) => new Date(ms + 9 * 3600_000)
const dayOf = (ms: number) => kst(ms).toISOString().slice(0, 10)

/** photo: 합성 인화본(-r)이 따로 있다 — 사주 · 관상 먼저 올린 팀은 대표 사진(<token>.jpg)이 찍은 첫 컷 원본이다(2026-12-23) */
interface Team { token: string; at: number; people: number; saju: number; face: number; photo: boolean }

let cache: { at: number; body: unknown } | null = null

async function aiUsage() {
  const key = process.env.OPENROUTER_JIMFF_API_KEY
  if (!key) return null
  try {
    const r = await fetch('https://openrouter.ai/api/v1/key', { headers: { Authorization: `Bearer ${key}` }, cache: 'no-store', signal: AbortSignal.timeout(8000) })
    if (!r.ok) return null
    const d = ((await r.json()) as { data?: Record<string, unknown> }).data ?? {}
    const num = (v: unknown) => (typeof v === 'number' ? v : null)
    return { usage: num(d.usage), daily: num(d.usage_daily), weekly: num(d.usage_weekly), monthly: num(d.usage_monthly), limit: num(d.limit), remaining: num(d.limit_remaining) }
  } catch { return null }
}

/**
 * GET → 행사 결과 통계(손님 팀 · 사람 · 사주 · 관상 장수, 날짜별 · 시간별) · 최근 결과 · AI 사용료.
 * 손님 팀 = 저장소 행사 폴더(photobooth/results-event)의 인화본 사진 하나. 사주 · 관상 결과지는 같은 이름 -s1 · -f2 …
 */
export async function GET(request: NextRequest) {
  if (!hasJimffAdmin(request)) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
  const fresh = request.nextUrl.searchParams.get('fresh') === '1'
  if (!fresh && cache && Date.now() - cache.at < 30_000) return NextResponse.json(cache.body, { headers: { 'Cache-Control': 'no-store' } })

  const sb = createServiceRoleClient()
  const files: { name: string }[] = []
  for (let off = 0; off < 200_000; off += 1000) {
    const { data, error } = await sb.storage.from(RESULT_PHOTO_BUCKET).list(RESULT_PHOTO_EVENT_DIR, { limit: 1000, offset: off, sortBy: { column: 'name', order: 'asc' } })
    if (error) return NextResponse.json({ error: '저장소를 읽지 못했어요.' }, { status: 500 })
    files.push(...data)
    if (data.length < 1000) break
  }
  const teams = new Map<string, Team>()
  for (const f of files) {
    const r = resultFileOf(f.name)
    if (!r) continue
    const t = teams.get(r.token) ?? { token: r.token, at: resultTokenCreatedAt(r.token), people: 0, saju: 0, face: 0, photo: false }
    if (r.part === 'r') t.photo = true
    else if (r.part) {
      const n = Number(r.part.slice(1))
      if (r.part[0] === 's') t.saju++
      if (r.part[0] === 'f') t.face++
      t.people = Math.max(t.people, n)
    }
    teams.set(r.token, t)
  }
  const list = [...teams.values()].sort((a, b) => b.at - a.at)
  const days = new Map<string, { day: string; teams: number; people: number; saju: number; face: number; solo: number; group: number }>()
  const hours = Array.from({ length: 24 }, () => 0)
  for (const t of list) {
    const d = dayOf(t.at)
    const row = days.get(d) ?? { day: d, teams: 0, people: 0, saju: 0, face: 0, solo: 0, group: 0 }
    const people = Math.max(1, t.people)
    row.teams++; row.people += people; row.saju += t.saju; row.face += t.face
    if (people > 1) row.group++; else row.solo++
    days.set(d, row)
    hours[kst(t.at).getUTCHours()]++
  }
  const today = dayOf(Date.now())
  const sum = (k: 'teams' | 'people' | 'saju' | 'face') => [...days.values()].reduce((s, r) => s + r[k], 0)

  // 최근 결과 24팀 — 인화본 미리보기(10분짜리 서명 주소 · 합성본이 따로 있으면 그것) · 폰 결과 페이지 · 촬영 끝부터 최종 인화본까지 걸린 시간(부스 기록)
  const recent = await Promise.all(list.slice(0, 24).map(async (t) => {
    const [{ data }, times] = await Promise.all([
      sb.storage.from(RESULT_PHOTO_BUCKET).createSignedUrl(`${RESULT_PHOTO_EVENT_DIR}/${t.token}${t.photo ? '-r' : ''}.jpg`, 600),
      readJson<JimffTimes>(jimffTimesPath(t.token)).catch(() => null),
    ])
    return {
      at: t.at, people: Math.max(1, t.people), saju: t.saju, face: t.face, thumb: data?.signedUrl ?? null,
      // 손님 QR 과 같은 화면 — 합성본(-r)이 따로 있으면 ?v=b(사주 · 관상 + 레드카펫 사진), 결과지만 있으면 ?v=a, 아니면 사진만(2026-12-23 「썸네일은 합성본인데 누르면 안 떠」)
      page: `${resultPhotoPagePath(t.token)}?plain=1${t.photo ? '&v=b' : t.saju + t.face ? '&v=a' : ''}`,
      time: times && typeof times.total === 'number' ? { total: times.total, qr: times.qr ?? null, ai: times.ai ?? null, check: times.check ?? null, made: times.made ?? 0, cuts: times.cuts ?? 0 } : null,
    }
  }))

  const body = {
    at: Date.now(),
    today,
    total: { teams: list.length, people: sum('people'), saju: sum('saju'), face: sum('face') },
    todayRow: days.get(today) ?? { day: today, teams: 0, people: 0, saju: 0, face: 0, solo: 0, group: 0 },
    days: [...days.values()].sort((a, b) => (a.day < b.day ? -1 : 1)),
    hours,
    recent,
    ai: await aiUsage(),
  }
  cache = { at: Date.now(), body }
  return NextResponse.json(body, { headers: { 'Cache-Control': 'no-store' } })
}
