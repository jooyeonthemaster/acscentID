'use client'

// 포토부스 화면 맨 바깥 층(BoothScreen 이 매장 · 행사 기기에서만 깐다, 데모 주소에는 없다).
//   1) 오른쪽 아래 길게 누르기(1.5초) → 지금 화면의 관리자 창(비밀번호부터). 어느 화면 · 어느 단계에서든 — 2026-12-09 사용자 지시.
//      예전엔 화면마다 자기 칸이 있었고 프로그램 화면은 첫 화면에서만 열렸다.
//   2) 운영 안내 화면(휴식 · 점검 · 식사 · 운영 종료, src/lib/booth/notice.ts) — 켜져 있으면 손님 화면을 가린다.
//      관리자 창이 떠 있는 동안은 비켜 주고, 재개 시간이 다 되면(저절로 내리기 켬) 내린다. 가리는 동안 화면의 소리는 끈다.

import { createPortal } from 'react-dom'
import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react'
import { requestBoothAdmin, useBoothAdminOpen } from '@/lib/booth/admin-bus'
import { endBoothNotice, useBoothNotice } from '@/lib/booth/notice'
import { NoticeScreen, useNow } from './admin/NoticeScreen'
import { installDeviceAudio } from '@/lib/booth/device-audio'
import { BOOTH_DEMO_PARAM } from '@/lib/booth/demo'
import { UpdateDoneNotice } from '@/components/screen/UpdateCheck'

// 이 부스 소리 크기(「이 기기 설정」) — 화면이 소리를 만들기 전에 깐다. 데모 주소는 건드리지 않는다
if (typeof window !== 'undefined' && !new URLSearchParams(window.location.search).has(BOOTH_DEMO_PARAM)) installDeviceAudio()

const HOLD_MS = 1500
const noop = () => () => {}

export function BoothAdminLayer() {
  const notice = useBoothNotice()
  const adminOpen = useBoothAdminOpen()
  const now = useNow(notice.active && notice.resumeAt !== null && notice.autoResume)
  const due = notice.active && notice.autoResume && notice.resumeAt !== null && now >= notice.resumeAt
  const showNotice = notice.active && !due && !adminOpen

  // 서버 렌더와 첫 화면을 맞춘다(포털은 브라우저에서만)
  const mounted = useSyncExternalStore(noop, () => true, () => false)

  useEffect(() => { if (due) endBoothNotice() }, [due])
  useMuteWhile(showNotice)

  if (!mounted) return null
  return createPortal(
    <>
      {showNotice && <NoticeScreen notice={notice} />}
      {!adminOpen && <HoldZone />}
      {/* 관리자 창 「최신 버전으로 업데이트」로 새로 열렸으면 「업데이트를 마쳤어요」 */}
      <UpdateDoneNotice />
    </>,
    document.body,
  )
}

function HoldZone() {
  const timer = useRef<number | undefined>(undefined)
  const [holding, setHolding] = useState(false)
  const cancel = () => {
    if (timer.current) window.clearTimeout(timer.current)
    timer.current = undefined
    setHolding(false)
  }
  useEffect(() => () => { if (timer.current) window.clearTimeout(timer.current) }, [])
  return (
    <>
      <button
        type="button"
        className="bad-hold"
        aria-label="관리자 화면 열기(길게 누르기)"
        onPointerDown={(event) => {
          event.stopPropagation()
          // 손가락이 조금 움직여도 취소되지 않게 붙잡는다
          event.currentTarget.setPointerCapture?.(event.pointerId)
          cancel()
          setHolding(true)
          timer.current = window.setTimeout(() => { timer.current = undefined; setHolding(false); requestBoothAdmin() }, HOLD_MS)
        }}
        onPointerUp={cancel}
        onPointerCancel={cancel}
        onClick={(event) => event.stopPropagation()}
        onContextMenu={(event) => event.preventDefault()}
        onKeyDown={(event) => { if (event.key === 'Enter') requestBoothAdmin() }}
      />
      {holding && (
        <span className="bad-hold-ring" style={{ '--hold-ms': `${HOLD_MS}ms` } as CSSProperties} aria-hidden="true">
          <svg viewBox="0 0 56 56"><circle cx="28" cy="28" r="23" /><circle cx="28" cy="28" r="23" /></svg>
        </span>
      )}
    </>
  )
}

/** 안내 화면이 덮는 동안 화면의 영상 · 소리를 음소거(멈추지는 않는다 — 영상판 재생기가 멈춘 줄 알고 꼬이지 않게). 내리면 원래대로 */
function useMuteWhile(on: boolean) {
  useEffect(() => {
    if (!on) return
    const touched = new Map<HTMLMediaElement, boolean>()
    const sweep = () => document.querySelectorAll<HTMLMediaElement>('video, audio').forEach((el) => {
      if (!touched.has(el)) touched.set(el, el.muted)
      el.muted = true
    })
    sweep()
    const timer = window.setInterval(sweep, 1000)
    return () => {
      window.clearInterval(timer)
      touched.forEach((muted, el) => { el.muted = muted })
    }
  }, [on])
}
