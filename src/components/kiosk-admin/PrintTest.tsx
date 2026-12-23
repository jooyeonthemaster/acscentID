'use client'

// 「시험 출력」 — 행사장에서 영수증 프린터가 되는지 관리자 창에서 바로 본다(2026-12-14 사용자 요청).
// 손님 영수증과 같은 그리기(renderKxReceipt) · 같은 인쇄 길(kiosk.printReceipt)을 쓴다. 짧게 그려 앱이 7초 안에 결과를 돌려주게 한다
// (앱은 7초가 넘으면 pending 으로 먼저 대답한다). 번호 '0000' 을 넘겨 손님 발권 번호는 쓰지 않는다.
// 앱이 아는 것은 「프린터로 다 보냈는가」까지다 — 종이가 나왔는지는 사람이 본다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { Printer } from 'lucide-react'
import { renderKxReceipt, type KxReceipt } from '@/app/kiosk/experience/kx-receipt'
import type { KioskBridge } from '@/lib/kiosk/kiosk-bridge'
import { AdminPopup } from '@/components/screen/AdminPopup'

const TEST_TICKET = '0000'
/** 앱은 늦어도 7초에 대답한다 — 이만큼 지나도 답이 없으면 실패로 보고 팝업을 닫을 수 있게 한다 */
const ANSWER_TIMEOUT_MS = 20_000

/** 칸을 나눈 표 · 검은 띠 · 작은 글자 · QR — 프린터 문제가 잘 드러나는 것만 한 장에 */
function testReceipt(version: string): KxReceipt {
  return {
    tag: 'TEST',
    title: '영수증 시험 출력',
    subtitle: `키오스크 앱 ${version}`,
    blocks: [
      {
        kind: 'recipe', label: '줄이 겹치지 않나요?', name: '시험용 표',
        notes: [{ no: '00', name: '가나다라', grams: '1.23g', detail: '왼쪽 · 오른쪽' }],
        base: '테두리가 반듯해야 해요', note: '손님에게 드리는 영수증이 아니에요',
      },
      { kind: 'text', text: '작은 글자: 를 을 향 뿌 활 짧 1234567890 ABC', small: true },
    ],
    foot: '여기까지 나오고 종이가 잘리면 정상이에요',
  }
}

async function makeTestReceipt(version: string) {
  const stamp = new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }).format(new Date())
  const receipt = testReceipt(version)
  const qr = { url: window.location.origin, title: 'QR 확인', desc: '휴대폰 카메라로 비춰 열리면 정상이에요', until: '' }
  // 인터넷이 끊겼을 때 QR 그리는 코드를 못 받으면 QR 없이 찍는다
  return renderKxReceipt(receipt, qr, stamp).catch(() => renderKxReceipt(receipt, null, stamp))
}

type State =
  | { step: 'idle' | 'printing' | 'none' }
  | { step: 'sent'; seconds: number; slow: boolean }
  | { step: 'failed'; message: string }

/** 안드로이드 키오스크 앱은 프린터가 없는 기기다(결과는 늘 휴대폰 QR) — 줄을 보이지 않는다 */
export function PrintTestRow({ kiosk }: { kiosk: KioskBridge | undefined }) {
  const [state, setState] = useState<State>({ step: 'idle' })
  const alive = useRef(true)
  const run = useRef(0)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const close = useCallback(() => setState({ step: 'idle' }), [])

  const print = useCallback(async () => {
    if (!kiosk?.hasPrinter) { setState({ step: 'none' }); return }
    setState({ step: 'printing' })
    const id = ++run.current
    const current = () => alive.current && id === run.current
    const timer = window.setTimeout(() => {
      if (!current()) return
      run.current += 1
      setState({ step: 'failed', message: '앱이 응답하지 않아요.' })
    }, ANSWER_TIMEOUT_MS)
    try {
      const image = await makeTestReceipt(kiosk.version.replace(/^windows-/, ''))
      if (!current()) return
      const started = performance.now()
      const result = await kiosk.printReceipt({ receiptImageBase64: image.base64, ticket: TEST_TICKET })
      if (!current()) return
      setState(result.success
        ? { step: 'sent', seconds: (performance.now() - started) / 1000, slow: Boolean(result.pending) }
        : { step: 'failed', message: result.error || '알 수 없는 오류예요.' })
    } catch (error) {
      console.error('[kiosk] 시험 출력을 하지 못했습니다:', error)
      if (current()) setState({ step: 'failed', message: '영수증을 만들거나 프린터로 보내지 못했어요.' })
    } finally {
      window.clearTimeout(timer)
    }
  }, [kiosk])

  if (kiosk?.version.startsWith('android-')) return null
  const confirm = <button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={close}>확인</button>
  return (
    <section className="upd-row" aria-label="영수증 프린터">
      <div>
        <b>영수증 프린터</b>
        <span>{kiosk?.hasPrinter ? '짧은 시험 영수증을 한 장 인쇄해요. 손님 번호는 쓰지 않아요.' : '연결된 프린터가 없어요. 결과는 휴대폰 QR로 드려요.'}</span>
      </div>
      <button type="button" className="rt-btn" onClick={() => void print()}><Printer size={18} aria-hidden="true" /> 시험 출력</button>
      {state.step !== 'idle' && (
        <AdminPopup label="시험 출력" busy={state.step === 'printing'} focusKey={state.step} onClose={close}>
          {state.step === 'printing' && (
            <>
              <Printer className="upd-icon" size={44} strokeWidth={2} aria-hidden="true" />
              <p className="qcf-title">시험 영수증을 인쇄하는 중이에요</p>
              <p className="qcf-desc" role="status">보통 몇 초면 나와요.</p>
            </>
          )}
          {state.step === 'sent' && (
            <>
              <p className="qcf-title">{state.slow ? '인쇄가 느려요' : '프린터로 보냈어요'}</p>
              <p className="qcf-desc" role="status">
                {state.slow
                  ? `${Math.round(state.seconds)}초가 지났는데 아직 보내는 중이에요. 다 나올 때까지 기다려 주세요. 늘 이렇게 느리면 프린터와 PC를 USB 선으로 연결한 뒤 앱을 다시 시작해 주세요.`
                  : `${state.seconds.toFixed(1)}초 걸렸어요. 종이를 보고 확인해 주세요.`}
              </p>
              <ul className="ptest-list">
                <li>표 안의 줄과 글자가 겹치지 않나요?</li>
                <li>작은 글자가 뭉치지 않고 읽히나요?</li>
                <li>QR이 휴대폰으로 열리고, 종이가 잘렸나요?</li>
              </ul>
              {/* 아직 찍는 중이면 또 눌러 줄이 밀리지 않게 「한 장 더」를 뺀다 */}
              {state.slow
                ? <div className="qcf-actions qcf-actions--one">{confirm}</div>
                : <div className="qcf-actions"><button type="button" className="qcf-btn" onClick={() => void print()}>한 장 더</button>{confirm}</div>}
            </>
          )}
          {(state.step === 'none' || state.step === 'failed') && (
            <>
              <p className="qcf-title">{state.step === 'none' ? '프린터를 찾지 못했어요' : '인쇄하지 못했어요'}</p>
              {state.step === 'failed' && <p className="qcf-desc" role="alert">{state.message}</p>}
              {state.step === 'none' && !kiosk?.isElectron
                ? <p className="qcf-desc" role="alert">지금은 브라우저에서 보고 있어요. 키오스크 앱에서 눌러 주세요.</p>
                : (
                  <ul className="ptest-list">
                    <li>프린터 전원이 켜져 있고 용지가 있나요?</li>
                    <li>프린터와 PC를 잇는 선이 양쪽 다 꽂혀 있나요?</li>
                    <li>확인한 뒤 앱을 다시 시작해 주세요. 프린터는 앱을 실행할 때 찾아요.</li>
                  </ul>
                )}
              {state.step === 'failed'
                ? (
                  <div className="qcf-actions">
                    <button type="button" className="qcf-btn" onClick={close}>닫기</button>
                    <button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={() => void print()}>다시 시도</button>
                  </div>
                )
                : <div className="qcf-actions qcf-actions--one">{confirm}</div>}
            </>
          )}
        </AdminPopup>
      )}
    </section>
  )
}
