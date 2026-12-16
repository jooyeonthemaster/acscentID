import { NextRequest, NextResponse } from 'next/server'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { sameOrigin } from '@/lib/screen-backgrounds/device-auth'

// 부스 화면 녹화 보관(2026-12-16 SBS 로봇 쇼) — 부스가 자기 화면을 녹화해 30초 토막으로 올리고, 원격 조종 노트북이 목록 · 내려받기 · 지우기.
//   사용자: 「직접 연결이 자꾸 끊겨 녹화가 끊긴다 — 기기에 저장하고 그걸 올려서 맥에서 보게」.
//   열쇠(key) = 부스가 한 번 만들어 원격 연결로만 노트북에 알려 주는 무작위 24자. 이 열쇠 아래만 읽고 쓴다(비공개 버킷 · 서명 주소).
//   경로: {key}/{rec}/{part 5자리}.part · 끝나면 {key}/{rec}/end.json. 30일 지난 녹화는 목록을 볼 때 지운다.
//   체험 기록(로봇 쇼 archive.ts — 사진 · 입력 · 결과 · 시간 줄): {key}/sessions/{ses}/{name}. 지우지 않는다(나중에 시연 영상을 똑같이 다시 만들 때 쓴다).

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const BUCKET = 'booth-screen-rec'
const MAX_PART = 50 * 1024 * 1024
const KEEP_MS = 30 * 24 * 3600_000
const headers = { 'Cache-Control': 'no-store' }
const KEY = /^[a-z0-9]{24}$/
const REC = /^rec-\d{13}$/
const SES = /^ses-\d{13}$/
const NAME = /^[a-z0-9-]{1,40}\.(json|jpg|jpeg|png|webp)$/

const bad = (error: string, status = 400) => NextResponse.json({ error }, { status, headers })
const storage = () => createServiceRoleClient().storage

/** 버킷이 없으면 만든다(처음 한 번) */
async function ensureBucket() {
  const s = storage()
  const { data } = await s.getBucket(BUCKET)
  if (data) return
  const { error } = await s.createBucket(BUCKET, { public: false, fileSizeLimit: MAX_PART })
  if (error && !/already exists/i.test(error.message)) throw new Error(`버킷을 만들지 못했어요: ${error.message}`)
}

/**
 * 부스 — 토막 하나 올릴 주소. POST { key, rec, part, size } → { uploadUrl }
 * part = -1 이면 끝 표시(end.json) 주소. 체험 기록은 { key, ses, name, size }.
 */
export async function POST(request: NextRequest) {
  if (!sameOrigin(request)) return bad('허용되지 않은 요청입니다.', 403)
  const body = await request.json().catch(() => null)
  const key = String(body?.key ?? ''), size = Number(body?.size)
  let path: string
  if (body?.ses != null) {
    const ses = String(body.ses), name = String(body?.name ?? '')
    if (!KEY.test(key) || !SES.test(ses) || !NAME.test(name)) return bad('기록 정보를 확인해 주세요.')
    if (!Number.isFinite(size) || size < 1 || size > MAX_PART) return bad('파일 크기를 확인해 주세요.')
    path = `${key}/sessions/${ses}/${name}`
  } else {
    const rec = String(body?.rec ?? ''), part = Number(body?.part)
    if (!KEY.test(key) || !REC.test(rec)) return bad('녹화 정보를 확인해 주세요.')
    if (!Number.isInteger(part) || part < -1 || part > 99_999) return bad('토막 번호를 확인해 주세요.')
    if (part >= 0 && (!Number.isFinite(size) || size < 1 || size > MAX_PART)) return bad('토막 크기를 확인해 주세요.')
    path = `${key}/${rec}/${part < 0 ? 'end.json' : `${String(part).padStart(5, '0')}.part`}`
  }
  try {
    let r = await storage().from(BUCKET).createSignedUploadUrl(path, { upsert: true })
    if (r.error && /not found|does not exist/i.test(r.error.message)) { await ensureBucket(); r = await storage().from(BUCKET).createSignedUploadUrl(path, { upsert: true }) }
    if (r.error || !r.data) throw new Error(r.error?.message ?? '주소 없음')
    return NextResponse.json({ uploadUrl: r.data.signedUrl }, { headers })
  } catch (error) {
    console.error('[screen-rec] 올릴 주소 실패:', error instanceof Error ? error.message : error)
    return bad('올릴 준비를 하지 못했어요.', 500)
  }
}

interface Part { n: number; size: number; url: string }
interface RecInfo { id: string; startedAt: number; parts: Part[]; bytes: number; end: { endedAt: number; parts: number } | null; updatedAt: number }

/** 노트북 — 녹화 목록(토막 내려받는 주소 1시간짜리까지). GET ?key=… */
export async function GET(request: NextRequest) {
  if (!sameOrigin(request)) return bad('허용되지 않은 요청입니다.', 403)
  const key = request.nextUrl.searchParams.get('key') ?? ''
  if (!KEY.test(key)) return bad('열쇠를 확인해 주세요.')
  try {
    const b = storage().from(BUCKET)
    const { data: dirs, error } = await b.list(key, { limit: 1000 })
    if (error) {
      if (/not found|does not exist/i.test(error.message)) return NextResponse.json({ recs: [] }, { headers })
      throw new Error(error.message)
    }
    const recs: RecInfo[] = []
    const old: string[] = []
    for (const d of dirs ?? []) {
      if (!REC.test(d.name)) continue
      const startedAt = Number(d.name.slice(4))
      const { data: files } = await b.list(`${key}/${d.name}`, { limit: 1000, sortBy: { column: 'name', order: 'asc' } })
      const parts = (files ?? []).filter((f) => /^\d{5}\.part$/.test(f.name))
      if (Date.now() - startedAt > KEEP_MS) { old.push(...(files ?? []).map((f) => `${key}/${d.name}/${f.name}`)); continue }
      let end: RecInfo['end'] = null
      if ((files ?? []).some((f) => f.name === 'end.json')) {
        const { data: e } = await b.download(`${key}/${d.name}/end.json`)
        try { end = e ? JSON.parse(await e.text()) : null } catch { end = null }
      }
      const paths = parts.map((f) => `${key}/${d.name}/${f.name}`)
      const { data: urls } = paths.length ? await b.createSignedUrls(paths, 3600) : { data: [] }
      const updatedAt = Math.max(startedAt, ...(files ?? []).map((f) => Date.parse(f.updated_at ?? f.created_at ?? '') || 0))
      recs.push({
        id: d.name, startedAt, end, updatedAt,
        parts: parts.map((f, i) => ({ n: Number(f.name.slice(0, 5)), size: Number(f.metadata?.size ?? 0), url: urls?.[i]?.signedUrl ?? '' })),
        bytes: parts.reduce((n, f) => n + Number(f.metadata?.size ?? 0), 0),
      })
    }
    if (old.length) void b.remove(old).catch(() => {})
    recs.sort((a, z) => z.startedAt - a.startedAt)
    return NextResponse.json({ recs }, { headers })
  } catch (error) {
    console.error('[screen-rec] 목록 실패:', error instanceof Error ? error.message : error)
    return bad('녹화 목록을 읽지 못했어요.', 500)
  }
}

/** 노트북 — 녹화 하나 지우기. DELETE { key, rec } */
export async function DELETE(request: NextRequest) {
  if (!sameOrigin(request)) return bad('허용되지 않은 요청입니다.', 403)
  const body = await request.json().catch(() => null)
  const key = String(body?.key ?? ''), rec = String(body?.rec ?? '')
  if (!KEY.test(key) || !REC.test(rec)) return bad('녹화 정보를 확인해 주세요.')
  try {
    const b = storage().from(BUCKET)
    const { data: files } = await b.list(`${key}/${rec}`, { limit: 1000 })
    const paths = (files ?? []).map((f) => `${key}/${rec}/${f.name}`)
    if (paths.length) { const { error } = await b.remove(paths); if (error) throw new Error(error.message) }
    return NextResponse.json({ ok: true }, { headers })
  } catch (error) {
    console.error('[screen-rec] 지우기 실패:', error instanceof Error ? error.message : error)
    return bad('지우지 못했어요.', 500)
  }
}
