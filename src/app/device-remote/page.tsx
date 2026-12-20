import { Suspense } from 'react'
import { DeviceRemote } from './DeviceRemote'

// 매장 기기 원격 관리(2026-12-21 사용자 지시 「내가 원격으로 관리하기 편해야」) — 휴대폰 · 노트북에서 /device-remote?d=funground-byeollae.
// 그 기기 관리자 비밀번호로 연다. 상태 · 원격 조작 · 통계 · 문제 기록 · 알림 설정(노션). 기기 쪽은 lib/funground/device-beat.ts
export const metadata = { title: '기기 원격 관리', robots: { index: false, follow: false } }
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#1d5bd8' }

export default function DeviceRemotePage() {
  return (
    <Suspense fallback={null}>
      <DeviceRemote />
    </Suspense>
  )
}
