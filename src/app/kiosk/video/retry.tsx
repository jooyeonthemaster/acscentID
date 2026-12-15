'use client'
/* eslint-disable @next/next/no-img-element -- 장면 그림(최적화할 원격 그림이 아니다) */

// 영상판 그림 · 영상 다시 받기(2026-12-15 주거복지대전 설치 날 현장 — ROOM! 첫 화면이 검고 왼쪽 위에 깨진 그림 아이콘).
// 행사장 인터넷이 잠깐 끊기면 페이지는 떠 있는데 장면 그림 · 길잡이 영상만 못 받은 채로 남았다. 브라우저는 실패한 그림을 다시 받지 않는다.
//   - 못 받으면 2 · 4 · 8초, 그다음은 15초마다 다시 받는다(주소 끝 ?r=N — 같은 주소면 브라우저가 다시 받지 않는다).
//   - 못 받은 그림은 다시 받을 때까지 숨긴다(깨진 그림 아이콘이 안 보이게).

import { useEffect, useRef, useState, type ImgHTMLAttributes, type RefObject } from 'react'

/** n 번째 실패 뒤 기다릴 시간 */
export const retryDelay = (n: number) => [2000, 4000, 8000][n] ?? 15000

const withTry = (src: string, n: number) => (n ? `${src}${src.includes('?') ? '&' : '?'}r=${n}` : src)

/**
 * 그림 · 영상 한 칸의 다시 받기 — url 을 src 에, onError · onLoad 를 그 요소의 오류 · 받음(영상은 onLoadedData)에 단다.
 * hidden: 한 번 실패한 뒤 아직 못 받았다(깨진 아이콘이 보이지 않게 숨긴다). n: 다시 받은 횟수(바뀌면 영상을 다시 튼다)
 */
export function useRetry(src: string) {
  const [s, set] = useState<{ src: string; n: number; phase: 'wait' | 'load' | 'ok' } | null>(null)
  const mine = s?.src === src ? s : null
  const n = mine?.n ?? 0
  const waiting = mine?.phase === 'wait'
  useEffect(() => {
    if (!waiting) return
    const id = window.setTimeout(() => set({ src, n: n + 1, phase: 'load' }), retryDelay(n))
    return () => window.clearTimeout(id)
  }, [waiting, src, n])
  return {
    url: withTry(src, n),
    n,
    hidden: Boolean(mine && mine.phase !== 'ok'),
    // 같은 실패를 여러 번 알려도 기다리는 시간을 처음부터 다시 세지 않는다
    onError: () => set((x) => (x && x.src === src && x.n === n && x.phase === 'wait' ? x : { src, n, phase: 'wait' })),
    onLoad: () => set((x) => (x && x.src === src && x.phase !== 'ok' ? { ...x, phase: 'ok' } : x)),
  }
}

/**
 * 실패 신호를 놓쳐도 — 요소가 화면에 붙기 전(React 가 귀를 대기 전)에 실패하면 error 이벤트가 오지 않는다(2026-12-15 끊긴 인터넷 흉내로 확인:
 * 영상이 error 코드 4 로 멈춘 채 다시 받지 않았다). 1초마다 요소 상태를 직접 본다
 */
export function useFailWatch<T extends HTMLElement>(ref: RefObject<T | null>, failed: (el: T) => boolean, r: { url: string; onError: () => void }) {
  const onError = useRef(r.onError)
  useEffect(() => { onError.current = r.onError })
  useEffect(() => {
    const look = () => { const el = ref.current; if (el && failed(el)) onError.current() }
    look()
    const id = window.setInterval(look, 1000)
    return () => window.clearInterval(id)
  }, [ref, failed, r.url])
}
const imgFailed = (i: HTMLImageElement) => Boolean(i.getAttribute('src')) && i.complete && i.naturalWidth === 0
/** 영상 — 받기 실패(error) */
export const videoFailed = (v: HTMLVideoElement) => Boolean(v.error)

/** 못 받으면 숨기고 다시 받는 그림 — 장면 그림(영상 아래 바탕) */
export function RetryImg({ src, alt, style, ...rest }: Omit<ImgHTMLAttributes<HTMLImageElement>, 'src' | 'alt' | 'onError' | 'onLoad'> & { src: string; alt: string }) {
  const r = useRetry(src)
  const ref = useRef<HTMLImageElement>(null)
  useFailWatch(ref, imgFailed, r)
  return <img {...rest} ref={ref} alt={alt} src={r.url} style={r.hidden ? { ...style, visibility: 'hidden' } : style} onError={r.onError} onLoad={r.onLoad} />
}

/** 미리 받기 — 못 받으면 조금 기다렸다가 다시(최대 6번, 1분쯤). 끊긴 동안 다음 파일로 줄줄이 실패하며 넘어가지 않는다.
 *  주소는 그대로(fetch 는 실패를 캐시하지 않는다 — 받아 두면 같은 주소의 영상이 그 캐시를 쓴다) */
export async function fetchRetry(url: string, tries = 6): Promise<void> {
  for (let n = 0; n < tries; n++) {
    const ok = await fetch(url).then((r) => (r.ok ? r.blob().then(() => true) : false)).catch(() => false)
    if (ok) return
    await new Promise((done) => window.setTimeout(done, retryDelay(n)))
  }
}
