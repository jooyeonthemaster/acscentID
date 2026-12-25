'use client'
/* eslint-disable @next/next/no-img-element -- 행사 띠 그림(PSD 에서 뽑은 PNG)은 저장소 그림 그대로 */

// 롯데시네마 사주 + 손금 — 대기(시작) 화면 맨 위 행사 띠. 문구 · 그림은 src/lib/booth/lotte-cine/brand.ts 하나에서 바꾼다(PSD 오기 전엔 자리 표시).
import { LOTTE_ATTRACT } from '@/lib/booth/lotte-cine/brand'

export function LotteAttract() {
  const a = LOTTE_ATTRACT
  return (
    <header className="pg-lotte-band" aria-label={`${a.title} · ${a.sub}`}>
      {a.image ? <img src={a.image} alt="" /> : <>
        <small>{a.kicker}</small>
        <b>{a.title}</b>
        <span>{a.sub}</span>
      </>}
    </header>
  )
}
