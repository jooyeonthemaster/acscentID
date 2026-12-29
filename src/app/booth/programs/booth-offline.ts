'use client'
// 부스 화면 사본(서비스 워커 public/booth-offline-sw.js) 등록 — 롯데 cine SALON 전용 앱에서만 부른다(ProgramApp, 2026-12-30).
// 등록한 그 화면은 아직 사본이 없다(워커가 늦게 붙음) → 지금 화면 주소와 이미 받은 코드 · 그림을 한 번 더 받아 사본으로 채운다.
// 그 뒤로는 워커가 받는 것마다 사본을 남기므로 손님 한 번(촬영 · 결과 · 인화)을 지나면 화면 전부가 기기에 있다.
import { getBoothShell } from '@/lib/photobooth/booth-shell'

const SW = '/booth-offline-sw.js'
let started = false

export function registerBoothOffline(): void {
  if (started || typeof navigator === 'undefined' || !('serviceWorker' in navigator) || !getBoothShell()) return
  started = true
  void (async () => {
    try {
      await navigator.serviceWorker.register(SW, { scope: '/booth' })
      await navigator.serviceWorker.ready
      if (navigator.serviceWorker.controller) return // 이미 붙어 있던 화면 — 받은 것은 모두 사본에 있다
      const urls = new Set<string>([location.href])
      for (const e of performance.getEntriesByType('resource') as PerformanceResourceTiming[]) {
        const u = new URL(e.name)
        if (u.origin === location.origin && !u.pathname.startsWith('/api/') && !/\.(mp4|webm|mp3|m4a|wav|ogg)$/i.test(u.pathname)) urls.add(u.href)
      }
      const cache = await caches.open('booth-offline-v1')
      for (const url of urls) {
        try {
          const res = await fetch(url, { cache: 'no-store', credentials: 'same-origin' })
          if (res.ok && res.status === 200 && !res.redirected) {
            await cache.put(url, res.clone())
            if (url === location.href) await cache.put('/__booth-offline-shell', res)
          }
        } catch { /* 하나 못 받아도 나머지 */ }
      }
    } catch (error) {
      console.warn('[booth-offline]', error instanceof Error ? error.message : error)
    }
  })()
}
