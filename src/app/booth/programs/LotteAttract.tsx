'use client'

// 롯데시네마 사주 + 손금 — 시작 화면 「화면 어디를 눌러도 시작」(2026-12-26 어사이드 검토 C2 · 사용자 결정).
// 예전 행사 띠(로고 · 행사명 · 기간)는 뺐다 — 로고 · 행사명이 한 화면에 서너 번 겹쳤다(검토 T1). 문구 자리 LOTTE_ATTRACT(brand.ts)는 남겨 둔다.
// 무대 전체를 덮는 투명 단추(카드 · 제목줄은 그 위) + 아래쪽 알약 안내 한 줄.
// 시작 화면이 흐름(SajuPalmFlow)보다 먼저 그려진다 — 행사 디자인을 여기서도 불러 첫 화면부터 입힌다
import './lotte-cine.css'

export function LotteAttract({ onStart }: { onStart: () => void }) {
  return (
    <>
      <button type="button" className="pg-lotte-tap" aria-label="신년운세 시작하기" onClick={onStart} />
      <p className="pg-lotte-tap-hint" aria-hidden="true">화면 아무 곳이나 눌러도 시작해요</p>
    </>
  )
}
