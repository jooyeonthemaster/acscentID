'use client'

// 롯데시네마 cine SALON — 시작 전 개인정보 동의 창(2026-12-30 사용자: 처리방침 전문을 창 안에 스크롤로 · 동의를 눌러야만 다음으로).
//   · 첫 화면은 그대로 둔다 — 「신년운세 보기」나 화면을 누르면 그 위에 겹쳐 뜬다. 흐름을 여는 길은 아래 동의 단추 둘뿐이다(ProgramApp start → begin)
//   · 만 14세 미만은 보호자가 누르는 단추를 따로 둔다
//   · 글은 src/lib/booth/lotte-cine/privacy.ts 한 곳, 모양은 lotte-cine.css 끝 「시작 전 동의 창」

import { useEffect, useRef, type PointerEvent as ReactPointerEvent } from 'react'
import { CINE_PRIVACY } from '@/lib/booth/lotte-cine/privacy'
import { Modal } from './ui'

export type ConsentBy = 'self' | 'guardian'

/** 시작을 두 번 톡톡 누르면 둘째 누름이 같은 자리에 뜬 동의 단추에 닿는다 — 창이 눈에 보이고 이만큼 지난 뒤에 누른 것만 받는다.
 *  처리된 때가 아니라 누른 때(event.timeStamp)로 잰다: PC 가 바빠 둘째 누름이 늦게 처리되면 창을 못 본 채 동의로 넘어갔다(1.2초 멈춤으로 재현) */
const GUARD_MS = 700
/** 창을 연 채 떠난 손님 — 이만큼 손이 없으면 첫 화면으로(다음 손님이 앞사람 창부터 보지 않게) */
const LEAVE_MS = 60_000

export function CineConsent({ onAgree, onClose }: { onAgree: (by: ConsentBy) => void; onClose: () => void }) {
  /** 창이 화면에 그려진 때(performance.now) — 0 이면 아직 */
  const shownAt = useRef(0)
  const lastTouch = useRef(0)
  const leave = useRef(onClose)
  useEffect(() => { leave.current = onClose }, [onClose])
  useEffect(() => {
    lastTouch.current = Date.now()
    let frame = requestAnimationFrame(() => { frame = requestAnimationFrame(() => { shownAt.current = performance.now() }) })
    const touch = () => { lastTouch.current = Date.now() }
    window.addEventListener('pointerdown', touch)
    const timer = window.setInterval(() => { if (Date.now() - lastTouch.current > LEAVE_MS) leave.current() }, 1000)
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pointerdown', touch); window.clearInterval(timer) }
  }, [])
  const seen = (at: number) => shownAt.current > 0 && at - shownAt.current > GUARD_MS

  // 손가락은 브라우저가 민다(touch-action: pan-y). 터치를 마우스로 보내는 모니터에서도 끌어서 내려가게 한다(생년월일 굴림판과 같은 까닭)
  const drag = useRef<{ y: number; top: number; scale: number } | null>(null)
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    const el = e.currentTarget
    if (e.pointerType !== 'mouse' || e.nativeEvent.offsetX > el.clientWidth) return // 스크롤 막대는 브라우저가
    drag.current = { y: e.clientY, top: el.scrollTop, scale: el.getBoundingClientRect().height / el.offsetHeight || 1 }
    el.setPointerCapture(e.pointerId)
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (!drag.current) return
    if (!(e.buttons & 1)) { drag.current = null; return }
    e.currentTarget.scrollTop = drag.current.top - (e.clientY - drag.current.y) / drag.current.scale
  }
  const up = () => { drag.current = null }

  const p = CINE_PRIVACY
  return (
    // 창 바깥을 눌러도 닫지 않는다 — 닫히면서 그 누름이 밑의 「화면 누르면 시작」에 닿아 창이 다시 뜨고 읽던 자리를 잃었다
    <Modal label="개인정보 동의">
      <h3>시작하기 전에 확인해 주세요</h3>
      <div className="cs-consent" tabIndex={0} role="region" aria-label="개인정보 처리방침" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <dl>
          {p.summary.map((s) => <div key={s.label}><dt>{s.label}</dt><dd>{s.text}</dd></div>)}
        </dl>
        <p className="cs-consent-note">{p.note}</p>
        <h4>개인정보 처리방침</h4>
        <p>{p.intro}</p>
        {p.sections.map((s) => (
          <section key={s.title}>
            <h5>{s.title}</h5>
            {s.lines.length > 1 ? <ul>{s.lines.map((line) => <li key={line}>{line}</li>)}</ul> : <p>{s.lines[0]}</p>}
          </section>
        ))}
        <p className="cs-consent-date">{p.effective}</p>
      </div>
      <div className="cs-consent-act">
        <button type="button" className="pg-btn pg-btn--line" onClick={(e) => { if (seen(e.timeStamp)) onClose() }}>처음으로</button>
        <button type="button" className="pg-btn pg-btn--line" onClick={(e) => { if (seen(e.timeStamp)) onAgree('guardian') }}><small>만 14세 미만</small>보호자가 동의하고 시작</button>
        <button type="button" className="pg-btn pg-btn--accent" onClick={(e) => { if (seen(e.timeStamp)) onAgree('self') }}><small>만 14세 이상</small>동의하고 시작</button>
      </div>
    </Modal>
  )
}
