import { NextRequest, NextResponse } from 'next/server'
import { hasJimffAdmin } from '@/lib/booth/jimff/admin-auth'
import { RESULT_PHOTO_BUCKET, RESULT_PHOTO_EVENT_DIR, resultFileOf, resultPhotoPagePath, resultTokenCreatedAt } from '@/lib/photobooth/result-photo'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { readJson } from '@/lib/device-remote/store'
import { jimffTimesPath, type JimffTimes } from '@/lib/booth/jimff/times'

// 관리자 「결과 보기」 — 날짜별로 그날 손님 팀 결과를 모두(한 번에 48팀씩 더 받기).
// 2026-12-23 사용자 「최근 결과만이 아니라 탭 자체를 결과 보기로 해서 일자별로 결과물을 몰아서 볼 수 있게」
// 팀 = 저장소 행사 폴더(photobooth/results-event)의 <token>.jpg 하나, 사주 · 관상 결과지는 -s1 · -f2 …, 합성 인화본은 -r

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const dayOf = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10)
const DAY = /^\d{4}-\d{2}-\d{2}$/
const PAGE = 48

interface Team { token: string; at: number; people: number; saju: number; face: number; photo: boolean }

let cache: { at: number; teams: Team[] } | null = null

async function listTeams(fresh: boolean): Promise<Team[] | null> {
  if (!fresh && cache && Date.now() - cache.at < 20_000) return cache.teams
  const sb = createServiceRoleClient()
  const files: { name: string }[] = []
  for (let off = 0; off < 200_000; off += 1000) {
    const { data, error } = await sb.storage.from(RESULT_PHOTO_BUCKET).list(RESULT_PHOTO_EVENT_DIR, { limit: 1000, offset: off, sortBy: { column: 'name', order: 'asc' } })
    if (error) return null
    files.push(...data)
    if (data.length < 1000) break
  }
  const map = new Map<string, Team>()
  for (const f of files) {
    const r = resultFileOf(f.name)
    if (!r) continue
    const t = map.get(r.token) ?? { token: r.token, at: resultTokenCreatedAt(r.token), people: 0, saju: 0, face: 0, photo: false }
    if (r.part === 'r') t.photo = true
    else if (r.part) {
      if (r.part[0] === 's') t.saju++
      if (r.part[0] === 'f') t.face++
      t.people = Math.max(t.people, Number(r.part.slice(1)))
    }
    map.set(r.token, t)
  }
  const teams = [...map.values()].sort((a, b) => b.at - a.at)
  cache = { at: Date.now(), teams }
  return teams
}

/**
 * GET ?day=YYYY-MM-DD&offset=0&limit=48[&fresh=1]
 * → days(날짜마다 팀 · 손님 수, 최근 날짜 먼저) · 고른 날의 합계 · 그날 팀 offset 부터 limit 개(인화본 미리보기 10분 서명 주소 · 손님 화면 · 사진까지 걸린 시간)
 * day 가 없거나 결과가 없는 날이면 결과가 있는 가장 최근 날.
 */
export async function GET(request: NextRequest) {
  if (!hasJimffAdmin(request)) return NextResponse.json({ error: '로그인이 필요해요.' }, { status: 401 })
  const q = request.nextUrl.searchParams
  const teams = await listTeams(q.get('fresh') === '1')
  if (!teams) return NextResponse.json({ error: '저장소를 읽지 못했어요.' }, { status: 500 })

  const byDay = new Map<string, Team[]>()
  for (const t of teams) {
    const d = dayOf(t.at)
    const list = byDay.get(d) ?? []
    list.push(t)
    byDay.set(d, list)
  }
  const days = [...byDay.entries()]
    .sort((a, b) => (a[0] < b[0] ? 1 : -1))
    .map(([day, list]) => ({ day, teams: list.length, people: list.reduce((s, t) => s + Math.max(1, t.people), 0) }))
  const want = q.get('day') ?? ''
  const day = DAY.test(want) && byDay.has(want) ? want : days[0]?.day ?? dayOf(Date.now())
  const list = byDay.get(day) ?? []

  const offset = Math.max(0, Math.floor(Number(q.get('offset')) || 0))
  const limit = Math.min(200, Math.max(1, Math.floor(Number(q.get('limit')) || PAGE)))
  const page = list.slice(offset, offset + limit)

  const sb = createServiceRoleClient()
  const paths = page.map((t) => `${RESULT_PHOTO_EVENT_DIR}/${t.token}${t.photo ? '-r' : ''}.jpg`)
  const [signed, times] = await Promise.all([
    paths.length ? sb.storage.from(RESULT_PHOTO_BUCKET).createSignedUrls(paths, 600) : Promise.resolve({ data: [] as { signedUrl: string | null }[] }),
    Promise.all(page.map((t) => readJson<JimffTimes>(jimffTimesPath(t.token)).catch(() => null))),
  ])
  const urls = signed.data ?? []

  const items = page.map((t, i) => {
    const tm = times[i]
    return {
      token: t.token, at: t.at, people: Math.max(1, t.people), saju: t.saju, face: t.face,
      thumb: urls[i]?.signedUrl ?? null,
      // 손님 QR 과 같은 화면 — 합성본이 있으면 ?v=b, 결과지만 있으면 ?v=a, 아니면 사진만
      page: `${resultPhotoPagePath(t.token)}?plain=1${t.photo ? '&v=b' : t.saju + t.face ? '&v=a' : ''}`,
      time: tm && typeof tm.total === 'number' ? { total: tm.total, qr: tm.qr ?? null, made: tm.made ?? 0, cuts: tm.cuts ?? 0, detail: Array.isArray(tm.detail) ? tm.detail : [] } : null,
    }
  })

  const people = list.reduce((s, t) => s + Math.max(1, t.people), 0)
  return NextResponse.json({
    at: Date.now(),
    today: dayOf(Date.now()),
    days,
    day,
    summary: {
      teams: list.length, people,
      solo: list.filter((t) => t.people <= 1).length,
      group: list.filter((t) => t.people > 1).length,
      sheets: list.reduce((s, t) => s + t.saju + t.face, 0),
    },
    items,
    next: offset + limit < list.length ? offset + limit : null,
  }, { headers: { 'Cache-Control': 'no-store' } })
}
