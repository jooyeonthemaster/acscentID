import { ROBOT_SHOW_HOST } from '@/lib/booth/robot-show/host'
import { BoothScreen } from '../BoothScreen'

// SBS 로봇 쇼 전용 주소의 /booth — middleware.ts 가 그 주소에서만 이 페이지로 바꿔 보낸다(주소창은 /booth 그대로).
// 화면은 /booth 와 같고, 링크를 보낼 때 뜨는 미리보기 그림 · 제목만 로봇 쇼 것(2026-12-13 사용자)
const image = { url: `https://${ROBOT_SHOW_HOST}/assets/booth-programs/robot-show/og.jpg`, width: 1200, height: 630, alt: '로봇 관상가 첫 화면 — 관상 · 손금 · 아이돌 · 시대여행' }
export const metadata = {
  title: '로봇 관상가',
  robots: { index: false, follow: false },
  openGraph: { title: '로봇 관상가', images: [image] },
  twitter: { card: 'summary_large_image', title: '로봇 관상가', images: [image] },
}

export default function RobotShowPage() {
  return <BoothScreen />
}
