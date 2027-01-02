// 얼굴값의 흐름 — 첫 화면 → 자리 맞추기 · 자동 촬영 → 재기 → 맛보기 → 결제 → 옆얼굴 → (마무리) → 결과지 · QR. 그리는 일은 하지 않는다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { faceTicket, faceValueOf, type FaceValue } from '@/lib/kiosk/expansion/face-value'
import { FACE_VOICE_IDS, FACE_VOICES, isFaceVoice, type FaceVoiceId } from '@/lib/kiosk/expansion/face-value-lines'
import { getKioskBridge, type KioskPayResult } from '@/lib/kiosk/kiosk-bridge'
import { preloadFaceScan, warmFaceScan } from '@/app/booth/programs/face-scan'
import { canvasBlob } from '../../kx-canvas'
import { useKx, useKxCamera, useKxScreen } from '../../kx'
import { cutOut, grabFrame, readShot, SLICES, useLiveFace, type FaceShot, type LiveFace, type OnMarks } from './fv-face'
import { drawStrip, loadStripFonts } from './fv-strip'
import { fvSound, hush, loadVoices, speak, talkLeft, unlockSound, type VoiceLine } from './fv-sound'

export type Page = 'start' | 'aim' | 'scan' | 'taste' | 'pay' | 'turn' | 'final' | 'print' | 'done'

/** 자리 맞추기 — 이만큼 가만히 있으면 셋을 센다 */
const HOLD_MS = 1000
/** 옆얼굴 — 이만큼 기다려도 안 돌리면 건너뛴다 */
const TURN_WAIT_MS = 8000
export const TURN_AT = 0.26
/** 결과지가 다 올라오는 시간 — 프린터가 있으면 실제 종이가 나오는 만큼(120cm · USB 16KB/s ≈ 38초) */
const ROLL_MS = 8000
const ROLL_PRINT_MS = 38000
/** 프린터가 다 보냈다고 한 뒤 마지막 화면까지 — 잘린 종이가 떨어지는 동안 */
const PRINT_TAIL_MS = 2500
/** 옆얼굴 — 이만큼 지나도 안 돌리면 「건너뛰기」를 보인다 */
const SKIP_AFTER_MS = 4000
/** 맛보기에서 손님이 이만큼 안 보이면 처음으로 가는 안내를 띄운다 */
const LEFT_MS = 6000
/** 데모에서 보이는 값 */
const DEMO_PRICE = 3000

export const PAY_FAIL: Record<string, string> = {
  canceled: '결제가 취소됐어요', timeout: '시간이 지나 결제를 멈췄어요', declined: '카드 승인이 안 됐어요', offline: '단말기가 쉬고 있어요. 직원을 불러 주세요', busy: '단말기가 다른 결제를 하고 있어요', error: '결제를 시작하지 못했어요',
}

/** 앞 손님이 비켜야 다음 자동 시작 — 처음으로 돌아와도(화면이 새로 그려져도) 기억한다 */
let armed = true

const params = () => new URLSearchParams(typeof window === 'undefined' ? '' : window.location.search)

function nextNumber(): number {
  const day = new Date().toDateString()
  try {
    const kept = JSON.parse(localStorage.getItem('acscent-face-value-no') ?? 'null') as { day: string; n: number } | null
    const n = kept?.day === day ? kept.n + 1 : 1
    localStorage.setItem('acscent-face-value-no', JSON.stringify({ day, n }))
    return n
  } catch { return 1 }
}

export type AimState = 'none' | 'far' | 'side' | 'turn' | 'smile' | 'hold'
/** counting — 셋을 세는 중에는 가운데를 조금 벗어나도 봐준다(경계에서 세다 말다 하지 않게) */
function aimOf(f: LiveFace | null, counting: boolean): AimState {
  if (!f) return 'none'
  if (f.box.x1 - f.box.x0 < 0.3) return 'far'
  if (Math.abs((f.box.x0 + f.box.x1) / 2 - 0.5) > (counting ? 0.25 : 0.2)) return 'side'
  if (Math.abs(f.turn) > 0.13) return 'turn'
  if (f.smile > 0.45 || f.jaw > 0.2) return 'smile'
  return 'hold'
}

export interface FlowTiming {
  /** 셔터부터 첫 조각까지 · 조각마다 · 마지막 조각 뒤 */
  scanIntro: number
  scanEach: number
  scanTail: number
  /** 고개를 돌린 채 이만큼 있으면 찍는다 */
  turnHold: number
  /** 옆얼굴 뒤, 결과지가 나오기 전 마무리 장면(0 = 없음) */
  finale: number
  /** 얼굴 찾는 간격(ms) */
  every: number
  /** 고른 사람이 소리 내어 말한다 */
  talk?: boolean
  /** 마지막 화면에서 기다리는 시간(초) */
  doneIdle?: number
}
export const INK_TIMING: FlowTiming = { scanIntro: 700, scanEach: 1033, scanTail: 700, turnHold: 380, finale: 0, every: 150, doneIdle: 45 }

export interface FlowHooks {
  /** 얼굴을 찾을 때마다 478점(거울 좌표 0~1)과 그 점을 잰 그림 */
  onMarks?: OnMarks
  /** 셔터를 누른 순간의 사진 — front 는 정면, 나머지는 옆모습 */
  onShutter?: (kind: 'front' | 'right' | 'left', raw: HTMLCanvasElement) => void
}

/** 얼굴값의 흐름 — 화면(잉크판 FaceValueMode · 효과판 fx/FaceValueFx)이 같이 쓴다 */
export function useFaceValueFlow(timing: FlowTiming = INK_TIMING, hooks: FlowHooks = {}) {
  const hook = useRef(hooks)
  useEffect(() => { hook.current = hooks })
  const onMarks = useCallback<OnMarks>((marks, picture) => hook.current.onMarks?.(marks, picture), [])
  const { home, share } = useKx()
  const [fixed] = useState<FaceVoiceId | null>(() => { const v = params().get('voice'); return isFaceVoice(v) ? v : null })
  const [pay] = useState(() => {
    const q = params(), bridge = getKioskBridge(), demo = q.has('demo')
    // 데모는 단말기를 부르지 않는다. 데모가 아니면 기기에 설정된 값만 — 주소로 값을 바꾸지 못한다
    if (demo) return { price: q.has('price') ? Math.max(0, Number(q.get('price')) || 0) : DEMO_PRICE, device: null, side: q.get('pay') === 'left' ? 'left' as const : 'right' as const }
    return { price: bridge?.pay?.price ?? 0, device: bridge?.pay ?? null, side: bridge?.pay?.side === 'left' ? 'left' as const : 'right' as const }
  })
  /** 종이가 나오는 기기인가(데모는 나오는 셈 친다) */
  const [paper] = useState(() => params().has('demo') || Boolean(getKioskBridge()?.hasPrinter))
  const price = pay.price
  /** 결제할 수 있나 — 단말기가 붙어 있고 종이를 뽑을 프린터가 있을 때만 돈을 받는다 */
  const [payReady, setPayReady] = useState<boolean | null>(pay.device ? null : true)
  const [payState, setPayState] = useState<'ask' | 'closing' | { fail: string; at: number }>('ask')
  const paid = useRef<string | null>(null)
  const [page, setPage] = useState<Page>('start')
  const [voiceId, setVoiceId] = useState<FaceVoiceId>(fixed ?? 'pal')
  const voice = FACE_VOICES[voiceId]
  const [count, setCount] = useState<number | null>(null)
  const [shot, setShot] = useState<FaceShot | null>(null)
  const [value, setValue] = useState<FaceValue | null>(null)
  const [step, setStep] = useState(0)
  const [retry, setRetry] = useState(false)
  const [side, setSide] = useState<'right' | 'left' | 'ok'>('right')
  /** 배경을 지운 옆얼굴 — 셔터가 번쩍일 때 바로 지운다 */
  const sides = useRef<Promise<HTMLCanvasElement>[]>([])
  const [strip, setStrip] = useState<{ url: string; w: number; h: number; qr: string | null } | null>(null)
  /** 결과지 번호와 만든 때 — 직원이 결제 기록과 맞춰 본다 */
  const [slip, setSlip] = useState<{ no: string; at: number } | null>(null)
  /** 인쇄가 안 된 횟수 — 한 번이면 손님이 다시 뽑고, 두 번째부터 직원을 부른다 */
  const [fails, setFails] = useState(0)
  const [printed, setPrinted] = useState(false)
  const printFail = fails > 0
  const [rollMs] = useState(() => (getKioskBridge()?.hasPrinter ? ROLL_PRINT_MS : ROLL_MS))

  // 쓰던 중에 카메라 선이 빠지면 한 번 껐다 켠다 — 그 뒤로는 카메라 쪽이 3초마다 다시 찾는다
  const [plugged, setPlugged] = useState(true)
  const { state: camera, attach, element } = useKxCamera(plugged, { sharp: true })
  useEffect(() => {
    if (!plugged) { const t = window.setTimeout(() => setPlugged(true), 200); return () => window.clearTimeout(t) }
    if (camera !== 'ready') return
    const t = window.setInterval(() => { const s = element()?.srcObject; if (s instanceof MediaStream && s.getVideoTracks()[0]?.readyState === 'ended') setPlugged(false) }, 1500)
    return () => window.clearInterval(t)
  }, [plugged, camera, element])
  const watching = page === 'start' || page === 'aim' || page === 'turn'
  const live = useRef<LiveFace | null>(null)
  const face = useLiveFace(element, watching && camera === 'ready', live, timing.every, onMarks)

  // 맛보기에서 손님이 떠났나 — 다음 손님이 남의 얼굴을 보지 않게 1초에 한 번 본다
  const seen = useRef<LiveFace | null>(null)
  const guest = useLiveFace(element, page === 'taste' && camera === 'ready', seen, 1000)
  const [gone, setGone] = useState(false)
  useEffect(() => {
    if (page !== 'taste' || camera !== 'ready' || guest) return
    const t = window.setTimeout(() => setGone(true), LEFT_MS)
    return () => { window.clearTimeout(t); setGone(false) }
  }, [page, camera, guest])

  // 직원을 불러야 하는 화면은 오래 둔다 — 직원이 올 때까지 사라지지 않게
  const unknownPay = typeof payState === 'object' && payState.fail === 'unknown'
  useKxScreen(page === 'start' ? 'start' : page === 'aim' ? 25 : page === 'taste' ? (gone ? 0 : 40) : page === 'pay' ? (payState === 'ask' || payState === 'closing' ? 'busy' : unknownPay ? 300 : 30) : page === 'done' ? (printFail ? 180 : timing.doneIdle ?? 25) : 'busy')
  useEffect(() => preloadFaceScan(), [])
  useEffect(() => { void warmFaceScan(); void loadStripFonts() }, [])

  // ───── 목소리 — 첫인사 · 자리 안내 · 재는 중 한마디 · 권하기 · 고개 돌리기 · 종이. 결과는 읽지 않는다
  const talk = Boolean(timing.talk)
  /** 첫인사를 하는 중 — 다 하고 나서 자리를 맞춘다 */
  const [greet, setGreet] = useState(false)
  const said = useRef({ hold: false, offer: false, guides: 0 })
  const sayLine = useCallback((line: VoiceLine) => (talk ? speak(voiceId, line) : 0), [talk, voiceId])
  useEffect(() => { if (talk) loadVoices(fixed ? [fixed] : FACE_VOICE_IDS); return hush }, [talk, fixed])

  const begin = useCallback((id: FaceVoiceId) => { unlockSound(); armed = false; said.current = { hold: false, offer: false, guides: 0 }; setVoiceId(id); setRetry(false); setGreet(talk); setPage('aim') }, [talk])
  useEffect(() => {
    if (page !== 'aim' || !greet) return
    let end = 0
    // 소리 길이 막 열린 참이라 한 박자 뒤에 말한다
    // 말이 끝났는데 얼굴을 아직 못 찾았으면 조금 더 본다 — 「어디 갔어」가 잠깐 스치지 않게
    const finish = () => { if (live.current) setGreet(false); else end = window.setTimeout(() => setGreet(false), 700) }
    const start = window.setTimeout(() => { end = window.setTimeout(finish, Math.max(1600, sayLine('hello') + 200)) }, 180)
    return () => { window.clearTimeout(start); window.clearTimeout(end) }
  }, [page, greet, sayLine])

  // 사람을 고정한 기기 — 앞에 1.2초 서 있으면 저절로 시작. 앞 손님이 비킨 뒤에만
  const near = page === 'start' && !!face && face.box.x1 - face.box.x0 > 0.24
  useEffect(() => {
    if (page !== 'start') return
    if (!near) { const t = window.setTimeout(() => { armed = true }, 1500); return () => window.clearTimeout(t) }
    if (!fixed || !armed) return
    const t = window.setTimeout(() => begin(fixed), 1200)
    return () => window.clearTimeout(t)
  }, [page, near, fixed, begin])

  const shutAt = useRef(0)
  // ───── 자리 맞추기 → 셋 세고 찍기
  const aim = aimOf(face, count !== null)
  const [lenient, setLenient] = useState(false)
  useEffect(() => { if (page !== 'aim' || greet) return; const t = window.setTimeout(() => setLenient(true), 9000); return () => { window.clearTimeout(t); setLenient(false) } }, [page, greet])
  // 웃음을 못 참는 손님은 9초 뒤 그대로 찍는다(입은 「웃는 입」으로 읽는다)
  const ready = page === 'aim' && !greet && (aim === 'hold' || (lenient && aim === 'smile'))
  useEffect(() => {
    if (!ready) return
    const timers = [
      window.setTimeout(() => { setCount(3); fvSound.count() }, HOLD_MS),
      window.setTimeout(() => { setCount(2); fvSound.count() }, HOLD_MS + 800),
      window.setTimeout(() => { setCount(1); fvSound.count() }, HOLD_MS + 1600),
      window.setTimeout(() => {
        const raw = grabFrame(element())
        if (!raw) return
        fvSound.shutter(); shutAt.current = performance.now(); hook.current.onShutter?.('front', raw); setCount(null); setStep(0); setShot(null); setPage('scan')
        void readShot(raw).then((s) => {
          if (!s) { setRetry(true); setPage('aim'); return }
          setShot(s); setValue(faceValueOf(s.scan.measure, voiceId))
        }).catch((error) => { console.error('[face-value] 사진을 읽지 못했습니다:', error); setRetry(true); setPage('aim') })
      }, HOLD_MS + 2400),
    ]
    return () => { timers.forEach((t) => window.clearTimeout(t)); setCount(null) }
  }, [ready, element, voiceId])

  // 자리 안내 — 잠깐 스친 상태는 말하지 않고, 잔소리가 되지 않게 네 번까지만
  useEffect(() => {
    if (page !== 'aim' || greet) return
    if (ready) { if (!said.current.hold) { said.current.hold = true; sayLine('hold') } return }
    if (aim === 'hold' || (retry && aim === 'none')) return
    const tell = () => { if (said.current.guides < 4) { said.current.guides++; if (aim !== 'side') sayLine(aim) } }
    const first = window.setTimeout(tell, 900), again = window.setInterval(tell, 7000)
    return () => { window.clearTimeout(first); window.clearInterval(again) }
  }, [page, greet, ready, aim, retry, sayLine])

  // ───── 재기 — 조각이 하나씩 벌어진다
  useEffect(() => {
    if (page !== 'scan' || !shot) return
    const first = Math.max(700, timing.scanIntro - (performance.now() - shutAt.current))
    const timers = SLICES.map((_, i) => window.setTimeout(() => { setStep(i + 1); fvSound.tick(); if (i === 1) sayLine('scan') }, first + i * timing.scanEach))
    timers.push(window.setTimeout(() => { fvSound.ok(); setPage('taste') }, first + SLICES.length * timing.scanEach + timing.scanTail))
    return () => timers.forEach((t) => window.clearTimeout(t))
  }, [page, shot, timing, sayLine])

  // 권하기 — 종이가 펼쳐진 뒤 한 번. 결과지를 못 뽑을 때는 권하지 않는다
  useEffect(() => {
    if (page !== 'taste' || !payReady || said.current.offer) return
    const t = window.setTimeout(() => { said.current.offer = true; sayLine('offer') }, 900)
    return () => window.clearTimeout(t)
  }, [page, payReady, sayLine])
  useEffect(() => { if (page === 'pay' || page === 'final' || page === 'start') hush() }, [page])

  // ───── 결제 — 첫 화면부터 단말기와 프린터를 살핀다(안 되면 값을 내걸지 않는다). 누르면 청한다
  const payFailed = page === 'pay' && typeof payState === 'object' && !unknownPay
  useEffect(() => {
    if ((page !== 'start' && page !== 'taste' && !payFailed) || !pay.device) return
    let on = true
    const look = () => pay.device!.status().then((s) => { if (on) setPayReady(s.ready && Boolean(getKioskBridge()?.hasPrinter)) }).catch(() => { if (on) setPayReady(false) })
    void look()
    const t = window.setInterval(look, page === 'start' ? 10000 : 2500)
    return () => { on = false; window.clearInterval(t) }
  }, [page, pay, payFailed])
  const quitting = useRef(false)
  const startPay = () => {
    unlockSound(); setPayState('ask'); setPage('pay'); quitting.current = false
    if (!pay.device) return
    void pay.device.request().catch((error): KioskPayResult => { console.error('[face-value] 결제 오류:', error); return { ok: false, reason: 'unknown' } }).then((r) => {
      if (r.ok) { paid.current = r.id ?? null; fvSound.ok(); toTurn(); return }
      if (quitting.current && r.reason !== 'unknown') { home(); return }
      setPayState({ fail: r.reason ?? 'error', at: Date.now() })
    })
  }
  /** 기다리는 중에 그만두기 — 단말기 창이 닫혔다는 답(취소)이 와야 처음으로 간다. 그 사이 승인됐으면 결과지로 간다 */
  const quitPay = () => {
    if (!pay.device || payState !== 'ask') { home(); return }
    quitting.current = true; setPayState('closing'); void pay.device.cancel()
  }

  // ───── 옆얼굴 — 오른쪽 → 왼쪽, 돌리면 저절로 찍는다
  const toPrint = useCallback(() => { setPage(timing.finale ? 'final' : 'print') }, [timing])
  useEffect(() => {
    if (page !== 'final') return
    const t = window.setTimeout(() => setPage('print'), timing.finale)
    return () => window.clearTimeout(t)
  }, [page, timing])
  const toTurn = useCallback(() => { unlockSound(); sides.current = []; setSide('right'); setPage('turn') }, [])
  const turned = page === 'turn' && !!face && (side === 'right' ? face.turn > TURN_AT : side === 'left' ? face.turn < -TURN_AT : false)
  const nextSide = useCallback(() => setSide((s) => (s === 'right' ? 'left' : 'ok')), [])
  // 고개를 너무 돌렸거나 자리를 떴다 — 잠깐 놓친 것은 넘긴다
  const lastTurn = useRef(0)
  useEffect(() => { if (face) lastTurn.current = face.turn }, [face])
  const [lost, setLost] = useState<'much' | 'gone' | null>(null)
  useEffect(() => {
    if (page !== 'turn' || side === 'ok' || face) return
    const t = window.setTimeout(() => setLost(Math.abs(lastTurn.current) > 0.15 ? 'much' : 'gone'), 900)
    return () => { window.clearTimeout(t); setLost(null) }
  }, [page, side, face])
  const turnSay = lost === 'much' ? '조금만 덜 돌려 주세요' : lost === 'gone' ? voice.aim.none : side === 'right' ? voice.turnRight : side === 'left' ? voice.turnLeft : voice.turnOk
  const [canSkip, setCanSkip] = useState(false)
  useEffect(() => {
    if (page !== 'turn' || side === 'ok') return
    const t = window.setTimeout(() => setCanSkip(true), SKIP_AFTER_MS)
    return () => { window.clearTimeout(t); setCanSkip(false) }
  }, [page, side])
  // 다 찍었다 — 고개를 돌린 손님은 화면을 못 본다. 소리로 알리고, 돌아볼 동안 기다렸다가 넘어간다
  useEffect(() => {
    if (page !== 'turn' || side !== 'ok') return
    let t = window.setTimeout(() => { fvSound.ok(); t = window.setTimeout(toPrint, Math.max(900, sayLine('ok') + 150)) }, 160)
    return () => window.clearTimeout(t)
  }, [page, side, toPrint, sayLine])
  useEffect(() => {
    if (page !== 'turn' || side === 'ok') return
    if (turned) {
      const t = window.setTimeout(() => {
        const raw = grabFrame(element(), 900)
        if (raw) { fvSound.shutter(); hook.current.onShutter?.(side as 'right' | 'left', raw); sides.current.push(cutOut(raw)) }
        nextSide()
      }, timing.turnHold)
      return () => window.clearTimeout(t)
    }
    const t = window.setTimeout(nextSide, TURN_WAIT_MS)
    return () => window.clearTimeout(t)
  }, [page, side, turned, element, nextSide, timing])

  useEffect(() => {
    if (page !== 'turn' || side === 'ok') return
    // 고개를 빨리 돌려도 앞말을 자르지 않는다
    const t = window.setTimeout(() => sayLine(side), talkLeft() + 150)
    return () => window.clearTimeout(t)
  }, [page, side, sayLine])

  /** 종이로 — 다 나간 뒤에야 결제에 「결과지 나감」을 적는다 */
  const [sending, setSending] = useState(false)
  const printStrip = useCallback(async (url: string) => {
    const bridge = getKioskBridge()
    if (!bridge?.hasPrinter) return
    setSending(true)
    const r = await bridge.printReceipt({ receiptImageBase64: url.split(',')[1], waitResult: true }).catch((error) => { console.error('[face-value] 인쇄 실패:', error); return { success: false } })
    setSending(false); if (r.success) { setFails(0); setPrinted(true) } else setFails((n) => n + 1)
    if (r.success && paid.current) void bridge.pay?.served(paid.current).catch((error) => console.error('[face-value] 결제 기록을 못 남겼습니다:', error))
  }, [])

  // ───── 결과지 — 그리고, 올리고(QR), 찍는다. 올리지 못하면 QR 없이
  const printing = useRef(false)
  useEffect(() => {
    if ((page !== 'final' && page !== 'print') || !shot || !value || printing.current) return
    printing.current = true
    void (async () => {
      const now = new Date(), no = faceTicket(now, nextNumber())
      setSlip({ no, at: now.getTime() })
      const cut = await Promise.all(sides.current)
      const base = { value, shot, sides: cut, ticket: no, date: new Intl.DateTimeFormat('ko', { year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }).format(now) }
      const plain = await drawStrip(base)
      const shared = await share('strip', async () => [{ name: 'face-value.png', type: 'image/png', label: '얼굴값 결과지', blob: await canvasBlob(plain, 'image/png') }])
        .catch((error) => { console.error('[face-value] 결과를 올리지 못했습니다:', error); return null })
      const until = shared ? `${new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }).format(shared.expiresAt)}까지` : ''
      const done = shared ? await drawStrip({ ...base, qr: { dataUrl: shared.qr, until } }) : plain
      const url = done.toDataURL('image/png')
      setStrip({ url, w: done.width, h: done.height, qr: shared?.qr ?? null })
    })().catch((error) => { console.error('[face-value] 결과지를 만들지 못했습니다:', error); setFails(2); setPage('done') })
  }, [page, shot, value, share])
  // 종이는 화면의 결과지와 같이 나오기 시작한다
  const sent = useRef(false)
  useEffect(() => {
    if (page !== 'print' || !strip || sent.current) return
    sent.current = true
    const { url } = strip
    queueMicrotask(() => { void printStrip(url) })
  }, [page, strip, printStrip])
  useEffect(() => {
    if (page !== 'print' || !strip) return
    const stop = fvSound.print()
    // 종이가 안 나오면 다 올라오길 기다리지 않고, 먼저 다 나오면 먼저 넘어간다
    const t = window.setTimeout(() => { stop(); setPage('done') }, printFail ? 0 : printed ? PRINT_TAIL_MS : rollMs + 600)
    return () => { stop(); window.clearTimeout(t) }
  }, [page, strip, rollMs, printFail, printed])

  useEffect(() => {
    if (page !== 'print' || !strip) return
    const t = window.setTimeout(() => sayLine('print'), 500)
    return () => window.clearTimeout(t)
  }, [page, strip, sayLine])

  return {
    home, page, fixed, price, paper, paySide: pay.side, payDevice: pay.device, payReady, payState, voiceId, voice, camera, attach, element, face, live,
    aim: (ready ? 'hold' : aim) as AimState, ready, greet, count, retry, shot, value, step, side, turned, turnSay, strip, slip, fails, printFail, sending, rollMs, near, canSkip, skip: nextSide, payFailed: page === 'pay' && typeof payState === 'object',
    begin, startPay, quitPay, toTurn, reprint: () => { if (strip) void printStrip(strip.url) },
  }
}
export type FaceValueFlow = ReturnType<typeof useFaceValueFlow>
