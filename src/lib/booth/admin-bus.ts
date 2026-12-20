'use client'

// 포토부스 관리자 창 열기 신호 — 2026-12-09 사용자 지시 「어느 단계에 있든 우측 아래를 꾹 누르면 비밀번호 창」.
// 오른쪽 아래 길게 누르기 칸은 화면 맨 바깥(BoothAdminLayer, BoothScreen 에 한 번)에 하나만 두고, 그 칸이 이 신호를 보낸다.
// 관리자 창은 화면마다 자기 설정 묶음(useScreenBackgrounds)을 들고 있어 그 화면(매장 BoothClient · 클래식 · 프로그램 ProgramApp)이 연다.
// 운영 안내 화면(휴식 · 점검)은 관리자 창이 열려 있는 동안 비켜 준다 — 그래서 창이 열렸는지도 여기서 알린다.

import { useEffect, useRef, useSyncExternalStore } from 'react'

const OPEN_EVENT = 'acscent-booth-admin-open'

/** 오른쪽 아래 길게 누르기 → 지금 화면의 관리자 창(비밀번호부터) */
export function requestBoothAdmin() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(OPEN_EVENT))
}

/** 화면이 자기 관리자 창을 여는 함수를 건다 */
export function useBoothAdminRequest(open: () => void) {
  const latest = useRef(open)
  useEffect(() => { latest.current = open })
  useEffect(() => {
    const onOpen = () => latest.current()
    window.addEventListener(OPEN_EVENT, onOpen)
    return () => window.removeEventListener(OPEN_EVENT, onOpen)
  }, [])
}

let openCount = 0
const listeners = new Set<() => void>()
const notify = () => listeners.forEach((fn) => fn())

/** 관리자 창이 떠 있는 동안 true — 창이 직접 부른다 */
export function useMarkBoothAdminOpen(open: boolean) {
  useEffect(() => {
    if (!open) return
    openCount += 1
    notify()
    return () => { openCount = Math.max(0, openCount - 1); notify() }
  }, [open])
}

function subscribe(fn: () => void) {
  listeners.add(fn)
  return () => { listeners.delete(fn) }
}

/** 지금 관리자 창이 떠 있는가(훅 밖) */
export const boothAdminOpenNow = () => openCount > 0

/** 관리자 창이 떠 있는가 */
export function useBoothAdminOpen(): boolean {
  return useSyncExternalStore(subscribe, () => openCount > 0, () => false)
}
