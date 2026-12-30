import type { Metadata } from 'next'
import { DemoCatalog } from '@/components/demo/DemoCatalog'

export const metadata: Metadata = {
  title: 'NEANDER AI 체험 데모',
  description: '포토부스 · 키오스크 AI 체험 프로그램을 직접 눌러 보는 데모입니다.',
  robots: { index: false, follow: false },
}

export default function BoothDemoPage() {
  return <DemoCatalog />
}
