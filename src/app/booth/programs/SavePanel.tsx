'use client'

// 저장·완료 화면 오른쪽 — 휴대폰 QR(화면 표시 시간과 파일 보관 기간을 따로 안내) + 인쇄(사진만).
// QR 은 실제로 올린 결과의 주소다. 화면 시간이 지나면 흐리게 하고 [QR 다시 받기]로 파일을 확인해(없으면 다시 올려) 새로 보여 준다.
// 인쇄는 '요청을 보냈다'까지만 말한다(프린터가 실제로 뽑았는지는 부스가 알 수 없다). 한 번 보내면 버튼을 잠근다.

import { AlertTriangle, Clock, Loader2, Printer, QrCode, RotateCcw, Smartphone } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { stopFgVoice } from '@/components/funground/fg-sound'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { PRINTER_OFF, printerTrouble } from '@/lib/photobooth/printer-check'
import { formatResultKeep, resultTokenTtlHours } from '@/lib/photobooth/result-photo'
import { friendlyError, linkAlive, type SavedLink } from './save'
import { useCountdown } from './flow'
import { formatTime, usePlain } from './ui'
import { countBoothStat } from '@/lib/booth/stats'

/** 화면에 QR 을 보여 두는 시간 — 파일 보관(7일 · 펀그라운드 24시간)과 다르다 */
export const QR_SCREEN_SECONDS = 120

export type PrintState = 'idle' | 'sending' | 'sent' | 'failed'

export function useSavedLink(make: () => Promise<SavedLink>, enabled: boolean) {
  const [link, setLink] = useState<SavedLink | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [shownAt, setShownAt] = useState(0)
  const run = useCallback(async () => {
    setBusy(true); setError(null)
    try {
      const next = await make()
      setLink(next); setShownAt(Date.now())
    } catch (cause) {
      setError(friendlyError(cause, '저장하지 못했어요.'))
    } finally {
      setBusy(false)
    }
  }, [make])
  useEffect(() => { if (enabled && !link && !busy && !error) void run() }, [enabled, link, busy, error, run])
  /** QR 다시 받기 — 파일이 아직 있으면 같은 주소, 없으면 다시 올린다 */
  const reissue = useCallback(async () => {
    if (link && (await linkAlive(link))) { setShownAt(Date.now()); return }
    setLink(null)
    await run()
  }, [link, run])
  return { link, error, busy, shownAt, retry: run, reissue }
}

export function QrCard({ state, label = '휴대폰으로 저장', progress }: {
  state: ReturnType<typeof useSavedLink>
  label?: string
  /** 영상 올리기 진행(실제 보낸 바이트) */
  progress?: number | null
}) {
  const left = useCountdown(state.shownAt + QR_SCREEN_SECONDS * 1000, !!state.link)
  const expired = !!state.link && left <= 0
  /** 영상판 — QR 안내 글 없음 */
  const plain = usePlain()
  return (
    <section className="pg-card pg-qr" aria-label={label}>
      <div className="pg-qr-code" data-expired={expired || undefined}>
        {state.link ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={state.link.qr} alt="휴대폰 저장 QR" width={260} height={260} />
        ) : state.error ? (
          <AlertTriangle size={48} aria-hidden="true" />
        ) : (
          <Loader2 className="pg-spin" size={48} aria-hidden="true" />
        )}
        {expired && <Clock className="pg-qr-clock" size={56} aria-hidden="true" />}
      </div>
      <div className="pg-qr-text">
        <b><Smartphone size={20} aria-hidden="true" />{label}</b>
        {state.error ? (
          <>
            <p className="pg-error-text" role="alert">{state.error}</p>
            <button type="button" className="pg-btn pg-btn--line" onClick={() => void state.retry()}><RotateCcw size={18} />다시 시도</button>
          </>
        ) : !state.link ? (
          <p aria-live="polite">{typeof progress === 'number' ? `올리는 중 ${Math.round(progress * 100)}%` : '저장할 주소를 만드는 중이에요…'}</p>
        ) : expired ? (
          <>
            <p>QR 표시 시간이 지났어요. 새 QR을 받아 저장해 주세요.</p>
            <button type="button" className="pg-btn pg-btn--accent" onClick={() => void state.reissue()} disabled={state.busy}><QrCode size={18} />QR 다시 받기</button>
          </>
        ) : (
          <>
            {!plain && <p>휴대폰 카메라로 QR을 찍으면 바로 저장할 수 있어요.</p>}
            {!plain && <p className="pg-qr-time"><Clock size={16} aria-hidden="true" />화면 표시 {formatTime(left)} · 파일은 {formatResultKeep(resultTokenTtlHours(state.link.token))} 동안 받을 수 있어요</p>}
          </>
        )}
      </div>
    </section>
  )
}

/** 인쇄 — 부스 앱이면 프린터로 바로, 브라우저면 인쇄 창(미리보기).
 *  options(부스 앱만): cut '2inch' = 사진 두 장으로 자르기(ANSAN), copies = 장수(4×6 기준),
 *  check = 받기 화면에 들어올 때 프린터부터 확인 — 인화지가 없거나 꺼져 있으면 보내지 않고 바로 QR 로 안내(TONE! · SKIN! · IDOL!, 2026-12-24) */
export function usePrint(image: string | null, onPrinted: () => void, options?: { cut?: '2inch'; copies?: number; check?: boolean }) {
  const cut = options?.cut
  const copies = options?.copies ?? 1
  const [state, setState] = useState<PrintState>('idle')
  const [error, setError] = useState<string | null>(null)
  const check = Boolean(options?.check)
  const looked = useRef<Promise<string | null> | null>(null)
  /** 확인에서 걸려 아직 보내지 않았다 — 「다시 인쇄하기」를 누를 수 있다(보낸 뒤의 실패는 두 장이 나올 수 있어 잠근 채로) */
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (!check) return
    let alive = true
    looked.current = printerTrouble()
    void looked.current.then((why) => { if (alive && why) { setState('failed'); setError(why); setHeld(true) } })
    return () => { alive = false }
  }, [check])
  /** byHand = 손님이 단추를 눌렀다 — 확인에서 걸린 뒤 다시 보내는 건 이때만(받기 화면의 자동 인쇄는 걸리면 그대로 멈춘다) */
  const print = useCallback(async (byHand = false) => {
    const again = held && byHand
    if (!image || state === 'sending' || state === 'sent' || (check && state === 'failed' && !again)) return
    setState('sending'); setError(null)
    if (check) {
      const why = await (again ? printerTrouble() : looked.current)
      if (why && !(again && why === PRINTER_OFF)) { setState('failed'); setError(why); setHeld(true); return }
      setHeld(false)
    }
    onPrinted()
    const shell = getBoothShell()
    if (!shell) {
      // 브라우저(데모 등) — 인쇄 창을 연다. 창을 닫으면 끝(실제로 뽑았는지는 모른다)
      window.setTimeout(() => { window.print(); setState('sent'); countBoothStat('print', copies) }, 50)
      return
    }
    try {
      const result = await shell.print(image, cut || copies > 1 ? { ...(cut ? { cut } : {}), ...(copies > 1 ? { copies } : {}) } : undefined)
      if (result.ok) { setState('sent'); countBoothStat('print', copies) } // 이 부스 통계 — 인화지 장수
      else { setState('failed'); setError(result.error || '프린터가 응답하지 않아요.') }
    } catch (cause) {
      setState('failed'); setError(friendlyError(cause, '프린터가 응답하지 않아요.'))
    }
  }, [image, state, onPrinted, cut, copies, check, held])
  return { state, error, print, held: held && state === 'failed', browser: !getBoothShell() }
}

/** 받기 화면의 「완료 · 처음으로」 — 화면이 뜬 뒤 0.8초 동안은 받지 않는다. 「인화하기」를 두 번 누르면 둘째가 같은 자리에 뜬 이 단추를 눌러
 *  「체험을 마칠까요?」가 떴다(TONE! · SKIN! · IDOL!, 2026-12-24) */
export function useDonePress(done: () => void): () => void {
  const shownAt = useRef(Infinity)
  useEffect(() => { shownAt.current = Date.now() }, [])
  return () => { if (Date.now() - shownAt.current >= 800) done() }
}

/** 인쇄가 안 됐을 때 길잡이가 「나오고 있어요」라고 하지 않게 — 하던 말을 멈추고 true(TONE! · SKIN! · IDOL! 영상판이 말풍선도 거둔다, 2026-12-23) */
export function usePrintFailed(state: PrintState): boolean {
  const failed = state === 'failed'
  useEffect(() => { if (failed) stopFgVoice() }, [failed])
  return failed
}

export function PrintCard({ printer, label = '사진 1장 인쇄', action = '인쇄하기', note = '4×6 사진 한 장 · 화면과 같은 디자인', preparing = false }: {
  printer: ReturnType<typeof usePrint>
  label?: string
  /** 단추 글(기본 「인쇄하기」 — IDOL! 영상판은 「인화하기」) */
  action?: string
  note?: string
  /** 인쇄본을 아직 만드는 중(ANSAN — 폰 저장 QR 을 넣는 중) */
  preparing?: boolean
}) {
  const { state, error, print, held, browser } = printer
  const waiting = preparing && state === 'idle'
  const plain = usePlain()
  return (
    <section className="pg-card pg-print" aria-label={label}>
      <Printer size={44} aria-hidden="true" />
      <b>{label}</b>
      {state === 'failed' ? (
        <>
          <p className="pg-error-text" role="alert">지금은 인쇄할 수 없어요. QR로 저장해 주세요.{error ? ` (${error})` : ''}</p>
          <p className="pg-muted">직원에게 프린터 확인을 요청해 주세요.</p>
        </>
      ) : state === 'sent' ? (
        <p role="status">{browser ? '인쇄 창을 열었어요. 부스에서는 프린터로 바로 보내요.' : '프린터로 보냈어요. 1분쯤 뒤 출구에서 나와요.'}</p>
      ) : (
        (waiting || !plain) ? <p>{waiting ? '사진에 휴대폰 저장 QR을 넣는 중이에요…' : note}</p> : null
      )}
      <button type="button" className="pg-btn pg-btn--line" onClick={() => void print(true)} disabled={waiting || state === 'sending' || state === 'sent' || (state === 'failed' && !held)}>
        {waiting ? <><Loader2 className="pg-spin" size={18} />준비 중…</> : state === 'sending' ? <><Loader2 className="pg-spin" size={18} />보내는 중…</> : state === 'sent' ? '인쇄 요청 보냄' : held ? '다시 인쇄하기' : action}
      </button>
    </section>
  )
}
