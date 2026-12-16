'use client'

// 원격 조종 노트북(맥)의 화면 녹화 — 2026-12-16 SBS 로봇 쇼.
// 처음엔 부스 화면을 실시간으로 받아 노트북이 녹화했는데, 와이파이에서 직접 연결이 자꾸 끊겨 중계로 넘어가며 녹화가 끊겼다.
// 사용자: 「기기 로컬 저장소에 저장하고, 그걸 업로드해서 내 맥에서 볼 수 있게」 → 부스가 직접 녹화해 30초 토막으로 올리고(booth-record.ts),
//   이 노트북은 저장소 목록(/api/booth/screen-rec)을 보고 토막을 이어 한 파일로 본다 · 받는다 · 지운다.
//   저장 폴더(크롬 폴더 접근)를 한 번 고르면, 다 올라온(끝난) 녹화를 그 폴더에 mp4 로 저절로 내려받는다.
//   목록을 볼 열쇠는 부스가 원격 연결로 알려 준다 — 이 노트북에 적어 두어 부스가 꺼져 있어도 목록을 본다.

import { useSyncExternalStore } from 'react'

export interface CloudPart { n: number; size: number; url: string }
export interface CloudRec {
  id: string
  startedAt: number
  parts: CloudPart[]
  bytes: number
  /** 끝 표시(다 올라왔다) */
  end: { endedAt: number; parts: number } | null
  updatedAt: number
}

export interface DeskRecState {
  key: string
  recs: CloudRec[] | null
  /** 폴더에 저장한 것 — 녹화 번호 → 파일 이름 */
  saved: Record<string, string>
  saving: string | null
  error: string
  folder: { name: string; ok: boolean } | null
}

const KEY_STORE = 'robot-show-rec-key'
const PREFIX = 'robot-show'
let state: DeskRecState = { key: '', recs: null, saved: {}, saving: null, error: '', folder: null }
const subs = new Set<() => void>()
const set = (patch: Partial<DeskRecState>) => { state = { ...state, ...patch }; subs.forEach((f) => f()) }

export function useDeskRec(): DeskRecState {
  return useSyncExternalStore((f) => { subs.add(f); return () => { subs.delete(f) } }, () => state, () => state)
}

/** 녹화 길이(ms) — 녹화 중이면 마지막으로 올라온 때까지 */
export const recLength = (r: CloudRec) => (r.end?.endedAt ?? r.updatedAt) - r.startedAt
/** 끝났고 토막이 다 왔나 */
export const recComplete = (r: CloudRec) => !!r.end && r.parts.length >= r.end.parts

/** 파일 이름 — robot-show-2026-12-16_14-03-22.mp4 */
export function recordingName(r: CloudRec): string {
  const d = new Date(r.startedAt), p = (n: number) => String(n).padStart(2, '0')
  return `${PREFIX}-${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}_${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}.mp4`
}

// ───────── 이 노트북 저장소(폴더 · 저장한 것) ─────────
let dbp: Promise<IDBDatabase> | null = null
function db(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const req = indexedDB.open('booth-screen-rec-desk', 1)
    req.onupgradeneeded = () => { req.result.createObjectStore('meta') }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => { dbp = null; reject(req.error) }
  })
  return dbp
}
const meta = {
  get: <T>(k: string) => db().then((d) => new Promise<T | undefined>((res, rej) => { const r = d.transaction('meta').objectStore('meta').get(k); r.onsuccess = () => res(r.result as T | undefined); r.onerror = () => rej(r.error) })),
  put: (k: string, v: unknown) => db().then((d) => new Promise<void>((res, rej) => { const t = d.transaction('meta', 'readwrite'); t.objectStore('meta').put(v, k); t.oncomplete = () => res(); t.onerror = () => rej(t.error) })),
}

/** 부스가 알려 준 열쇠 — 바뀌면 적어 두고 목록을 새로 */
export function setKey(key: string | undefined) {
  if (!key || !/^[a-z0-9]{24}$/.test(key) || key === state.key) return
  try { localStorage.setItem(KEY_STORE, key) } catch { /* 사생활 모드 */ }
  set({ key, recs: null })
  void refresh()
}

let started = false
/** 화면을 연 뒤 한 번 — 적어 둔 열쇠 · 폴더 · 저장한 것을 불러오고 15초마다 목록을 새로 */
export function startDeskRec() {
  if (started || typeof window === 'undefined') return
  started = true
  try { const k = localStorage.getItem(KEY_STORE); if (k && /^[a-z0-9]{24}$/.test(k)) set({ key: k }) } catch { /* 없음 */ }
  void (async () => {
    try {
      set({ saved: (await meta.get<Record<string, string>>('saved')) ?? {} })
      const h = await meta.get<Dir>('folder')
      if (h) { dir = h; await folderHandle(false) }
    } catch { /* 저장소를 못 열면 폴더 저장만 안 된다 */ }
    void refresh()
  })()
  window.setInterval(() => { void refresh() }, 15_000)
}

// ───────── 저장소 목록 ─────────
let loading: Promise<void> | null = null
export function refresh(): Promise<void> {
  if (!state.key) return Promise.resolve()
  loading ??= (async () => {
    try {
      const res = await fetch(`/api/booth/screen-rec?key=${state.key}`, { cache: 'no-store' })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data?.error ?? `목록 ${res.status}`)
      set({ recs: data.recs as CloudRec[], error: state.error.startsWith('녹화 목록') ? '' : state.error })
      void saveWaiting()
    } catch (cause) {
      set({ error: `녹화 목록을 읽지 못했어요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}.` })
    } finally { loading = null }
  })()
  return loading
}

/** 토막 주소는 1시간짜리 — 받기 전에 목록을 새로 받아 새 주소로 */
async function freshRec(r: CloudRec): Promise<CloudRec> {
  await refresh()
  return state.recs?.find((x) => x.id === r.id) ?? r
}

/** 녹화 한 편을 파일 하나로 — 토막을 차례대로 받아 잇는다 */
export async function recordingBlob(r: CloudRec, onProgress?: (ratio: number) => void): Promise<Blob> {
  const fresh = await freshRec(r)
  const parts: Blob[] = []
  const total = fresh.bytes || 1
  let got = 0
  for (const p of [...fresh.parts].sort((a, b) => a.n - b.n)) {
    const res = await fetch(p.url)
    if (!res.ok) throw new Error(`토막 ${p.n} 받기 ${res.status}`)
    const b = await res.blob()
    parts.push(b)
    got += b.size
    onProgress?.(got / total)
  }
  return new Blob(parts, { type: 'video/mp4' })
}

/** 저장소에서 지운다 — 폴더에 받아 둔 파일은 그대로 */
export async function deleteRecording(r: CloudRec): Promise<void> {
  const res = await fetch('/api/booth/screen-rec', { method: 'DELETE', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ key: state.key, rec: r.id }) })
  if (!res.ok) throw new Error('지우지 못했어요')
  set({ recs: state.recs?.filter((x) => x.id !== r.id) ?? null })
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

/** 「폴더 고르기」 — 단추를 누른 때만(크롬이 그때만 창을 연다) */
export async function pickFolder(): Promise<void> {
  const pick = (window as unknown as { showDirectoryPicker: (o: object) => Promise<Dir> }).showDirectoryPicker
  try {
    const h = await pick({ id: 'booth-screen-rec', mode: 'readwrite', startIn: 'videos' })
    dir = h
    await meta.put('folder', h)
    set({ folder: { name: h.name, ok: true }, error: '' })
    void saveWaiting()
  } catch (cause) {
    if ((cause as { name?: string })?.name === 'AbortError') return
    set({ error: `폴더를 고르지 못했어요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}. 다른 폴더를 골라 주세요.` })
  }
}

/** 「다시 허용」 — 창을 새로 열면 크롬이 한 번 더 묻는다 */
export async function allowFolder(): Promise<boolean> {
  const ok = !!(await folderHandle(true))
  if (ok) void saveWaiting()
  return ok
}

async function freeName(d: Dir, name: string): Promise<string> {
  const dot = name.lastIndexOf('.')
  for (let i = 1; i < 50; i++) {
    const n = i === 1 ? name : `${name.slice(0, dot)}-${i}${name.slice(dot)}`
    try { await d.getFileHandle(n) } catch { return n }
  }
  return `${name.slice(0, dot)}-${Date.now()}${name.slice(dot)}`
}

let saveChain: Promise<unknown> = Promise.resolve()
/** 다 올라온 녹화를 폴더에 — 토막을 차례대로 받아 바로 파일에 쓴다 */
function saveToFolder(r: CloudRec): Promise<unknown> {
  saveChain = saveChain.then(async () => {
    const d = await folderHandle(false)
    if (!d || state.saved[r.id] || !recComplete(r)) return
    set({ saving: r.id })
    let name = ''
    try {
      const fresh = await freshRec(r)
      name = await freeName(d, recordingName(fresh))
      const fh = await d.getFileHandle(name, { create: true })
      const w = await fh.createWritable()
      let size = 0
      try {
        for (const p of [...fresh.parts].sort((a, b) => a.n - b.n)) {
          const res = await fetch(p.url)
          if (!res.ok) throw new Error(`토막 ${p.n} 받기 ${res.status}`)
          const b = await res.blob()
          size += b.size
          await w.write(b)
        }
      } catch (cause) { await w.abort().catch(() => {}); throw cause }
      await w.close()
      if ((await fh.getFile()).size !== size) throw new Error('받은 크기가 달라요')
      const saved = { ...state.saved, [r.id]: name }
      await meta.put('saved', saved)
      set({ saved })
    } catch (cause) {
      console.warn('[desk-rec] 폴더 저장 실패', cause)
      if (name) await d.removeEntry(name).catch(() => {})
      set({ error: `폴더에 저장하지 못했어요 — 저장소에는 남아 있어요. 「받기」로 받아 주세요${cause instanceof Error && cause.message ? ` (${cause.message})` : ''}.` })
    } finally { set({ saving: null }) }
  })
  return saveChain
}

let sweeping = false
/** 폴더에 아직 안 받은 끝난 녹화들(오래된 것부터) */
export async function saveWaiting(): Promise<void> {
  if (sweeping || !state.recs || !(await folderHandle(false))) return
  sweeping = true
  try { for (const r of [...state.recs].reverse()) if (recComplete(r) && !state.saved[r.id]) await saveToFolder(r) } finally { sweeping = false }
}
