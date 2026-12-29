'use client'
/* eslint-disable @next/next/no-img-element -- 정적 견본 그림 */

// 롯데시네마 사주 + 손금 — 시작 화면 「화면 어디를 눌러도 시작」(2026-12-26 어사이드 검토 C2 · 사용자 결정).
// 예전 행사 띠(로고 · 행사명 · 기간)는 뺐다 — 로고 · 행사명이 한 화면에 서너 번 겹쳤다(검토 T1). 문구 자리 LOTTE_ATTRACT(brand.ts)는 남겨 둔다.
// 무대 전체(제목줄 아래)를 덮는 투명 단추(카드 · 제목줄은 그 위). 문 앞 알약 안내 「화면을 눌러 시작해요」는 2026-12-28 없앰(사용자 요청).
// 시작 화면이 흐름(SajuPalmFlow)보다 먼저 그려진다 — 행사 디자인을 여기서도 불러 첫 화면부터 입힌다
import './lotte-cine.css'

export function LotteAttract({ onStart }: { onStart: () => void }) {
  return <button type="button" className="pg-lotte-tap" aria-label="신년운세 시작하기" onClick={onStart} />
}

/** 시작 카드 가운데 — 받을 인화 견본(단계 세 칸 대신, 2026-12-26 어사이드 2차 C1 · 목업 A). 시간 · 받는 것 알약은 12/27 뺐다(사용자 「쓸데없는 뱃지」).
 *  견본은 가상 손님(AI 인물) 사진으로 만든 것 — public/assets/booth-programs/lotte-cine/README.md
 *  2026-12-28 아래 알약 글(「이런 사진 두 장을 드려요」) 없앰(사용자 요청)
 *  2026-12-27 4×6 한 장 대신 실제로 잘려 나오는 2×6 두 줄(얼굴 네 컷 | 손금 + 운세, 2026-12-29 배치)을 따로 보인다(사용자 요청)
 *  2026-12-29 어사이드 3차 6-2(목업 m4 · 사용자 결정): 사진 줄은 세우고 운세 줄은 가로로 눕혀 글이 바로 서게(세로로 누운 글이 「깨진 띠」처럼 보였다).
 *  2026-12-29 밤 결과지 두 장 모두 가로(사주 · 손금) — 견본도 가로 두 줄을 살짝 엇갈려 위아래로.
 *  견본 QR 은 읽히지 않는 무늬(진짜 QR 이 개발 주소로 읽혔다), 날짜는 2027. 01. 01 */
export function LotteSample() {
  return (
    <div className="cs-sample">
      <figure>
        <div className="cs-strips">
          <img className="cs-strip-saju" src="/assets/booth-programs/lotte-cine/sample-strip-saju.jpg?v=1230a" alt="사주 결과지 견본" width={900} height={300} />
          <img className="cs-strip-palm" src="/assets/booth-programs/lotte-cine/sample-strip-palm.jpg?v=1230a" alt="손금 결과지 견본" width={900} height={300} />
        </div>
      </figure>
    </div>
  )
}
