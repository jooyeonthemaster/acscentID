'use client'

// 펀그라운드 FORTUNE! 결과 「일간 풍경 + 행운색 옷」(2026-12-08 사용자 결정) — A안 풀이를 시작할 때(생일 · 시간을 다 고른 때) 만들기 시작한다.
// 찍은 사진(4:5)을 가운데 3:4 로 잘라 /api/funground/fortune-look 에 보내고, 받은 그림 위에 원본 얼굴을 그대로 다시 얹는다(composeOutfit).
// 결과 화면은 받기 전엔 찍은 사진, 받으면 이 사진으로 바뀐다. 실패하면 찍은 사진 그대로. 손님 사진 · 결과는 이 화면 메모리(blob:)에만 있다.

import { useCallback, useEffect, useRef, useState } from 'react'
import type { Element, Gan } from '@/lib/saju'
import { preloadGarmentModel, prepareGarment, setGarmentDownloadFast } from '@/lib/kiosk/garment-recolor'
import { composeOutfit } from '@/lib/funground/color-outfit'

export type FortuneLook = { status: 'idle' } | { status: 'loading' } | { status: 'ready'; url: string } | { status: 'failed' }

/** 4:5 사진 → 가운데 3:4(Seedream 비율) */
function cropTo34(photo: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const w = img.naturalWidth, h = img.naturalHeight
      const cw = Math.min(w, Math.round((h * 3) / 4)), ch = Math.min(h, Math.round((cw * 4) / 3))
      const c = document.createElement('canvas')
      c.width = cw
      c.height = ch
      c.getContext('2d')!.drawImage(img, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, cw, ch)
      resolve(c.toDataURL('image/jpeg', 0.92))
    }
    img.onerror = () => reject(new Error('photo load failed'))
    img.src = photo
  })
}

export function useFortuneLook(on: boolean) {
  const [look, setLook] = useState<FortuneLook>({ status: 'idle' })
  const run = useRef<{ id: number; urls: string[] }>({ id: 0, urls: [] })

  // 얼굴 분리 모델(약 26MB)을 시작 화면부터 받아 둔다 — 결과 때 아직이면 얼굴을 다시 얹지 않고 AI 사진 그대로
  useEffect(() => {
    if (!on) return
    setGarmentDownloadFast(true)
    preloadGarmentModel()
  }, [on])

  const start = useCallback((photo: string, gan: Gan, lucky: Element) => {
    const mine = { id: run.current.id + 1, urls: run.current.urls }
    run.current = mine
    setLook({ status: 'loading' })
    const put = (next: FortuneLook) => { if (run.current === mine) setLook(next) }
    void (async () => {
      const framed = await cropTo34(photo)
      const prep = prepareGarment(framed, { faceMask: true }).catch(() => null)
      const res = await fetch('/api/funground/fortune-look', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photo: framed, gan, lucky }), signal: AbortSignal.timeout(85_000),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || typeof data?.image !== 'string') throw new Error(data?.error || `HTTP ${res.status}`)
      const made = await composeOutfit(framed, data.image, (await prep)?.faceMask)
      mine.urls.push(made.url)
      put({ status: 'ready', url: made.url })
    })().catch((error) => {
      console.warn('[funground] 일간 풍경 사진 실패:', error)
      put({ status: 'failed' })
    })
  }, [])

  /** 처음으로 · 다시 찍기 — 늦게 온 결과를 버린다 */
  const clear = useCallback(() => {
    run.current = { id: run.current.id + 1, urls: run.current.urls }
    setLook({ status: 'idle' })
  }, [])

  useEffect(() => () => { for (const url of run.current.urls) URL.revokeObjectURL(url) }, [])

  return { look, start, clear }
}
