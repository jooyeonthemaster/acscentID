'use client'

// 원격 조종 노트북(맥)의 화면 녹화 — 부스가 보내 주는 실제 화면 영상 · 소리(screen-send.ts → link.ts)를 이 노트북 브라우저에서 녹화한다.
// 2026-12-16 사용자: 「윈도우 포토부스 앱 화면을, 맥에서 연 관리자 페이지에서 녹화를 켜고 끄고, 녹화된 파일도 거기서 보게」(SBS 로봇 쇼 촬영 날).
// MediaRecorder 로 2초마다 잘라 이 노트북 브라우저 저장소(IndexedDB)에만 둔다 — 서버로 보내지 않는다. 창이 닫혀도 그때까지 찍힌 조각은 남는다.
// 연결이 다시 걸려 받는 영상이 바뀌면 그 편을 닫고, 새 영상이 오면 녹화를 이어서 새 편으로(목록에 여러 편).

import { useSyncExternalStore } from 'react'

export interface Recording {
  id: string
  /** 시작 · 마지막 조각 시각(ms) — 끝을 못 적고 꺼졌으면 마지막 조각 시각이 끝 */
  startedAt: number
  lastAt: number
  endedAt: number | null
  bytes: number
  mime: string
}

export interface RecorderState {
  /** 녹화를 켜 두었나(받는 영상이 끊겨도 켜진 채 — 다시 오면 새 편) */
  want: boolean
  /** 지금 녹화 중인 편 */
  current: Recording | null
  error: string
  /** 저장 목록이 바뀔 때마다 하나씩 — 목록 화면이 다시 읽는다 */
  version: number
}

const DB_NAME = 'booth-screen-rec'
const CHUNK_MS = 2000
const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']

let state: RecorderState = { want: false, current: null, error: '', version: 0 }
const subs = new Set<() => void>()
const set = (patch: Partial<RecorderState>) => { state = { ...state, ...patch }; subs.forEach((f) => f()) }
const bump = () => set({ version: state.version + 1 })

export function useScreenRecorder(): RecorderState {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state, () => state)
}

// ───────── 저장소 ─────────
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
    t.onabort = () => reject(t.error ?? new Error('저장을 못 했어요'))
  }))
}

/** 저장된 녹화 — 새것부터. 지금 녹화 중인 것도 들어 있다 */
export async function listRecordings(): Promise<Recording[]> {
  const all = (await tx<Recording[]>(['recs'], 'readonly', (t) => t.objectStore('recs').getAll())) ?? []
  return all.sort((a, b) => b.startedAt - a.startedAt)
}

/** 녹화 한 편을 파일 하나로(조각을 차례대로 잇는다) */
export async function recordingBlob(rec: Recording): Promise<Blob> {
  const parts = (await tx<{ rec: string; seq: number; blob: Blob }[]>(['chunks'], 'readonly', (t) => t.objectStore('chunks').index('rec').getAll(rec.id))) ?? []
  parts.sort((a, b) => a.seq - b.seq)
  return new Blob(parts.map((p) => p.blob), { type: rec.mime.split(';')[0] })
}

export async function deleteRecording(id: string): Promise<void> {
  if (state.current?.id === id) throw new Error('녹화 중인 것은 먼저 끈 뒤에 지워 주세요')
  await tx(['recs', 'chunks'], 'readwrite', (t) => {
    t.objectStore('recs').delete(id)
    const cur = t.objectStore('chunks').index('rec').openKeyCursor(IDBKeyRange.only(id))
    cur.onsuccess = () => { const c = cur.result; if (c) { t.objectStore('chunks').delete(c.primaryKey); c.continue() } }
  })
  bump()
}

/** 파일 이름 — robot-show-2026-12-16_14-03-22.mp4 */
export function recordingName(rec: Recording, prefix = 'screen'): string {
  const d = new Date(rec.startedAt), p = (n: number) => String(n).padStart(2, '0')
  const ext = rec.mime.startsWith('video/mp4') ? 'mp4' : 'webm'
  return `${prefix}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.${ext}`
}

/** 이 기기 브라우저 저장 공간(쓴 것 · 남은 것, 바이트) — 모르면 null */
export async function storageLeft(): Promise<{ used: number; quota: number } | null> {
  try { const e = await navigator.storage?.estimate?.(); return e?.quota ? { used: e.usage ?? 0, quota: e.quota } : null } catch { return null }
}

// ───────── 녹화기 ─────────
let recorder: MediaRecorder | null = null
let source: MediaStream | null = null
let seq = 0
/** 조각 쓰기를 차례대로 — 끝을 적기 전에 마지막 조각까지 다 쓰게 */
let writing: Promise<unknown> = Promise.resolve()

export function recordSupported(): boolean {
  return typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && typeof indexedDB !== 'undefined'
}

/** 받는 부스 화면이 바뀌었다(없으면 null) — 녹화 중이면 이 편을 닫고, 녹화를 켜 두었으면 새 영상으로 새 편 */
export function setRecordSource(stream: MediaStream | null) {
  if (stream === source) return
  source = stream
  void (async () => {
    await endSegment()
    if (state.want && source) await beginSegment(source)
  })()
}

/** 받는 영상 크기가 바뀌었다 — mp4 녹화는 크기가 바뀐 데서부터 깨지므로 이 편을 닫고 새 편으로 */
export function splitRecording() {
  if (!recorder || !source) return
  const s = source
  void (async () => { await endSegment(); if (state.want && source === s) await beginSegment(s) })()
}

export async function startRecording(): Promise<void> {
  if (state.want) return
  set({ want: true, error: '' })
  if (source) await beginSegment(source)
}

export async function stopRecording(): Promise<void> {
  set({ want: false })
  await endSegment()
}

async function beginSegment(s: MediaStream) {
  if (recorder || !s.getVideoTracks().some((t) => t.readyState === 'live')) return
  try {
    const mime = MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
    const r = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 128_000 })
    recorder = r
    const now = Date.now()
    const rec: Recording = { id: `rec-${now}`, startedAt: now, lastAt: now, endedAt: null, bytes: 0, mime: r.mimeType || mime || 'video/webm' }
    seq = 0
    await tx(['recs'], 'readwrite', (t) => { t.objectStore('recs').put(rec) })
    r.ondataavailable = (e) => {
      if (!e.data.size) return
      const n = seq++, at = Date.now(), size = e.data.size
      writing = writing.then(() => tx(['recs', 'chunks'], 'readwrite', (t) => {
        t.objectStore('chunks').add({ rec: rec.id, seq: n, blob: e.data })
        const cur = state.current?.id === rec.id ? state.current : rec
        const next = { ...cur, lastAt: at, bytes: cur.bytes + size }
        t.objectStore('recs').put(next)
        if (state.current?.id === rec.id) set({ current: next })
      })).catch((cause) => { console.warn('[desk-rec] 조각 저장 실패', cause); set({ error: '녹화 조각을 저장하지 못했어요 — 이 노트북의 저장 공간을 확인해 주세요.' }) })
    }
    r.onstop = () => {
      writing = writing.then(async () => {
        const cur = (await listRecordings()).find((x) => x.id === rec.id)
        if (cur) await tx(['recs'], 'readwrite', (t) => { t.objectStore('recs').put({ ...cur, endedAt: Date.now() }) })
      }).catch(() => {}).finally(() => { if (state.current?.id === rec.id) set({ current: null }); bump() })
    }
    r.onerror = () => { void endSegment() }
    r.start(CHUNK_MS)
    set({ current: rec, error: '' })
    bump()
  } catch (cause) {
    recorder = null
    set({ error: `녹화를 시작하지 못했어요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}.` })
  }
}

async function endSegment() {
  const r = recorder
  recorder = null
  if (r && r.state !== 'inactive') r.stop()
  await writing
}

/** 화면을 새로 연 뒤 — 끝을 못 적고 꺼진 녹화는 마지막 조각 시각을 끝으로 */
export async function closeLeftovers(): Promise<void> {
  try {
    const all = await listRecordings()
    const open = all.filter((r) => r.endedAt == null && r.id !== state.current?.id)
    if (!open.length) return
    await tx(['recs'], 'readwrite', (t) => { for (const r of open) t.objectStore('recs').put({ ...r, endedAt: r.lastAt }) })
    bump()
  } catch { /* 저장소를 못 열면 목록 화면이 알린다 */ }
}
