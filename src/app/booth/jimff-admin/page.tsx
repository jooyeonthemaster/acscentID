import type { Metadata } from 'next'
import { JimffAdmin } from './JimffAdmin'

// 「JIMFFLEX」 통합 관리자 — 바깥 주소 jimfflex.vercel.app/admin(그 프로젝트가 여기로 넘긴다). 포토부스(무대 · 터치 · 데스크) 원격 제어 · 통계 · 사이니지
export const metadata: Metadata = {
  title: 'JIMFFLEX 관리자',
  robots: { index: false, follow: false },
  icons: { icon: '/assets/booth-programs/jimff/admin-icon.png' },
}

export default function JimffAdminPage() {
  return <JimffAdmin />
}
