'use client'

// 얼굴값 — 두 화면(잉크판 · 효과판)이 같이 쓰는 것: 첫 화면의 안내 · 맛보기 종이 · 결제 단추 · 인쇄 중 안내 · 인쇄 실패 화면

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import type { FaceValue } from '@/lib/kiosk/expansion/face-value'
import { ditherForThermal } from '@/lib/kiosk/receipt-canvas'
import { bandCrop, cropCanvas, type FaceShot } from './fv-face'
import { PAY_FAIL, type FaceValueFlow } from './fv-flow'
import { DOTS_PER_CM } from './fv-strip'

const COUNT = ['', '한', '두', '세', '네', '다섯', '여섯', '일곱', '여덟', '아홉']
const when = (at: number) => new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(at)
const onlineNow = () => typeof navigator === 'undefined' || navigator.onLine

/** 첫 화면 — 무엇을 하는 기계인지 */
export const START_LINE = '얼굴 재고 관상 봐 드려요'
/** 첫 화면의 값 — 단말기나 프린터가 쉬면 값을 내걸지 않는다 */
export function Offer({ flow }: { flow: FaceValueFlow }) {
  const { price, payReady } = flow
  if (!price) return null
  return (
    <div className="fv-offer">
      <b>맛보기 무료</b>
      <p>{payReady === false ? '지금은 맛보기만 돼요' : `마음에 들면 1미터 결과지 ${price.toLocaleString('ko')}원`}</p>
    </div>
  )
}
/** 카메라가 안 되면 시작시키지 않는다 */
export const Resting = () => <p className="fv-rest" role="status">지금은 쉬고 있어요</p>

/** 맛보기 — 가장 뚜렷한 한 칸만 열고 나머지는 네 칸씩 두 줄로 가려서 다 보인다 */
export function Taste({ shot, value }: { shot: FaceShot; value: FaceValue }) {
  const hero = value.items.find((x) => x.band === value.hero)!
  const rest = value.items.filter((x) => x !== hero)
  const pics = useMemo(() => {
    const ink = (band: typeof hero.band, w: number) => { const c = cropCanvas(shot.photo, bandCrop(shot, band), w); return ditherForThermal(c, c.width, c.height, 170).toDataURL() }
    return { hero: ink(hero.band, 440), rest: rest.map((x) => ink(x.band, 150)) }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shot, value])
  return (
    <div className="fv-paper">
      <h2 style={{ '--len': value.title.length } as CSSProperties}>{value.title}</h2>
      <div className="fv-open">
        <header><b>{hero.name}</b><span>{hero.type}</span></header>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={pics.hero} alt="" />
        <p>{hero.say}</p>
      </div>
      <ul>{rest.map((x, i) => (
        <li key={x.band}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <span><img src={pics.rest[i]} alt="" /></span>
          <b>{x.name}</b>
          <i style={{ '--w': `${84 + ((i * 7) % 17)}%` } as CSSProperties} aria-label="가려진 풀이" /><i style={{ '--w': `${48 + ((i * 23) % 36)}%` } as CSSProperties} aria-hidden="true" />
        </li>
      ))}<li className="fv-more"><b>{rest.length}칸</b><b>더</b></li></ul>
    </div>
  )
}

/** 맛보기 아래 — 권하기 · 결제 · 그만두기 */
export function Cta({ flow, offer = false }: { flow: FaceValueFlow; /** 소리가 없는 화면은 권하는 말을 글로 남긴다 */ offer?: boolean }) {
  const { home, page, price, payDevice, payReady, payState, voice, value, startPay, quitPay, toTurn } = flow
  const won = price.toLocaleString('ko')
  const [online] = useState(onlineNow)
  if (!value) return null
  const unknown = typeof payState === 'object' && payState.fail === 'unknown'
  return (
      <div className="fv-cta">
        {page === 'pay' ? (typeof payState === 'object' ? (
          unknown
            ? <div className="fv-unknown" role="alert"><b>직원을 불러 주세요</b><p>결제가 됐는지 확인하지 못했어요.<br />다시 결제하지 마세요.</p><p className="fv-when">{when(payState.at)} · {won}원</p><StaffClose onClose={home} /></div>
            : <><p role="alert">{PAY_FAIL[payState.fail] ?? PAY_FAIL.error}</p>{payReady !== false && <button type="button" onClick={startPay}>다시 결제하기</button>}</>
        ) : (
          <><p className="fv-pay"><b>{won}원</b><span>{payState === 'closing' ? '결제를 멈추는 중이에요' : '옆 단말기에서 결제해 주세요'}</span></p>
            {!payDevice && <button type="button" onClick={toTurn}>시험 결제</button>}</>
        )) : payReady === false ? (
          <p role="alert">맛보기는 여기까지예요</p>
        ) : (
          <>{offer && <p className="fv-nudge">{voice.offer.replace('{n}', String(value.items.length - 1))}</p>}
            <p>{COUNT[value.items.length] ?? value.items.length} 칸 모두 1미터 종이로{online ? ', 휴대폰에도 저장' : ''}</p>
            <button type="button" disabled={payReady === null} onClick={price ? startPay : toTurn}>{price ? `${won}원에 다 뽑기` : '1미터로 다 뽑기'}</button></>
        )}
        {payState !== 'closing' && !unknown && <button type="button" className="fv-quit" onClick={page === 'pay' ? quitPay : home}>{page === 'pay' ? '그만두기' : '여기까지만 볼게요'}</button>}
      </div>
  )
}

/** 직원이 확인하고 닫는다 — 손님이 잘못 눌러 지우지 않게 3초 누른다 */
function StaffClose({ onClose }: { onClose: () => void }) {
  const t = useRef<number | undefined>(undefined)
  const [down, setDown] = useState(false)
  const stop = () => { window.clearTimeout(t.current); setDown(false) }
  useEffect(() => () => window.clearTimeout(t.current), [])
  return <button type="button" className="fv-quit fv-staff" data-down={down || undefined} onContextMenu={(e) => e.preventDefault()} onPointerDown={() => { setDown(true); t.current = window.setTimeout(onClose, 3000) }} onPointerUp={stop} onPointerLeave={stop} onPointerCancel={stop}>직원 확인 · 3초 누르기</button>
}

/** 결제할 곳을 가리키는 화살표 — 단말기가 선 쪽으로 */
export const PayArrow = ({ side }: { side: 'left' | 'right' }) => <p className="fv-arrow" data-side={side} aria-hidden="true"><i /><i /><i /></p>

/** 인쇄 중 — 나온 길이와 휴대폰 QR */
export function PrintSlot({ flow }: { flow: FaceValueFlow }) {
  const { strip, voice, paper, rollMs } = flow
  const cm = strip ? Math.round(strip.h / DOTS_PER_CM) : 0
  const [out, setOut] = useState(0)
  useEffect(() => {
    if (!cm) return
    const began = performance.now()
    const t = window.setInterval(() => setOut(Math.min(cm, Math.round(((performance.now() - began) / rollMs) * cm))), 200)
    return () => window.clearInterval(t)
  }, [cm, rollMs])
  return (
    <div className="fv-slot" data-qr={strip?.qr ? true : undefined}>
      <div>
        <b>{paper ? '결과지는 옆에서 나와요' : voice.print}</b>
        {cm > 0 && <p><em>{out}</em>cm / {cm}cm</p>}
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {strip?.qr && <figure><img src={strip.qr} alt="휴대폰으로 받는 QR" /><figcaption>휴대폰으로 받기</figcaption></figure>}
    </div>
  )
}

/** 마지막 화면의 말 — 종이를 먼저, 끝인사는 작게 */
export function DoneNote({ flow }: { flow: FaceValueFlow }) {
  const { strip, voice, paper } = flow
  return (
    <div className="fv-qr">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {strip?.qr && <img src={strip.qr} alt="휴대폰으로 받는 QR" />}
      <div>
        {paper && <p className="fv-take">옆에서 결과지를<br />뜯어 가세요</p>}
        <p>{strip?.qr ? '휴대폰으로 받기(24시간)' : '휴대폰 저장은 지금 안 돼요'}</p>
        <p className="fv-bye">{voice.bye}</p>
      </div>
    </div>
  )
}

/** 종이가 안 나왔을 때 — 처음은 손님이 다시 뽑고, 또 안 되면 직원에게 이 화면을 보인다 */
export function PrintFail({ flow }: { flow: FaceValueFlow }) {
  const { strip, slip, fails, sending, price, reprint, home } = flow
  const staff = fails > 1
  return (
    <section className="fv-broken" role="alert">
      <h2>종이가<br />안 나왔어요</h2>
      <p className="fv-broken-say">{price > 0 && <>결제는 잘 됐어요.<br /></>}{staff ? '직원에게 이 화면을 보여 주세요.' : '한 번 더 뽑아 볼게요.'}</p>
      {slip && <dl><dt>결과지 번호</dt><dd>{slip.no}</dd><dd>{when(slip.at)}{price > 0 && ` · ${price.toLocaleString('ko')}원`}</dd></dl>}
      {strip?.qr && <div className="fv-broken-qr">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={strip.qr} alt="휴대폰으로 받는 QR" /><p><b>휴대폰으로는<br />지금 받아요</b>24시간 동안 열려요</p></div>}
      <footer data-staff={staff || undefined}>
        {strip && <button type="button" disabled={sending} onClick={reprint}>{sending ? '종이가 나오고 있어요' : '다시 뽑기'}</button>}
        <button type="button" className="fv-quit" disabled={sending} onClick={home}>끝내기</button>
      </footer>
    </section>
  )
}
