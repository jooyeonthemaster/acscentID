'use client'

// 관리자 창 위에 뜨는 작은 팝업 틀 — 업데이트 확인(UpdateCheck) · 영수증 시험 출력(kiosk-admin/PrintTest)이 같이 쓴다.
// 모양은 앱 종료 확인(quit-confirm.css)과 같고, 관리자 창보다 위에 body 로 띄운다.

import { useEffect, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useAdminLayer, useFocusTrap } from '@/components/kiosk-admin/admin-ui'
import './quit-confirm.css'
import './update-check.css'

/** busy 면 닫히지 않는다. focusKey 가 바뀌면 포커스를 다시 잡는다(단계가 바뀔 때) */
export function AdminPopup({ label, busy = false, focusKey, onClose, children }: { label: string; busy?: boolean; focusKey: string; onClose: () => void; children: ReactNode }) {
  // 키오스크 관리자 창의 Escape 순서에 올린다(포토부스에는 그 순서가 없어 아래 keydown 이 받는다)
  useAdminLayer(busy ? null : onClose)
  const { ref, onKeyDown } = useFocusTrap<HTMLDivElement>(true, focusKey)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      if (!busy) onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [busy, onClose])
  return createPortal(
    <div className="qcf-scrim" onPointerDown={(event) => { event.stopPropagation(); if (!busy && event.target === event.currentTarget) onClose() }}>
      <div ref={ref} className="qcf-box" role="dialog" aria-modal="true" aria-label={label} aria-busy={busy} tabIndex={-1} onKeyDown={(event) => { onKeyDown(event); event.stopPropagation() }}>
        {children}
      </div>
    </div>,
    document.body,
  )
}
