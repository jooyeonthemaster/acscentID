'use client'

// 원격 조종 노트북(맥)의 화면 녹화 — 부스가 보내 주는 실제 화면 영상 · 소리(screen-send.ts → link.ts)를 이 노트북 브라우저에서 녹화한다.
// 2026-12-16 사용자: 「윈도우 포토부스 앱 화면을, 맥에서 연 관리자 페이지에서 녹화를 켜고 끄고, 녹화된 파일도 거기서 보게」(SBS 로봇 쇼 촬영 날).
// MediaRecorder 로 2초마다 잘라 먼저 이 노트북 브라우저 저장소(IndexedDB)에 둔다 — 서버로 보내지 않는다. 창이 닫혀도 그때까지 찍힌 조각은 남는다.
// 연결이 다시 걸려 받는 영상이 바뀌면 그 편을 닫고, 새 영상이 오면 녹화를 이어서 새 편으로(목록에 여러 편).
// 같은 날 사용자: 「녹화되면 바로 내 파인더의 특정 폴더에 저장되게」 — 저장 폴더를 한 번 고르면(크롬 폴더 접근) 편이 끝날 때마다 그 폴더에 mp4 로 쓰고,
//   다 쓴 것을 확인하면 브라우저 사본은 지운다(브라우저 저장 공간에 묶이지 않게). 긴 녹화는 30분마다 끊김 없이 새 편으로 나눠 바로바로 폴더에 떨어지게.

import { useSyncExternalStore } from 'react'

export interface Recording {
  id: string
  /** 시작 · 마지막 조각 시각(ms) — 끝을 못 적고 꺼졌으면 마지막 조각 시각이 끝 */
  startedAt: number
  lastAt: number
  endedAt: number | null
  bytes: number
  mime: string
  /** 저장 폴더에 쓴 파일 이름 */
  saved?: string
  /** 브라우저 사본을 지웠다(폴더 파일만 있다) */
  gone?: boolean
}

export interface RecorderState {
  /** 녹화를 켜 두었나(받는 영상이 끊겨도 켜진 채 — 다시 오면 새 편) */
  want: boolean
  /** 지금 녹화 중인 편 */
  current: Recording | null
  error: string
  /** 저장 목록이 바뀔 때마다 하나씩 — 목록 화면이 다시 읽는다 */
  version: number
  /** 저장 폴더 — 이름 · 쓸 수 있나(크롬은 창을 새로 열면 한 번 더 허락을 받아야 할 수 있다) */
  folder: { name: string; ok: boolean } | null
  /** 폴더에 쓰는 중인 편 */
  saving: string | null
}

const DB_NAME = 'booth-screen-rec'
const CHUNK_MS = 2000
/** 이만큼 녹화하면 새 편으로(끊김 없이 겹쳐 넘긴다) — 30분. 시험은 주소 ?splitSec=20 */
const SPLIT_MS = (typeof location !== 'undefined' && Number(new URLSearchParams(location.search).get('splitSec')) * 1000) || 30 * 60_000
const PREFIX = 'robot-show'
const MIMES = ['video/mp4;codecs=avc1.640028,mp4a.40.2', 'video/mp4', 'video/webm;codecs=vp9,opus', 'video/webm;codecs=vp8,opus', 'video/webm']

let state: RecorderState = { want: false, current: null, error: '', version: 0, folder: null, saving: null }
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
    const req = indexedDB.open(DB_NAME, 2)
    req.onupgradeneeded = () => {
      const d = req.result
      if (!d.objectStoreNames.contains('recs')) d.createObjectStore('recs', { keyPath: 'id' })
      if (!d.objectStoreNames.contains('chunks')) d.createObjectStore('chunks', { autoIncrement: true }).createIndex('rec', 'rec')
      if (!d.objectStoreNames.contains('meta')) d.createObjectStore('meta')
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
const getRec = (id: string) => tx<Recording>(['recs'], 'readonly', (t) => t.objectStore('recs').get(id))
const putRec = (rec: Recording) => tx(['recs'], 'readwrite', (t) => { t.objectStore('recs').put(rec) })
const dropChunks = (id: string) => tx(['chunks'], 'readwrite', (t) => {
  const cur = t.objectStore('chunks').index('rec').openKeyCursor(IDBKeyRange.only(id))
  cur.onsuccess = () => { const c = cur.result; if (c) { t.objectStore('chunks').delete(c.primaryKey); c.continue() } }
})
const chunksOf = async (id: string) => {
  const parts = (await tx<{ rec: string; seq: number; blob: Blob }[]>(['chunks'], 'readonly', (t) => t.objectStore('chunks').index('rec').getAll(id))) ?? []
  return parts.sort((a, b) => a.seq - b.seq).map((p) => p.blob)
}

/** 저장된 녹화 — 새것부터. 지금 녹화 중인 것도 들어 있다 */
export async function listRecordings(): Promise<Recording[]> {
  const all = (await tx<Recording[]>(['recs'], 'readonly', (t) => t.objectStore('recs').getAll())) ?? []
  return all.sort((a, b) => b.startedAt - a.startedAt)
}

/** 녹화 한 편을 파일 하나로 — 브라우저 사본이 있으면 조각을 잇고, 없으면 저장 폴더의 파일 */
export async function recordingBlob(rec: Recording): Promise<Blob> {
  if (rec.gone && rec.saved) {
    const d = await folderHandle(true)
    if (!d) throw new Error('저장 폴더를 열 수 없어요 — 「다시 허용」을 눌러 주세요')
    return (await d.getFileHandle(rec.saved)).getFile()
  }
  return new Blob(await chunksOf(rec.id), { type: rec.mime.split(';')[0] })
}

/** 목록 · 브라우저 사본을 지운다 — 저장 폴더의 파일은 그대로 둔다 */
export async function deleteRecording(id: string): Promise<void> {
  if (state.current?.id === id) throw new Error('녹화 중인 것은 먼저 끈 뒤에 지워 주세요')
  await tx(['recs'], 'readwrite', (t) => { t.objectStore('recs').delete(id) })
  await dropChunks(id)
  bump()
}

/** 파일 이름 — robot-show-2026-12-16_14-03-22.mp4 */
export function recordingName(rec: Recording, prefix = PREFIX): string {
  const d = new Date(rec.startedAt), p = (n: number) => String(n).padStart(2, '0')
  const ext = rec.mime.startsWith('video/mp4') ? 'mp4' : 'webm'
  return `${prefix}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.${ext}`
}

/** 이 기기 브라우저 저장 공간(쓴 것 · 남은 것, 바이트) — 모르면 null */
export async function storageLeft(): Promise<{ used: number; quota: number } | null> {
  try { const e = await navigator.storage?.estimate?.(); return e?.quota ? { used: e.usage ?? 0, quota: e.quota } : null } catch { return null }
}

// ───────── 저장 폴더(크롬 폴더 접근) ─────────
type Perm = 'granted' | 'denied' | 'prompt'
type Dir = FileSystemDirectoryHandle & {
  queryPermission?: (o: { mode: 'readwrite' }) => Promise<Perm>
  requestPermission?: (o: { mode: 'readwrite' }) => Promise<Perm>
}
let dir: Dir | null = null

export const folderSupported = () => typeof window !== 'undefined' && 'showDirectoryPicker' in window

async function folderHandle(ask = false): Promise<Dir | null> {
  if (!dir) return null
  try {
    let p = (await dir.queryPermission?.({ mode: 'readwrite' })) ?? 'granted'
    if (p !== 'granted' && ask) p = (await dir.requestPermission?.({ mode: 'readwrite' })) ?? 'denied'
    const ok = p === 'granted'
    if (state.folder?.ok !== ok || state.folder?.name !== dir.name) set({ folder: { name: dir.name, ok } })
    return ok ? dir : null
  } catch { return null }
}

/** 창을 연 뒤 — 지난번에 고른 폴더를 불러온다(허락은 단추를 누를 때 다시) */
async function loadFolder(): Promise<void> {
  const h = await tx<Dir>(['meta'], 'readonly', (t) => t.objectStore('meta').get('folder'))
  if (!h) return
  dir = h
  if (await folderHandle(false)) void saveWaiting()
}

/** 「폴더 고르기」 — 단추를 누른 때만(크롬이 그때만 창을 연다) */
export async function pickFolder(): Promise<void> {
  const pick = (window as unknown as { showDirectoryPicker: (o: object) => Promise<Dir> }).showDirectoryPicker
  try {
    const h = await pick({ id: 'booth-screen-rec', mode: 'readwrite', startIn: 'videos' })
    dir = h
    await tx(['meta'], 'readwrite', (t) => { t.objectStore('meta').put(h, 'folder') })
    set({ folder: { name: h.name, ok: true }, error: '' })
    void saveWaiting()
  } catch (cause) {
    if ((cause as { name?: string })?.name === 'AbortError') return
    set({ error: `폴더를 고르지 못했어요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}. 다른 폴더를 골라 주세요.` })
  }
}

/** 「다시 허용」 · 녹화 시작 단추에서 — 창을 새로 열면 크롬이 한 번 더 묻는다 */
export async function allowFolder(): Promise<boolean> {
  const ok = !!(await folderHandle(true))
  if (ok) void saveWaiting()
  return ok
}

/** 이름이 겹치면 뒤에 -2, -3 */
async function freeName(d: Dir, name: string): Promise<string> {
  const dot = name.lastIndexOf('.')
  for (let i = 1; i < 50; i++) {
    const n = i === 1 ? name : `${name.slice(0, dot)}-${i}${name.slice(dot)}`
    try { await d.getFileHandle(n) } catch { return n }
  }
  return `${name.slice(0, dot)}-${Date.now()}${name.slice(dot)}`
}

let saveChain: Promise<unknown> = Promise.resolve()
/** 끝난 편 하나를 폴더에 — 다 쓰고 크기가 맞으면 브라우저 사본을 지운다 */
function saveToFolder(id: string): Promise<unknown> {
  saveChain = saveChain.then(async () => {
    const d = await folderHandle(false)
    if (!d) return
    const rec = await getRec(id)
    if (!rec || rec.saved || rec.endedAt == null) return
    set({ saving: id })
    try {
      const parts = await chunksOf(id)
      const size = parts.reduce((n, b) => n + b.size, 0)
      if (!size) return
      const name = await freeName(d, recordingName(rec))
      const fh = await d.getFileHandle(name, { create: true })
      const w = await fh.createWritable()
      try { for (const b of parts) await w.write(b) } catch (cause) { await w.abort().catch(() => {}); throw cause }
      await w.close()
      const written = (await fh.getFile()).size
      if (written !== size) throw new Error(`크기가 달라요(${written}/${size})`)
      await putRec({ ...rec, saved: name, gone: true })
      await dropChunks(id)
    } catch (cause) {
      console.warn('[desk-rec] 폴더 저장 실패', cause)
      set({ error: `폴더에 저장하지 못했어요 — 이 브라우저에는 남아 있어요. 「받기」로 받거나 폴더를 다시 골라 주세요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}.` })
    } finally {
      set({ saving: null })
      bump()
    }
  })
  return saveChain
}

/** 폴더에 아직 안 쓴 끝난 편들을 차례대로(오래된 것부터) */
export async function saveWaiting(): Promise<void> {
  if (!(await folderHandle(false))) return
  const all = await listRecordings().catch(() => [] as Recording[])
  for (const r of all.reverse()) if (!r.saved && r.endedAt != null && r.id !== state.current?.id) await saveToFolder(r.id)
}

// ───────── 늘 이어지는 녹화 흐름 ─────────
// 12/16 현장: 녹화가 15~20초마다 새 편으로 쪼개졌다. 받는 영상 크기가 오르내리거나(와이파이) 연결이 잠깐 다시 걸려 받는 흐름이 바뀔 때마다 녹화기를 새로 켰기 때문.
// 녹화기는 한 번 켜면 그대로 두고, 그 앞의 「판」만 갈아 끼운다 —
//   영상: 받은 장면을 한 장씩 1920×1080 판에 다시 그려(모자라면 검은 띠) 내보낸다(크롬 MediaStreamTrackProcessor → MediaStreamTrackGenerator, 뒤 탭에서도 돈다).
//         흐름이 바뀌면 읽는 쪽만 새 흐름으로. 그사이 몇 초는 마지막 장면이 멈춰 있다. 시각은 이쪽 시계로 매겨 흐름이 바뀌어도 거꾸로 가지 않게.
//   소리: 오디오 판(WebAudio)에 받은 소리를 이어 붙인다 — 끊긴 동안은 조용한 소리.
const OUT_W = 1920, OUT_H = 1080
type FrameLike = { displayWidth: number; displayHeight: number; close: () => void }
interface Pipe { stream: MediaStream; feed: (src: MediaStream | null) => void; stop: () => void }
function makePipe(): Pipe | null {
  const w = window as unknown as {
    MediaStreamTrackProcessor?: new (o: { track: MediaStreamTrack }) => { readable: ReadableStream<FrameLike> }
    MediaStreamTrackGenerator?: new (o: { kind: 'video' }) => MediaStreamTrack & { writable: WritableStream<unknown> }
    VideoFrame?: new (src: OffscreenCanvas, o: { timestamp: number }) => { close: () => void }
    AudioContext?: typeof AudioContext
  }
  if (!w.MediaStreamTrackProcessor || !w.MediaStreamTrackGenerator || !w.VideoFrame || !w.AudioContext || typeof OffscreenCanvas === 'undefined') return null
  try {
    const VF = w.VideoFrame, Proc = w.MediaStreamTrackProcessor
    const gen = new w.MediaStreamTrackGenerator({ kind: 'video' })
    const writer = gen.writable.getWriter()
    const cv = new OffscreenCanvas(OUT_W, OUT_H), g = cv.getContext('2d')!
    g.fillStyle = '#000'
    g.fillRect(0, 0, OUT_W, OUT_H)
    const ac = new w.AudioContext()
    void ac.resume().catch(() => {})
    const dest = ac.createMediaStreamDestination()
    let alive = true, last = '', reader: ReadableStreamDefaultReader<FrameLike> | null = null, node: MediaStreamAudioSourceNode | null = null
    let vTrack: MediaStreamTrack | null = null, aTrack: MediaStreamTrack | null = null
    const t0 = performance.now()
    const pump = async (r: ReadableStreamDefaultReader<FrameLike>) => {
      while (alive && reader === r) {
        const { value: f, done } = await r.read().catch(() => ({ value: undefined, done: true }))
        if (done || !f) break
        if (reader !== r) { f.close(); break }
        try {
          const k = Math.min(OUT_W / f.displayWidth, OUT_H / f.displayHeight), dw = Math.round(f.displayWidth * k), dh = Math.round(f.displayHeight * k)
          const size = `${dw}x${dh}`
          if (size !== last) g.fillRect(0, 0, OUT_W, OUT_H)
          last = size
          g.drawImage(f as unknown as CanvasImageSource, (OUT_W - dw) / 2, (OUT_H - dh) / 2, dw, dh)
          f.close()
          await writer.write(new VF(cv, { timestamp: Math.round((performance.now() - t0) * 1000) }))
        } catch (cause) { try { f.close() } catch { /* 이미 닫힘 */ } if (alive) console.warn('[desk-rec] 장면 다시 그리기 실패', cause) }
      }
    }
    return {
      stream: new MediaStream([gen, ...dest.stream.getAudioTracks()]),
      feed(src) {
        const v = src?.getVideoTracks()[0] ?? null, a = src?.getAudioTracks()[0] ?? null
        if (v !== vTrack) {
          vTrack = v
          const old = reader
          reader = v ? new Proc({ track: v }).readable.getReader() : null
          void old?.cancel().catch(() => {})
          if (reader) void pump(reader)
        }
        if (a !== aTrack) {
          aTrack = a
          try { node?.disconnect() } catch { /* 이미 끊김 */ }
          node = a ? ac.createMediaStreamSource(new MediaStream([a])) : null
          node?.connect(dest)
          void ac.resume().catch(() => {})
        }
      },
      stop() {
        alive = false
        const r = reader
        reader = null
        void r?.cancel().catch(() => {})
        try { node?.disconnect() } catch { /* 이미 끊김 */ }
        gen.stop()
        void ac.close().catch(() => {})
      },
    }
  } catch (cause) {
    console.warn('[desk-rec] 이어지는 녹화를 못 해요 — 받은 그대로 녹화', cause)
    return null
  }
}

// ───────── 녹화기 ─────────
let recorder: MediaRecorder | null = null
let source: MediaStream | null = null
/** 녹화를 켠 동안의 판 — 있으면 받는 흐름이 바뀌어도 녹화기는 그대로 */
let pipe: Pipe | null = null
let splitTimer = 0
/** 조각 쓰기를 차례대로 — 끝을 적기 전에 마지막 조각까지 다 쓰게 */
let writing: Promise<unknown> = Promise.resolve()

export function recordSupported(): boolean {
  return typeof window !== 'undefined' && typeof MediaRecorder !== 'undefined' && typeof indexedDB !== 'undefined'
}

/** 받는 부스 화면이 바뀌었다(없으면 null). 판이 있으면 갈아 끼우기만, 없으면(옛 브라우저) 이 편을 닫고 새 편 */
export function setRecordSource(stream: MediaStream | null) {
  if (stream === source) return
  source = stream
  if (pipe) {
    pipe.feed(stream)
    if (state.want && stream && !recorder) void beginSegment(pipe.stream)
    return
  }
  void (async () => {
    await endSegment()
    if (state.want && source === stream && stream) await beginSegment(stream)
  })()
}

/** 받는 영상 크기가 바뀌었다 — mp4 녹화는 크기가 바뀐 데서부터 깨지므로 이 편을 닫고 새 편으로 */
export function splitRecording() {
  if (!recorder || !source || pipe) return
  const s = source
  void (async () => { await endSegment(); if (state.want && source === s) await beginSegment(s) })()
}

export async function startRecording(): Promise<void> {
  if (state.want) return
  set({ want: true, error: '' })
  // 단추를 누른 때 만든다(소리 판은 누른 때만 켜진다)
  pipe ??= makePipe()
  pipe?.feed(source)
  if (source) await beginSegment(pipe?.stream ?? source)
}

export async function stopRecording(): Promise<void> {
  set({ want: false })
  await endSegment()
  pipe?.stop()
  pipe = null
}

/** 새 편을 연다. swap = 지금 편을 끊김 없이 이어받는다(새 녹화기를 먼저 켜고 옛 녹화기를 끈다) */
async function beginSegment(s: MediaStream, swap = false) {
  if ((recorder && !swap) || !s.getVideoTracks().some((t) => t.readyState === 'live')) return
  try {
    const mime = MIMES.find((m) => MediaRecorder.isTypeSupported(m)) ?? ''
    const r = new MediaRecorder(s, { ...(mime ? { mimeType: mime } : {}), videoBitsPerSecond: 6_000_000, audioBitsPerSecond: 128_000 })
    const now = Date.now()
    const rec: Recording = { id: `rec-${now}`, startedAt: now, lastAt: now, endedAt: null, bytes: 0, mime: r.mimeType || mime || 'video/webm' }
    let seq = 0
    await putRec(rec)
    r.ondataavailable = (e) => {
      if (!e.data.size) return
      const n = seq++, at = Date.now(), size = e.data.size
      writing = writing.then(() => tx(['recs', 'chunks'], 'readwrite', (t) => {
        t.objectStore('chunks').add({ rec: rec.id, seq: n, blob: e.data })
        rec.lastAt = at
        rec.bytes += size
        t.objectStore('recs').put({ ...rec })
        if (state.current?.id === rec.id) set({ current: { ...rec } })
      })).catch((cause) => { console.warn('[desk-rec] 조각 저장 실패', cause); set({ error: '녹화 조각을 저장하지 못했어요 — 이 노트북의 저장 공간을 확인해 주세요.' }) })
    }
    r.onstop = () => {
      writing = writing.then(() => putRec({ ...rec, endedAt: Date.now() })).catch(() => {}).finally(() => {
        if (state.current?.id === rec.id) set({ current: null })
        bump()
        void saveToFolder(rec.id)
      })
    }
    r.onerror = () => { if (recorder === r) void endSegment() }
    const old = recorder
    recorder = r
    r.start(CHUNK_MS)
    set({ current: rec, error: '' })
    if (old && old.state !== 'inactive') old.stop()
    window.clearTimeout(splitTimer)
    splitTimer = window.setTimeout(() => { if (recorder === r && state.want && (pipe ? pipe.stream === s : source === s)) void beginSegment(s, true) }, SPLIT_MS)
    bump()
  } catch (cause) {
    set({ error: `녹화를 시작하지 못했어요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}.` })
  }
}

async function endSegment() {
  window.clearTimeout(splitTimer)
  const r = recorder
  recorder = null
  if (r && r.state !== 'inactive') r.stop()
  await writing
}

/** 화면을 새로 연 뒤 — 끝을 못 적고 꺼진 녹화는 마지막 조각 시각을 끝으로, 지난번 폴더를 불러와 남은 것을 폴더에 */
export async function closeLeftovers(): Promise<void> {
  try {
    const all = await listRecordings()
    const open = all.filter((r) => r.endedAt == null && r.id !== state.current?.id)
    if (open.length) {
      await tx(['recs'], 'readwrite', (t) => { for (const r of open) t.objectStore('recs').put({ ...r, endedAt: r.lastAt }) })
      bump()
    }
    await loadFolder()
  } catch { /* 저장소를 못 열면 목록 화면이 알린다 */ }
}
