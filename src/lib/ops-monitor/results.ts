// 사무실 상황판 「결과물」(2026-12-23 사용자 「결과물들도 해당 기기 클릭하면 미리보기 · 다운로드」) — 서버 전용.
//   JIMFFLEX(무대 · 터치 · 데스크): 결과 저장소 행사 폴더(photobooth/results-event) — 팀마다 인화본 · 사주 · 관상 결과지, 2027-03-01 까지.
//   별내 체험기: 손님이 「QR로 받기」를 누른 결과만 24시간(키오스크 받기 저장소 · 포토부스 받기 저장소, 키오스크 원칙 그대로 — 인쇄만 한 결과는 남지 않는다).
//     어느 기기 것인지는 올릴 때 설치 기기 키(Referer)로 가려 device-config/ops-monitor/results/<기기>/ 에 표시만 남긴다(그림은 원래 자리).

import { listFolderTimes, writeJson } from '@/lib/device-remote/store'
import { createServiceRoleClient } from '@/lib/supabase/service'
import {
  RESULT_PHOTO_BUCKET, RESULT_PHOTO_DIR, RESULT_PHOTO_EVENT_DIR, isResultExpired, resultFileOf, resultPhotoPagePath, resultTokenCreatedAt,
} from '@/lib/photobooth/result-photo'
import { isShareExpired, isShareToken, parseShareMeta, shareCreatedAt, shareFileUrl, shareKindMeta, sharePagePath } from '@/lib/kiosk/share'
import { getShareMeta } from '@/lib/kiosk/share-store'

const MARK_DIR = 'ops-monitor/results'
const kstDay = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 10)
const stamp = (ms: number) => new Date(ms + 9 * 3600_000).toISOString().slice(0, 16).replace(/[-:]/g, '').replace('T', '-')

export type MarkKind = 'share' | 'photo'

/** 별내 기기가 올린 결과 표시 — 실패해도 손님 흐름은 그대로(부르는 쪽이 after 로) */
export async function markDeviceResult(device: string, kind: MarkKind, token: string) {
  if (!/^[a-z0-9-]{2,24}$/.test(device) || !/^[0-9A-Za-z]{20,40}$/.test(token)) return
  await writeJson(`${MARK_DIR}/${device}/${kind}.${token}.json`, { at: Date.now(), kind, token })
}

export interface ResultFile { label: string; url: string; name: string }
export interface ResultItem { id: string; at: number; title: string; page: string | null; files: ResultFile[] }
export interface ResultsBody { days: { day: string; count: number }[]; day: string | null; items: ResultItem[]; note: string }

const PART_LABEL = (part: string) => (part[0] === 's' ? `사주 ${part.slice(1)}` : `관상 ${part.slice(1)}`)

/** JIMFFLEX — 날짜별 팀, 고른 날 팀마다 인화본(합성본이 있으면 그것) · 사주 · 관상 결과지 */
export async function jimffResults(want: string | null): Promise<ResultsBody> {
  const sb = createServiceRoleClient()
  const names: string[] = []
  for (let off = 0; off < 100_000; off += 1000) {
    const { data, error } = await sb.storage.from(RESULT_PHOTO_BUCKET).list(RESULT_PHOTO_EVENT_DIR, { limit: 1000, offset: off, sortBy: { column: 'name', order: 'asc' } })
    if (error) throw new Error('결과 저장소를 읽지 못했어요.')
    names.push(...data.map((d) => d.name))
    if (data.length < 1000) break
  }
  const teams = new Map<string, { token: string; at: number; photo: boolean; parts: string[] }>()
  for (const n of names) {
    const r = resultFileOf(n)
    if (!r) continue
    const t = teams.get(r.token) ?? { token: r.token, at: resultTokenCreatedAt(r.token), photo: false, parts: [] }
    if (r.part === 'r') t.photo = true
    else if (r.part) t.parts.push(r.part)
    teams.set(r.token, t)
  }
  const byDay = new Map<string, number>()
  for (const t of teams.values()) byDay.set(kstDay(t.at), (byDay.get(kstDay(t.at)) ?? 0) + 1)
  const days = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, count]) => ({ day, count }))
  const day = want && byDay.has(want) ? want : days[0]?.day ?? null
  const list = [...teams.values()].filter((t) => day && kstDay(t.at) === day).sort((a, b) => b.at - a.at).slice(0, 300)

  // 팀마다 파일 — 인화본 하나 + 결과지(사주 먼저, 사람 차례)
  const plan = list.map((t) => {
    const parts = [...t.parts].sort((a, b) => (a[0] === b[0] ? Number(a.slice(1)) - Number(b.slice(1)) : a[0] === 's' ? -1 : 1))
    const files = [{ path: `${RESULT_PHOTO_EVENT_DIR}/${t.token}${t.photo ? '-r' : ''}.jpg`, label: '인화본', part: 'photo' }]
      .concat(parts.map((p) => ({ path: `${RESULT_PHOTO_EVENT_DIR}/${t.token}-${p}.jpg`, label: PART_LABEL(p), part: p })))
    return { t, files }
  })
  const paths = plan.flatMap((x) => x.files.map((f) => f.path))
  const urls: (string | null)[] = []
  for (let i = 0; i < paths.length; i += 500) {
    const { data } = await sb.storage.from(RESULT_PHOTO_BUCKET).createSignedUrls(paths.slice(i, i + 500), 3600)
    const got = data ?? []
    for (let j = 0; j < Math.min(500, paths.length - i); j++) urls.push(got[j]?.signedUrl ?? null)
  }
  let k = 0
  const items: ResultItem[] = plan.map(({ t, files }) => {
    const people = Math.max(1, ...t.parts.map((p) => Number(p.slice(1))))
    const out: ResultFile[] = []
    for (const f of files) {
      const url = urls[k++]
      if (url) out.push({ label: f.label, url, name: `jimfflex-${stamp(t.at)}-${t.token.slice(-4)}-${f.part}.jpg` })
    }
    const sheets = t.parts.length
    return {
      id: t.token, at: t.at, title: `${people}명${sheets ? ` · 결과지 ${sheets}장` : ''}`,
      page: `${resultPhotoPagePath(t.token)}?plain=1${t.photo ? '&v=b' : sheets ? '&v=a' : ''}`, files: out,
    }
  })
  return { days, day, items, note: '팀마다 인화본(AI 합성) · 사주 · 관상 결과지예요. 2027년 3월 1일까지 보관돼요.' }
}

/** 별내 — 손님이 QR 로 받은 결과(24시간). 일반 포토부스(재능대 등, 2026-12-25)도 같은 표시로 — 파일 이름 앞 · 안내 글만 다르다 */
export async function devicePickupResults(device: string, want: string | null, booth = false): Promise<ResultsBody> {
  const prefix = booth ? device : 'funground'
  const marks = await listFolderTimes(`${MARK_DIR}/${device}`).catch(() => ({} as Record<string, number>))
  const now = Date.now()
  const live: { kind: MarkKind; token: string; at: number }[] = []
  for (const name of Object.keys(marks)) {
    const m = /^(share|photo)\.([0-9A-Za-z]{20,40})\.json$/.exec(name)
    if (!m) continue
    const kind = m[1] as MarkKind, token = m[2]
    if (kind === 'share' ? !isShareToken(token) || isShareExpired(token, now) : isResultExpired(token, now)) continue
    live.push({ kind, token, at: kind === 'share' ? shareCreatedAt(token) : resultTokenCreatedAt(token) })
  }
  const byDay = new Map<string, number>()
  for (const x of live) byDay.set(kstDay(x.at), (byDay.get(kstDay(x.at)) ?? 0) + 1)
  const days = [...byDay.entries()].sort((a, b) => (a[0] < b[0] ? 1 : -1)).map(([day, count]) => ({ day, count }))
  const day = want && byDay.has(want) ? want : days[0]?.day ?? null
  const list = live.filter((x) => day && kstDay(x.at) === day).sort((a, b) => b.at - a.at)

  const sb = createServiceRoleClient()
  const items = await Promise.all(list.map(async (x): Promise<ResultItem | null> => {
    if (x.kind === 'photo') {
      const { data } = await sb.storage.from(RESULT_PHOTO_BUCKET).createSignedUrl(`${RESULT_PHOTO_DIR}/${x.token}.jpg`, 3600)
      if (!data?.signedUrl) return null
      return { id: x.token, at: x.at, title: '사진', page: resultPhotoPagePath(x.token), files: [{ label: '사진', url: data.signedUrl, name: `${prefix}-${stamp(x.at)}-${x.token.slice(-4)}.jpg` }] }
    }
    const meta = parseShareMeta(await getShareMeta(sb, x.token).catch(() => null))
    if (!meta) return null
    return {
      id: x.token, at: x.at, title: shareKindMeta(meta.kind).tag, page: sharePagePath(x.token),
      files: meta.files.map((f) => ({ label: f.label || f.name, url: shareFileUrl(x.token, f.name), name: `${prefix}-${stamp(x.at)}-${x.token.slice(-4)}-${f.name}` })),
    }
  }))
  return {
    days, day, items: items.filter((x): x is ResultItem => Boolean(x)),
    note: booth
      ? '손님이 QR 로 받은 결과예요(보관 기간이 지나면 사라져요). 상황판에 붙인 뒤(2026-12-25)부터 쌓여요.'
      : '손님이 「QR로 받기」를 누른 결과만 24시간 보여요(인쇄만 한 결과는 저장되지 않아요). 2026-12-23 밤부터 쌓여요.',
  }
}
