'use client'

// 포토부스 STORE ADMIN 창 — 매장 화면(레트로·맥, BoothClient)과 프로그램 전용 화면(ANSAN 등, ProgramApp)이 같은 창을 쓴다.
// 2026-11-04 '모드마다 관리자 창 디자인이 다르다' → 매장 모드의 창을 기준으로 통일(이 파일로 옮김, 동작·모양은 매장 창 그대로).
// 2026-12-09 개편 — 비밀번호 다음은 홈(지금 이 부스 · 프로그램 바꾸기 · 내 묶음 · 운영 안내 · 화면 · 기기 설정). 아래 옛 설정 화면은
//   「화면 · 기기 설정」으로 그대로 들어간다. 여는 길은 화면 맨 바깥의 오른쪽 아래 길게 누르기 하나(BoothAdminLayer → admin-bus).
//   비밀번호 6자리 키패드(서버 확인, 물리 키보드 숫자키도) → 왼쪽: 화면별 설정(extra) · 운영 모드 · 화면 크기 · 디자인 + 앱 종료·닫기,
//   오른쪽: 화면 배경 목록(이벤트 배경·포토카드 QR·새로고침).
// 매장 화면은 자기 바깥 틀(.bth-root.rt) 안에 그대로 넣고, 프로그램 화면은 standalone — 같은 .rt 틀·색·글꼴 변수를 이 창이 직접 깐다
// (rt-desktop 은 붙이지 않아 바탕화면 그림은 그리지 않는다). 창은 화면 기준(position: fixed)이라 프로그램 화면의 확대(transform) 밖에 둔다.

import { motion } from 'framer-motion'
import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { PixelIcon, RETRO_FONT_CLASS, RetroWindow } from '@/components/retro'
import { macFontVars } from '@/components/mac/theme'
import { ScreenDesignContext } from '@/components/mac/design-context'
import { errorStatus, errorText } from '@/components/kiosk-admin/admin-ui'
import { useQuitConfirm } from '@/components/screen/QuitConfirm'
import { KIOSK_FONT_CLASS } from '@/app/kiosk/fonts'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { retroDesktopVars, toRetroDesktop } from '@/lib/screen-backgrounds/theme'
import type { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { ScreenFontFace } from '@/lib/screen-fonts/FontFace'
import { findBoothMode } from '@/lib/booth/modes'
import { writeDeviceBoothMode } from '@/lib/booth/device-mode'
import { useMarkBoothAdminOpen } from '@/lib/booth/admin-bus'
import { useBoothNotice } from '@/lib/booth/notice'
import { AdminHome, FolderView, NoticeEditor, ProgramPicker, VIEW_TITLES, type AdminCtx, type AdminView } from './admin/AdminViews'
import { ProgramSettings } from './admin/ProgramSettings'
import { DeviceCommon } from './admin/DeviceCommon'
import { StatsView } from './admin/StatsView'
import { AppVersion, UpdateCheckButton } from '@/components/screen/UpdateCheck'
import { BoothSamplePrint } from '@/components/screen/SamplePrint'
import { useDevicePrefs } from '@/lib/booth/device-prefs'
import { modeInfo } from './admin/mode-info'
import { useBoothFolders } from './admin/use-folders'
import { pushRecentMode } from './admin/recent'
import { ArrowLeft, Power, X } from 'lucide-react'
import '@/components/retro/retro.css'
import '@/components/mac/mac.css'
import './booth.css'

type ScreenSettings = ReturnType<typeof useScreenBackgrounds>

export function BoothAdminDialog({ screen, design, onClose, standalone = false, extra }: {
  screen: ScreenSettings
  design: 'retro' | 'mac'
  onClose: () => void
  /** 프로그램이 홈에 따로 넣는 칸(로봇 쇼 원격 조종) */
  extra?: AdminCtx['extra']
  /** 매장 화면 밖(프로그램 화면)에서 열 때 — .rt 틀·색·글꼴 변수를 이 창이 깐다 */
  standalone?: boolean
}) {
  const { activeBackground, settings, refresh, unlock } = screen
  const boothName = useDevicePrefs().name
  const [unlocked, setUnlocked] = useState(false)
  // 창이 떠 있는 동안 운영 안내 화면(휴식 · 점검)이 비켜 준다 — 비밀번호 키패드부터 가리지 않게
  useMarkBoothAdminOpen(true)
  const [password, setPassword] = useState('')
  const [passwordError, setPasswordError] = useState('')
  const [unlocking, setUnlocking] = useState(false)
  const [exitNotice, setExitNotice] = useState<string | null>(null)
  /** 부스 앱의 현재 화면 배율 · 버전 (브라우저에서 열면 null — 선택지를 숨긴다) */
  const [screenZoom, setScreenZoom] = useState<number | null>(null)
  const [appVersion, setAppVersion] = useState<string | null>(null)
  const authRequest = useRef(0)
  const dialogRef = useRef<HTMLDivElement>(null)
  // 프로그램 화면(standalone)에 까는 .rt 틀 색 · 글꼴 — 지금 바탕화면 것
  const desk = toRetroDesktop(activeBackground, settings.font)

  // 열 때 배경 목록을 새로 받는다. 닫히면(사라지면) 진행 중인 비밀번호 확인 결과를 버린다
  useEffect(() => {
    void refresh()
    const requests = authRequest
    return () => { requests.current += 1 }
  }, [refresh])

  /** 앱 종료 — 부스 앱(exe)은 카메라를 놓고 꺼진다. 브라우저는 스스로 닫을 수 없는 경우가 많다 */
  const quitBooth = useCallback(async () => {
    const shell = getBoothShell()
    if (shell) {
      setExitNotice('카메라 연결을 풀고 종료합니다')
      await shell.quit().catch(() => {})
      return
    }
    window.close()
    window.setTimeout(
      () => setExitNotice('브라우저에서는 여기서 닫을 수 없어요. 키보드 Alt+F4 로 닫아주세요'),
      400
    )
  }, [])
  // 앱 종료는 한 번 더 묻는다(QuitConfirm)
  const [askQuit, quitConfirmNode] = useQuitConfirm(quitBooth)

  /** 비밀번호 키패드 — 터치 부스엔 물리 키보드가 없다. 6자리가 차면 바로 확인 */
  const pressKey = useCallback(async (key: string) => {
    if (unlocking) return
    const next = key === 'back' ? password.slice(0, -1) : (password + key).slice(0, 6)
    if (next.length < 6) {
      setPassword(next)
      setPasswordError('')
      return
    }
    setPassword('')
    setUnlocking(true)
    const requestId = ++authRequest.current
    // 서버에 닿지 못하면 기기(부스 앱)가 기억한 비밀번호로 확인하고 앱 종료만 연다. 처리했으면 true
    const offline = async () => {
      const result = await getBoothShell()?.checkPin?.(next).catch(() => null)
      if (!result) return false
      if (requestId !== authRequest.current) return true
      if (result.ok) { setPasswordError('인터넷이 끊겨 지금은 앱 종료만 할 수 있어요'); askQuit() }
      else setPasswordError(result.waitSec ? `입력이 너무 많았어요. ${result.waitSec}초 뒤에 다시 눌러 주세요` : '비밀번호가 올바르지 않습니다')
      return true
    }
    try {
      // 끊긴 게 확실하면 서버 응답(최대 12초)을 기다리지 않는다
      if (navigator.onLine === false && (await offline())) return
      const ok = await unlock(next)
      if (requestId !== authRequest.current) return
      if (ok) {
        setUnlocked(true)
        setPasswordError('')
        getBoothShell()
          ?.info()
          .then((info) => { setScreenZoom(info.zoomFactor ?? 1); setAppVersion(info.version || null) })
          .catch(() => setScreenZoom(null))
      } else {
        setPasswordError('비밀번호가 올바르지 않습니다')
      }
    } catch (cause) {
      if (requestId !== authRequest.current) return
      // 429 = 서버가 잠시 막은 것 — 인터넷은 된다
      if (errorStatus(cause) !== 429 && (await offline())) return
      if (requestId === authRequest.current) {
        setPasswordError(errorText(cause, '관리자 인증에 실패했습니다. 연결을 확인해주세요.'))
      }
    } finally {
      if (requestId === authRequest.current) setUnlocking(false)
    }
  }, [password, unlocking, unlock, askQuit])

  // 키보드가 꽂혀 있으면 숫자키로도 입력
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault()
        onClose()
      } else if (!unlocked && (/^[0-9]$/.test(event.key) || event.key === 'Backspace')) {
        event.preventDefault()
        void pressKey(event.key === 'Backspace' ? 'back' : event.key)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [unlocked, pressKey, onClose])

  // 창 안에서만 Tab 이 돈다 — 닫으면 원래 자리로
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    const dialog = dialogRef.current
    dialog?.querySelector<HTMLButtonElement>('button')?.focus()
    const keepFocus = (event: KeyboardEvent) => {
      if (event.key !== 'Tab' || !dialog) return
      const controls = Array.from(dialog.querySelectorAll<HTMLButtonElement>('button:not([disabled])'))
      const first = controls[0], last = controls[controls.length - 1]
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault()
        last?.focus()
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault()
        first?.focus()
      }
    }
    dialog?.addEventListener('keydown', keepFocus)
    return () => {
      dialog?.removeEventListener('keydown', keepFocus)
      previous?.focus()
    }
  }, [])

  const selectScreenZoom = useCallback(async (factor: number) => {
    const shell = getBoothShell()
    if (!shell) return
    const result = await shell.setZoom(factor).catch(() => null)
    if (result?.ok) setScreenZoom(result.zoomFactor)
  }, [])

  const dialog = (
    <motion.div
      role="dialog"
      aria-modal="true"
      aria-label="포토부스 매장 관리자"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="rt-scrim"
      style={{ zIndex: 70 }}
      onPointerDown={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <motion.div
        ref={dialogRef}
        initial={{ y: 24 }}
        animate={{ y: 0 }}
        exit={{ y: 20 }}
        className={`bth-dialog ${unlocked ? 'bth-dialog--admin' : ''}`}
      >
        <RetroWindow
          icon="lock"
          title={boothName ? `BOOTH ADMIN · ${boothName}` : 'BOOTH ADMIN'}
          onClose={onClose}
          closeLabel="닫기"
          bodyClassName="bth-admin-body"
        >
          {/* 잠금 해제 후엔 창 제목(STORE ADMIN)으로 충분 — 제목 줄 높이를 목록에 준다 */}
          <h2 className={unlocked ? 'sr-only' : 'bth-h2'}>{unlocked ? '부스 설정' : '비밀번호 입력'}</h2>

          {!unlocked ? (
            <div className="bth-pin">
              <p className="bth-sub">관리자 비밀번호 6자리를 눌러주세요</p>
              <div
                className="bth-pin-dots rt-field"
                aria-label={`${password.length}자리 입력됨`}
                style={{ marginTop: 14 }}
              >
                {Array.from({ length: 6 }, (_, i) => (
                  <i key={i} data-filled={i < password.length} />
                ))}
              </div>
              <p className="bth-error" role="status">
                {unlocking ? '인증 확인 중…' : passwordError}
              </p>
              <div className="bth-keypad">
                {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                  <button
                    key={digit}
                    type="button"
                    disabled={unlocking}
                    onClick={() => pressKey(digit)}
                    className="rt-btn"
                  >
                    {digit}
                  </button>
                ))}
                <div />
                <button
                  type="button"
                  disabled={unlocking}
                  onClick={() => pressKey('0')}
                  className="rt-btn"
                >
                  0
                </button>
                <button
                  type="button"
                  aria-label="지우기"
                  disabled={unlocking}
                  onClick={() => pressKey('back')}
                  className="rt-btn"
                >
                  <PixelIcon name="backspace" size={40} />
                </button>
              </div>
            </div>
          ) : (
            <AdminBody
              screen={screen}
              onClose={onClose}
              onQuit={askQuit}
              exitNotice={exitNotice}
              extra={extra}
              settingsNode={
                // 「이 기기 설정」 — 프로그램과 상관없는 공통 설정만(2026-12-09). 디자인 · 배경 · 프레임은 「프로그램 설정」(기본 포토부스 · IDOL!)
                <DeviceCommon screenZoom={screenZoom} onZoom={(f) => void selectScreenZoom(f)} appVersion={appVersion} />
              }
            />
          )}
        </RetroWindow>
      </motion.div>
    </motion.div>
  )

  if (!standalone) {
    return (
      <>
        {dialog}
        {quitConfirmNode}
      </>
    )
  }
  // 프로그램 화면 — 매장 화면 바깥 틀과 같은 .rt 틀·색·글꼴 변수(바탕화면 그림 없이) + 디자인 값(맥이면 아이콘도 맥 모양 — PixelIcon 이 읽는다)
  const vars = { ...retroDesktopVars(desk), ...(design === 'mac' ? macFontVars(settings.font ? desk.bodyFont : undefined) : {}) } as CSSProperties
  return (
    <ScreenDesignContext.Provider value={design}>
      <div className={`rt rt--booth ${RETRO_FONT_CLASS} ${KIOSK_FONT_CLASS}`} data-ui={design} data-tone={desk.tone} style={vars}>
        <ScreenFontFace ids={[desk.fontId]} />
        {dialog}
        {quitConfirmNode}
      </div>
    </ScreenDesignContext.Provider>
  )
}

/** 비밀번호를 푼 뒤의 창 — 홈과 화면들. 묶음 목록은 세션이 생긴 뒤에 받아야 해서(서버가 PIN 세션을 본다) 여기서 싣는다 */
function AdminBody({ screen, onClose, onQuit, exitNotice, settingsNode, extra }: {
  extra?: AdminCtx['extra']
  screen: ScreenSettings
  onClose: () => void
  onQuit: () => void
  /** 앱 종료 안내(브라우저에서는 스스로 닫지 못한다) */
  exitNotice: string | null
  /** 「이 기기 설정」 화면(DeviceCommon) */
  settingsNode: ReactNode
}) {
  const [view, setView] = useState<AdminView>('home')
  const boothName = useDevicePrefs().name
  const [openFolder, setOpenFolder] = useState<string | null>(null)
  /** 프로그램 고르기를 「이 묶음에 담기」로 연 경우 그 묶음 */
  const [pickFor, setPickFor] = useState<string | null>(null)
  /** 「프로그램 설정」을 연 모드와, 닫으면 돌아갈 화면 */
  const [settingsFor, setSettingsFor] = useState<{ mode: string; back: AdminView } | null>(null)
  const [switching, setSwitching] = useState<string | null>(null)
  const [switchError, setSwitchError] = useState('')
  const folders = useBoothFolders()
  const notice = useBoothNotice()
  const current = findBoothMode(screen.baseSettings.mode).id

  const go = useCallback((next: AdminView) => { setView(next); setPickFor(null); setSwitchError('') }, [])
  const switchTo = useCallback(async (id: string) => {
    if (switching) return
    setSwitching(id)
    setSwitchError('')
    try {
      // 이 부스만 — 기기에 저장돼 앱을 다시 켜도 이 프로그램으로 시작한다. 화면은 새로 열어 처음부터(손님 진행 상태를 남기지 않게)
      await writeDeviceBoothMode(id)
      pushRecentMode(id)
      onClose()
      window.setTimeout(() => window.location.reload(), 60)
    } catch (cause) {
      const status = (cause as { status?: number }).status
      setSwitchError(status === 403 ? '관리자 시간이 지났어요(10분). 창을 닫고 오른쪽 아래를 다시 길게 눌러 주세요.' : cause instanceof Error ? cause.message : '바꾸지 못했어요.')
      setSwitching(null)
    }
  }, [switching, onClose])

  const openSettings = useCallback((mode: string) => { setSettingsFor({ mode, back: view }); setView('program') }, [view])
  const ctx: AdminCtx = { current, deviceMode: screen.deviceMode, switchTo, switching, switchError, folders, notice, go, openSettings, extra }
  const settingsInfo = settingsFor ? modeInfo(settingsFor.mode) : null
  const title = view === 'programs' && pickFor ? '묶음에 프로그램 담기' : view === 'program' && settingsInfo ? `${settingsInfo.wordmark} ${settingsInfo.name} 설정` : VIEW_TITLES[view]

  return (
    <div className="bad-view">
      <div className="bad-nav">
        {view !== 'home' && (
          <button type="button" className="rt-btn" onClick={() => (pickFor ? (setView('folders'), setPickFor(null)) : view === 'program' && settingsFor ? setView(settingsFor.back) : go('home'))}>
            <ArrowLeft size={20} aria-hidden="true" /> {pickFor ? '묶음' : view === 'program' && settingsFor ? VIEW_TITLES[settingsFor.back] : '홈'}
          </button>
        )}
        <h2>{title}</h2>
        {view === 'home' && <AppVersion className="bad-nav-version" />}
        <span className="bad-nav-sp" />
        {view === 'home' && (
          <>
            <UpdateCheckButton />
            <button type="button" className="rt-btn rt-btn--danger" onClick={onQuit}><Power size={20} aria-hidden="true" /> 앱 종료</button>
          </>
        )}
        <button type="button" className="rt-btn rt-btn--primary" onClick={onClose}><X size={20} aria-hidden="true" /> 손님 화면으로</button>
      </div>
      {exitNotice && <p className="bad-exit" role="status">{exitNotice}</p>}
      {view === 'home' && <AdminHome ctx={ctx} />}
      {view === 'programs' && <ProgramPicker ctx={ctx} folderId={pickFor} onDone={() => { setPickFor(null); setView('folders') }} />}
      {view === 'folders' && <FolderView ctx={ctx} openId={openFolder} setOpenId={setOpenFolder} onAdd={(id) => { setOpenFolder(id); setPickFor(id); setView('programs') }} />}
      {view === 'notice' && <NoticeEditor ctx={ctx} onShown={onClose} />}
      {view === 'settings' && settingsNode}
      {view === 'stats' && <StatsView boothName={boothName} />}
      {view === 'samples' && <BoothSamplePrint />}
      {view === 'remote' && extra?.node}
      {view === 'program' && settingsFor && <ProgramSettings mode={settingsFor.mode} screen={screen} />}
    </div>
  )
}
