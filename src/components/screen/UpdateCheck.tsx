'use client'

// 「최신 버전으로 업데이트」 — 포토부스 · 키오스크 관리자 창이 같이 쓴다(2026-12-13).
// 한 번 누르면 확인하고, 새 버전이 있으면 묻지 않고 바로 받아 바꾼다(2026-12-14 사용자: 「그것만 누르면 최신본 받아올 수도 있게」).
// 손님이 없는 관리자 창 안이라 되묻지 않는다. 없으면 「이미 최신 버전이에요」.
// 팝업 모양은 앱 종료 확인(QuitConfirm)과 같다 — 관리자 창보다 위에 body 로 띄운다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, RefreshCw } from 'lucide-react'
import { BOOTH_SETUP_PATH, canApplyUpdate, checkForUpdate, hasUpdate, needsReinstall, type UpdateCheck as Check } from '@/lib/device-update'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { AdminPopup } from './AdminPopup'

type State =
  | { step: 'idle' | 'checking' }
  | { step: 'result'; check: Check }
  | { step: 'updating'; check: Check }
  | { step: 'error'; title: string; message: string; retry: 'check' | 'apply'; check?: Check }

/** 앱이 새로 켜지거나 화면이 새로 열리면 이 화면은 사라진다 — 이만큼 지나도 그대로면 실패로 본다 */
const UPDATE_TIMEOUT_MS = 120_000

/**
 * 업데이트로 화면이 새로 열렸음을 새 화면에 알린다(2026-12-23 별내: 「최신 버전 확인을 누르면 관리자 창이 꺼진다」 — 새 화면이 있어
 * 바로 다시 불러온 것이었는데, 새 화면에는 아무 말이 없어 꺼진 것처럼 보였다). 앱이 다시 켜져도 남게 localStorage, 5분 안에만 쓴다
 */
const DONE_KEY = 'acscent-update-done-v1'
const DONE_FRESH_MS = 5 * 60_000
function markUpdating(found: Check) {
  try { window.localStorage.setItem(DONE_KEY, JSON.stringify({ at: Date.now(), app: found.app?.newer && found.app.canInstall ? found.app.latest : null })) } catch { /* 못 남겨도 업데이트는 한다 */ }
}
function clearUpdating() {
  try { window.localStorage.removeItem(DONE_KEY) } catch { /* 없음 */ }
}
function takeUpdateDone(): { app: string | null } | null {
  try {
    const raw = window.localStorage.getItem(DONE_KEY)
    if (!raw) return null
    window.localStorage.removeItem(DONE_KEY)
    const v = JSON.parse(raw) as { at?: number; app?: string | null }
    return typeof v.at === 'number' && Date.now() - v.at < DONE_FRESH_MS ? { app: v.app ?? null } : null
  } catch { return null }
}

/** 지금 깔린 앱 버전 — 브라우저 · 안드로이드 앱이면 null */
/** 화면 버전 — 웹을 배포할 때마다 바뀐다(next.config BUILD_STAMP, 한국 시간 월일.시분). 앱 업데이트(화면 새로 받기)마다 숫자가 바뀌어 보이게 */
export const SCREEN_VERSION = process.env.NEXT_PUBLIC_BUILD_STAMP || ''

function useAppVersion() {
  const [version, setVersion] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    getBoothShell()?.info().then((info) => { if (alive) setVersion(info.version || null) }).catch(() => undefined)
    return () => { alive = false }
  }, [])
  return version
}

export function UpdateCheckButton({ className = 'rt-btn' }: { className?: string }) {
  const [state, setState] = useState<State>({ step: 'idle' })
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const apply = useCallback(async (found: Check) => {
    setState({ step: 'updating', check: found })
    const fail = (message: string) => { clearUpdating(); if (alive.current) setState({ step: 'error', title: '업데이트하지 못했어요', message, retry: 'apply', check: found }) }
    markUpdating(found)
    const shell = getBoothShell()
    if (!shell?.update) { window.location.reload(); return }
    const timer = window.setTimeout(() => fail('시간이 너무 오래 걸려요. 앱을 종료했다가 다시 시작해 주세요.'), UPDATE_TIMEOUT_MS)
    try {
      // 되면 앱이 다시 켜지거나 화면이 새로 열려 여기로 돌아오지 않는다
      const result = await shell.update()
      if (!result.ok) { window.clearTimeout(timer); fail(`${result.error || '알 수 없는 문제'} · 지금 버전은 그대로 쓸 수 있어요.`) }
    } catch {
      window.clearTimeout(timer)
      fail('앱이 응답하지 않아요. 앱을 종료했다가 다시 시작해 주세요.')
    }
  }, [])

  const check = useCallback(async () => {
    setState({ step: 'checking' })
    let found: Check
    try {
      found = await checkForUpdate(getBoothShell())
    } catch {
      if (alive.current) setState({ step: 'error', title: '확인하지 못했어요', message: '인터넷 연결을 확인하고 다시 눌러 주세요.', retry: 'check' })
      return
    }
    if (!alive.current) return
    // 앱이 스스로 설치하지 못하는 옛 버전(1.2.0 전)만 팝업으로 방법을 알린다
    if (canApplyUpdate(found) && !(found.app?.newer && !found.app.canInstall)) void apply(found)
    else setState({ step: 'result', check: found })
  }, [apply])

  const close = useCallback(() => setState({ step: 'idle' }), [])
  const checking = state.step === 'checking'
  // 확인하는 동안 disabled 로 끄지 않는다 — 포커스를 잃어 팝업을 닫은 뒤 이 단추로 돌아오지 못한다
  return (
    <>
      <button type="button" className={className} aria-disabled={checking} aria-busy={checking} onClick={() => { if (!checking) void check() }}>
        <RefreshCw size={18} aria-hidden="true" className={checking ? 'upd-spin' : undefined} /> {checking ? '확인하는 중…' : '업데이트 확인'}
      </button>
      {(state.step === 'result' || state.step === 'updating' || state.step === 'error') && (
        <UpdatePopup state={state} onClose={close} onApply={(found) => void apply(found)} onCheck={() => void check()} />
      )}
    </>
  )
}

function UpdatePopup({ state, onClose, onApply, onCheck }: {
  state: Exclude<State, { step: 'idle' | 'checking' }>
  onClose: () => void
  onApply: (check: Check) => void
  onCheck: () => void
}) {
  const busy = state.step === 'updating'

  const body = () => {
    if (state.step === 'updating') {
      const app = state.check.app?.newer && state.check.app.canInstall
      return (
        <>
          <RefreshCw className="upd-icon upd-spin" size={44} strokeWidth={2} aria-hidden="true" />
          <p className="qcf-title">업데이트하는 중이에요</p>
          <p className="qcf-desc" role="status">{app ? '앱이 자동으로 다시 시작해요. 전원을 끄지 말고 잠시 기다려 주세요.' : '화면이 새로 열려요. 잠시만 기다려 주세요.'}</p>
        </>
      )
    }
    if (state.step === 'error') {
      const { retry, check } = state
      return (
        <>
          <p className="qcf-title">{state.title}</p>
          <p className="qcf-desc" role="alert">{state.message}</p>
          <div className="qcf-actions">
            <button type="button" className="qcf-btn" onClick={onClose}>닫기</button>
            <button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={() => (retry === 'apply' && check ? onApply(check) : onCheck())}>다시 시도</button>
          </div>
        </>
      )
    }
    const { check } = state
    const { app } = check
    if (!hasUpdate(check)) {
      return (
        <>
          <p className="qcf-title">이미 최신 버전이에요</p>
          <p className="qcf-desc">{app ? `앱 ${app.current} · 화면도 최신이에요.` : '화면이 최신이에요.'}</p>
          <div className="qcf-actions qcf-actions--one"><button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={onClose}>확인</button></div>
        </>
      )
    }
    const ready = canApplyUpdate(check)
    const reinstall = Boolean(app?.newer && needsReinstall(app.current))
    return (
      <>
        <p className="qcf-title">새 버전이 있어요</p>
        <ul className="upd-list">
          {app?.newer && <li><b>앱</b><span>{app.current} → <em>{app.latest}</em></span></li>}
          {check.web && <li><b>화면</b><span><em>새 화면</em>이 나왔어요</span></li>}
        </ul>
        <p className="qcf-desc">
          {reinstall
            ? <>이 앱은 자동 업데이트가 없는 옛 버전이라 다시 시작해도 그대로예요. 앱을 종료하고 이 PC의 인터넷 창에서 아래 파일을 받아 한 번만 실행해 주세요. 프린터 · 화면 설정은 그대로 남아요.<b className="upd-url">{window.location.host}{BOOTH_SETUP_PATH}</b></>
            : '앱은 이번 한 번만 다시 시작하면 업데이트돼요. 다음부터는 여기서 바로 할 수 있어요.'}
          {ready && ' 아래 단추는 화면만 새로 열어요.'}
        </p>
        {ready ? (
          <div className="qcf-actions">
            <button type="button" className="qcf-btn" onClick={onClose}>나중에</button>
            <button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={() => onApply(check)}>화면만 업데이트</button>
          </div>
        ) : (
          <div className="qcf-actions qcf-actions--one"><button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={onClose}>확인</button></div>
        )}
      </>
    )
  }

  return <AdminPopup label="업데이트" busy={busy} focusKey={state.step} onClose={onClose}>{body()}</AdminPopup>
}

/**
 * 업데이트를 마치고 새로 열린 화면에 한 번 — 「업데이트를 마쳤어요」(관리자 창은 다시 열어야 한다). 15초 뒤 저절로 닫힌다.
 * 기기 화면 맨 바깥(포토부스 · 별내 BoothAdminLayer, 키오스크 KioskAdminPanel)에 깐다
 */
export function UpdateDoneNotice() {
  const [done, setDone] = useState<{ app: string | null } | null>(null)
  const version = useAppVersion()
  useEffect(() => {
    const t = window.setTimeout(() => setDone(takeUpdateDone()), 0)
    return () => window.clearTimeout(t)
  }, [])
  useEffect(() => {
    if (!done) return
    const t = window.setTimeout(() => setDone(null), 15_000)
    return () => window.clearTimeout(t)
  }, [done])
  const close = useCallback(() => setDone(null), [])
  if (!done) return null
  return (
    <AdminPopup label="업데이트" focusKey="done" onClose={close}>
      <CheckCircle2 className="upd-icon" size={44} strokeWidth={2} aria-hidden="true" />
      <p className="qcf-title">업데이트를 마쳤어요</p>
      <p className="qcf-desc" role="status">{done.app ? `앱 ${version ?? done.app} · 화면 버전 ${SCREEN_VERSION || '최신'}으로 바꿨어요.` : `화면 버전 ${SCREEN_VERSION || '최신'}으로 바꿨어요.`} 관리자 창은 다시 열어 주세요.</p>
      <div className="qcf-actions qcf-actions--one"><button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={close}>확인</button></div>
    </AdminPopup>
  )
}

/** 지금 앱 버전 글자 — 포토부스 관리자 홈 제목 옆. 앱이 아니면 안 보인다 */
export function AppVersion({ className }: { className?: string }) {
  const version = useAppVersion()
  if (!version && !SCREEN_VERSION) return null
  return (
    <span className={className}>
      {version ? `앱 버전 ${version}` : ''}{version && SCREEN_VERSION ? ' · ' : ''}{SCREEN_VERSION ? `화면 버전 ${SCREEN_VERSION}` : ''}
      {version && needsReinstall(version) ? ' · 옛 버전, 다시 설치 필요' : ''}
    </span>
  )
}

/** 키오스크 관리자 홈 맨 아래 줄 — 지금 버전과 「최신 버전으로 업데이트」 */
export function UpdateRow({ fallbackVersion }: { /** 윈도우 앱이 아닐 때 보일 이름(안드로이드 앱 버전 등) */ fallbackVersion?: string }) {
  const version = useAppVersion()
  return (
    <section className="upd-row" aria-label="버전과 업데이트">
      <div>
        <b>{version ? `앱 버전 ${version}` : fallbackVersion || '브라우저'}{SCREEN_VERSION ? ` · 화면 버전 ${SCREEN_VERSION}` : ''}</b>
        <span>누르면 바로 업데이트해요. 손님이 없을 때는 자동으로 업데이트돼요.</span>
      </div>
      <UpdateCheckButton className="rt-btn rt-btn--primary" />
    </section>
  )
}
