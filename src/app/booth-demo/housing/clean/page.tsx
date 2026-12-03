import type { Metadata } from 'next'
import { HousingLanding } from '../HousingLanding'
import { DEMO_CLEAN_KEY_PARAM } from '@/lib/demo-clean'
import { readCleanDemoKey } from '@/lib/demo-clean-server'

// 워터마크 없는 주거복지대전 데모 랜딩 — 관리자 비밀번호로 만든 기간 있는 서명(?k=…)이 맞을 때만 demo=clean&k=… 로 연다(/booth-demo/nh/clean 과 같은 규칙).
export const dynamic = 'force-dynamic'
export const metadata: Metadata = {
  title: '주거복지대전 AI 체험존 데모',
  description: '로봇 AI 주거복지 토정비결 · MOVE IN! · 2046! · 미래가족 상상 · ROOM! — 주거복지대전 AI 체험존 5종을 노트북으로 직접 해 보는 데모입니다.',
  robots: { index: false, follow: false },
}

export default async function HousingDemoPageClean({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const key = (await searchParams)[DEMO_CLEAN_KEY_PARAM]
  const valid = typeof key === 'string' && readCleanDemoKey(key) !== null
  return <HousingLanding cleanKey={valid ? key : undefined} cleanRejected={!valid} />
}
