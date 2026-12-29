// 부스 오프라인 사본(서비스 워커) — 롯데시네마 cine SALON 전용 앱만 등록한다(ProgramApp, 2026-12-30 사용자 「인터넷이 끊겨도 로컬에서 AI 없이 결과가 랜덤으로 들어가서 동작」).
//   · 화면 주소(/booth?…): 인터넷이 되면 늘 새로 받고(받은 것을 사본으로 둠), 안 되면 마지막 사본으로 연다 — 끊긴 채 PC 를 켜도 부스가 뜬다
//   · /_next/static(이름에 해시가 든 코드 · 글꼴): 한 번 받으면 사본부터
//   · 그 밖 같은 곳 GET(그림 · 모델 등): 인터넷 먼저, 안 되면 사본
//   · /api · POST · 영상 · 소리(Range 요청, 기기 보관 kept-files 가 따로 맡음)는 건드리지 않는다
// 인터넷이 되는 동안의 동작은 그대로다(늘 서버 것을 먼저 쓴다). 지우려면 이 파일을 self.registration.unregister() 하는 판으로 바꿔 배포한다.
const CACHE = 'booth-offline-v1'
const NET_TIMEOUT_MS = 8000
/** 마지막으로 연 화면 — 주소(물음표 뒤)가 조금 달라도 이것으로 연다 */
const SHELL_KEY = '/__booth-offline-shell'

self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) if (key.startsWith('booth-offline-') && key !== CACHE) await caches.delete(key)
    await self.clients.claim()
  })())
})

// 화면 주소 요청(navigate)은 RequestInit 을 붙여 다시 만들 수 없다 — 끊지 않고 경주만 시킨다
function withTimeout(request) {
  let t
  const late = new Promise((_, reject) => { t = setTimeout(() => reject(new Error('timeout')), NET_TIMEOUT_MS) })
  return Promise.race([fetch(request), late]).finally(() => clearTimeout(t))
}
// 넘겨받은(redirected) 응답은 화면 주소에 다시 쓰면 오류가 난다 — 두지 않는다
const keepable = (res) => res && res.ok && res.status === 200 && res.type === 'basic' && !res.redirected

async function navigate(request) {
  const cache = await caches.open(CACHE)
  try {
    const res = await withTimeout(request)
    if (keepable(res)) {
      const copy = res.clone()
      await cache.put(request, copy.clone())
      await cache.put(SHELL_KEY, copy)
    }
    return res
  } catch (error) {
    const hit = (await cache.match(request)) || (await cache.match(SHELL_KEY))
    if (hit) return hit
    throw error
  }
}

async function cacheFirst(request) {
  const cache = await caches.open(CACHE)
  const hit = await cache.match(request)
  if (hit) return hit
  const res = await fetch(request)
  if (keepable(res)) await cache.put(request, res.clone())
  return res
}

async function networkFirst(request) {
  const cache = await caches.open(CACHE)
  try {
    const res = await withTimeout(request)
    if (keepable(res)) await cache.put(request, res.clone())
    return res
  } catch (error) {
    const hit = await cache.match(request)
    if (hit) return hit
    throw error
  }
}

self.addEventListener('fetch', (event) => {
  const request = event.request
  if (request.method !== 'GET' || request.headers.has('range')) return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin || url.pathname.startsWith('/api/')) return
  if (/\.(mp4|webm|mp3|m4a|wav|ogg)$/i.test(url.pathname)) return
  if (request.mode === 'navigate') return event.respondWith(navigate(request))
  if (url.pathname.startsWith('/_next/static/')) return event.respondWith(cacheFirst(request))
  event.respondWith(networkFirst(request))
})
