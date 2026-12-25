// 고르기 부스 장면 파일 보관(kept-files.ts) — 껐다 켬 · 끊김 · 대답 없음 · 바뀐 파일 · 서버 오류
import assert from 'node:assert/strict'
import path from 'node:path'
import { beforeEach, mock, test } from 'node:test'
import { buildSync } from 'esbuild'

type Kept = typeof import('../kept-files')

const code = buildSync({ entryPoints: [path.resolve('src/app/booth/programs/kept-files.ts')], bundle: true, format: 'cjs', write: false }).outputFiles[0].text
/** 앱을 껐다 켠 것 — 모듈을 새로 읽는다. 보관함(shelf)은 그대로 */
const boot = (): Kept => { const m = { exports: {} as Kept }; new Function('module', 'exports', code)(m, m.exports); return m.exports }

/** 서버에 있는 파일(주소 → 판 번호) · 기기 보관함 · 받으러 간 주소 */
let server: Map<string, number | 'broken'>
let shelf: Map<string, Response>
let asked: string[]
let net: 'on' | 'cut' | 'hang'

const text = async (k: Kept, url: string) => (await fetch(k.keptUrl(url))).text()
const URLS = ['/a/one.webp', '/a/move.mp4', '/b/two.webp', '/b/hi.mp4']
const realFetch = globalThis.fetch

beforeEach(() => {
  server = new Map(URLS.map((u) => [u, 1])); shelf = new Map(); asked = []; net = 'on'
  const g = globalThis as unknown as { window: unknown; caches: unknown; fetch: unknown }
  g.window = globalThis
  g.caches = { open: async () => ({ match: async (u: string) => shelf.get(u)?.clone(), put: async (u: string, r: Response) => { shelf.set(u, r) } }) }
  g.fetch = async (url: string, init?: RequestInit) => {
    if (url.startsWith('blob:')) return realFetch(url)
    asked.push(url)
    if (net === 'cut') throw new TypeError('Failed to fetch')
    if (net === 'hang') return new Promise((_, fail) => init!.signal!.addEventListener('abort', () => fail(new DOMException('aborted', 'AbortError'))))
    const v = server.get(url)
    if (v === 'broken') return new Response('oops', { status: 500 })
    const etag = `"${v}"`
    if (new Headers(init?.headers).get('if-none-match') === etag) return new Response(null, { status: 304 })
    return new Response(`${url} v${v}`, { headers: { etag, 'content-type': 'video/mp4' } })
  }
})

test('부르지 않은 화면은 받은 주소 그대로', () => {
  assert.equal(boot().keptUrl('/a/move.mp4'), '/a/move.mp4')
})

test('처음 켜면 모두 받아 두고, 인터넷 없이 다시 켜도 기기 것으로 나온다', async () => {
  const k = boot()
  assert.equal(await k.keepFiles(URLS), true)
  for (const u of URLS) { assert.match(k.keptUrl(u), /^blob:/); assert.equal(await text(k, u), `${u} v1`) }
  net = 'cut'
  const again = boot()
  assert.equal(await again.keepFiles(URLS), false) // 서버와 맞춰 보지는 못했다
  for (const u of URLS) assert.equal(await text(again, u), `${u} v1`)
})

test('다시 켜면 그대로인 파일은 받지 않고, 바뀐 파일만 새것으로', async () => {
  await boot().keepFiles(URLS)
  server.set('/b/hi.mp4', 2)
  const k = boot()
  assert.equal(await k.keepFiles(URLS), true)
  assert.equal(await text(k, '/b/hi.mp4'), '/b/hi.mp4 v2')
  assert.equal(await text(k, '/a/move.mp4'), '/a/move.mp4 v1')
  assert.equal(await shelf.get('/b/hi.mp4')!.clone().text(), '/b/hi.mp4 v2')
  // 다 맞춰 본 뒤에는 또 묻지 않는다
  asked = []
  assert.equal(await k.keepFiles(URLS), true)
  assert.deepEqual(asked, [])
})

test('끊기면 거기서 멈추고, 다시 부르면 남은 것만 이어서', async () => {
  const many = Array.from({ length: 40 }, (_, i) => `/a/${i}.mp4`)
  many.forEach((u) => server.set(u, 1))
  const k = boot()
  net = 'cut'
  assert.equal(await k.keepFiles(many), false)
  assert.ok(asked.length <= 3, `끊긴 채 ${asked.length}번 물었다`)
  net = 'on'; asked = []
  assert.equal(await k.keepFiles(many), true)
  assert.equal(asked.length, 40)
})

test('대답이 없으면 20초 뒤 그만둔다 — 기기에 있던 것은 처음부터 쓸 수 있다', async () => {
  await boot().keepFiles(URLS)
  net = 'hang'; asked = []
  mock.timers.enable({ apis: ['setTimeout'] })
  try {
    const k = boot()
    const done = k.keepFiles(URLS)
    while (asked.length < 3) await new Promise((r) => setImmediate(r))
    for (const u of URLS) assert.match(k.keptUrl(u), /^blob:/)
    mock.timers.tick(20_000)
    assert.equal(await done, false)
    assert.ok(asked.length <= 3)
  } finally { mock.timers.reset() }
})

test('서버가 파일 하나를 못 주어도 나머지는 받는다', async () => {
  server.set('/a/one.webp', 'broken')
  const k = boot()
  assert.equal(await k.keepFiles(URLS), false)
  assert.equal(k.keptUrl('/a/one.webp'), '/a/one.webp')
  for (const u of URLS.slice(1)) assert.match(k.keptUrl(u), /^blob:/)
  server.set('/a/one.webp', 1); asked = []
  assert.equal(await k.keepFiles(URLS), true)
  assert.deepEqual(asked, ['/a/one.webp'])
})

test('손님이 고른 프로그램 파일부터 받는다', async () => {
  const files = [...Array.from({ length: 9 }, (_, i) => `/a/${i}.mp4`), ...Array.from({ length: 3 }, (_, i) => `/b/${i}.mp4`)]
  files.forEach((u) => server.set(u, 1))
  const k = boot()
  k.keepFirst('/b')
  await k.keepFiles(files)
  assert.deepEqual(asked.slice(0, 3), ['/b/0.mp4', '/b/1.mp4', '/b/2.mp4'])
})
