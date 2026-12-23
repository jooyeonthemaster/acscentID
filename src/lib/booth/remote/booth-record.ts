'use client'

// 부스 화면 녹화(부스 쪽) — 2026-12-16 SBS 로봇 쇼. 사용자: 「직접 연결이 자꾸 끊겨 중계로 넘어가며 녹화가 끊긴다 — 기기에 저장하고, 그걸 올려서 맥에서 보게」.
//   부스가 자기 화면 · 소리(screen-send.ts — 포토부스 앱이 묻지 않고 준다)를 직접 녹화한다. 망과 상관없이 끊기지 않는다.
//   2초 조각을 먼저 이 기기 저장소(IndexedDB)에 쓰고, 30초어치씩 모아 비공개 저장소(/api/booth/screen-rec)로 올린다.
//   인터넷이 끊기면 쌓아 뒀다가 다시 되면 차례대로 올리고, 올라간 조각은 기기에서 지운다. 원격 조종 노트북이 목록을 보고 받아 간다(desk-record.ts).
//   한 편은 30분까지(끊김 없이 다음 편으로). 노트북이 떠나도 녹화는 계속한다 — 8시간이면 저절로 끈다.

import { onScreen, screenState, screenStream, startScreen, stopScreen } from './screen-send'

export interface BoothRecState {
  on: boolean
  /** 지금 녹화 중인 편 · 시작 시각 */
  rec: string | null
  startedAt: number
  /** 이번 편 녹화 크기 · 아직 못 올린 크기(모든 편) */
  bytes: number
  pending: number
  /** 올리기가 막혀 있나(인터넷) */
  stuck: boolean
  error: string
  /** 노트북이 목록을 볼 열쇠(이 부스에서 한 번 만든다) */
  key: string
  /** 녹화 소리가 있나 */
  audio: boolean
  /** 손님 체험 · 로봇이 말하는 중이라 올리기를 쉬는 중(holdUploads) */
  held?: boolean
}

const DB_NAME = 'booth-screen-rec-booth'
const CHUNK_MS = 2000
// 10초어치씩 — 부스 인터넷 올리기가 느려(2026-12-16 실측 약 0.1MB/초) 손님 사이 짧은 틈에도 한 조각은 끝나게
const PART_CHUNKS = 5
const SPLIT_MS = (typeof location !== 'undefined' && Number(new URLSearchParams(location.search).get('splitSec')) * 1000) || 30 * 60_000
const MAX_MS = 8 * 3600_000
const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm']
const KEY_STORE = 'robot-show-rec-key'

function recKey(): string {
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

let state: BoothRecState = { on: false, rec: null, startedAt: 0, bytes: 0, pending: 0, stuck: false, error: '', key: '', audio: false }
const subs = new Set<() => void>()
const set = (patch: Partial<BoothRecState>) => { state = { ...state, ...patch }; subs.forEach((f) => f()) }
export const recState = () => (state.key ? state : (state = { ...state, key: recKey() }))
export const onRec = (f: () => void) => { subs.add(f); return () => { subs.delete(f) } }

// ───────── 기기 저장소 ─────────
interface RecRow { id: string; startedAt: number; ended: boolean; endedAt: number; next: number }
interface ChunkRow { rec: string; seq: number; blob: Blob }
let dbp: Promise<IDBDatabase> | null = null
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, 1)
    req.onupgradeneeded = () => {
      const d = req.result
      d.createObjectStore('recs', { keyPath: 'id' })
      d.createObjectStore('chunks', { autoIncrement: true }).createIndex('rec', 'rec')
    }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => { dbp = null; reject(req.error) }
  })
  return dbp
}
function tx<T>(stores: string[], mode: IDBTransactionMode, run: (t: IDBTransaction) => IDBRequest<T> | void): Promise<T | undefined> {
  return db().then((d) => new Promise((resolve, reject) => {
    const t = d.transaction(stores, mode)
    const r = run(t)
    t.oncomplete = () => resolve(r ? r.result : undefined)
    t.onerror = () => reject(t.error)
    t.onabort = () => reject(t.error ?? new Error('기기 저장소에 쓰지 못했어요'))
  }))
}
const putRec = (r: RecRow) => tx(['recs'], 'readwrite', (t) => { t.objectStore('recs').put(r) })
/** 한 줄을 읽고 고쳐 쓰기를 한 번에 — 올리기와 끄기가 동시에 고쳐도 서로 덮지 않게 */
const patchRec = (id: string, patch: Partial<RecRow>, also?: (t: IDBTransaction) => void) => tx(also ? ['recs', 'chunks'] : ['recs'], 'readwrite', (t) => {
  also?.(t)
  const g = t.objectStore('recs').get(id)
  g.onsuccess = () => { if (g.result) t.objectStore('recs').put({ ...(g.result as RecRow), ...patch }) }
})
const allRecs = async () => ((await tx<RecRow[]>(['recs'], 'readonly', (t) => t.objectStore('recs').getAll())) ?? []).sort((a, b) => a.startedAt - b.startedAt)
/** 한 편의 조각들(주 번호 · 차례 순) */
async function chunksOf(id: string): Promise<{ key: IDBValidKey; row: ChunkRow }[]> {
  return new Promise((resolve, reject) => {
    db().then((d) => {
      const out: { key: IDBValidKey; row: ChunkRow }[] = []
      const t = d.transaction(['chunks'], 'readonly')
      const cur = t.objectStore('chunks').index('rec').openCursor(IDBKeyRange.only(id))
      cur.onsuccess = () => { const c = cur.result; if (c) { out.push({ key: c.primaryKey, row: c.value as ChunkRow }); c.continue() } }
      t.oncomplete = () => resolve(out.sort((a, b) => a.row.seq - b.row.seq))
      t.onerror = () => reject(t.error)
    }, reject)
  })
}
async function pendingBytes(): Promise<number> {
  const rows = (await tx<ChunkRow[]>(['chunks'], 'readonly', (t) => t.objectStore('chunks').getAll())) ?? []
  return rows.reduce((n, r) => n + r.blob.size, 0)
}

// ───────── 녹화 ─────────
let recorder: MediaRecorder | null = null
let current: RecRow | null = null
let splitTimer = 0, maxTimer = 0
let writing: Promise<unknown> = Promise.resolve()

/** 기기에서 올리기 · 녹화 끔 — 2026-12-16 SBS 촬영장 사용자: 「기기에서 업로드 되는 것들 싹다 막아. 일단 기기가 잘 되는 게 중요해」.
 *  부스 인터넷 올리기가 약 1Mbps 라 녹화 · 기록을 올리는 동안 설명 목소리 · AI 사진이 늦게 와 소리가 끊기고 AI 가 실패했다. 다시 켜려면 false */
export const UPLOADS_OFF = true

/** 녹화 켜기 — 화면을 잡고(이미 잡혀 있으면 그대로) 새 편 */
export async function startRec(): Promise<void> {
  if (UPLOADS_OFF) { set({ on: false, error: '촬영 중에는 화면 녹화를 꺼 두었어요(부스 인터넷이 느려 소리가 끊겨서). 맥에서 직접 녹화해 주세요.' }); return }
  if (recorder || state.on) return
  set({ on: true, error: '', key: recKey() })
  await startScreen()
  const s = screenStream()
  if (!s) { set({ on: false, error: screenState().error || '부스 화면을 잡지 못했어요.' }); return }
  set({ audio: s.getAudioTracks().length > 0 })
  begin(s)
  window.clearTimeout(maxTimer)
  maxTimer = window.setTimeout(() => { void stopRec() }, MAX_MS)
  pump()
}

/** 녹화 끄기 — 마지막 조각까지 쓰고 화면 잡기도 놓는다 */
export async function stopRec(): Promise<void> {
  window.clearTimeout(splitTimer)
  window.clearTimeout(maxTimer)
  const r = recorder
  recorder = null
  set({ on: false })
  if (r && r.state !== 'inactive') { const done = new Promise((res) => r.addEventListener('stop', res, { once: true })); r.stop(); await done }
  await writing
  stopScreen()
  pump()
}

function begin(s: MediaStream) {
  try {
    const mime = MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
    const r = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 2_000_000, audioBitsPerSecond: 128_000 })
    const now = Date.now()
    const row: RecRow = { id: `rec-${now}`, startedAt: now, ended: false, endedAt: 0, next: 0 }
    let seq = 0, bytes = 0
    writing = writing.then(() => putRec(row)).catch(() => {})
    r.ondataavailable = (e) => {
      if (!e.data.size) return
      const n = seq++
      bytes += e.data.size
      if (current?.id === row.id) set({ bytes, pending: state.pending + e.data.size })
      writing = writing.then(() => tx(['chunks'], 'readwrite', (t) => { t.objectStore('chunks').add({ rec: row.id, seq: n, blob: e.data } satisfies ChunkRow) }))
        .catch((cause) => { console.warn('[booth-rec] 조각 저장 실패', cause); set({ error: '부스 기기 저장소에 쓰지 못했어요 — 저장 공간을 확인해 주세요.' }) })
    }
    r.onstop = () => {
      writing = writing.then(() => patchRec(row.id, { ended: true, endedAt: Date.now() })).catch(() => {})
      void writing.then(pump)
    }
    r.onerror = () => { if (recorder === r) { set({ error: '녹화가 멈췄어요. 녹화를 다시 시작해 주세요.' }); void stopRec() } }
    const old = recorder
    recorder = r
    current = row
    r.start(CHUNK_MS)
    set({ rec: row.id, startedAt: now, bytes: 0 })
    if (old && old.state !== 'inactive') old.stop()
    window.clearTimeout(splitTimer)
    splitTimer = window.setTimeout(() => { if (recorder === r) begin(s) }, SPLIT_MS)
  } catch (cause) {
    set({ on: false, error: `녹화를 시작하지 못했어요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}.` })
  }
}

// 화면 잡기가 밖에서 끊기면(앱 창 닫힘 등) 녹화도 끈다
if (typeof window !== 'undefined') onScreen(() => { if (state.on && recorder && !screenState().on) void stopRec() })

// ───────── 올리기 ─────────
let pumping = false, again = false, failAt = 0, fails = 0, pumpTimer = 0
// 손님 체험 중 · 로봇이 말하는 중에는 올리지 않는다 — 2026-12-16 촬영장: 부스 올리기가 약 1Mbps 라 녹화를 올리는 동안
//   설명 목소리 파일 · AI 사진을 제때 못 받아 「설명 소리가 끊겨」. 쉬는 동안에도 녹화는 기기에 계속 쌓인다
let hold = false
let inflight: AbortController | null = null
export function holdUploads(on: boolean) {
  if (on === hold) return
  hold = on
  set({ held: on })
  if (on) inflight?.abort()
  else pump()
}
const isAbort = (e: unknown) => (e as { name?: string })?.name === 'AbortError'

async function put(rec: string, part: number, body: Blob): Promise<void> {
  const ctl = inflight = new AbortController()
  try {
    const res = await fetch('/api/booth/screen-rec', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ key: recKey(), rec, part, size: body.size }),
    })
    if (!res.ok) throw new Error(`올릴 주소 ${res.status}`)
    const { uploadUrl } = await res.json() as { uploadUrl: string }
    const up = await fetch(uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'application/octet-stream', 'x-upsert': 'true' }, body, signal: ctl.signal })
    if (!up.ok) throw new Error(`올리기 ${up.status}`)
  } finally { if (inflight === ctl) inflight = null }
}

/** 올릴 것을 차례대로 — 한 번에 하나씩, 실패하면 조금 쉬었다 */
export function pump() {
  if (typeof window === 'undefined') return
  if (UPLOADS_OFF) return
  if (pumping) { again = true; return }
  if (hold) return
  if (fails && Date.now() - failAt < Math.min(60_000, 3000 * 2 ** fails)) return
  pumping = true
  void (async () => {
    try {
      for (const r of await allRecs()) {
        const chunks = await chunksOf(r.id)
        let next = r.next
        // 녹화 중인 편은 30초어치가 모일 때만, 끝난 편은 남은 것을 모두
        while (chunks.length && (r.ended || chunks.length >= PART_CHUNKS)) {
          if (hold) return
          const take = chunks.splice(0, r.ended ? Math.min(PART_CHUNKS, chunks.length) : PART_CHUNKS)
          await put(r.id, next, new Blob(take.map((c) => c.row.blob)))
          next++
          await patchRec(r.id, { next }, (t) => { for (const c of take) t.objectStore('chunks').delete(c.key) })
          fails = 0
          set({ stuck: false, pending: await pendingBytes() })
        }
        if (r.ended && !chunks.length) {
          if (hold) return
          await put(r.id, -1, new Blob([JSON.stringify({ endedAt: r.endedAt, parts: next })], { type: 'application/json' }))
          await tx(['recs'], 'readwrite', (t) => { t.objectStore('recs').delete(r.id) })
        }
      }
      set({ stuck: false, pending: await pendingBytes() })
    } catch (cause) {
      // 손님이 와서 멈춘 것 — 실패가 아니다(그 조각은 다음에 처음부터)
      if (isAbort(cause)) { set({ pending: await pendingBytes().catch(() => state.pending) }); return }
      fails++
      failAt = Date.now()
      console.warn('[booth-rec] 올리기 실패 — 쉬었다 다시', cause)
      set({ stuck: true, pending: await pendingBytes().catch(() => state.pending) })
    } finally {
      pumping = false
      if (again) { again = false; pump() }
    }
  })()
}

/** 부스 화면을 연 뒤 — 지난번에 못 끝낸 편은 끝난 것으로 적고, 남은 것을 올린다. 그다음 10초마다 */
export async function resumeUploads(): Promise<void> {
  try {
    for (const r of await allRecs()) if (!r.ended && r.id !== current?.id) await patchRec(r.id, { ended: true, endedAt: Date.now() })
  } catch { /* 저장소가 없으면 올릴 것도 없다 */ }
  set({ key: recKey() })
  window.clearInterval(pumpTimer)
  pumpTimer = window.setInterval(pump, 10_000)
  pump()
}
