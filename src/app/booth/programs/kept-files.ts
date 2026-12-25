'use client'

// 고르기 부스(PICK_MODE — TONE! · SKIN! · IDOL!)의 장면 파일을 기기에 둔다(2026-12-25 사용자 지시: 인터넷이 끊기면 나오는 검은 화면을 조사해 고쳐라).
//   까닭 — public 파일은 max-age=0 이라, 이미 받은 것도 틀 때마다 서버에 다시 묻는다. 서버가 대답하지 않으면 길잡이 영상도 장소 그림도
//   안 나와서, 장면이 바뀔 때마다 단추 없는 검은 화면이 12초(IDOL! 18초)씩 이어졌다.
//   그래서 파일을 보관함(Cache Storage)에 두고 blob 주소로 쓴다 — 서버에 묻지 않는다. 앱을 껐다 켜거나 새 배포로 화면이 다시 열려도
//   남아 있다(부스 앱은 켤 때 HTTP 캐시만 비운다). 켤 때 한 번 서버 것과 같은지(ETag) 보고, 바뀐 파일은 받아서 다음 장면부터 쓴다.
//   이 두 함수를 부르지 않는 화면(다른 프로그램 · 다른 행사 · 데모)에서는 keptUrl 이 받은 주소를 그대로 돌려준다 — 예전과 같다.

const STORE = 'booth-stage-files-v1'
/** 한 번에 받는 수 — 브라우저는 주소마다 6개까지만 같이 받는다. 바로 틀 영상의 자리를 남긴다 */
const LANES = 3
/** 이만큼 아무것도 안 오면 그만둔다 — 대답 없는 인터넷에 자리가 묶이지 않게 */
const STALL_MS = 20_000

/** 파일 주소 → 기기에 둔 것의 blob 주소 */
const kept = new Map<string, string>()
/** 기기에 둔 것이 서버의 어느 판인가 */
const etags = new Map<string, string>()
/** 이번에 켠 뒤 서버와 맞춰 본 파일 */
const checked = new Set<string>()
/** 먼저 받을 폴더 — 손님이 고른 프로그램 */
let first = ''

/** 기기에 둔 파일이면 그 주소, 아니면 받은 주소 그대로 */
export const keptUrl = (url: string): string => kept.get(url) ?? url
/** 이 폴더 파일부터 받는다 */
export const keepFirst = (dir: string) => { first = dir }

const openStore = async () => (typeof caches === 'undefined' ? null : await caches.open(STORE).catch(() => null))
async function hold(url: string, res: Response) {
  const etag = res.headers.get('etag')
  kept.set(url, URL.createObjectURL(await res.blob()))
  if (etag) etags.set(url, etag)
}

/** 보관함에 있는 파일을 꺼내 둔다 — 인터넷을 쓰지 않는다(켜자마자) */
export async function openKept(urls: string[]): Promise<void> {
  const store = await openStore()
  for (const url of urls) {
    const had = kept.has(url) ? undefined : await store?.match(url).catch(() => undefined)
    if (had) await hold(url, had).catch(() => undefined)
  }
}

/** 파일 하나를 몸통까지 받는다 — 서버 것이 그대로면 null */
async function download(url: string, etag: string | undefined): Promise<Response | null> {
  const stop = new AbortController()
  let timer = 0
  const alive = () => { window.clearTimeout(timer); timer = window.setTimeout(() => stop.abort(), STALL_MS) }
  alive()
  try {
    const res = await fetch(url, { cache: 'no-store', priority: 'low', signal: stop.signal, headers: etag ? { 'If-None-Match': etag } : {} })
    if (res.status === 304) return null
    if (!res.ok || !res.body) return Response.error()
    const parts: BlobPart[] = []
    const reader = res.body.getReader()
    for (let part = await reader.read(); !part.done; part = await reader.read()) { parts.push(part.value); alive() }
    return new Response(new Blob(parts), { headers: { 'content-type': res.headers.get('content-type') ?? '', etag: res.headers.get('etag') ?? '' } })
  } finally { window.clearTimeout(timer) }
}

let job: Promise<boolean> | null = null
/**
 * 파일들을 기기에 둔다 — 없는 것을 앞에서부터 서버에서 받고, 있던 것은 서버와 같은지 맞춰 본다.
 * 다 되면 true. 못 받은 것이 있으면 false — 다시 부르면 남은 것만 이어서 한다. 하는 중에 또 부르면 하던 것이 끝난 뒤에 한다
 */
export function keepFiles(urls: string[]): Promise<boolean> {
  const mine = (job ?? Promise.resolve(true)).then(() => run(urls)).catch(() => false)
  return (job = mine)
}

async function run(urls: string[]): Promise<boolean> {
  const todo = urls.filter((u) => !checked.has(u))
  await openKept(todo)
  const store = await openStore()
  const rest = [...todo.filter((u) => !kept.has(u)), ...todo.filter((u) => kept.has(u))]
  let ok = true, lost = false
  const lane = async () => {
    // 인터넷이 끊기면 거기서 멈춘다 — 파일마다 기다려 보지 않는다
    while (rest.length && !lost) {
      const hurry = rest.findIndex((u) => !kept.has(u) && u.startsWith(first))
      const [url] = rest.splice(Math.max(0, hurry), 1)
      try {
        const res = await download(url, kept.has(url) ? etags.get(url) : undefined)
        if (res && !res.ok) { ok = false; continue }
        if (res) { await store?.put(url, res.clone()).catch(() => undefined); await hold(url, res) }
        checked.add(url)
      } catch { lost = true }
    }
  }
  await Promise.all(Array.from({ length: LANES }, lane))
  return ok && !lost
}
