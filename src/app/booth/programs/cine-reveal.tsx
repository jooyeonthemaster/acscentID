'use client'
/* eslint-disable @next/next/no-img-element -- 방금 만든 인화 원판(data:)을 그대로 보여 준다 */

// 롯데시네마 cine SALON 「AI 신년운세」(사주 + 손금) 영상판 결과 — 상영관 큰 스크린에 영사(2026-12-26 사용자 「영화 스크린에 상영되는 것처럼 · 필름 그레인」):
//   2026-12-27 결과 장면은 일인칭 — 영사실에서 막을 지나 상영관 통로를 걸어 내려가 자리에 앉고 불이 꺼진다(이동 영상 move-projector-screen, 서아 없음).
//   좌석에 도착하면(ProgramApp data-arrived) 객석이 더 어두워지고 → 정면 빈 스크린에 옛 필름 리더(3 · 2 · 1)가 돌고 →
//   결과지 두 장이 차분히 밝아진다(2026-12-29 「굳이 영사 화면처럼 흔들리게 하지 않아도」 — 감겨 내려오기 · 흔들림 · 깜빡임 · 흠집을 뺐고 그레인은 멈춘 옅은 결만).
//   스크린 자리는 장면 그림(s6-screen) 기준 화면 비율 — 렌즈 · 거울 카메라 원(--round-*)과 같은 방식(16:9 화면).
//   단추 둘은 다른 화면 카드의 단추와 같은 자리(오른쪽 아래) — 결과 → 저장으로 넘어가도 단추가 움직이지 않게(검토 B2). 모양 · 시간은 lotte-cine.css(.cr).
import { Camera } from 'lucide-react'

export function CineReveal({ strips, keyword, onRetake, onPrint }: {
  /** 세운 두 줄(1800×600 — 사주 · 손금). 스크린(1.73:1)에 위아래로 그대로 비춘다(2026-12-29 밤 결과지 두 장 모두 가로 — 글이 줄 안에 있어 타이틀 카드는 없앰) */
  strips: [string, string]
  keyword: string
  onRetake: () => void
  onPrint: () => void
}) {
  return (
    <div className="cr" role="dialog" aria-label={`2027 AI 신년운세 — ${keyword}`}>
      {/* 객석 불이 어두워짐 · 영사기 빛줄기(관객 뒤 영사실에서 스크린으로) */}
      <i className="cr-dim" aria-hidden="true" />
      {/* 2026-12-28 앉으면 카메라가 스크린 쪽으로 1.45배 다가간다(사용자 「결과 화면이 너무 작다」) — 빛줄기 · 스크린은 장면 영상(.vs)과 같은 비율로 함께 커지게 한 겹(.cr-room)에 */}
      <div className="cr-room">
      <i className="cr-beam" aria-hidden="true" />
      <div className="cr-screen">
        <div className="cr-film">
          <div className="cr-picture cr-picture--strips">
            <img src={strips[0]} alt="사주 결과지" width={1800} height={600} />
            <img src={strips[1]} alt="손금 결과지" width={1800} height={600} />
          </div>
          {/* 옛 필름 리더 — 원 · 십자선 · 도는 부채꼴 · 3 2 1 */}
          <div className="cr-leader" aria-hidden="true"><b>3</b><b>2</b><b>1</b></div>
          <i className="cr-grain" aria-hidden="true" />
          <i className="cr-scratch" aria-hidden="true" />
          <i className="cr-hot" aria-hidden="true" />
        </div>
      </div>
      </div>
      <div className="cr-bar">
        <div className="cr-actions">
          {/* 서아 목소리(화면 밖)가 「사진이 나왔어요」라고 말한다 — 대사가 끝날 즈음부터 「사진 받기」 둘레에 번지는 고리(2026-12-26 어사이드 2차 V4 · 12-29 「엽서」 → 「사진」) */}
          <button type="button" className="pg-btn pg-btn--line" onClick={onRetake}><Camera size={20} />얼굴 다시 찍기</button>
          <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={onPrint}>사진 받기<span aria-hidden="true">→</span></button>
        </div>
      </div>
    </div>
  )
}
