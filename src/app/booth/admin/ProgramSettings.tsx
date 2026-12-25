'use client'

// 관리자 「프로그램 설정」(2026-12-09) — 프로그램마다 따로, 이 부스에만.
//   - 매장 화면으로 도는 모드(기본 포토부스 · IDOL!): 화면 디자인(기존 · 레트로 · 맥) · 글꼴 · 배경 · 프레임(src/lib/booth/device-look.ts)
//   - 네 컷(strip) 프로그램: 인화 장수(strip-count.ts)
// 그 밖의 프로그램은 설정할 것이 없다(프로그램마다 제 모양).
import { findBoothMode, PICK_MODE, ROBOT_SHOW_MODE } from '@/lib/booth/modes'
import { JIMFF_MODE } from '@/lib/booth/jimff/mode'
import { findProgram } from '@/lib/booth/programs/catalog'
import { useProgramLook, writeProgramLook } from '@/lib/booth/device-look'
import { DeviceDesignControls } from '@/components/screen/DeviceDesignControls'
import { isFontId, type DeviceSettings } from '@/lib/screen-backgrounds/types'
import { toBoothTheme, toRetroDesktop } from '@/lib/screen-backgrounds/theme'
import type { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { DeviceFrames } from './DeviceFrames'
import { StripMaxControl } from './StripMaxControl'
import { LotteCineControls } from './LotteCineControls'

type ScreenSettings = ReturnType<typeof useScreenBackgrounds>

/** 매장 화면(BoothClient)으로 도는 모드 — 디자인 · 배경 · 프레임을 고른다. 로봇 쇼 · JIMFFLEX 는 제 화면이 따로 있어(BoothScreen) 해당 없다 */
export function isShellMode(id: string): boolean {
  const mode = findBoothMode(id)
  return !mode.program && mode.id !== ROBOT_SHOW_MODE && mode.id !== PICK_MODE && mode.id !== JIMFF_MODE
}

/** 롯데시네마 사주 + 손금 — 카드 얼굴(AI 초상 · 찍은 사진) · 인화지 QR */
export const isComboMode = (id: string): boolean => Boolean(findProgram(findBoothMode(id).program)?.reading?.combo)

/** 「프로그램 설정」이 있는 모드 */
export function hasProgramSettings(id: string): boolean {
  return isShellMode(id) || findProgram(findBoothMode(id).program)?.kind === 'strip' || isComboMode(id)
}

export function ProgramSettings({ mode, screen }: { mode: string; screen: ScreenSettings }) {
  const look = useProgramLook(mode)
  if (!isShellMode(mode)) {
    return (
      <div className="bad-psettings bad-psettings--one rt-scroll">
        <p className="bad-note bad-note--box">이 부스에만 적용돼요.</p>
        {isComboMode(mode) ? <LotteCineControls /> : <StripMaxControl />}
      </div>
    )
  }
  const server = screen.snapshotSettings
  const settings: DeviceSettings = { ...server, ui: look.ui ?? server.ui, font: look.font !== undefined ? look.font : server.font }
  const defaultBg = findBoothMode(mode).defaultBackground
  const backgroundId = look.background ?? defaultBg ?? screen.sharedBackgroundId
  const current = screen.backgrounds.find((b) => b.id === backgroundId) ?? screen.activeBackground
  const desk = toRetroDesktop(current, settings.font)
  const save = async (patch: Partial<DeviceSettings>) => {
    writeProgramLook(mode, { ...(patch.ui ? { ui: patch.ui } : {}), ...(Object.hasOwn(patch, 'font') ? { font: patch.font ?? null } : {}) })
  }
  const pick = (id: string) => {
    const bg = screen.backgrounds.find((b) => b.id === id)
    writeProgramLook(mode, { background: id, ...(bg && isFontId(bg.font) ? { font: bg.font } : {}) })
  }
  return (
    <div className="bth-admin-split">
      <div className="bth-admin-main">
        <div className="bth-admin-settings rt-scroll">
          <p className="bad-note bad-note--box"><b>이 부스</b>의 이 프로그램 화면에만 적용돼요. 디자인을 바꾸면 이 프로그램이 실행 중일 때 화면을 새로고침해요.</p>
          <DeviceDesignControls settings={settings} onSave={save} sample="어떤 사진을 찍을까요? ACSCENT PHOTO" compact eventFont={null} />
          <DeviceFrames mode={mode} />
        </div>
      </div>
      <section className="bth-admin-bgs" aria-label="화면 배경">
        <div className="bth-admin-toolbar">
          <b>화면 배경 · {screen.backgrounds.length}개 <em role="status">{screen.loading ? '불러오는 중…' : '이 부스에만'}</em></b>
          <button type="button" className="rt-btn" disabled={screen.loading} onClick={() => void screen.refresh()}>새로고침</button>
        </div>
        <div className="bth-bg-grid rt-scroll">
          {screen.backgrounds.map((record) => {
            const background = toBoothTheme(record)
            return (
              <button key={background.id} type="button" aria-pressed={backgroundId === background.id} onClick={() => pick(background.id)} className="rt-choice bth-bg-tile">
                <span className="bth-bg-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={record.thumbnail_url || background.image} alt="" loading="lazy" decoding="async" />
                  <span className="bth-bg-sample" style={{ fontFamily: desk.displayFont, fontWeight: desk.displayWeight, letterSpacing: desk.displayTracking }}>어떤 사진을 찍을까요?</span>
                </span>
                <span className="bth-bg-name">
                  <b>{background.title}</b>
                  <em>{background.id === backgroundId ? '적용 중' : '선택'}</em>
                </span>
              </button>
            )
          })}
        </div>
      </section>
    </div>
  )
}
