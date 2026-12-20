'use client'

// 별내 카메라 칸 뒤 흐린 배경(2026-12-20 사용자 지시: 카메라 화면 쪽에 검정 여백이 웬만하면 없게).
// 카메라 · 찍은 사진 칸은 「찍히는 범위 그대로」(NEXT! · COLOR! 3:4 · NEWS! 16:9, 2026-12-07 「찍으면 잘리면서 커진다」 지적)라 칸 둘레가 검정 띠였다.
// 칸은 그대로 두고, 그 둘레를 같은 장면을 크게 흐리게 깐 그림으로 채운다 — 사진은 그 사진을, 실시간은 카메라 화면(video · DSLR canvas)을
// 아주 작은 캔버스(64px)에 초당 8번 옮겨 그려 CSS 로 키우고 흐린다(기기 부담 거의 없음).
// 놓을 자리(왼쪽 칸 · 카메라 칸)는 fg-backdrop.css 에서 프로그램마다 정한다.

import { useEffect, useRef } from 'react'
import './fg-backdrop.css'

const W = 64
const FPS = 8

export function FgBackdrop({ src, live, className }: {
  /** 찍은 사진 */
  src?: string | null
  /** 실시간 카메라 화면을 돌려준다(그때그때 찾는다 — 카메라가 늦게 붙어도 된다) */
  live?: () => HTMLVideoElement | HTMLCanvasElement | null
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  const liveRef = useRef(live)
  useEffect(() => { liveRef.current = live })
  const isLive = !src && Boolean(live)

  useEffect(() => {
    if (!isLive) return
    const canvas = ref.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const timer = window.setInterval(() => {
      const source = liveRef.current?.()
      if (!source) return
      const w = source instanceof HTMLVideoElement ? source.videoWidth : source.width
      const h = source instanceof HTMLVideoElement ? source.videoHeight : source.height
      if (!w || !h || (source instanceof HTMLVideoElement && source.readyState < 2)) return
      const height = Math.max(1, Math.round((W * h) / w))
      if (canvas.width !== W || canvas.height !== height) { canvas.width = W; canvas.height = height }
      // 화면에 거울로 보이면(scaleX(-1)) 배경도 거울로
      const mirrored = new DOMMatrixReadOnly(getComputedStyle(source).transform === 'none' ? undefined : getComputedStyle(source).transform).a < 0
      ctx.setTransform(mirrored ? -1 : 1, 0, 0, 1, mirrored ? W : 0, 0)
      try { ctx.drawImage(source, 0, 0, W, height) } catch { /* 아직 그릴 수 없는 순간 */ }
    }, 1000 / FPS)
    return () => window.clearInterval(timer)
  }, [isLive])

  if (!src && !live) return null
  return (
    <div className={`fg-backdrop${className ? ` ${className}` : ''}`} aria-hidden="true">
      {src
        // eslint-disable-next-line @next/next/no-img-element
        ? <img src={src} alt="" draggable={false} />
        : <canvas ref={ref} width={W} height={36} />}
    </div>
  )
}
