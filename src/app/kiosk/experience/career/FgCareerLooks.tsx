'use client'

// 펀그라운드 NEXT! 결과 「직업 모습」(2026-12-08 사용자 지시) — 결과 왼쪽 그림 칸을 2×2 로: 지금의 나 · 추천 직업 셋을 입은 나.
// AI 풀이를 시작할 때(직업 셋이 정해진 때) 셋을 한꺼번에 부른다 — 풀이 화면을 일부러 10초 두므로 결과가 뜰 즈음 대개 다 와 있다.
// 직업마다 /api/funground/career-look(Seedream) → 원본 얼굴을 그대로 다시 얹는다(COLOR! 옷 입혀 보기와 같은 composeOutfit).
// 실패한 칸은 지금 사진을 흐리게 두고 「사진을 만들지 못했어요」. 손님 사진 · 결과는 이 화면 메모리(blob:)에만 있다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { preloadGarmentModel, prepareGarment, setGarmentDownloadFast } from '@/lib/kiosk/garment-recolor'
import { composeOutfit } from '@/lib/funground/color-outfit'
import { photoCanvas } from '../kx-vision'
import type { CareerId } from './data'

export type FgLook = { status: 'loading' } | { status: 'ready'; url: string } | { status: 'failed' }

/** 얼굴 분리 모델(약 26MB)을 시작 화면부터 받아 둔다 — 결과 때 아직이면 얼굴을 다시 얹지 않고 AI 사진 그대로(그때도 얼굴은 거의 같다) */
export function useFgLookModel(on: boolean) {
  useEffect(() => {
    if (!on) return
    setGarmentDownloadFast(true)
    preloadGarmentModel()
  }, [on])
}

/** 직업 셋의 모습 — start(photo, careers) 를 부르면 만들기 시작(같은 사진 · 같은 직업이면 다시 부르지 않는다) */
export function useFgCareerLooks() {
  const [looks, setLooks] = useState<{ key: string; map: Partial<Record<CareerId, FgLook>> }>({ key: '', map: {} })
  const run = useRef<{ key: string; urls: string[] }>({ key: '', urls: [] })

  const start = useCallback((photo: string, careers: CareerId[]) => {
    const key = `${photo.length}:${photo.slice(-64)}|${careers.join()}`
    if (run.current.key === key) return
    const mine = (run.current = { key, urls: [] as string[] })
    setLooks({ key, map: Object.fromEntries(careers.map((id) => [id, { status: 'loading' }])) })
    const put = (id: CareerId, look: FgLook) => { if (run.current === mine) setLooks((o) => (o.key === key ? { key, map: { ...o.map, [id]: look } } : o)) }
    void (async () => {
      // 서버로는 긴 변 1280 으로 줄여 보낸다(얼굴은 화면에서 원본으로 다시 얹는다)
      const small = (await photoCanvas(photo, 1280)).toDataURL('image/jpeg', 0.9)
      // 얼굴 자리(MediaPipe 분리) — 직업 셋이 같이 쓴다
      const prep = prepareGarment(photo, { faceMask: true }).catch(() => null)
      await Promise.all(careers.map(async (id) => {
        try {
          const res = await fetch('/api/funground/career-look', {
            method: 'POST', headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ photo: small, career: id }), signal: AbortSignal.timeout(85_000),
          })
          const data = await res.json().catch(() => null)
          if (!res.ok || typeof data?.image !== 'string') throw new Error(data?.error || `HTTP ${res.status}`)
          const made = await composeOutfit(photo, data.image, (await prep)?.faceMask)
          mine.urls.push(made.url)
          put(id, { status: 'ready', url: made.url })
        } catch (error) {
          console.warn('[funground] 직업 모습 실패:', id, error)
          put(id, { status: 'failed' })
        }
      }))
    })().catch((error) => {
      console.warn('[funground] 직업 모습 준비 실패:', error)
      for (const id of careers) put(id, { status: 'failed' })
    })
  }, [])

  // 화면을 떠나면 만든 그림을 지운다
  useEffect(() => () => { for (const url of run.current.urls) URL.revokeObjectURL(url) }, [])

  return { looks: looks.map, start }
}

/** 결과 왼쪽 2×2 — 지금의 나 · 01 · 02 · 03 */
export function FgCareerGrid({ photo, careers, looks, nameOf }: { photo: string; careers: CareerId[]; looks: Partial<Record<CareerId, FgLook>>; nameOf: (id: CareerId) => string }) {
  return (
    <div className="crr-fg-grid">
      <figure className="crr-fg-cell" data-me>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={photo} alt="" draggable={false} />
        <figcaption><b>NOW</b>지금의 나</figcaption>
      </figure>
      {careers.slice(0, 3).map((id, i) => {
        const look = looks[id] ?? { status: 'loading' }
        return (
          <figure key={id} className="crr-fg-cell" data-status={look.status}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={look.status === 'ready' ? look.url : photo} alt="" draggable={false} />
            {look.status === 'loading' && <span className="crr-fg-wait">이 직업 옷을 입히는 중</span>}
            {look.status === 'failed' && <span className="crr-fg-wait">사진을 만들지 못했어요</span>}
            <figcaption><b>{String(i + 1).padStart(2, '0')}</b>{nameOf(id)}</figcaption>
          </figure>
        )
      })}
    </div>
  )
}
