'use client'

// 기기 관리자 창의 틀 — 포토부스 · 키오스크가 같이 쓰는 하나뿐인 모양(2026-12-17 사용자 지시 「제각각이야, 하나로 통일해」).
// 손님 화면의 프로그램 · 화면 디자인(기존 · 레트로 · 맥) · 배경 색 · 행사 글꼴을 따라가지 않는다 — 색 · 글꼴은 여기와 device-admin.css 가 정한다.
// body 에 띄워 프로그램 화면의 CSS · 확대가 닿지 않는다. 인터넷이 끊겼을 때의 앱 화면(tools/booth-app/app/offline.html)도 같은 모양이니
// 여기나 device-admin.css 의 크기 · 색을 바꾸면 그 파일도 같이 고친다.

import type { ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { RETRO_FONT_CLASS, RetroWindow } from '@/components/retro'
import { macFontVars } from '@/components/mac/theme'
import { ScreenDesignContext } from '@/components/mac/design-context'
import { AdminLayerProvider, useAdminLayerRoot, useFocusTrap } from '@/components/kiosk-admin/admin-ui'
import { KIOSK_FONT_CLASS } from '@/app/kiosk/fonts'
import '@/components/retro/retro.css'
import '@/components/mac/mac.css'
import './device-admin.css'

const FONT_VARS = macFontVars()

export function AdminFrame({ device, name, label, size, focusKey, onClose, children, overlay, title }: {
  device: 'booth' | 'kiosk'
  /** 창 제목(없으면 「포토부스 관리자」 · 「키오스크 관리자」) — 펀그라운드 별내 체험기 */
  title?: string
  /** 기기 이름(「1번 부스」) — 창 제목 뒤에 */
  name?: string
  /** 화면을 읽어 주는 기기용 창 이름 */
  label: string
  /** pin: 비밀번호처럼 작은 창 · full: 홈과 설정 */
  size: 'pin' | 'full'
  /** 바뀌면 포커스를 새로 잡는다(화면이 바뀔 때) */
  focusKey: string
  onClose: () => void
  children: ReactNode
  /** 창 위에 뜨는 작은 팝업(앱 종료 확인) */
  overlay?: ReactNode
}) {
  // Escape · 바깥 누르기 — 맨 위 팝업부터 하나씩 닫는다
  const layers = useAdminLayerRoot(true, onClose)
  const { ref, onKeyDown } = useFocusTrap<HTMLDivElement>(true, focusKey)
  return createPortal(
    <AdminLayerProvider value={layers}>
      <ScreenDesignContext.Provider value="mac">
        <div className={`rt rt--${device} dadm ${device === 'kiosk' ? 'kadm2' : ''} ${RETRO_FONT_CLASS} ${KIOSK_FONT_CLASS}`} data-ui="mac" data-tone="light" style={FONT_VARS}
          onPointerDown={(event) => { if (event.target === event.currentTarget) layers.dismiss() }}>
          <div ref={ref} className="dadm-dialog" data-size={size} role="dialog" aria-modal="true" aria-label={label} tabIndex={-1} onKeyDown={onKeyDown}>
            <RetroWindow title={`${title ?? `${device === 'kiosk' ? '키오스크' : '포토부스'} 관리자`}${name ? ` · ${name}` : ''}`} onClose={onClose} closeLabel="닫기" bodyClassName="dadm-body">
              {children}
            </RetroWindow>
          </div>
          {overlay}
        </div>
      </ScreenDesignContext.Provider>
    </AdminLayerProvider>,
    document.body,
  )
}

/** 인터넷 없이 연 관리자 창 맨 위 띠 — 두 기기가 같은 말 */
export function OfflineBanner({ onReconnect }: { onReconnect: () => void }) {
  return (
    <div className="dadm-offline" role="status">
      <span><b>인터넷이 끊겨 있어요</b>흐린 칸은 인터넷이 연결되면 쓸 수 있어요.</span>
      <button type="button" className="rt-btn" onClick={onReconnect}>다시 연결</button>
    </div>
  )
}

/** 홈의 큰 칸 하나 — 두 기기가 같은 칸을 쓴다 */
export function AdminTile({ icon, title, sub, onClick, primary, wide, on, blocked }: {
  icon: ReactNode
  title: string
  sub: ReactNode
  onClick: () => void
  primary?: boolean
  wide?: boolean
  on?: boolean
  /** 인터넷이 끊겨 지금은 못 쓴다 */
  blocked?: boolean
}) {
  return (
    <button type="button" className={`bad-tile${primary ? ' bad-tile--primary' : ''}${wide ? ' bad-tile--wide' : ''}`} data-on={on || undefined} disabled={blocked} onClick={onClick}>
      {icon}
      <b>{title}</b>
      <span>{blocked ? '인터넷이 연결되면 쓸 수 있어요' : sub}</span>
    </button>
  )
}
