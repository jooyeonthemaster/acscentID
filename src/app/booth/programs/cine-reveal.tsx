'use client'
/* eslint-disable @next/next/no-img-element -- 방금 만든 인화 원판(data:)을 그대로 보여 준다 */

// 롯데시네마 cine SALON 「AI 신년운세」(사주 + 손금) 영상판 결과 — 족자(saju-scroll.tsx) 대신 초대장(2026-12-25, 고객 행사 자료의 결):
//   결과 장면(해돋이)에 도착하면(ProgramApp data-arrived) 크림 초대장 카드가 떠오르고 → 붉은 새틴 막이 양옆으로 걷히며 → 키워드 · 신년운세 엽서 · 버튼 · 리본 · 「Salon」 인장이 떠오른다.
//   자리는 족자 손금판과 같다(화면 오른쪽 약 36% — 길잡이의 손짓이 엽서를 가리지 않게). 모양 · 시간은 lotte-cine.css(.cr).
import type { ReactNode } from 'react'
import { Home } from 'lucide-react'

export function CineReveal({ card, eyebrow, keyword, title, onHome, onPrint }: {
  /** 인화될 4×6 신년운세 엽서(세로 1200×1800) */
  card: string
  eyebrow?: ReactNode
  keyword: string
  title: string
  onHome: () => void
  onPrint: () => void
}) {
  return (
    <div className="cr" role="dialog" aria-label={`2027 AI 신년운세 엽서 — ${keyword}`}>
      <div className="cr-frame">
        <div className="cr-stage">
          <header className="cr-head">
            <p className="cr-marquee" aria-hidden="true"><span>Special</span><span>2027</span><span>Event</span></p>
            {eyebrow && <p className="cr-eyebrow">{eyebrow}</p>}
            <h2>{keyword}</h2>
            <p className="cr-title">{title}</p>
          </header>
          <div className="cr-card"><img src={card} alt="인화될 2027 신년운세 엽서" width={1200} height={1800} /></div>
          <div className="cr-actions">
            <button type="button" className="pg-btn pg-btn--line" onClick={onHome}><Home size={20} />처음으로</button>
            <button type="button" className="pg-btn pg-btn--accent" onClick={onPrint}>저장하고 인쇄하기<span aria-hidden="true">→</span></button>
          </div>
        </div>
        <i className="cr-curtain cr-curtain--l" aria-hidden="true" />
        <i className="cr-curtain cr-curtain--r" aria-hidden="true" />
        <i className="cr-ribbon" aria-hidden="true" />
        <i className="cr-seal" aria-hidden="true" />
      </div>
    </div>
  )
}
