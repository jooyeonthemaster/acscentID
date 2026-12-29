'use client'

// 손님 결과 페이지(/booth/photo · /booth/video)를 neander.co.kr 이 품을 때(iframe, 2026-12-29~) — 이 페이지의 내용 높이를 바깥에 알린다.
// 바깥(neander 저장소 BoothResultFrame)은 iframe 을 그 높이로 늘려 페이지 하나처럼 내려가고 끝에 네안데르 바닥글이 보인다
// (2026-12-30 사용자 「QR 모바일 사이트에 왜 푸터가 없어」 — 화면 한 칸 iframe 안에서만 내려가 바닥글까지 못 갔다).
// 품었을 때는 화면 높이(svh)에 맞춘 크기를 고정 크기로 바꾼다 — iframe 이 늘어나면 svh 도 같이 커져 끝없이 늘어나지 않게.
import { useEffect } from 'react'

const ORIGINS = ['https://neander.co.kr', 'https://www.neander.co.kr']

export default function EmbedHeight() {
  useEffect(() => {
    if (window.parent === window) return
    const root = document.documentElement
    root.dataset.embed = '1'
    let last = 0
    const send = () => {
      const h = Math.ceil(document.body.getBoundingClientRect().height)
      if (Math.abs(h - last) < 2) return
      last = h
      // 받는 쪽이 운영 neander 가 아니면(미리보기 · 로컬) 아무 곳에나 — 높이 숫자만 보낸다
      const ref = document.referrer ? new URL(document.referrer).origin : '*'
      window.parent.postMessage({ type: 'acscent:height', h }, ORIGINS.includes(ref) ? ref : '*')
    }
    const ro = new ResizeObserver(send)
    ro.observe(document.body)
    window.addEventListener('load', send)
    send()
    return () => { ro.disconnect(); window.removeEventListener('load', send) }
  }, [])
  return (
    <style>{`
      html[data-embed] body { min-height: 0 !important; }
      html[data-embed] .min-h-svh, html[data-embed] .min-h-screen { min-height: 0 !important; }
      html[data-embed] .h-\\[58svh\\] { height: 520px !important; }
      html[data-embed] .max-h-\\[58svh\\] { max-height: 520px !important; }
    `}</style>
  )
}
