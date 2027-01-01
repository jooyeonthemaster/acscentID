'use client'

// 「카드 결제」 — 이 키오스크가 오늘 받은 결제와, 결제했는데 결과지를 못 받은 손님. 여기서 결제를 취소한다.
// 기록은 기기 앱이 갖고 있다(tools/booth-app/app/pay.js 의 pay-ledger.jsonl).

import { useCallback, useEffect, useState } from 'react'
import { CreditCard } from 'lucide-react'
import type { KioskPay, KioskPayItem, KioskPayList } from '@/lib/kiosk/kiosk-bridge'
import { AdminPopup } from '@/components/screen/AdminPopup'
import './pay-ledger.css'

const won = (n: number) => `${n.toLocaleString('ko')}원`
const time = (at: number) => new Intl.DateTimeFormat('ko', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(at)
const stateOf = (x: KioskPayItem) => (x.state === 'refunded' ? '취소함' : x.state === 'asked' ? '확인 중' : x.served ? '완료' : '결과지 못 받음')

export function PayRow({ pay }: { pay: KioskPay }) {
  const [list, setList] = useState<KioskPayList | null>(null)
  const [step, setStep] = useState<'closed' | 'list' | 'busy' | { ask: KioskPayItem }>('closed')
  const [note, setNote] = useState('')
  const load = useCallback(() => pay.list().then(setList).catch((error) => { console.error('[kiosk] 결제 내역을 읽지 못했습니다:', error) }), [pay])
  useEffect(() => { void load(); const t = window.setInterval(load, 10_000); return () => window.clearInterval(t) }, [load])
  const close = useCallback(() => { setStep('closed'); setNote('') }, [])
  const refund = async (item: KioskPayItem) => {
    setStep('busy'); setNote('')
    const r = await pay.refund(item.id).catch(() => ({ ok: false, error: '앱이 응답하지 않아요' }))
    await load()
    setNote(r.ok ? `${won(item.amount)} 결제를 취소했어요.` : r.error || '취소하지 못했어요.')
    setStep('list')
  }
  const missed = list?.items.filter((x) => x.state === 'paid' && !x.served).length ?? 0
  const asking = typeof step === 'object' ? step.ask : null
  return (
    <section className="upd-row" aria-label="카드 결제">
      <div>
        <b>카드 결제</b>
        <span>{!list ? '불러오는 중' : <>오늘 {list.count}건 · {won(list.total)} · {list.connected ? '단말기 연결됨' : list.problem}{missed > 0 && ` · 결과지 못 받음 ${missed}건`}</>}</span>
      </div>
      <button type="button" className="rt-btn" onClick={() => { setStep('list'); void load() }}><CreditCard size={18} aria-hidden="true" /> 결제 내역</button>
      {step !== 'closed' && (
        <AdminPopup label="결제 내역" busy={step === 'busy'} focusKey={asking ? 'ask' : String(step)} onClose={close}>
          {step === 'busy' ? (
            <><p className="qcf-title">단말기에서 취소하고 있어요</p><p className="qcf-desc" role="status">단말기가 카드를 달라고 하면 결제한 카드를 대 주세요.</p></>
          ) : asking ? (
            <>
              <p className="qcf-title">{won(asking.amount)} 결제를 취소할까요?</p>
              <p className="qcf-desc">{time(asking.at)}{asking.approval && ` · 승인번호 ${asking.approval}`}</p>
              <div className="qcf-actions">
                <button type="button" className="qcf-btn" data-autofocus onClick={() => setStep('list')}>돌아가기</button>
                <button type="button" className="qcf-btn qcf-btn--danger" onClick={() => void refund(asking)}>결제 취소</button>
              </div>
            </>
          ) : (
            <>
              <p className="qcf-title">결제 내역</p>
              {note && <p className="qcf-desc" role="status">{note}</p>}
              {list?.items.length ? (
                <ul className="payl-list">{list.items.map((x) => (
                  <li key={x.id} data-missed={(x.state === 'paid' && !x.served) || undefined}>
                    <div><b>{won(x.amount)}</b><span>{time(x.at)}{x.approval && ` · 승인 ${x.approval}`}</span><em>{stateOf(x)}</em></div>
                    {x.state === 'paid' && <button type="button" className="qcf-btn" onClick={() => setStep({ ask: x })}>취소</button>}
                  </li>
                ))}</ul>
              ) : <p className="qcf-desc">오늘 결제가 없어요.</p>}
              <div className="qcf-actions qcf-actions--one"><button type="button" className="qcf-btn qcf-btn--primary" data-autofocus onClick={close}>닫기</button></div>
            </>
          )}
        </AdminPopup>
      )}
    </section>
  )
}
