import { OpsMonitor } from './OpsMonitor'

// 사무실 상황판(2026-12-23 사용자 「오래 원격으로 운영 중인 포토부스 · 사이니지 송출 대시보드 — 사무실에 늘 켜 두고,
// 문제가 생기면 그 모니터에 로그와 함께 경고, 바로 노션 알림」). 판단은 서버 크론(lib/ops-monitor/watch.ts)이 1분마다.
export const metadata = { title: '현장 기기 상황판', robots: { index: false, follow: false } }
export const viewport = { width: 'device-width', initialScale: 1, themeColor: '#0c0f14' }

export default function OpsMonitorPage() {
  return <OpsMonitor />
}
