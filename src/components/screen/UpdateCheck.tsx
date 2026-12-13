'use client'

// 「업데이트 확인」 — 포토부스 · 키오스크 관리자 창이 같이 쓴다(2026-12-13).
// 단추를 누르면 확인하고, 새 버전이 있으면 팝업에서 「업데이트하기」로 앱을 껐다 켜지 않고 바로 바꾼다.
// 팝업 모양은 앱 종료 확인(QuitConfirm)과 같다 — 관리자 창보다 위에 body 로 띄운다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { RefreshCw } from 'lucide-react'
import { useAdminLayer, useFocusTrap } from '@/components/kiosk-admin/admin-ui'
import { canApplyUpdate, checkForUpdate, hasUpdate, type UpdateCheck as Check } from '@/lib/device-update'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import './quit-confirm.css'
import './update-check.css'

type State =
  | { step: 'idle' | 'checking' }
  | { step: 'result'; check: Check }
  | { step: 'updating'; check: Check }
  | { step: 'error'; title: string; message: string; retry: 'check' | 'apply'; check?: Check }

/** 앱이 새로 켜지거나 화면이 새로 열리면 이 화면은 사라진다 — 이만큼 지나도 그대로면 실패로 본다 */
const UPDATE_TIMEOUT_MS = 120_000

/** 지금 깔린 앱 버전 — 브라우저 · 안드로이드 앱이면 null */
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

  const check = useCallback(async () => {
    setState({ step: 'checking' })
    try {
      const result = await checkForUpdate(getBoothShell())
      if (alive.current) setState({ step: 'result', check: result })
    } catch {
      if (alive.current) setState({ step: 'error', title: '확인하지 못했어요', message: '인터넷 연결을 확인하고 다시 눌러 주세요.', retry: 'check' })
    }
  }, [])

  const apply = useCallback(async (found: Check) => {
    setState({ step: 'updating', check: found })
    const fail = (message: string) => { if (alive.current) setState({ step: 'error', title: '업데이트하지 못했어요', message, retry: 'apply', check: found }) }
    const shell = getBoothShell()
    if (!shell?.update) { window.location.reload(); return }
    const timer = window.setTimeout(() => fail('시간이 너무 오래 걸려요. 앱을 종료했다가 다시 켜 주세요.'), UPDATE_TIMEOUT_MS)
    try {
      // 되면 앱이 다시 켜지거나 화면이 새로 열려 여기로 돌아오지 않는다
      const result = await shell.update()
      if (!result.ok) { window.clearTimeout(timer); fail(`${result.error || '알 수 없는 문제'} · 지금 버전은 그대로 쓸 수 있어요.`) }
    } catch {
      window.clearTimeout(timer)
      fail('앱이 대답하지 않아요. 앱을 종료했다가 다시 켜 주세요.')
    }
  }, [])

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
  // 키오스크 관리자 창의 Escape 순서에 올린다(포토부스에는 그 순서가 없어 아래 keydown 이 받는다). 업데이트 중에는 닫히지 않는다
  useAdminLayer(busy ? null : onClose)
  const { ref, onKeyDown } = useFocusTrap<HTMLDivElement>(true, state.step)
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      if (!busy) onClose()
    }
    window.addEventListener('keydown', onKey, true)
    return () => window.removeEventListener('keydown', onKey, true)
  }, [busy, onClose])

  const body = () => {
    if (state.step === 'updating') {
      const app = state.check.app?.newer && state.check.app.canInstall
      return (
        <>
          <RefreshCw className="upd-icon upd-spin" size={44} strokeWidth={2} aria-hidden="true" />
          <p className="qcf-title">업데이트하는 중이에요</p>
          <p className="qcf-desc" role="status">{app ? '앱이 저절로 꺼졌다가 다시 켜져요. 전원을 끄지 말고 잠시 기다려 주세요.' : '화면이 새로 열려요. 잠시만 기다려 주세요.'}</p>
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
          <p className="qcf-title">최신 버전이에요</p>
          <p className="qcf-desc">{app ? `앱 ${app.current} · 화면도 최신이에요.` : '화면이 최신이에요.'}</p>
          <div className="qcf-actions qcf-actions--one"><button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={onClose}>확인</button></div>
        </>
      )
    }
    const ready = canApplyUpdate(check)
    const restart = Boolean(app?.newer && !app.canInstall)
    return (
      <>
        <p className="qcf-title">새 버전이 있어요</p>
        <ul className="upd-list">
          {app?.newer && <li><b>앱</b><span>{app.current} → <em>{app.latest}</em></span></li>}
          {check.web && <li><b>화면</b><span><em>새 화면</em>이 나왔어요</span></li>}
        </ul>
        <p className="qcf-desc">
          {restart && '앱은 이번 한 번만 종료했다가 다시 켜면 업데이트돼요. 다음부터는 여기서 바로 할 수 있어요. '}
          {ready && (app?.newer && app.canInstall ? '앱이 저절로 꺼졌다 켜져요. 손님이 이용하고 있지 않을 때 눌러 주세요.' : `${restart ? '아래 단추는 화면만 새로 열어요.' : '화면이 새로 열려요. 손님이 이용하고 있지 않을 때 눌러 주세요.'}`)}
        </p>
        {ready ? (
          <div className="qcf-actions">
            <button type="button" className="qcf-btn" onClick={onClose}>나중에</button>
            <button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={() => onApply(check)}>업데이트하기</button>
          </div>
        ) : (
          <div className="qcf-actions qcf-actions--one"><button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={onClose}>확인</button></div>
        )}
      </>
    )
  }

  return createPortal(
    <div className="qcf-scrim" onPointerDown={(event) => { event.stopPropagation(); if (!busy && event.target === event.currentTarget) onClose() }}>
      <div ref={ref} className="qcf-box" role="dialog" aria-modal="true" aria-label="업데이트" aria-busy={busy} tabIndex={-1} onKeyDown={(event) => { onKeyDown(event); event.stopPropagation() }}>
        {body()}
      </div>
    </div>,
    document.body,
  )
}

/** 키오스크 관리자 홈 맨 아래 줄 — 지금 버전과 「업데이트 확인」 */
export function UpdateRow({ fallbackVersion }: { /** 윈도우 앱이 아닐 때 보일 이름(안드로이드 앱 버전 등) */ fallbackVersion?: string }) {
  const version = useAppVersion()
  return (
    <section className="upd-row" aria-label="버전과 업데이트">
      <div>
        <b>{version ? `앱 버전 ${version}` : fallbackVersion || '브라우저에서 보는 중'}</b>
        <span>손님이 없을 때 저절로 업데이트돼요. 바로 하려면 누르세요.</span>
      </div>
      <UpdateCheckButton />
    </section>
  )
}
