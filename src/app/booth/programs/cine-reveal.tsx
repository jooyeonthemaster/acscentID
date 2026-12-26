'use client'
/* eslint-disable @next/next/no-img-element -- 방금 만든 인화 원판(data:)을 그대로 보여 준다 */

// 롯데시네마 cine SALON 「AI 신년운세」(사주 + 손금) 영상판 결과 — 족자(saju-scroll.tsx) 대신 초대장(2026-12-25, 고객 행사 자료의 결):
//   결과 장면(해돋이)에 도착하면(ProgramApp data-arrived) 크림 초대장 카드가 떠오르고 → 붉은 새틴 막이 양옆으로 걷히며 → 키워드 · 신년운세 엽서 · 단추가 떠오른다.
//   자리 · 크기는 다른 화면 카드(.pg-panel)와 같다 — 결과 → 저장으로 넘어가도 단추가 움직이지 않게(2026-12-26 어사이드 검토 B2). 모양 · 시간은 lotte-cine.css(.cr).
//   영어 장식(Special 2027 Event) · 머리말 · 카드 리본 · 인장은 뺐다(검토 O1 · D3 — 엽서 그림 안에 리본 · 인장이 이미 있다).
import { Camera } from 'lucide-react'

export function CineReveal({ card, keyword, title, onRetake, onPrint }: {
  /** 인화될 4×6 신년운세 엽서(세로 1200×1800) */
  card: string
  keyword: string
  title: string
  onRetake: () => void
  onPrint: () => void
}) {
  return (
    <div className="cr" role="dialog" aria-label={`2027 AI 신년운세 엽서 — ${keyword}`}>
      <div className="cr-frame">
        <div className="cr-stage">
          <header className="cr-head">
            <h2 data-long={[...keyword].length > 8 || undefined}>{keyword}</h2>
            <p className="cr-title">{title}</p>
          </header>
          <div className="cr-card"><img src={card} alt="인화될 2027 신년운세 엽서" width={1200} height={1800} /></div>
          <div className="cr-actions">
            {/* 서아가 「엽서 받아 가세요」라고 말한다 — 단추 글을 같게, 대사가 끝날 즈음부터 번지는 고리(2026-12-26 어사이드 2차 V4 · 사용자 결정) */}
            <button type="button" className="pg-btn pg-btn--line" onClick={onRetake}><Camera size={20} />얼굴 다시 찍기</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={onPrint}>엽서 받기<span aria-hidden="true">→</span></button>
          </div>
        </div>
        <i className="cr-curtain cr-curtain--l" aria-hidden="true" />
        <i className="cr-curtain cr-curtain--r" aria-hidden="true" />
      </div>
    </div>
  )
}
