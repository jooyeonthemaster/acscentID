'use client'

// 펀그라운드 별내 체험기 관리자 창(2026-12-18 사용자 지시 — 「별내 전용 앱: 우리 앱의 관리자 기능은 그대로, 별내 프로그램만」).
// 시작 화면이 앱(별내 설치본 · ACSCENT-Funground-Setup.cmd) 안에서 열렸을 때만 깐다. 여는 길 · 창 틀 · 비밀번호 · 끊김 처리는 포토부스와 같다:
//   오른쪽 아래 1.5초 길게 누르기(BoothAdminLayer) → 비밀번호 6자리(AdminPin) → 홈.
// 홈: 프로그램 켜고 끄기(별내 6종만) · 운영 안내 화면 · 이 기기 설정(별내에 맞는 줄 + 이 기기 전용 관리자 비밀번호) · 이 기기 통계 · 샘플 인쇄(이 기기 몫만) ·
//   가상 손님 시험(12/20) · 최신 버전으로 업데이트 · 앱 종료.
// 2026-12-21 사용자 지시 「이 별내 기기에서 설정하는 건 항상 이 기기에만 고유」 — 비밀번호 · 샘플은 설치 기기 키(deviceKey)로 서버에서 이 기기 몫을, 통계는 이 기기 localStorage 에
//   (포토부스 「이 부스 통계」와 따로). 포토부스의 「프로그램 바꾸기 · 내 묶음 · 프로그램 설정」은 /booth 운영 모드용이라 넣지 않는다.

import { useCallback, useEffect, useMemo, useState } from 'react'
import { ArrowLeft, BarChart3, Check, FlaskConical, LayoutGrid, Megaphone, Power, Printer, Settings2, X } from 'lucide-react'
import { AdminFrame, AdminTile, OfflineBanner } from '@/components/device-admin/AdminFrame'
import { AdminPin } from '@/components/device-admin/AdminPin'
import { useQuitConfirm } from '@/components/screen/QuitConfirm'
import { AppVersion, UpdateCheckButton } from '@/components/screen/UpdateCheck'
import { BoothSamplePrint } from '@/components/screen/SamplePrint'
import { BoothAdminLayer } from '@/app/booth/BoothAdminLayer'
import { DeviceCommon, type DeviceRow } from '@/app/booth/admin/DeviceCommon'
import { NoticeEditor, type AdminCtx } from '@/app/booth/admin/AdminViews'
import { useBoothAdminRequest, useMarkBoothAdminOpen } from '@/lib/booth/admin-bus'
import { installDeviceAudio } from '@/lib/booth/device-audio'
import { useDevicePrefs } from '@/lib/booth/device-prefs'
import { useBoothNotice } from '@/lib/booth/notice'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { fgBeforeQuit } from '@/lib/funground/device-beat'
import { setFgProgramShown, useFgHiddenPrograms } from '@/lib/funground/device-programs'
import type { FungroundProgram } from '@/lib/funground/demo'
import { FAKE_GUEST_MINUTES, setFakeGuest, useFakeGuestLeft } from '@/lib/funground/fake-guest'
import { rangeDays, summarizeFg, useFgStats } from '@/lib/funground/stats'
import { FgAutoSettings, FgPinChange, FgStatsView } from './FgAdminExtras'
import '@/app/booth/booth.css'
import '@/app/booth/admin/admin.css'
import './fg-admin.css'

type View = 'home' | 'programs' | 'notice' | 'settings' | 'samples' | 'stats'
const TITLES: Record<View, string> = { home: '관리자 홈', programs: '체험 켜고 끄기', notice: '운영 안내 화면', settings: '이 기기 설정', samples: '샘플 인쇄', stats: '이 기기 통계' }
/** 별내 기기에 맞는 「이 기기 설정」 줄 — 카메라(캐논 DSLR 이 먼저) · 멈춤 · 대기화면 시간은 별내 프로그램이 따로 정해 뺐다 */
const ROWS: readonly DeviceRow[] = ['name', 'volume', 'zoom', 'diag', 'update', 'reload']
const TILE = (p: FungroundProgram) => `/assets/funground-video/tiles/${p.key.split('-')[1]}.webp`

/** 시작 화면 맨 바깥 — 길게 누르기 칸 · 운영 안내 화면 · 관리자 창 */
export function FgDeviceAdmin({ programs, deviceKey, onOpen }: {
  programs: readonly FungroundProgram[]
  /** 설치 기기 키(dv-…) — 이 기기 전용 비밀번호 · 샘플을 서버에서 고르는 데 쓴다 */
  deviceKey?: string
  /** 관리자 창을 열 때 — 시작 화면이 띄운 프로그램을 닫는다(손님 진행을 남기지 않게) */
  onOpen: () => void
}) {
  const [open, setOpen] = useState(false)
  useEffect(() => { installDeviceAudio() }, [])
  useBoothAdminRequest(() => { onOpen(); setOpen(true) })
  return (
    <>
      <BoothAdminLayer />
      <FakeGuestBadge />
      {open && <FgAdminDialog programs={programs} deviceKey={deviceKey} onClose={() => setOpen(false)} />}
    </>
  )
}

const isApp = () => Boolean(getBoothShell())
// 끄기 전에 「관리자 창에서 앱 종료」를 서버에 알린다 — 상황판 · 원격 관리에 「신호 없음」 대신 「앱 꺼짐」으로 남게(2026-12-23)
const quitApp = async () => { await fgBeforeQuit(); return getBoothShell()?.quit() }
const checkPinOnDevice = async (pin: string) => (await getBoothShell()?.checkPin?.(pin)) ?? null

/** 비밀번호 확인(서버) — 이 기기 전용 비밀번호를 정했으면 그것으로만(설치 기기 키를 같이 보낸다), 아니면 포토부스와 같은 공통 비밀번호.
 *  맞으면 앱이 해시를 남겨 인터넷이 끊겨도 앱을 끌 수 있다 */
async function unlock(pin: string, deviceKey: string | undefined): Promise<boolean> {
  const response = await fetch('/api/screen-backgrounds/unlock', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(deviceKey ? { pin, device: deviceKey } : { pin }), signal: AbortSignal.timeout(12000),
  })
  if (response.status === 401) return false
  if (!response.ok) {
    const result = await response.json().catch(() => null) as { error?: string } | null
    // status 를 같이 싣는다 — AdminPin 이 429(너무 많이 틀림)를 가린다
    throw Object.assign(new Error(result?.error || '서버에 연결하지 못했어요.'), { status: response.status })
  }
  void getBoothShell()?.rememberPin?.(pin).catch(() => undefined)
  return true
}

function FgAdminDialog({ programs, deviceKey, onClose }: { programs: readonly FungroundProgram[]; deviceKey: string | undefined; onClose: () => void }) {
  const name = useDevicePrefs().name
  const [auth, setAuth] = useState<'pin' | 'ok' | 'offline'>('pin')
  const [view, setView] = useState<View>('home')
  const [zoom, setZoom] = useState<number | null>(null)
  const [version, setVersion] = useState<string | null>(null)
  useMarkBoothAdminOpen(true)
  const unlockHere = useCallback((pin: string) => unlock(pin, deviceKey), [deviceKey])
  const [askQuit, quitNode] = useQuitConfirm({ inApp: isApp, onQuit: quitApp })
  const onPin = useCallback((outcome: 'ok' | 'offline' | 'unknown') => { if (outcome === 'unknown') askQuit(); else setAuth(outcome) }, [askQuit])
  useEffect(() => {
    if (auth === 'pin') return
    let alive = true
    getBoothShell()?.info().then((info) => { if (alive) { setZoom(info.zoomFactor ?? 1); setVersion(info.version || null) } }).catch(() => undefined)
    return () => { alive = false }
  }, [auth])
  const offline = auth === 'offline'
  const selectZoom = async (factor: number) => {
    const result = await getBoothShell()?.setZoom(factor).catch(() => null)
    if (result?.ok) setZoom(result.zoomFactor)
  }

  return (
    <AdminFrame device="booth" title="펀그라운드 체험기 관리자" name={name} label="펀그라운드 체험기 관리자" size={auth === 'pin' ? 'pin' : 'full'} focusKey={`${auth}-${view}`} onClose={onClose} overlay={quitNode}>
      {auth === 'pin' ? (
        <AdminPin unlock={unlockHere} checkOnDevice={checkPinOnDevice} onDone={onPin} onClose={onClose} />
      ) : (
        <div className="bad-view">
          <div className="bad-nav">
            {view !== 'home' && <button type="button" className="rt-btn" onClick={() => setView('home')}><ArrowLeft size={20} aria-hidden="true" /> 홈</button>}
            <h2>{TITLES[view]}</h2>
            {view === 'home' && <AppVersion className="bad-nav-version" />}
            <span className="bad-nav-sp" />
            {view === 'home' && (
              <>
                {!offline && <UpdateCheckButton />}
                <button type="button" className="rt-btn rt-btn--danger" onClick={askQuit}><Power size={20} aria-hidden="true" /> 앱 종료</button>
              </>
            )}
            <button type="button" className="rt-btn rt-btn--primary" onClick={onClose}><X size={20} aria-hidden="true" /> 손님 화면으로</button>
          </div>
          {offline && view === 'home' && <OfflineBanner onReconnect={() => setAuth('pin')} />}
          {view === 'home' && <Home programs={programs} offline={offline} go={setView} />}
          {view === 'programs' && <ProgramToggles programs={programs} />}
          {view === 'notice' && <NoticeView onShown={onClose} />}
          {view === 'settings' && (
            <DeviceCommon rows={ROWS} diagBack={`${window.location.pathname}${window.location.search}`} screenZoom={zoom} onZoom={(f) => void selectZoom(f)} appVersion={version} offline={offline}>
              <FgAutoSettings />
              <FgPinChange deviceKey={deviceKey} offline={offline} />
            </DeviceCommon>
          )}
          {view === 'samples' && <BoothSamplePrint deviceKey={deviceKey} />}
          {view === 'stats' && <FgStatsView programs={programs} />}
        </div>
      )}
    </AdminFrame>
  )
}

function Home({ programs, offline, go }: { programs: readonly FungroundProgram[]; offline: boolean; go: (v: View) => void }) {
  const hidden = useFgHiddenPrograms()
  const notice = useBoothNotice()
  const shown = programs.filter((p) => !hidden.includes(p.key))
  const fakeLeft = useFakeGuestLeft()
  const stats = useFgStats()
  const [now] = useState(() => Date.now())
  const today = useMemo(() => summarizeFg(stats, rangeDays('today', now)).total, [stats, now])
  return (
    <div className="bad-home">
      <section className="bad-now" aria-label="지금 이 기기">
        <span className="bad-kicker">지금 이 기기</span>
        <h3 className="bad-now-name"><em>FUN GROUND</em> 별내 체험기</h3>
        <p className="bad-now-sub">시작 화면에 체험 {shown.length}가지 · {shown.map((p) => p.name).join(' · ')}</p>
        {notice.active && (
          <button type="button" className="bad-now-notice" onClick={() => go('notice')}>
            <Megaphone size={18} aria-hidden="true" /> 손님 화면에 「{notice.title}」 안내 표시 중
          </button>
        )}
      </section>
      <div className="bad-tiles">
        <AdminTile primary icon={<LayoutGrid aria-hidden="true" />} title="체험 켜고 끄기" sub={`${programs.length}가지 중 ${shown.length}가지 켜짐 · 고장 · 점검 때 잠깐 끄기`} onClick={() => go('programs')} />
        <AdminTile on={notice.active} icon={<Megaphone aria-hidden="true" />} title="운영 안내 화면" sub={notice.active ? `표시 중 · ${notice.title}` : '휴식 · 점검 · 식사 · 운영 종료 · 재개 타이머'} onClick={() => go('notice')} />
        <AdminTile icon={<Settings2 aria-hidden="true" />} title="이 기기 설정" sub="기기 이름 · 소리 · 화면 크기 · 관리자 비밀번호 · 기기 점검 · 업데이트" onClick={() => go('settings')} />
        <AdminTile icon={<BarChart3 aria-hidden="true" />} title="이 기기 통계" sub={`오늘 손님 ${today.start}명 · 완성 ${today.done}명 · 인화 ${today.print}장 · QR ${today.qr}번`} onClick={() => go('stats')} />
        <AdminTile blocked={offline} icon={<Printer aria-hidden="true" />} title="샘플 인쇄" sub="별내 6종 결과물 샘플을 이 기기 프린터로 바로 인쇄해요" onClick={() => go('samples')} />
        <AdminTile
          on={fakeLeft > 0}
          icon={<FlaskConical aria-hidden="true" />}
          title={fakeLeft > 0 ? '가상 손님 시험 · 켜짐' : '가상 손님 시험'}
          sub={fakeLeft > 0 ? `카메라 대신 가상 인물 사진을 써요. ${fakeLeft}분 뒤 자동으로 꺼지고, 누르면 바로 꺼져요.` : `카메라 대신 가상 인물 사진으로 처음부터 끝까지 시험해요. ${FAKE_GUEST_MINUTES}분 뒤 자동으로 꺼져요.`}
          onClick={() => setFakeGuest(fakeLeft > 0 ? 0 : FAKE_GUEST_MINUTES)}
        />
      </div>
    </div>
  )
}

function ProgramToggles({ programs }: { programs: readonly FungroundProgram[] }) {
  const hidden = useFgHiddenPrograms()
  const [error, setError] = useState('')
  const all = programs.map((p) => p.key)
  const toggle = (p: FungroundProgram) => {
    const next = hidden.includes(p.key)
    setError(setFgProgramShown(p.key, next, all) ? '' : '적어도 한 가지는 켜 두어야 해요.')
  }
  return (
    <div className="fga-programs rt-scroll">
      <p className="bad-note">끈 체험은 시작 화면에서 빠져요. 이 기기에만 저장되고, 앱을 다시 시작해도 그대로예요.</p>
      <ul>
        {programs.map((p) => {
          const on = !hidden.includes(p.key)
          return (
            <li key={p.key}>
              <button type="button" className="fga-program" aria-pressed={on} onClick={() => toggle(p)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={TILE(p)} alt="" />
                <span><em>{p.tag}</em><b>{p.name}</b></span>
                <i data-on={on || undefined}>{on ? <><Check size={18} aria-hidden="true" /> 켜짐</> : '꺼짐'}</i>
              </button>
            </li>
          )
        })}
      </ul>
      {error && <p className="bad-error" role="alert">{error}</p>}
    </div>
  )
}

/** 운영 안내 화면 편집 — 포토부스 것 그대로(쓰는 것은 notice 뿐) */
function NoticeView({ onShown }: { onShown: () => void }) {
  const notice = useBoothNotice()
  return <NoticeEditor ctx={{ notice } as AdminCtx} onShown={onShown} />
}

/** 가상 손님 시험이 켜져 있는 동안 손님 화면에 늘 뜨는 띠 — 끄는 것을 잊은 채 손님을 받지 않게 */
function FakeGuestBadge() {
  const left = useFakeGuestLeft()
  if (!left) return null
  return <p className="fga-fake" role="status">가상 손님 시험 중 · 카메라 대신 가상 인물 · {left}분 뒤 자동 종료</p>
}
