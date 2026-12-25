'use client'
/* eslint-disable @next/next/no-img-element -- 행사 띠 그림(PSD 에서 뽑은 PNG)은 저장소 그림 그대로 */

// 롯데시네마 사주 + 손금 — 대기(시작) 화면 맨 위 행사 띠. 문구 · 그림은 src/lib/booth/lotte-cine/brand.ts 하나에서 바꾼다(PSD 오기 전엔 자리 표시).
import { LOTTE_ATTRACT } from '@/lib/booth/lotte-cine/brand'
// 시작 화면이 흐름(SajuPalmFlow)보다 먼저 그려진다 — 행사 디자인을 여기서도 불러 첫 화면부터 입힌다
import './lotte-cine.css'

export function LotteAttract() {
  const a = LOTTE_ATTRACT
  return (
    <header className="pg-lotte-band" aria-label={`${a.title} · ${a.sub}`}>
      {a.image ? <img src={a.image} alt="" /> : <>
        {/* cine SALON 로고(lotte-cine.css 가 그림으로) */}
        <i aria-hidden="true" />
        <small>{a.kicker}</small>
        <b>{a.title}</b>
        <span>{a.sub}</span>
      </>}
    </header>
  )
}
