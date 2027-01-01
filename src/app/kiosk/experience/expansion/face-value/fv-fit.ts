'use client'

// 얼굴값의 화면 맞춤 — 글 · 그림 · 3D 무대가 모두 560폭(기기 앱의 화면 폭)을 기준으로 놓여 있다. 창이 얼마나 크든 그 화면을 통째로 키우거나 줄여서,
// 글자만 작거나 그림만 커져 서로 어긋나지 않게 한다. 기기(9:16)보다 납작한 창은 양옆을 바탕색으로 비운다.

import { useLayoutEffect, useRef, useState, type CSSProperties } from 'react'

const WIDE = 560, LOW = 990
export interface Fit { scale: number; style: CSSProperties }

export function useFit() {
  const box = useRef<HTMLDivElement>(null)
  const [fit, setFit] = useState<Fit | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const look = () => {
      const w = el.clientWidth, h = el.clientHeight
      if (!w || !h) return
      const scale = Math.min(w / WIDE, h / LOW)
      // 기기 앱은 이미 560 안팎으로 맞춰 연다 — 그때는 건드리지 않는다
      if (Math.abs(w / WIDE - 1) < 0.02 && h >= LOW) setFit((f) => (f?.scale === 1 ? f : { scale: 1, style: {} }))
      else setFit({ scale, style: { inset: 'auto', top: 0, left: (w / scale - WIDE) / 2, width: WIDE, height: h / scale, zoom: scale } })
    }
    const watch = new ResizeObserver(look); watch.observe(el); look()
    return () => watch.disconnect()
  }, [])
  return { box, fit }
}
