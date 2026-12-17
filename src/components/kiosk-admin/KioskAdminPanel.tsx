'use client'

// 키오스크 현장 관리자 창 — 고객 화면 우측 상단 모서리 → 6자리 PIN 으로 연다. 기존·레트로·맥 셸이 같이 쓴다.
// 2026-12-13 포토부스 관리자 창(BoothAdminDialog · booth/admin)과 같은 틀로 바꿈 — RetroWindow 창 · 위 줄(돌아가기 · 제목 · 앱 종료 · 손님 화면으로) ·
//   홈(지금 이 키오스크 · 프로그램 바꾸기 · 운영 안내 · 화면 · 배경 · 행사 · 최근) · 프로그램 고르기(그림 카드 · 종류 · 검색 · 「이 키오스크에서 시작」).
//   화면·글꼴 · 평소 배경 · 행사 배경 · 운영 안내 화면은 예전 화면을 그 틀 안에 그대로 싣는다(KioskAdminViews · kiosk-admin-shell.css).
//
// 지켜야 하는 동작(예전 관리자 창과 같다):
//  · 고르는 즉시 서버에 저장한다 — 전체 저장/취소 단계가 없다. 창을 닫아도 저장한 것은 되돌아가지 않는다.
//  · 프로그램(운영 모드)은 이 키오스크에만 저장하고 화면을 새로 연다(포토부스와 같다). 화면 · 배경 · 행사 설정은 같은 종류의 키오스크가 모두 따라간다(target=kiosk).
//  · 모드를 바꾸며 전용 배경까지 고르는 모드는 두 번 저장한다 — 모드는 됐는데 배경만 실패할 수 있다(전체 실패가 아니다).
//  · 화면 디자인을 바꾸면 저장 뒤 페이지가 새로 열린다(useScreenUiSwitch) — 관리자 창도 닫힌다.
//  · 컬러·타로와 체험 모드(네일·명함·스킨케어…)는 전용 디자인을 쓴다 — 일반 디자인·글꼴·평소 배경은 매장·사주 모드에서 보인다.
//  · 인증은 10분. 끝나면 저장이 403 으로 거절된다 — 다시 비밀번호를 받는다.
//  · 인터넷이 끊기면 기기(셸)가 PIN 을 확인해 기기 안의 운영 안내 · 시험 출력 · 앱 종료만 연다.

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import {
  ArrowLeft, ArrowRight, Check, CircleAlert, FlaskConical, ImageIcon, Info,
  LockKeyhole as Lock, Palette, Power, RefreshCw, Settings, Type, X } from 'lucide-react'
import { PixelIcon, RETRO_FONT_CLASS, RetroWindow } from '@/components/retro'
import { macFontVars, MAC_SYSTEM_FONT } from '@/components/mac/theme'
import { ScreenDesignContext } from '@/components/mac/design-context'
import { retroDesktopVars, toRetroDesktop } from '@/lib/screen-backgrounds/theme'
import { KIOSK_FONT_CLASS, hanjaFontVar } from '@/app/kiosk/fonts'
import type { KioskBridge } from '@/lib/kiosk/kiosk-bridge'
import { EXPERIENCE_META, kioskExperience } from '@/lib/kiosk/experience'
import { DEFAULT_KIOSK_MODE, findKioskMode, isDeviceKioskMode, type KioskMode } from '@/lib/kiosk/modes'
import { kioskProgramTheme } from '@/lib/kiosk/program-theme'
import { SCREEN_UI_LABELS, type DeviceSettings, type ScreenUi } from '@/lib/screen-backgrounds/types'
import type { LiveEventOverride } from '@/lib/screen-events/types'
import type { ScreenBackground } from '@/lib/screen-backgrounds/types'
import { DEFAULT_RETRO_FONT, findScreenFont, screenFontFamily } from '@/lib/screen-fonts/catalog'
import { ScreenFontFace } from '@/lib/screen-fonts/FontFace'
import { AdminEvents } from './AdminEvents'
import { AdminFontPicker } from './AdminFontPicker'
import { BreakNoticeTab } from './BreakNoticeTab'
import { KioskBreakNoticeView } from './KioskBreakNotice'
import { getBreakNoticeSnapshot, getServerBreakNoticeSnapshot, subscribeBreakNotice, type KioskBreakNotice } from '@/lib/kiosk/break-notice'
import { AdminLayerProvider, AdminModal, Notice, Spinner, errorStatus, errorText, isAuthError, useAdminLayerRoot, useFocusTrap, type NoticeTone } from './admin-ui'
import { KIOSK_VIEW_TITLES, KioskAdminHome, KioskProgramPicker, KioskThumb, type KioskAdminCtx, type KioskAdminView } from './KioskAdminViews'
import { PrintTestRow } from './PrintTest'
import { KioskSamplePrint } from '@/components/screen/SamplePrint'
import { kioskModeInfo, pushRecentKioskMode } from './kiosk-mode-info'
import dynamic from 'next/dynamic'
import '@/components/retro/retro.css'
import '@/components/mac/mac.css'
import './kiosk-admin.css'

// 운세 뽑기 설정(스킨 · 등급 비율 · 흉 · AI 한 줄 · 손 흔들기 · 경품) — 그 모드일 때만 싣는다. 이 키오스크에만 저장(docs/kiosk-fortune.md)
const FortuneAdmin = dynamic(() => import('@/app/kiosk/experience/expansion/fortune/FortuneAdmin'), { ssr: false })

/** useScreenBackgrounds('kiosk') 가 주는 것 중 관리자 창이 쓰는 몫 */
export interface KioskAdminScreen {
  backgrounds: ScreenBackground[]
  /** 지금 화면에 깔린 배경(행사 배경이 우선) */
  activeBackground: ScreenBackground
  /** 평소 배경으로 고른 것 */
  selectedId: string
  loading: boolean
  error: string | null
  refresh: () => Promise<void>
  liveEvent: LiveEventOverride | null
  /** 저장된 기기 설정(행사 글꼴을 덮어쓰기 전 값). mode 는 이 기기의 체험 모드가 있으면 그것 */
  baseSettings: DeviceSettings
  /** 모든 키오스크가 함께 쓰는 운영 모드(서버 값) — 지금은 매장 기본만 저장한다. 다른 값은 예전 방식으로 남은 것 */
  sharedMode: string | null
  /** 이 키오스크에만 켠 체험 모드(기기 저장) */
  deviceMode: string | null
  /** 체험 모드를 이 키오스크에 저장한다(null = 끈다). 기기 저장소를 못 쓰면 false */
  setDeviceMode: (id: string | null) => boolean
  /** 체험 모드가 이 키오스크에 깐 전용 배경(K-WAVE) — 평소 배경 선택보다 먼저 보인다 */
  modeBackground: ScreenBackground | null
  selectBackground: (id: string) => Promise<void>
  saveSettings: (patch: Partial<DeviceSettings>) => Promise<void>
  unlock: (pin: string) => Promise<boolean>
}

/** 관리자 창에서 부르는 프로그램 이름 — kiosk-mode-info(프로그램 고르기 카드)와 같은 이름 */
const modeName = (mode: KioskMode) => kioskModeInfo(mode.id).name
/**
 * 이 모드가 전용 디자인으로 도는가 — 그 이름('컬러'·'타로'·'네일 디자이너'…). 없으면 화면 디자인·글꼴·배경 설정을 따르는 모드다.
 * 컬러·타로는 셸 안의 전용 테마, 체험 모드는 전용 화면 묶음이라 둘 다 화면·글꼴·배경·행사 설정이 보이지 않는다.
 */
const dedicatedDesign = (modeId: string): string | undefined => {
  const theme = kioskProgramTheme(modeId)
  if (theme) return theme === 'color' ? '컬러' : '타로'
  const experience = kioskExperience(modeId)
  return experience ? EXPERIENCE_META[experience].name : undefined
}

const FONT_SAMPLE = '오늘의 최애, 어떤 향으로 기억할까요?'
const defaultFontLabel = (ui: ScreenUi) => (ui === 'retro' ? '기본 (에스코어드림)' : ui === 'mac' ? '기본 (시스템 글꼴)' : '기본 (배경의 글꼴 조합)')
const PIN_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '지우기', '0', '확인'] as const

export function KioskAdminPanel({ open, onOpen, onClose, screen, kiosk }: {
  open: boolean
  onOpen: () => void
  onClose: () => void
  screen: KioskAdminScreen
  kiosk: KioskBridge | undefined
}) {
  const notice = useSyncExternalStore(subscribeBreakNotice, getBreakNoticeSnapshot, getServerBreakNoticeSnapshot)
  if (typeof document === 'undefined') return null
  // 고객 화면의 테마 CSS·zoom 이 닿지 않게 body 에 띄운다
  return createPortal(open
    ? <AdminWindow onClose={onClose} screen={screen} kiosk={kiosk} notice={notice} />
    : <>
        {notice.active && <KioskBreakNoticeView notice={notice} />}
        <AdminHotspot onOpen={onOpen} />
      </>, document.body)
}

/**
 * 관리자 입구 — 화면 오른쪽 위 모서리의 보이지 않는 자리(2026-12-13 사용자 지시: 어느 화면에서든 열리고, 아는 사람만 누르게).
 * 키오스크의 모든 화면(매장 · SCENT! · 체험 모드 · 영상판)이 KioskAdminPanel 을 쓰므로 여기 한 곳에서 맨 위에 깐다 —
 * 분석 · 촬영 카운트다운 · 인쇄 · 영수증 창 · 운영 안내 중에도 열린다. 언어 버튼(위에서 36px 아래)과 겹치지 않는 얇은 띠.
 */
function AdminHotspot({ onOpen }: { onOpen: () => void }) {
  const timer = useRef<number | undefined>(undefined)
  const release = () => { window.clearTimeout(timer.current); timer.current = undefined }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  return (
    <button
      type="button"
      tabIndex={-1}
      aria-label="매장 관리자 설정 열기"
      className="kadm-hotspot"
      // 짧게 눌러도, 길게(1.5초) 눌러도 열린다 — 터치는 길게 누르면 click 이 오지 않는다
      onPointerDown={() => { release(); timer.current = window.setTimeout(onOpen, 1500) }}
      onPointerUp={release}
      onPointerLeave={release}
      onPointerCancel={release}
      onContextMenu={(event) => event.preventDefault()}
      onClick={onOpen}
    />
  )
}

function AdminWindow({ onClose, screen, kiosk, notice }: { onClose: () => void; screen: KioskAdminScreen; kiosk: KioskBridge | undefined; notice: KioskBreakNotice }) {
  /** pin: 비밀번호 받는 중 · ok: 인증됨 · offline: 기기에서 확인(운영 안내·앱 종료만) */
  const [auth, setAuth] = useState<'pin' | 'ok' | 'offline'>('pin')
  const authExpiresAt = useRef(0)
  /** 인증 10분이 끝나 저장이 거절됐다 — 다시 인증하면 보던 화면으로 돌아간다 */
  const [expired, setExpired] = useState(false)
  const [view, setView] = useState<KioskAdminView>('home')
  /** 「프로그램 설정」을 연 모드와, 돌아갈 화면 */
  const [settingsFor, setSettingsFor] = useState<{ mode: string; back: KioskAdminView } | null>(null)
  const [eventId, setEventId] = useState<string | null>(null)
  const [quit, setQuit] = useState<'ask' | 'browser' | null>(null)
  const [flash, setFlash] = useState('')
  const [switching, setSwitching] = useState<string | null>(null)
  const [switchError, setSwitchError] = useState('')
  const layers = useAdminLayerRoot(true, onClose)
  const { ref: panelRef, onKeyDown: trapKeyDown } = useFocusTrap<HTMLDivElement>(true, `${auth}-${expired}-${view}`)
  const scrollRef = useRef<HTMLDivElement>(null)

  const settings = screen.baseSettings
  const mode = findKioskMode(settings.mode)
  const programTheme = kioskProgramTheme(mode.id)
  // 포토부스 관리자 창과 같은 규칙 — 화면 디자인이 레트로면 레트로 창, 그 밖(기존 · 맥)은 맥 모양 창
  const design: 'retro' | 'mac' = settings.ui === 'retro' ? 'retro' : 'mac'
  const desk = toRetroDesktop(screen.activeBackground, settings.font)
  const vars = { ...retroDesktopVars(desk), ...(design === 'mac' ? macFontVars(settings.font ? desk.bodyFont : undefined) : {}) } as CSSProperties

  const onAuthExpired = useCallback(() => setExpired(true), [])
  const authenticated = (kind: 'ok' | 'offline') => {
    authExpiresAt.current = Date.now() + 10 * 60 * 1000
    setAuth(kind)
    setExpired(false)
  }
  // 기기 저장만 쓰는 운영 안내에도 서버 설정과 같은 인증 유효 시간을 적용한다.
  useEffect(() => {
    if (auth === 'pin' || expired) return
    const timer = window.setTimeout(() => setExpired(true), Math.max(0, authExpiresAt.current - Date.now()))
    return () => window.clearTimeout(timer)
  }, [auth, expired])
  const canSaveBreak = () => {
    if (auth !== 'pin' && Date.now() < authExpiresAt.current) return true
    setExpired(true)
    return false
  }
  const go = useCallback((next: KioskAdminView) => { setView(next); setEventId(null); setFlash(''); setSwitchError('') }, [])
  // 화면을 바꾸면 본문을 맨 위로
  useEffect(() => { scrollRef.current?.scrollTo({ top: 0 }) }, [view, eventId])

  /**
   * 이 키오스크를 그 프로그램으로 — 포토부스처럼 기기에 저장하고 화면을 새로 연다(손님 진행 상태를 남기지 않게).
   * 매장 기본은 이 키오스크의 체험 모드를 끈다. 예전 방식으로 모든 키오스크에 저장된 체험 모드가 남아 있으면 그것도 매장 기본으로 되돌린다.
   */
  const switchTo = useCallback(async (id: string) => {
    if (switching) return
    setSwitching(id)
    setSwitchError('')
    const fail = (message: string) => { setSwitchError(message); setSwitching(null) }
    if (id === DEFAULT_KIOSK_MODE.id) {
      if (isDeviceKioskMode(screen.sharedMode)) {
        try {
          await screen.saveSettings({ mode: null })
        } catch (error) {
          if (isAuthError(error)) { setSwitching(null); setExpired(true); return }
          fail(`${errorText(error, '바꾸지 못했어요.')} 지금 프로그램을 그대로 유지했어요.`)
          return
        }
      }
      if (!screen.setDeviceMode(null)) { fail('이 키오스크에 저장하지 못했어요.'); return }
    } else if (!screen.setDeviceMode(id)) {
      fail('이 키오스크에 저장하지 못했어요.')
      return
    }
    pushRecentKioskMode(id)
    onClose()
    window.setTimeout(() => window.location.reload(), 60)
  }, [switching, screen, onClose])
  const openSettings = useCallback((id: string) => { setSettingsFor({ mode: id, back: view }); setView('program'); setSwitchError('') }, [view])

  const ctx: KioskAdminCtx = {
    current: mode.id, deviceMode: screen.deviceMode, switchTo, switching, switchError, go, openSettings,
    notice: { active: notice.active, title: notice.title || (notice.kind === 'closed' ? '운영 종료' : '브레이크 타임') },
    storeThumb: screen.activeBackground.thumbnail_url || screen.activeBackground.image_url || null,
    dedicated: dedicatedDesign(mode.id),
    liveEvent: !programTheme && mode.storeEvents ? screen.liveEvent?.title ?? null : null,
    kiosk,
    deviceLabel: kiosk?.version.startsWith('android-') ? `안드로이드 앱 ${kiosk.version.slice(8)}` : undefined,
  }
  const askQuit = () => setQuit(kiosk?.isElectron ? 'ask' : 'browser')

  const shell = (title: string, content: ReactNode, small = false) => (
    <AdminLayerProvider value={layers}>
      <ScreenDesignContext.Provider value={design}>
        <div className={`rt rt--kiosk kadm2 ${RETRO_FONT_CLASS} ${KIOSK_FONT_CLASS}`} data-ui={design} data-tone={desk.tone} style={vars}
          onPointerDown={(event) => { if (event.target === event.currentTarget) layers.dismiss() }}>
          <ScreenFontFace ids={[desk.fontId]} />
          <div ref={panelRef} className="kadm2-dialog" data-small={small || undefined} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1} onKeyDown={trapKeyDown}>
            <RetroWindow icon="lock" title="KIOSK ADMIN" onClose={onClose} closeLabel="손님 화면으로" bodyClassName="kadm2-body">
              {content}
            </RetroWindow>
            <div className="kadm kadm--embed">
              {quit === 'ask' && (
                <AdminModal label="앱 종료" onClose={() => setQuit(null)} className="kadm-quit">
                  <Power className="kadm-gen-icon" data-tone="danger" size={52} strokeWidth={1.7} aria-hidden="true" />
                  <h3>앱을 종료할까요?</h3>
                  <p>종료하면 손님이 이용할 수 없어요.<br />다시 켜려면 바탕화면의 바로가기를 눌러 주세요.</p>
                  <div className="kadm-modal-actions">
                    <button type="button" className="kadm-btn" data-autofocus onClick={() => { setQuit(null); setFlash('관리자 화면으로 돌아왔어요.') }}>계속 운영</button>
                    <button type="button" className="kadm-btn kadm-btn--danger" onClick={() => { setQuit(null); void kiosk?.quitApp() }}>앱 종료</button>
                  </div>
                </AdminModal>
              )}
              {quit === 'browser' && (
                <AdminModal label="앱 종료" onClose={() => setQuit(null)} className="kadm-quit">
                  <Info className="kadm-gen-icon" data-tone="info" size={52} strokeWidth={1.7} aria-hidden="true" />
                  <h3>브라우저에서 실행 중이에요</h3>
                  <p>이 환경에서는 앱을 종료할 수 없어요.<br />키오스크 앱에서만 종료할 수 있어요. 브라우저는 창을 닫아 주세요.</p>
                  <div className="kadm-modal-actions"><button type="button" className="kadm-btn kadm-btn--primary" data-autofocus onClick={() => setQuit(null)}>확인</button></div>
                </AdminModal>
              )}
            </div>
          </div>
        </div>
      </ScreenDesignContext.Provider>
    </AdminLayerProvider>
  )

  /** 포토부스 관리자 창의 위 줄 — 돌아가기 · 제목 · (홈에서만) 앱 종료 · 손님 화면으로 */
  const nav = (title: string, back?: { label: string; run: () => void }, quitButton = false) => (
    <div className="bad-nav">
      {back && (
        <button type="button" className="rt-btn" onClick={back.run}><ArrowLeft size={20} aria-hidden="true" /> {back.label}</button>
      )}
      <h2>{title}</h2>
      <span className="bad-nav-sp" />
      {quitButton && <button type="button" className="rt-btn rt-btn--danger" onClick={askQuit}><Power size={20} aria-hidden="true" /> 앱 종료</button>}
      <button type="button" className="rt-btn rt-btn--primary" onClick={onClose}><X size={20} aria-hidden="true" /> 손님 화면으로</button>
    </div>
  )

  // ── 인증 ──
  if (auth === 'pin') {
    return shell('관리자 인증',
      <PinPad kiosk={kiosk} unlock={screen.unlock} reauth={expired} onClose={onClose}
        onUnlocked={() => authenticated('ok')} onOffline={() => authenticated('offline')} />, true,
    )
  }

  // ── 인터넷 없이 열린 창 — 기기 안의 운영 안내와 앱 종료만 ──
  if (auth === 'offline' && !expired) {
    return shell('운영 안내 화면',
      <>
        {nav('운영 안내 화면', undefined, true)}
        <div className="kadm2-scroll" ref={scrollRef}>
          <div className="kadm kadm--embed">
            <div className="kadm-pane">
              <Notice tone="warn" title="인터넷 없이 기기에서 인증했어요.">이 키오스크의 운영 안내 · 시험 출력 · 앱 종료만 사용할 수 있어요. 다른 설정은 인터넷 연결 후 변경해 주세요.</Notice>
              <BreakNoticeTab notice={notice} onClose={onClose} canSave={canSaveBreak} />
              <PrintTestRow kiosk={kiosk} />
            </div>
          </div>
        </div>
      </>,
    )
  }

  // ── 인증 시간이 끝났다 ──
  if (expired) {
    return shell('관리자 인증',
      <>
        {nav('관리자 인증')}
        <div className="kad-expired">
          <Lock size={48} strokeWidth={1.6} aria-hidden="true" />
          <b>관리자 인증이 필요해요</b>
          <span>인증 후 10분이 지났어요.<br />다시 비밀번호를 입력해 주세요. 방금 누른 설정은 저장되지 않았어요.</span>
          <div className="kad-expired-actions">
            <button type="button" className="rt-btn" onClick={onClose}>닫기</button>
            <button type="button" className="rt-btn rt-btn--primary" data-autofocus onClick={() => setAuth('pin')}>다시 인증</button>
          </div>
        </div>
      </>, true,
    )
  }

  const settingsInfo = settingsFor ? kioskModeInfo(settingsFor.mode) : null
  const title = view === 'program' && settingsInfo ? `${settingsInfo.wordmark} 설정` : KIOSK_VIEW_TITLES[view]
  const back = view === 'home' ? undefined
    : view === 'events' && eventId ? { label: '목록', run: () => setEventId(null) }
      : view === 'program' && settingsFor && settingsFor.back === 'programs' ? { label: '프로그램', run: () => setView('programs') }
        : { label: '홈', run: () => go('home') }
  const legacyNote = !screen.deviceMode && isDeviceKioskMode(screen.sharedMode)
    ? `지금 프로그램(${kioskModeInfo(mode.id).name})은 예전 방식으로 모든 키오스크에 함께 저장돼 있어요. 매장 기본을 고르면 모든 키오스크가 매장 기본으로 돌아가고, 다른 프로그램을 고르면 이 키오스크만 바뀌어요.`
    : undefined
  const embed = (node: ReactNode) => (
    <div className="kadm2-scroll" ref={scrollRef}>
      <div className="kadm kadm--embed">{node}</div>
    </div>
  )

  return shell(title,
    <div className="bad-view">
      {nav(title, back, view === 'home')}
      {flash && <p className="kadm2-flash" role="status">{flash}</p>}
      {view === 'home' && (
        <div className="kadm2-scroll" ref={scrollRef}>
          <KioskAdminHome ctx={ctx} />
        </div>
      )}
      {view === 'programs' && <KioskProgramPicker ctx={ctx} legacyNote={legacyNote} />}
      {view === 'program' && settingsFor && (
        <div className="kadm2-scroll" ref={scrollRef}>
          <ProgramSettingsView screen={screen} modeId={settingsFor.mode} onAuthExpired={onAuthExpired} />
        </div>
      )}
      {view === 'look' && embed(<LookTab screen={screen} onAuthExpired={onAuthExpired} go={go} />)}
      {view === 'backgrounds' && embed(<BackgroundsTab screen={screen} onAuthExpired={onAuthExpired} />)}
      {view === 'break' && embed(<BreakNoticeTab notice={notice} onClose={onClose} canSave={canSaveBreak} />)}
      {view === 'samples' && (
        <div className="kadm2-scroll" ref={scrollRef}>
          <KioskSamplePrint kiosk={kiosk} onAuthExpired={onAuthExpired} />
        </div>
      )}
      {view === 'events' && embed(
        <AdminEvents modeName={kioskModeInfo(mode.id).name} storeEvents={mode.storeEvents && !programTheme} detailId={eventId} onDetail={setEventId}
          onApplied={() => void screen.refresh()} onAuthExpired={onAuthExpired} onHome={() => go('home')} />,
      )}
    </div>,
  )
}

// ───────────────────────── 인증(PIN) ─────────────────────────

function PinPad({ kiosk, unlock, reauth, onUnlocked, onOffline, onClose }: {
  kiosk: KioskBridge | undefined
  unlock: (pin: string) => Promise<boolean>
  /** 인증 시간이 끝나 다시 받는 중 */
  reauth: boolean
  onUnlocked: () => void
  onOffline: () => void
  onClose: () => void
}) {
  const [pin, setPin] = useState('')
  const [checking, setChecking] = useState(false)
  const [error, setError] = useState<{ title: string; text: string } | null>(null)
  /** 입력이 너무 많아 서버가 1분간 막았다(429) */
  const [limited, setLimited] = useState(false)
  const request = useRef(0)
  useEffect(() => () => { request.current += 1 }, [])
  useEffect(() => {
    if (!limited) return
    const timer = window.setTimeout(() => setLimited(false), 60_000)
    return () => window.clearTimeout(timer)
  }, [limited])

  const press = useCallback(async (key: string) => {
    if (checking || limited) return
    setError(null)
    if (key === '지우기') { setPin((value) => value.slice(0, -1)); return }
    // 6자리가 차면 확인 버튼 없이 바로 인증한다. 확인 버튼은 다시 시도용
    let next = pin
    if (key !== '확인') {
      if (pin.length >= 6) return
      next = `${pin}${key}`.slice(0, 6)
      setPin(next)
      if (next.length < 6) return
    }
    if (next.length !== 6) return
    setChecking(true)
    const id = ++request.current
    const wrong = () => setError({ title: '비밀번호가 올바르지 않습니다.', text: '다시 입력해 주세요.' })
    /* 서버에 닿지 못하면 기기(셸)에 PIN 을 확인받아 운영 안내·앱 종료를 연다. 처리했으면 true */
    const offline = async () => {
      if (!kiosk?.checkAdminPin) return false
      const ok = await kiosk.checkAdminPin(next).catch(() => false)
      if (id !== request.current) return true
      setPin('')
      if (ok) onOffline()
      else wrong()
      return true
    }
    try {
      // 끊긴 게 확실하면 서버 응답(최대 12초)을 기다리지 않는다
      if (navigator.onLine === false && (await offline())) return
      const ok = await unlock(next)
      if (id !== request.current) return
      setPin('')
      if (ok) onUnlocked()
      else wrong()
    } catch (cause) {
      if (id !== request.current) return
      if (errorStatus(cause) === 429) { setPin(''); setLimited(true); return }
      if (await offline()) return
      setPin('')
      const unreachable = cause instanceof TypeError || navigator.onLine === false || (cause instanceof DOMException && cause.name === 'TimeoutError')
      setError(unreachable
        ? { title: '인터넷에 연결되어 있지 않습니다.', text: '연결을 확인한 뒤 다시 입력해 주세요.' }
        : { title: '인증하지 못했어요.', text: errorText(cause, '연결을 확인한 뒤 다시 입력해 주세요.') })
    } finally {
      if (id === request.current) setChecking(false)
    }
  }, [pin, checking, limited, kiosk, unlock, onUnlocked, onOffline])

  // 실제 키보드 — 숫자 · Backspace · Enter
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!/^[0-9]$/.test(event.key) && event.key !== 'Backspace' && event.key !== 'Enter') return
      event.preventDefault()
      void press(event.key === 'Backspace' ? '지우기' : event.key === 'Enter' ? '확인' : event.key)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [press])

  const cancelCheck = () => { request.current += 1; setChecking(false); setPin('') }
  return (
    <div className="kad-pin">
      <h2>{limited ? '잠시 후 다시 시도해 주세요' : '관리자 인증'}</h2>
      <p className="kad-pin-sub">
        {limited ? '입력이 너무 많았어요. 1분 후 다시 입력할 수 있어요.' : reauth ? '인증 후 10분이 지났어요. 관리자 비밀번호 6자리를 다시 입력해 주세요.' : '관리자 비밀번호 6자리를 눌러 주세요'}
      </p>
      <div className="kad-pin-dots rt-field" role="img" aria-label={`${pin.length}자리 입력됨`}>
        {Array.from({ length: 6 }, (_, index) => <i key={index} data-filled={index < pin.length || undefined} />)}
      </div>
      <div className="kad-pin-status" aria-live="polite">
        {checking && <span>인증 확인 중…</span>}
        {!checking && limited && <span>입력 대기</span>}
        {!checking && !limited && error && <div role="alert"><b>{error.title}</b><span>{error.text}</span></div>}
      </div>
      <div className="kad-pin-pad">
        {PIN_KEYS.map((key) => (
          <button key={key} type="button" className="rt-btn" data-action={key === '확인' || key === '지우기' || undefined} aria-label={key === '지우기' ? '지우기' : undefined}
            disabled={checking || limited || (key === '확인' && pin.length !== 6)} onClick={() => void press(key)}>
            {key === '지우기' ? <PixelIcon name="backspace" size={34} /> : key}
          </button>
        ))}
      </div>
      {checking
        ? <button type="button" className="rt-btn" onClick={cancelCheck}>취소</button>
        : <button type="button" className="rt-btn" data-autofocus onClick={onClose}>손님 화면으로 돌아가기</button>}
    </div>
  )
}

// ───────────────────────── 프로그램 설정(사주 · 운세 뽑기) ─────────────────────────

/** 그 프로그램만의 설정 — 사주(한자 글꼴 · 영수증 양식, 모든 키오스크 공유)와 운세 뽑기(이 키오스크만). 포토부스 「프로그램 설정」과 같은 자리 */
function ProgramSettingsView({ screen, modeId, onAuthExpired }: { screen: KioskAdminScreen; modeId: string; onAuthExpired: () => void }) {
  const [sajuBusy, setSajuBusy] = useState<string | null>(null)
  const [sajuNotice, setSajuNotice] = useState<{ tone: NoticeTone; text: string } | null>(null)
  const info = kioskModeInfo(modeId)
  const target = findKioskMode(modeId)
  const settings = screen.baseSettings
  const busy = Boolean(sajuBusy)
  const saveSaju = async (key: 'hanjaFont' | 'receiptStyle', value: string, label: string) => {
    if (busy) return
    setSajuBusy(key); setSajuNotice(null)
    try {
      await screen.saveSettings({ [key]: value } as Partial<DeviceSettings>)
      setSajuNotice({ tone: 'ok', text: `${label}(으)로 저장했어요.` })
    } catch (error) {
      if (isAuthError(error)) onAuthExpired()
      else setSajuNotice({ tone: 'error', text: `${errorText(error, '저장하지 못했어요.')} 이전 설정을 유지했어요.` })
    } finally { setSajuBusy(null) }
  }
  const hanja = settings.hanjaFont ?? 'kaishu'
  const receipt = settings.receiptStyle ?? 'sheet'

  return (
    <>
      <div className="kad-program-head">
        <KioskThumb info={info} size="sm" />
        <div><b>{info.wordmark} {info.name}</b><span>{info.note}</span></div>
      </div>
      <div className="kadm kadm--embed">
        <div className="kadm-pane">
          {target.programs.includes('saju') && (
            <section className="kadm-block">
              <h2 className="kadm-h1">사주 표시 설정</h2>
              <Notice compact>사주 프로그램에서만 표시됩니다. 이 매장의 모든 키오스크에 공유돼요.</Notice>
              {sajuNotice && <Notice tone={sajuNotice.tone} compact>{sajuNotice.text}</Notice>}
              <h3 className="kadm-h2">한자 글꼴</h3>
              <p className="kadm-sub">화면과 영수증의 명식 한자에 적용돼요.</p>
              <div className="kadm-pair" role="radiogroup" aria-label="한자 글꼴">
                {([['kaishu', '해서'], ['gothic', '고딕']] as const).map(([id, label]) => (
                  <button key={id} type="button" role="radio" aria-checked={hanja === id} data-on={hanja === id || undefined} disabled={busy || hanja === id} onClick={() => void saveSaju('hanjaFont', id, `한자 글꼴을 ${label}`)}>
                    <span className="kadm-pair-head"><span className="kadm-radio kadm-radio--dot" data-on={hanja === id || undefined} aria-hidden="true" />{label}</span>
                    <span className="kadm-hanja" lang="zh-Hant" style={{ fontFamily: hanjaFontVar(id) }}>甲子 乙丑<br />丙寅 丁卯</span>
                  </button>
                ))}
              </div>
              <h3 className="kadm-h2">영수증 양식</h3>
              <p className="kadm-sub">같은 내용을 다른 구성으로 인쇄해요. 아래는 구성만 보여 주는 약도예요.</p>
              <div className="kadm-pair" role="radiogroup" aria-label="영수증 양식">
                {([['sheet', '감정서형'], ['prescription', '처방전형']] as const).map(([id, label]) => (
                  <button key={id} type="button" role="radio" aria-checked={receipt === id} data-on={receipt === id || undefined} disabled={busy || receipt === id} onClick={() => void saveSaju('receiptStyle', id, `영수증 양식을 ${label}`)}>
                    <span className="kadm-pair-head"><span className="kadm-radio kadm-radio--dot" data-on={receipt === id || undefined} aria-hidden="true" />{label}</span>
                    <ReceiptSketch style={id} hanja={hanja} />
                  </button>
                ))}
              </div>
            </section>
          )}
          {target.experience === 'fortune' && <FortuneAdmin />}
        </div>
      </div>
    </>
  )
}

/** 사주 영수증 두 양식의 구성 — 실제 인쇄물(receipt-canvas)의 차이만 옮긴 약도. 감정서형은 명식 격자표·오행 칸·인장, 처방전형은 큰 한자 제목의 이전 양식 */
function ReceiptSketch({ style, hanja }: { style: 'sheet' | 'prescription'; hanja: 'kaishu' | 'gothic' }) {
  const font: CSSProperties = { fontFamily: hanjaFontVar(hanja) }
  return style === 'sheet' ? (
    <span className="kadm-receipt" aria-hidden="true">
      <b lang="zh-Hant" style={font}>四柱鑑定書</b>
      <em>사주 향 감정서</em>
      <span className="kadm-receipt-grid">
        {['時', '日', '月', '年'].map((label) => <i key={label} lang="zh-Hant" style={font}>{label}</i>)}
        {['丁卯', '丙寅', '乙丑', '甲子'].map((text) => <i key={text} lang="zh-Hant" style={font}>{text}</i>)}
      </span>
      <span className="kadm-receipt-row">
        <span className="kadm-receipt-boxes">{['木', '火', '土', '金', '水'].map((text) => <i key={text} lang="zh-Hant" style={font}>{text}</i>)}</span>
        <i className="kadm-receipt-seal" lang="zh-Hant" style={font}>印</i>
      </span>
      <small>명식 격자표 · 오행 칸 · 인장</small>
    </span>
  ) : (
    <span className="kadm-receipt" data-style="prescription" aria-hidden="true">
      <b lang="zh-Hant" style={font}>四柱香 處方箋</b>
      <em>사주 향 처방전</em>
      <span className="kadm-receipt-plain" lang="zh-Hant" style={font}>甲子 乙丑 丙寅 丁卯</span>
      <span className="kadm-receipt-line">命과 香 · 처방의 연유</span>
      <span className="kadm-receipt-line">處方 香 · 처방 향</span>
      <small>큰 한자 제목 · 이전 양식</small>
    </span>
  )
}

// ───────────────────────── 화면·글꼴 ─────────────────────────

const DESIGNS: ScreenUi[] = ['classic', 'retro', 'mac']

function LookTab({ screen, onAuthExpired, go }: { screen: KioskAdminScreen; onAuthExpired: () => void; go: (view: KioskAdminView) => void }) {
  const [uiSave, setUiSave] = useState<{ phase: 'saving' | 'failed'; ui: ScreenUi; message?: string } | null>(null)
  const [fontSave, setFontSave] = useState<{ phase: 'saving' | 'saved' | 'failed'; message?: string } | null>(null)
  const [picker, setPicker] = useState(false)
  const settings = screen.baseSettings
  const mode = findKioskMode(settings.mode)
  const theme = dedicatedDesign(mode.id)
  const eventFont = !theme && screen.liveEvent?.font ? screen.liveEvent : null
  /** 체험 모드의 전용 배경(K-WAVE)이 제 글꼴로 보이는 중 */
  const modeFont = !theme && !eventFont ? findScreenFont(screen.modeBackground?.font) : undefined
  const busy = uiSave?.phase === 'saving' || fontSave?.phase === 'saving'
  const previewFont = settings.font ?? (settings.ui === 'retro' ? DEFAULT_RETRO_FONT : null)
  const fontLabel = findScreenFont(settings.font)?.label ?? defaultFontLabel(settings.ui)

  const pickUi = async (ui: ScreenUi) => {
    if (busy || ui === settings.ui) return
    setUiSave({ phase: 'saving', ui }); setFontSave(null)
    try {
      // 저장되면 셸이 페이지를 새로 연다(useScreenUiSwitch) — 이 창도 같이 닫힌다
      await screen.saveSettings({ ui })
    } catch (error) {
      if (isAuthError(error)) { setUiSave(null); onAuthExpired(); return }
      setUiSave({ phase: 'failed', ui, message: errorText(error, '저장하지 못했어요.') })
    }
  }
  const pickFont = async (font: string | null) => {
    setPicker(false)
    if (busy || font === settings.font) return
    setFontSave({ phase: 'saving' }); setUiSave(null)
    try {
      await screen.saveSettings({ font })
      setFontSave({ phase: 'saved' })
    } catch (error) {
      if (isAuthError(error)) { setFontSave(null); onAuthExpired(); return }
      setFontSave({ phase: 'failed', message: errorText(error, '저장하지 못했어요.') })
    }
  }

  return (
    <div className="kadm-pane">
      <ScreenFontFace ids={[previewFont, eventFont?.font ?? null]} />
      <div className="kadm-pane-head">
        <div>
          <p className="kadm-sub">매장·사주 모드의 기본 화면과 글씨를 바꿔요.</p>
        </div>
        <span className="kadm-pill" data-tone="plan">{modeName(mode)}</span>
      </div>

      {theme && (
        <>
          <div className="kadm-callout">
            <Palette size={46} strokeWidth={1.5} aria-hidden="true" />
            <div><b>전용 디자인 사용 중</b><span>퍼스널 컬러·타로와 체험 모드는 각 서비스의 전용 디자인을 사용해요.</span></div>
          </div>
          <Notice compact>지금 화면에는 {theme} 전용 디자인이 보여요. 아래 화면 디자인·글꼴과 평소 배경은 저장되지만 매장·사주 모드에서만 보입니다.</Notice>
        </>
      )}
      {eventFont && (
        <>
          <div className="kadm-callout">
            <Type size={46} strokeWidth={1.5} aria-hidden="true" />
            <div><b>행사 글꼴 우선 적용</b><span>‘{eventFont.title}’ 행사가 적용되는 동안 행사 배경의 글꼴을 사용해요.</span></div>
          </div>
          <dl className="kadm-facts kadm-facts--card">
            <div><dt>평소 선택한 글꼴</dt><dd><b>{fontLabel}</b><em>행사 후 돌아갈 기본값</em></dd></div>
            <div><dt>지금 적용된 글꼴</dt><dd><b style={{ fontFamily: screenFontFamily(eventFont.font) }}>{findScreenFont(eventFont.font)?.label ?? eventFont.font}</b><span className="kadm-pill" data-tone="ok">행사 적용 중</span></dd></div>
          </dl>
          <Notice compact>아래에서 글꼴을 바꾸면 저장되지만, 화면에는 행사가 끝나거나 해제된 뒤에 보여요.</Notice>
          <button type="button" className="kadm-linkrow" onClick={() => go('events')}>
            <Settings size={30} strokeWidth={1.5} aria-hidden="true" /><span><b>행사 배경 설정 보기</b></span><ArrowRight size={22} strokeWidth={2} aria-hidden="true" />
          </button>
        </>
      )}

      {modeFont && <Notice compact>지금 화면에는 {modeName(mode)} 전용 배경과 글꼴({modeFont.label})이 보여요. 아래에서 고른 글꼴은 저장되고 매장 기본에서 보여요.</Notice>}

      <h3 className="kadm-h2">화면 디자인</h3>
      {uiSave?.phase === 'failed' && (
        <Notice tone="error" title="화면 디자인을 바꾸지 못했어요." action={<button type="button" className="kadm-btn kadm-btn--small kadm-btn--danger" onClick={() => void pickUi(uiSave.ui)}>다시 시도</button>}>
          {SCREEN_UI_LABELS[settings.ui]} 디자인을 그대로 유지했어요. {uiSave.message}
        </Notice>
      )}
      <div className="kadm-designs" role="radiogroup" aria-label="화면 디자인">
        {DESIGNS.map((ui) => {
          const on = settings.ui === ui
          return (
            <button key={ui} type="button" role="radio" aria-checked={on} data-on={on || undefined} disabled={busy || on} onClick={() => void pickUi(ui)}>
              {on && <span className="kadm-check" aria-hidden="true"><Check size={20} strokeWidth={3} /></span>}
              <span className="kadm-design" data-ui={ui} aria-hidden="true">
                <i className="kadm-design-bar" />
                <FlaskConical size={34} strokeWidth={1.5} />
                <b>나의 향 찾기</b>
                <em>시작하기</em>
              </span>
              <b>{SCREEN_UI_LABELS[ui]}</b>
              {on && <span className="kadm-pill" data-tone="plan">현재 선택</span>}
            </button>
          )
        })}
      </div>
      <p className="kadm-hint"><CircleAlert size={22} strokeWidth={1.8} aria-hidden="true" />디자인을 바꾸면 화면이 새로 열려 고객 시작 화면으로 돌아가고, 관리자 창도 닫혀요.</p>

      <h3 className="kadm-h2">글꼴</h3>
      {fontSave?.phase === 'saving' && <Notice tone="busy" compact>글꼴을 저장하고 있어요…</Notice>}
      {fontSave?.phase === 'saved' && <Notice tone="ok" compact>{eventFont ? '글꼴을 저장했어요. 지금은 행사 글꼴이 보이고, 행사가 끝나면 이 글꼴이 보여요.' : theme ? '글꼴을 저장했어요. 매장·사주 모드에서 보여요.' : modeFont ? '글꼴을 저장했어요. 매장 기본에서 보여요.' : '글꼴을 저장했어요. 화면에 바로 적용됩니다.'}</Notice>}
      {fontSave?.phase === 'failed' && <Notice tone="error" title="글꼴을 바꾸지 못했어요.">이전 글꼴을 그대로 유지했어요. {fontSave.message}</Notice>}
      <section className="kadm-fontcard">
        <div className="kadm-fontcard-head">
          <div><span>{eventFont ? '평소 선택한 글꼴' : '현재 글꼴'}</span><b>{fontLabel}</b></div>
          <button type="button" className="kadm-btn kadm-btn--small" disabled={busy} onClick={() => setPicker(true)}>글꼴 고르기 <ArrowRight size={20} strokeWidth={2} aria-hidden="true" /></button>
        </div>
        <div className="kadm-fontcard-sample" style={{ fontFamily: settings.ui === 'mac' && !settings.font ? MAC_SYSTEM_FONT : screenFontFamily(previewFont) }}>
          <span>글꼴 미리보기</span>
          <b>{FONT_SAMPLE}</b>
          <em>가나다 ABC 123</em>
        </div>
      </section>
      <Notice tone="ok" title="선택하면 바로 저장돼요.">별도의 저장 버튼은 필요 없어요. 같은 종류의 키오스크에 모두 적용됩니다.</Notice>

      {picker && (
        <AdminFontPicker value={settings.font} defaultLabel={defaultFontLabel(settings.ui)} defaultNote="화면 디자인의 기본 글꼴" defaultFont={settings.ui === 'retro' ? DEFAULT_RETRO_FONT : null}
          onPick={(font) => void pickFont(font)} onClose={() => setPicker(false)} />
      )}
      {uiSave?.phase === 'saving' && (
        <AdminModal label="화면 디자인 바꾸는 중" onClose={null} className="kadm-switching">
          <Spinner size={46} />
          <h3>화면 디자인을 바꾸고 있어요</h3>
          <p>{SCREEN_UI_LABELS[settings.ui]} → <b>{SCREEN_UI_LABELS[uiSave.ui]}</b></p>
          <p>저장되면 새 디자인으로 고객 시작 화면이 다시 열려요.<br />관리자 창은 곧 닫혀요.</p>
        </AdminModal>
      )}
    </div>
  )
}

// ───────────────────────── 평소 배경 ─────────────────────────

type BackgroundSave =
  | { phase: 'saving'; id: string }
  | { phase: 'saved'; id: string; font: string | null }
  | { phase: 'failed'; id: string; message: string }
  /** 목록에는 있지만 지워졌거나 꺼진 배경(409) */
  | { phase: 'gone'; id: string }

function BackgroundsTab({ screen, onAuthExpired }: { screen: KioskAdminScreen; onAuthExpired: () => void }) {
  const [save, setSave] = useState<BackgroundSave | null>(null)
  const [refreshing, setRefreshing] = useState(false)
  const settings = screen.baseSettings
  const mode = findKioskMode(settings.mode)
  const theme = dedicatedDesign(mode.id)
  const saving = save?.phase === 'saving'
  const title = (id: string) => screen.backgrounds.find((item) => item.id === id)?.title ?? '고른 배경'
  // 지금 고른 배경을 맨 앞에 — 탭을 연 때 기준이라 고르는 동안에는 순서가 바뀌지 않는다
  const [firstId] = useState(screen.selectedId)
  const list = useMemo(() => [...screen.backgrounds].sort((x, y) => Number(y.id === firstId) - Number(x.id === firstId)), [screen.backgrounds, firstId])

  const refresh = async () => {
    if (refreshing || saving) return
    setRefreshing(true)
    try { await screen.refresh() } finally { setRefreshing(false) }
  }
  const pick = async (id: string) => {
    if (saving || refreshing || id === screen.selectedId) return
    setSave({ phase: 'saving', id })
    try {
      await screen.selectBackground(id)
      setSave({ phase: 'saved', id, font: screen.backgrounds.find((item) => item.id === id)?.font ?? null })
    } catch (error) {
      if (isAuthError(error)) { setSave(null); onAuthExpired(); return }
      setSave(errorStatus(error) === 409 ? { phase: 'gone', id } : { phase: 'failed', id, message: errorText(error, '저장하지 못했어요.') })
    }
  }
  const showing = theme
    ? `지금 화면에는 ${theme} 전용 디자인이 보여요. 여기서 고른 배경은 저장되고 매장·사주 모드에서 보여요.`
    : screen.modeBackground
      ? `지금 화면에는 ${modeName(mode)} 전용 배경이 보여요(이 키오스크만). 여기서 고른 배경은 저장되고 매장 기본에서 보여요.`
      : screen.liveEvent
        ? `지금 화면에는 ‘${screen.liveEvent.title}’ 행사 배경이 보여요. 여기서 고른 배경은 저장되고, 적용 중인 행사가 없을 때 보여요.`
        : ''

  return (
    <div className="kadm-pane">
      <ScreenFontFace ids={screen.backgrounds.map((item) => item.font ?? null)} />
      <div className="kadm-pane-head">
        <div>
          <p className="kadm-sub">행사가 없을 때 보여줄 배경이에요. · {screen.backgrounds.length}개</p>
        </div>
        <button type="button" className="kadm-btn kadm-btn--small" disabled={refreshing || saving || screen.loading} onClick={() => void refresh()}>
          새로고침 <RefreshCw className={refreshing ? 'kadm-rotating' : undefined} size={20} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>

      {/* 목록 아래쪽에서 눌러도 결과가 보이게 위에 붙여 둔다 */}
      {save && (
        <div className="kadm-sticky">
          {save.phase === 'saving' && <Notice tone="busy" title="배경을 저장하는 중이에요.">잠시만 기다려 주세요.</Notice>}
          {save.phase === 'saved' && (
            <Notice tone="ok" title="배경이 변경됐어요.">
              {save.font && findScreenFont(save.font) ? `추천 글꼴 ${findScreenFont(save.font)?.label}도 함께 적용됐어요.` : `${title(save.id)} 배경으로 저장했어요.`}
            </Notice>
          )}
          {save.phase === 'failed' && (
            <Notice tone="error" title="배경을 바꾸지 못했어요." action={<button type="button" className="kadm-btn kadm-btn--small kadm-btn--danger" onClick={() => void pick(save.id)}>다시 시도</button>}>
              이전 배경과 글꼴을 그대로 유지했어요. {save.message}
            </Notice>
          )}
          {save.phase === 'gone' && (
            <Notice tone="error" title="이 배경은 더 이상 사용할 수 없어요" action={<button type="button" className="kadm-btn kadm-btn--small kadm-btn--primary" disabled={refreshing} onClick={() => { setSave(null); void refresh() }}>새로고침</button>}>
              목록을 새로고침해 다른 배경을 골라 주세요. 기존 배경과 글꼴은 유지돼요.
            </Notice>
          )}
        </div>
      )}
      {!save && screen.error && (
        <Notice tone="warn" title="배경 목록을 불러오지 못했어요." action={<button type="button" className="kadm-btn kadm-btn--small" disabled={refreshing} onClick={() => void refresh()}>다시 불러오기</button>}>
          마지막으로 받은 목록이에요. 연결을 확인한 뒤 다시 눌러 주세요.
        </Notice>
      )}
      {!save && !screen.error && <Notice title="배경을 고르면 바로 저장돼요.">배경에 추천 글꼴이 있으면 화면 글꼴도 함께 바뀝니다.</Notice>}
      {showing && <Notice tone="warn" compact>{showing}</Notice>}

      {refreshing || (screen.loading && !screen.backgrounds.length) ? (
        <div className="kadm-empty"><Spinner size={34} /><b>배경 목록을 새로 불러오는 중이에요.</b><span>현재 적용된 배경은 유지돼요.</span></div>
      ) : !screen.backgrounds.length ? (
        <div className="kadm-empty"><ImageIcon size={40} strokeWidth={1.4} aria-hidden="true" /><b>고를 수 있는 배경이 없어요.</b><span>배경은 관리자 웹에서 등록해 주세요.</span></div>
      ) : (
        <div className="kadm-backgrounds">
          {list.map((item) => {
            const on = item.id === screen.selectedId
            const mine = saving && save.id === item.id
            const font = findScreenFont(item.font)
            return (
              <button key={item.id} type="button" aria-pressed={on} data-on={on || undefined} data-saving={mine || undefined} data-dim={(saving && !mine) || undefined} disabled={saving} onClick={() => void pick(item.id)}>
                <span className="kadm-bg-thumb">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={item.thumbnail_url || item.image_url} alt="" loading="lazy" decoding="async" />
                  <b style={{ fontFamily: screenFontFamily(item.font), color: item.ink }}>오늘의 최애향</b>
                  {on && <span className="kadm-check" aria-hidden="true"><Check size={20} strokeWidth={3} /></span>}
                  {on && <span className="kadm-bg-now">현재 선택</span>}
                  {mine && <span className="kadm-bg-busy"><Spinner size={30} />저장하는 중…</span>}
                </span>
                <b>{item.title}</b>
                <em>{font ? `추천 글꼴 · ${font.label}` : '추천 글꼴 없음'}</em>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}
