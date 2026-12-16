'use client'

// 로봇 쇼 체험 기록 — 2026-12-16 SBS 촬영 날 사용자: 「화면 녹화가 날아가더라도 오늘 나온 결과를 완전히 재현할 수 있게 사진 · 입력값 · 출력값을 남겨 줘.
//   나중에 똑같은 시연 영상을 만들어 달라고 했을 때 만들 수 있게」.
// 체험 한 번(결과가 나온 때)마다 남긴다 —
//   meta.json  : 종류 · 태어난 해 · 진행 설정(출연자 맞춤 등) · 결과 전부(ShowResult — 문장 · 열쇠 · 벌 차례) · 얼굴/손 잰 값과 점 · 화면 주소 · 판(커밋)
//   shot.jpg   : 결과에 쓴 사진(풀이 · AI 에 들어간 그대로) · art.jpg : 결과에 쓴 그림(있으면) · ai-N.* : AI 사진
//   take-N.jpg · take-N-raw.jpg : 셔터를 누를 때마다(다시 찍기 · 얼굴/손을 못 찾아 버린 사진 포함) 쓴 판 · 카메라 원본 크기 — 결과가 안 나와도 남는다
//   print.jpg  : 인쇄한 4×6 원판 그대로
//   timeline.json : 고른 때부터 다음 체험 전까지 화면 단계 · 로봇이 한 말(열쇠) · 장 넘김을 시각과 함께(영상 다시 만들 때 순서 · 길이)
// 원격 조종을 켠 부스(= 촬영 기기)에서만 남긴다 — 공개 데모 방문객 사진은 남기지 않는다.
// 먼저 이 기기 저장소(IndexedDB)에 쓰고, 비공개 저장소(/api/booth/screen-rec, {열쇠}/sessions/…)로 올린 뒤 기기에서 지운다. 인터넷이 끊기면 쌓아 뒀다 올린다.

import type { ShowResult } from './reading'
import { UPLOADS_OFF } from '@/lib/booth/remote/booth-record'

const KEY_STORE = 'robot-show-rec-key'
const DB_NAME = 'robot-show-archive'

function archiveKey(): string {
  try {
    let k = localStorage.getItem(KEY_STORE)
    if (!k || !/^[a-z0-9]{24}$/.test(k)) {
      const a = 'abcdefghijklmnopqrstuvwxyz0123456789', r = crypto.getRandomValues(new Uint8Array(24))
      k = Array.from(r, (n) => a[n % a.length]).join('')
      localStorage.setItem(KEY_STORE, k)
    }
    return k
  } catch { return '' }
}

// ───────── 기기 저장소(올릴 파일 줄) ─────────
interface FileRow { ses: string; name: string; blob: Blob }
let dbp: Promise<IDBDatabase> | null = null
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => { req.result.createObjectStore('files', { autoIncrement: true }) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => { dbp = null; reject(req.error) }
  })
  return dbp
}
async function queue(ses: string, name: string, blob: Blob) {
  const d = await db()
  await new Promise<void>((res, rej) => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').add({ ses, name, blob } satisfies FileRow); t.oncomplete = () => res(); t.onerror = () => rej(t.error) })
  pump()
}
async function firstFile(): Promise<{ key: IDBValidKey; row: FileRow } | null> {
  const d = await db()
  return new Promise((res, rej) => {
    const t = d.transaction('files', 'readonly')
    const c = t.objectStore('files').openCursor()
    c.onsuccess = () => res(c.result ? { key: c.result.primaryKey, row: c.result.value as FileRow } : null)
    c.onerror = () => rej(c.error)
  })
}
async function dropFile(key: IDBValidKey) {
  const d = await db()
  await new Promise<void>((res, rej) => { const t = d.transaction('files', 'readwrite'); t.objectStore('files').delete(key); t.oncomplete = () => res(); t.onerror = () => rej(t.error) })
}

let pumping = false, fails = 0, failAt = 0, timer = 0
// 손님 체험 · 로봇이 말하는 중에는 올리지 않는다(booth-record.ts holdUploads 와 같은 까닭 — 부스 올리기가 느려 설명 소리가 끊겼다)
let hold = false
let inflight: AbortController | null = null
export function holdArchive(on: boolean) {
  if (on === hold) return
  hold = on
  if (on) inflight?.abort()
  else pump()
}
function pump() {
  // 기기에서 올리기 끔(booth-record.ts UPLOADS_OFF) — 기록은 이 기기 저장소(IndexedDB)에만 쌓아 둔다. 다시 켜면 차례로 올린다
  if (typeof window === 'undefined' || pumping || hold || UPLOADS_OFF) return
  if (fails && Date.now() - failAt < Math.min(60_000, 3000 * 2 ** fails)) return
  pumping = true
  void (async () => {
    try {
      for (let f = await firstFile(); f && !hold; f = await firstFile()) {
        const ctl = inflight = new AbortController()
        const res = await fetch('/api/booth/screen-rec', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
          body: JSON.stringify({ key: archiveKey(), ses: f.row.ses, name: f.row.name, size: f.row.blob.size }),
        })
        if (!res.ok) throw new Error(`올릴 주소 ${res.status}`)
        const { uploadUrl } = await res.json() as { uploadUrl: string }
        const up = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': f.row.blob.type || 'application/octet-stream', 'x-upsert': 'true' }, body: f.row.blob, signal: ctl.signal })
        if (!up.ok) throw new Error(`올리기 ${up.status}`)
        await dropFile(f.key)
        fails = 0
      }
    } catch (cause) {
      if ((cause as { name?: string })?.name === 'AbortError') return
      fails++
      failAt = Date.now()
      console.warn('[archive] 올리기 실패 — 쉬었다 다시', cause)
    } finally { pumping = false; inflight = null }
  })()
}

/** 부스 화면을 연 뒤 — 못 올린 것을 마저, 그다음 20초마다 */
export function startArchive() {
  if (typeof window === 'undefined' || timer) return
  timer = window.setInterval(() => { pump(); flushTimeline() }, 20_000)
  pump()
}

// ───────── 시간 줄 ─────────
interface Ev { t: number; at: number; type: string; v: unknown }
/** 고른 때부터 쌓는다 — 결과가 나오면 그 체험(ses)에 붙고, 다음 체험을 고르면 마감 */
let events: Ev[] = []
let startedAt = 0
let ses: string | null = null
let dirty = false
/** 이 체험에서 셔터를 누른 수 */
let takes = 0
/** 체험 묶음 — 첫 셔터나 결과 때 연다(첫 화면으로 가거나 다른 종류를 고르면 닫힘) */
function openSes() { if (!ses) { ses = `ses-${Date.now()}`; takes = 0 } return ses }

/** 화면 단계 · 로봇 말 · 장 넘김 · 원격 명령 등 — 켜져 있을 때만 */
export function archiveEvent(type: string, v: unknown) {
  if (!enabled) return
  if (type === 'step' && v === 'lobby') { flushTimeline(); ses = null; events = []; startedAt = 0; return }
  // 첫 화면을 거치지 않고 다음 체험을 고르면(원격 「시작」) 앞 체험을 마감
  if (type === 'kind' && ses) { flushTimeline(); ses = null; events = []; startedAt = 0 }
  const now = Date.now()
  if (!startedAt) startedAt = now
  events.push({ t: now - startedAt, at: now, type, v })
  if (events.length > 3000) events.splice(0, events.length - 3000)
  dirty = true
}

function flushTimeline() {
  if (!ses || !dirty) return
  dirty = false
  void queue(ses, 'timeline.json', new Blob([JSON.stringify({ startedAt, events }, null, 1)], { type: 'application/json' }))
}

let enabled = false
/** 원격 조종을 켠 부스에서만 */
export function setArchiveOn(on: boolean) { enabled = on; if (on) startArchive() }
/** 기록하는 기기인가 — 결과 화면의 「사진은 저장하지 않아요」를 빼야 한다 */
export const archiveOn = () => enabled

const jpeg = (c: HTMLCanvasElement) => new Promise<Blob | null>((res) => c.toBlob(res, 'image/jpeg', 0.92))
async function imageBlob(src: string): Promise<Blob | null> {
  try { return await (await fetch(src)).blob() } catch { return null }
}
const extOf = (b: Blob) => (/png/.test(b.type) ? 'png' : /webp/.test(b.type) ? 'webp' : 'jpg')

/** 결과가 나온 때 — 입력 · 출력을 모두 남긴다 */
export async function archiveResult(x: {
  id: number
  kind: string
  born: number | null
  ctl: unknown
  result: ShowResult
  shot: { canvas: HTMLCanvasElement; face?: unknown; palm?: unknown }
  art: { canvas: HTMLCanvasElement } | null
  images: string[] | null
}) {
  if (!enabled) return
  try {
    openSes()
    flushTimeline()
    dirty = true
    const meta = {
      id: x.id, at: new Date(x.id).toISOString(), kind: x.kind, born: x.born, ctl: x.ctl, result: x.result,
      face: x.shot.face ?? null, palm: x.shot.palm ?? null,
      shot: { width: x.shot.canvas.width, height: x.shot.canvas.height },
      art: x.art ? { width: x.art.canvas.width, height: x.art.canvas.height } : null,
      images: x.images?.length ?? 0,
      page: location.href, build: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? null, ua: navigator.userAgent,
      screen: { w: innerWidth, h: innerHeight },
    }
    const at = openSes()
    sesOf.set(x.result, at)
    await queue(at, 'meta.json', new Blob([JSON.stringify(meta, null, 1)], { type: 'application/json' }))
    const shot = await jpeg(x.shot.canvas)
    if (shot) await queue(at, 'shot.jpg', shot)
    if (x.art) { const a = await jpeg(x.art.canvas); if (a) await queue(at, 'art.jpg', a) }
    for (const [i, src] of (x.images ?? []).entries()) { const b = await imageBlob(src); if (b) await queue(at, `ai-${i}.${extOf(b)}`, b) }
    flushTimeline()
  } catch (cause) {
    console.warn('[archive] 기록 실패', cause)
  }
}

/** 셔터를 누를 때마다 — raw 는 카메라 원본, used 는 얼굴 · 손을 재고 결과에 쓰는 판(긴 변 1280). note: used · no-face · no-hand · error */
export async function archiveShot(raw: HTMLCanvasElement, used: HTMLCanvasElement, note: string) {
  if (!enabled) return
  try {
    const at = openSes(), n = ++takes
    archiveEvent('shot', { n, note, raw: [raw.width, raw.height], used: [used.width, used.height] })
    const u = await jpeg(used)
    if (u) await queue(at, `take-${n}.jpg`, u)
    if (raw !== used) { const r = await jpeg(raw); if (r) await queue(at, `take-${n}-raw.jpg`, r) }
    flushTimeline()
  } catch (cause) {
    console.warn('[archive] 사진 기록 실패', cause)
  }
}

/** 결과 → 그 체험 묶음(지난 결과를 다시 열어 인쇄해도 제 묶음에) */
const sesOf = new WeakMap<object, string>()

/** 인쇄 원판(data URL) — 처음 만들 때 한 번 */
export async function archivePrint(sheet: string, result: ShowResult) {
  if (!enabled) return
  try { const b = await imageBlob(sheet); if (b) await queue(sesOf.get(result) ?? openSes(), `print.${extOf(b)}`, b) } catch (cause) { console.warn('[archive] 인쇄본 기록 실패', cause) }
}
