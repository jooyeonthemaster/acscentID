'use client'

// 앱 종료 확인 — 관리자 창의 '앱 종료'를 실수로 누르면 매장 기기가 꺼진다. 한 번 더 묻는다.
// 브라우저 기본 confirm 은 전체 화면 키오스크·부스 셸에서 뒤로 숨거나 작게 떠서, 앱 안에 크게 띄운다.
// 포토부스 · 키오스크가 같은 창 · 같은 말을 쓴다(앱의 끊김 화면 tools/booth-app/app/offline.html 도 같은 문구).
import { useCallback, useState, type ReactNode } from 'react'
import { AdminPopup } from './AdminPopup'

/** inApp 이 아니면(브라우저) 스스로 닫을 수 없는 때가 많아, 눌러 보고 안 닫히면 방법을 알린다 */
export function useQuitConfirm({ inApp, onQuit }: { inApp: () => boolean; onQuit: () => void | Promise<unknown> }): [ask: () => void, node: ReactNode] {
  const [step, setStep] = useState<'ask' | 'quitting' | 'browser' | null>(null)
  const ask = useCallback(() => setStep('ask'), [])
  const close = useCallback(() => setStep(null), [])
  const quit = useCallback(async () => {
    if (inApp()) {
      setStep('quitting')
      try { await onQuit() } catch { /* 앱이 대답하지 않아도 아래에서 다시 누를 수 있다 */ }
      // 되면 앱이 꺼져 돌아오지 않는다(안드로이드 앱은 관리 메뉴가 뜬다)
      window.setTimeout(() => setStep((s) => (s === 'quitting' ? null : s)), 4000)
      return
    }
    window.close()
    window.setTimeout(() => setStep((s) => (s === 'ask' ? 'browser' : s)), 300)
  }, [inApp, onQuit])
  const node = step && (
    <AdminPopup label="앱 종료" busy={step === 'quitting'} focusKey={step} onClose={close}>
      {step === 'browser' ? (
        <>
          <p className="qcf-title">브라우저에서는 앱을 종료할 수 없어요</p>
          <p className="qcf-desc">이 창을 직접 닫아 주세요(키보드 Alt+F4).</p>
          <div className="qcf-actions qcf-actions--one"><button type="button" className="qcf-btn" data-autofocus onClick={close}>확인</button></div>
        </>
      ) : (
        <>
          <p className="qcf-title">앱을 종료할까요?</p>
          <p className="qcf-desc">종료하면 손님이 이용할 수 없어요. 다시 시작하려면 바탕화면의 바로가기를 눌러 주세요.</p>
          <div className="qcf-actions">
            <button type="button" className="qcf-btn" data-autofocus disabled={step === 'quitting'} onClick={close}>취소</button>
            <button type="button" className="qcf-btn qcf-btn--danger" disabled={step === 'quitting'} onClick={() => void quit()}>{step === 'quitting' ? '종료하는 중…' : '앱 종료'}</button>
          </div>
        </>
      )}
    </AdminPopup>
  )
  return [ask, node]
}
