'use client'

import dynamic from 'next/dynamic'
import { useAutoUpdate } from '@/lib/photobooth/use-auto-update'
import { ScreenDesignContext } from '@/components/mac/design-context'
import { BOOTH_DEMO_PARAM } from '@/lib/booth/demo'
import { isProgramId } from '@/lib/booth/programs/catalog'
import { readDeviceBoothMode } from '@/lib/booth/device-mode'
import { ROBOT_SHOW_MODE, robotProgramOf } from '@/lib/booth/modes'
import { JIMFF_MODE } from '@/lib/booth/jimff/mode'
import { BoothAdminLayer } from './BoothAdminLayer'
import { readJimffSettings } from '@/lib/booth/jimff/settings'

// 기존·레트로·맥 화면 중 기기 설정의 하나만 싣는다 — 클래식과 공통 화면의 전역 CSS가 섞이지 않게(ui-switch.tsx 참고)
const Gate = dynamic(() => import('@/lib/screen-backgrounds/ui-switch').then(m => m.ScreenUiGate), {
  ssr: false,
  loading: () => <div style={{ position: 'fixed', inset: 0, background: '#f4f5f8' }} aria-busy="true" />,
})
const Retro = dynamic(() => import('./BoothClient').then(m => m.BoothClient), { ssr: false })
const Classic = dynamic(() => import('./classic/BoothClassic').then(m => m.BoothClassic), { ssr: false })
// 포토부스 프로그램 14종(런웨이·한복·뮤직비디오 등)은 화면 디자인과 무관한 전용 화면 — 그 모드일 때만 싣는다
// SBS 예능 로봇 쇼(2026-12-12) — 로비 + 관상 · 손금 · 아이돌 · 시대여행
const RobotShow = dynamic(() => import('./robot-show/RobotShowApp').then(m => m.RobotShowApp), {
  ssr: false,
  loading: () => <div style={{ position: 'fixed', inset: 0, background: '#000' }} aria-busy="true" />,
})
// 제천국제음악영화제 겨울 홍보부스 「JIMFFLEX」 포토부스(2026-12-12 초안) — 리모컨 하나로 자동 촬영 · 4×6 인화
const Jimff = dynamic(() => import('./jimff/JimffApp').then(m => m.JimffApp), {
  ssr: false,
  loading: () => <div style={{ position: 'fixed', inset: 0, background: '#141110' }} aria-busy="true" />,
})
/** 짐플렉스 두 화면판의 터치 화면(2026-12-18) — 무대에 오르기 전에 프로그램 고르기. 무대 화면(Jimff)과 같은 컴퓨터의 다른 모니터에 뜬다 */
const JimffTouch = dynamic(() => import('./jimff/JimffTouch').then(m => m.JimffTouch), {
  ssr: false,
  loading: () => <div style={{ position: 'fixed', inset: 0, background: '#141110' }} aria-busy="true" />,
})
/** 짐플렉스 데스크(2026-12-18) — 부스와 다른 PC 에서 결과를 손님에게 보여 주고 다시 뽑는다(직원 · 손님 두 화면) */
const JimffDeskStaff = dynamic(() => import('./jimff/JimffDesk').then(m => m.JimffDeskStaff), {
  ssr: false,
  loading: () => <div style={{ position: 'fixed', inset: 0, background: '#22040a' }} aria-busy="true" />,
})
const JimffDeskGuest = dynamic(() => import('./jimff/JimffDesk').then(m => m.JimffDeskGuest), {
  ssr: false,
  loading: () => <div style={{ position: 'fixed', inset: 0, background: '#8a0e19' }} aria-busy="true" />,
})
/** 짐플렉스 두 앱의 「앱 관리」(오른쪽 아래 2초 — 버전 · 업데이트, 2026-12-18) — 보통 관리자 창(BoothAdminLayer) 대신 */
const JimffAppAdmin = dynamic(() => import('./jimff/JimffAppAdmin').then(m => m.JimffAppAdmin), { ssr: false })
const JimffSettingsPopup = dynamic(() => import('./jimff/JimffOperator').then(m => m.JimffSettingsPopup), { ssr: false })
const Program = dynamic(() => import('./programs/ProgramApp').then(m => m.ProgramApp), {
  ssr: false,
  loading: () => <div style={{ position: 'fixed', inset: 0, background: '#111' }} aria-busy="true" />,
})

export function BoothScreen() {
  useAutoUpdate()
  // 영업용 데모(?demo=1)는 주소의 모드로 — 기기 설정(화면 디자인·운영 모드)을 따르지 않는다.
  // 프로그램 모드면 프로그램 화면, 아니면 매장과 같은 맥 화면
  const query = typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null
  if (query?.get('app') === 'jimff-desk') {
    const demo = query.has(BOOTH_DEMO_PARAM)
    // 데스크는 늘 모니터 한 대(2026-12-21 사용자) — 데모는 주소 하나(직원 화면 · 크게 보기)로
    if (demo) return <JimffDeskStaff demo solo />
    return query.get('screen') === 'staff' ? <JimffDeskStaff /> : <JimffDeskGuest />
  }
  if (query?.get('screen') === 'touch') return <JimffTouch demo={query.has(BOOTH_DEMO_PARAM)} />
  // 짐플렉스 전용 앱(tools/booth-app/build-jimff.mjs) — 운영 모드와 상관없이 늘 짐플렉스 무대 화면
  if (query?.get('app') === 'jimff') return <><Jimff demo={false} own /><JimffAppAdmin pin={() => readJimffSettings().operatorPin} label="포토부스 · 무대 화면" settings={(close) => <JimffSettingsPopup onClose={close} />} /></>
  if (query?.has(BOOTH_DEMO_PARAM)) {
    const mode = query.get('mode')
    if (isProgramId(mode)) return <Program id={mode} demo />
    if (mode === ROBOT_SHOW_MODE) return <RobotShow demo />
    if (mode === JIMFF_MODE) return <Jimff demo />
    // 로봇판(사주 로봇 포토부스) — ?mode=nh-saju-robot&demo=1
    const robotOf = robotProgramOf(mode)
    if (robotOf) return <Program id={robotOf} demo robot />
    return (
      <ScreenDesignContext.Provider value="mac">
        <Retro design="mac" />
      </ScreenDesignContext.Provider>
    )
  }
  // 운영 모드 = 이 부스에 따로 고른 모드(booth/device-mode.ts) → 없으면 모든 부스 공통(서버 캐시).
  // 앱을 다시 켜도 관리자 창에서 마지막으로 고른 프로그램(이 기기 저장)으로 바로 시작한다.
  // 맨 바깥 층(BoothAdminLayer): 오른쪽 아래 길게 누르기 → 관리자 창(어느 단계에서든) · 운영 안내 화면(휴식 · 점검)
  return (
    <>
      <Gate
        target="booth" retro={Retro} classic={Classic}
        special={(mode) => {
          const current = readDeviceBoothMode() ?? mode
          if (current === ROBOT_SHOW_MODE) return <RobotShow demo={false} />
          if (current === JIMFF_MODE) return <Jimff demo={false} />
          const robotOf = robotProgramOf(current)
          if (robotOf) return <Program id={robotOf} demo={false} robot />
          return isProgramId(current) ? <Program id={current} demo={false} /> : null
        }}
      />
      <BoothAdminLayer />
    </>
  )
}
