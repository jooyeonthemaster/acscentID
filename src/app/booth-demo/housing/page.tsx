import type { Metadata } from 'next'
import { HousingLanding } from './HousingLanding'

// 주거복지대전 AI 체험존 데모 — 링크를 받은 사람만 본다(검색 노출 금지, 로케일 라우팅 밖 middleware.ts). 설명: docs/housing-policy-booth.md
export const metadata: Metadata = {
  title: '주거복지대전 AI 체험존 데모',
  description: '로봇 AI 주거복지 토정비결 · MOVE IN! · 2046! · 미래가족 상상 · ROOM! — 주거복지대전 AI 체험존 5종을 노트북으로 직접 해 보는 데모입니다.',
  robots: { index: false, follow: false },
}

export default function HousingDemoPage() {
  return <HousingLanding />
}
