'use client'

// 「JIMFFLEX」 몸짓 안내(2026-12-18 사용자 「리모콘 누르라는 동작도 애니메이션 · 무대로 올라가라는 화살표가 오른쪽으로 가라는 듯한 모션」).
//   RemoteCue — 손에 쥔 리모컨의 둥근 단추를 손가락이 꾹 누르고, 단추에서 금빛 물결이 퍼진다(1.8초마다).
//   StageArrow — 굵은 화살표 셋이 차례로 켜지며 화살표 묶음이 그 쪽으로 살짝 밀려 나갔다 돌아온다.
//   StageRunway — 화면 너비를 가로지르는 띠(2026-12-18 밤 사용자 「안내 화살표는 어딨어?」 — 글 옆 작은 화살표로는 못 찾음):
//     화살표가 줄지어 무대 쪽으로 끝없이 흘러가고, 그 끝 화면 가장자리에 금빛 「무대 STAGE」 문이 깜빡인다. 가운데에 글을 얹는다.
// 무대 TV(JimffApp) · 터치 화면(JimffTouch)이 같이 쓴다. 모양은 jimff.css 「몸짓 안내」.

import { ChevronRight, Pointer } from 'lucide-react'

export function RemoteCue({ size = 220, label }: { size?: number; label?: string }) {
  return (
    <span className="jq-remote" style={{ '--q': `${size}px` } as React.CSSProperties} role="img" aria-label={label ?? '리모컨 단추를 누르세요'}>
      <span className="jq-remote-body">
        <i className="jq-remote-led" />
        <span className="jq-remote-btn"><i className="jq-ripple" /><i className="jq-ripple jq-ripple--late" /></span>
        <i className="jq-remote-grip" />
      </span>
      <Pointer className="jq-finger" strokeWidth={1.6} aria-hidden="true" />
    </span>
  )
}

export function StageRunway({ side = 'right', children }: { side?: 'right' | 'left'; children?: React.ReactNode }) {
  return (
    <div className="jq-runway" data-side={side}>
      <span className="jq-runway-flip" aria-hidden="true">
        <span className="jq-runway-track">
          {Array.from({ length: 16 }, (_, i) => <ChevronRight key={i} strokeWidth={3.4} />)}
        </span>
      </span>
      <span className="jq-runway-edge" aria-hidden="true"><b>무대</b><small>STAGE</small><ChevronRight strokeWidth={3.4} /></span>
      {children && <div className="jq-runway-label">{children}</div>}
    </div>
  )
}

export function StageArrow({ side = 'right', size = 150 }: { side?: 'right' | 'left'; size?: number }) {
  return (
    <span className="jq-arrow" data-side={side} style={{ '--q': `${size}px` } as React.CSSProperties} aria-hidden="true">
      {[0, 1, 2].map((i) => <ChevronRight key={i} strokeWidth={3.2} style={{ animationDelay: `${i * 0.18}s` }} />)}
    </span>
  )
}
