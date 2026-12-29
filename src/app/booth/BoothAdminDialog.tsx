'use client'

// 포토부스 관리자 창 — 어느 프로그램 화면에서 열어도, 인터넷이 끊겨도 같은 창이다(2026-12-17 통일).
//   비밀번호 6자리(AdminPin) → 홈(지금 이 부스 · 프로그램 바꾸기 · 내 묶음 · 운영 안내 · 이 기기 설정 · 샘플 인쇄) → 각 화면.
//   창 틀 · 색 · 글꼴은 키오스크와 같이 쓰는 AdminFrame(src/components/device-admin) — 손님 화면의 디자인 · 배경 · 행사 글꼴을 따라가지 않는다.
//   여는 길은 화면 맨 바깥의 오른쪽 아래 길게 누르기 하나(BoothAdminLayer → admin-bus).
//   서버에 닿지 못하면 기기(부스 앱)가 기억한 비밀번호로 열고, 인터넷이 필요한 칸만 흐려진다.

import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { AdminFrame, OfflineBanner } from '@/components/device-admin/AdminFrame'
import { AdminPin } from '@/components/device-admin/AdminPin'
import { useQuitConfirm } from '@/components/screen/QuitConfirm'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import type { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { findBoothMode } from '@/lib/booth/modes'
import { writeDeviceBoothMode } from '@/lib/booth/device-mode'
import { adminPinLength } from '@/lib/booth/locked-app'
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
import './booth.css'

type ScreenSettings = ReturnType<typeof useScreenBackgrounds>

export function BoothAdminDialog({ screen, onClose, extra }: {
  screen: ScreenSettings
  onClose: () => void
  /** 프로그램이 홈에 따로 넣는 칸(로봇 쇼 원격 조종 · JIMFFLEX 운영자 화면) */
  extra?: AdminCtx['extra']
}) {
  const { refresh, unlock } = screen
  const boothName = useDevicePrefs().name
  /** pin: 비밀번호 받는 중 · ok: 인증됨 · offline: 인터넷이 끊겨 기기가 확인함(기기 안의 기능만) */
  const [auth, setAuth] = useState<'pin' | 'ok' | 'offline'>('pin')
  // 창이 떠 있는 동안 운영 안내 화면(휴식 · 점검)이 비켜 준다 — 비밀번호 키패드부터 가리지 않게
  useMarkBoothAdminOpen(true)
  /** 부스 앱의 현재 화면 배율 · 버전 (브라우저에서 열면 null — 선택지를 숨긴다) */
  const [screenZoom, setScreenZoom] = useState<number | null>(null)
  const [appVersion, setAppVersion] = useState<string | null>(null)

  // 열 때 배경 목록을 새로 받는다
  useEffect(() => { void refresh() }, [refresh])
  useEffect(() => {
    if (auth === 'pin') return
    let alive = true
    getBoothShell()?.info()
      .then((info) => { if (alive) { setScreenZoom(info.zoomFactor ?? 1); setAppVersion(info.version || null) } })
      .catch(() => undefined)
    return () => { alive = false }
  }, [auth])

  // 앱 종료 — 한 번 더 묻고, 부스 앱(exe)은 카메라를 놓고 꺼진다
  const [askQuit, quitNode] = useQuitConfirm({ inApp: isBoothApp, onQuit: quitBoothApp })
  const onPin = useCallback((outcome: 'ok' | 'offline' | 'unknown') => {
    if (outcome === 'unknown') askQuit()
    else setAuth(outcome)
  }, [askQuit])
  const reconnect = useCallback(() => setAuth('pin'), [])

  const selectScreenZoom = useCallback(async (factor: number) => {
    const shell = getBoothShell()
    if (!shell) return
    const result = await shell.setZoom(factor).catch(() => null)
    if (result?.ok) setScreenZoom(result.zoomFactor)
  }, [])

  return (
    <AdminFrame device="booth" name={boothName} label="포토부스 관리자" size={auth === 'pin' ? 'pin' : 'full'} focusKey={auth} onClose={onClose} overlay={quitNode}>
      {auth === 'pin' ? (
        <AdminPin unlock={unlock} checkOnDevice={checkPinOnBooth} length={adminPinLength()} onDone={onPin} onClose={onClose} />
      ) : (
        <AdminBody
          key={auth}
          screen={screen}
          onClose={onClose}
          onQuit={askQuit}
          extra={extra}
          offline={auth === 'offline'}
          onReconnect={reconnect}
          settingsNode={
            // 「이 기기 설정」 — 프로그램과 상관없는 공통 설정만(2026-12-09). 디자인 · 배경 · 프레임은 「프로그램 설정」(기본 포토부스 · IDOL!)
            <DeviceCommon screenZoom={screenZoom} onZoom={(f) => void selectScreenZoom(f)} appVersion={appVersion} offline={auth === 'offline'} />
          }
        />
      )}
    </AdminFrame>
  )
}

const isBoothApp = () => Boolean(getBoothShell())
const quitBoothApp = () => getBoothShell()?.quit()
const checkPinOnBooth = async (pin: string) => (await getBoothShell()?.checkPin?.(pin)) ?? null

/** 비밀번호를 푼 뒤의 창 — 홈과 화면들. 묶음 목록은 세션이 생긴 뒤에 받아야 해서(서버가 PIN 세션을 본다) 여기서 싣는다 */
function AdminBody({ screen, onClose, onQuit, settingsNode, extra, offline, onReconnect }: {
  extra?: AdminCtx['extra']
  /** 인터넷 없이 기기가 확인해 연 창 — 같은 홈에서 인터넷이 필요한 칸만 흐려진다 */
  offline: boolean
  onReconnect: () => void
  screen: ScreenSettings
  onClose: () => void
  onQuit: () => void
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
      setSwitchError(status === 403 ? '관리자 인증 10분이 지났어요. 창을 닫고 오른쪽 아래를 다시 길게 눌러 주세요.' : cause instanceof Error ? cause.message : '프로그램을 바꾸지 못했어요.')
      setSwitching(null)
    }
  }, [switching, onClose])

  const openSettings = useCallback((mode: string) => { setSettingsFor({ mode, back: view }); setView('program') }, [view])
  const ctx: AdminCtx = { current, deviceMode: screen.deviceMode, switchTo, switching, switchError, folders, notice, go, openSettings, extra, offline }
  const settingsInfo = settingsFor ? modeInfo(settingsFor.mode) : null
  const title = view === 'programs' && pickFor ? '묶음에 프로그램 담기' : view === 'program' && settingsInfo ? `${settingsInfo.wordmark} ${settingsInfo.name} 설정` : VIEW_TITLES[view]

  return (
    <div className="bad-view">
      <div className="bad-nav">
        {view !== 'home' && (
          <button type="button" className="rt-btn" onClick={() => (pickFor ? (setView('folders'), setPickFor(null)) : view === 'program' && settingsFor ? setView(settingsFor.back) : go('home'))}>
            <ArrowLeft size={20} aria-hidden="true" /> {pickFor ? '묶음' : view === 'program' && settingsFor ? (settingsFor.back === 'home' ? '홈' : VIEW_TITLES[settingsFor.back]) : '홈'}
          </button>
        )}
        <h2>{title}</h2>
        {view === 'home' && <AppVersion className="bad-nav-version" />}
        <span className="bad-nav-sp" />
        {view === 'home' && (
          <>
            {!offline && <UpdateCheckButton />}
            <button type="button" className="rt-btn rt-btn--danger" onClick={onQuit}><Power size={20} aria-hidden="true" /> 앱 종료</button>
          </>
        )}
        <button type="button" className="rt-btn rt-btn--primary" onClick={onClose}><X size={20} aria-hidden="true" /> 손님 화면으로</button>
      </div>
      {offline && view === 'home' && <OfflineBanner onReconnect={onReconnect} />}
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
