'use client'
/* eslint-disable @next/next/no-img-element -- 정적 견본 그림 한 장 */

// 롯데시네마 사주 + 손금 — 시작 화면 「화면 어디를 눌러도 시작」(2026-12-26 어사이드 검토 C2 · 사용자 결정).
// 예전 행사 띠(로고 · 행사명 · 기간)는 뺐다 — 로고 · 행사명이 한 화면에 서너 번 겹쳤다(검토 T1). 문구 자리 LOTTE_ATTRACT(brand.ts)는 남겨 둔다.
// 무대 전체(제목줄 아래)를 덮는 투명 단추(카드 · 제목줄은 그 위) + 문 앞 알약 안내 한 줄.
// 시작 화면이 흐름(SajuPalmFlow)보다 먼저 그려진다 — 행사 디자인을 여기서도 불러 첫 화면부터 입힌다
import './lotte-cine.css'

export function LotteAttract({ onStart }: { onStart: () => void }) {
  return (
    <>
      <button type="button" className="pg-lotte-tap" aria-label="신년운세 시작하기" onClick={onStart} />
      <p className="pg-lotte-tap-hint" aria-hidden="true">화면을 눌러 시작해요</p>
    </>
  )
}

/** 시작 카드 가운데 — 받을 엽서 견본 + 시간 · 받는 것(단계 세 칸 대신, 2026-12-26 어사이드 2차 C1 · 목업 A).
 *  견본 엽서는 가상 손님(AI 인물) 사진으로 만든 것 — public/assets/booth-programs/lotte-cine/README.md */
export function LotteSample() {
  return (
    <div className="cs-sample">
      <figure>
        <img src="/assets/booth-programs/lotte-cine/sample-postcard.jpg" alt="신년운세 엽서 견본" width={400} height={600} />
        <figcaption>이런 엽서를 드려요</figcaption>
      </figure>
      <ul>
        <li>약 2분</li>
        <li>4×6 엽서 1장 인화</li>
      </ul>
    </div>
  )
}
