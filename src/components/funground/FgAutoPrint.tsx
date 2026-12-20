'use client'

// 별내 결과 화면 자동 인쇄 안내(2026-12-21 사용자 지시 「결과 나오면 10초 뒤 바로 인쇄」) — 화면 위 가운데 알약 하나:
// 「10초 뒤 인쇄해요」 + 지금 인쇄 · 인쇄 안 함. 세기 · 설정은 lib/funground/device-settings(useFgAutoPrint).
// 6종 화면 좌표계가 제각각이라(FgStage 1920×1080 · 키오스크 · 부스) body 에 붙여 화면 기준으로 그린다.

import { Printer } from 'lucide-react'
import { createPortal } from 'react-dom'
import './fg-auto-print.css'

export function FgAutoPrintBar({ left, onNow, onStop }: { left: number | null; onNow: () => void; onStop: () => void }) {
  if (left === null || typeof document === 'undefined') return null
  return createPortal(
    <div className="fg-autoprint" role="status" aria-live="polite">
      <Printer aria-hidden="true" />
      <b><em>{left}</em>초 뒤 인쇄해요</b>
      {/* 누르는 순간 세기가 처음으로 돌아가지 않게(pointerdown 은 화면을 만진 것으로 센다) — 단추는 그 뒤 click 으로 끝낸다 */}
      <button type="button" className="fg-autoprint-now" onClick={onNow}>지금 인쇄</button>
      <button type="button" className="fg-autoprint-stop" onClick={onStop}>인쇄 안 함</button>
    </div>,
    document.body,
  )
}
