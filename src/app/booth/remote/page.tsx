import { RemoteDesk } from './RemoteDesk'

// 로봇 쇼 원격 조종 — 노트북 화면(2026-12-14). 전용 주소에서는 /remote(middleware.ts). 부스 코드가 없으면 아무것도 보이지 않는다
export const metadata = { title: '로봇 쇼 원격 조종', robots: { index: false, follow: false } }

export default function RemotePage() {
  return <RemoteDesk />
}
