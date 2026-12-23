'use client'

// 「샘플 인쇄」 — 맥의 클로드 코드가 올린 인쇄 원판을 관리자 창에서 바로 뽑는다(2026-12-17 사용자 지시). docs/print-samples.md
// 포토부스는 4×6 카드(BoothSamplePrint), 키오스크는 영수증(KioskSamplePrint)만 보인다. 손님 인쇄와 같은 길(boothShell.print · kiosk.printReceipt)을 쓰고
// 통계 · 손님 번호는 쓰지 않는다. 화면을 열어 둔 동안 목록을 10초마다 다시 받아, 새로 올리면 그대로 나타난다.

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Loader2, Printer, RefreshCw } from 'lucide-react'
import { adminCall, errorText, isAuthError } from '@/components/kiosk-admin/admin-ui'
import type { KioskBridge } from '@/lib/kiosk/kiosk-bridge'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { keepSampleUrls, type SampleItemView, type SampleKind, type SampleSetView } from '@/lib/print-samples/samples'
import './sample-print.css'

const POLL_MS = 10_000
/** 앱은 늦어도 7초에 대답한다 */
const ANSWER_MS = 30_000
const COPIES = [1, 2, 3] as const

interface PrintResult { ok: boolean; error?: string; /** 앱이 먼저 대답하고 뒤에서 마저 찍는 중 */ pending?: boolean }
type Status = { tone: 'busy' | 'ok' | 'bad'; text: string }

const toDataUrl = (blob: Blob) => new Promise<string>((ok, fail) => {
  const reader = new FileReader()
  reader.onload = () => ok(String(reader.result))
  reader.onerror = () => fail(new Error('그림을 읽지 못했어요.'))
  reader.readAsDataURL(blob)
})
const answerInTime = <T,>(job: Promise<T>) => {
  let timer = 0
  return Promise.race([job, new Promise<never>((_, fail) => { timer = window.setTimeout(() => fail(new Error('앱이 응답하지 않아요.')), ANSWER_MS) })]).finally(() => window.clearTimeout(timer))
}
const when = (at: number) => new Intl.DateTimeFormat('ko', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(at))

function SamplePrint({ kind, blocked, send, onAuthExpired, deviceKey }: {
  kind: SampleKind
  /** 설치 기기 키 — 있으면 그 기기 몫 샘플만(별내 체험기, 2026-12-21) */
  deviceKey?: string
  /** 이 기기에서 못 뽑는 까닭 — 있으면 목록만 보인다 */
  blocked: string | null
  send: (dataUrl: string, copies: number) => Promise<PrintResult>
  onAuthExpired?: () => void
}) {
  const [sets, setSets] = useState<SampleSetView[] | null>(null)
  const [loadError, setLoadError] = useState('')
  const [copies, setCopies] = useState<number>(1)
  const [status, setStatus] = useState<Status | null>(null)
  const alive = useRef(true)
  const printing = useRef(false)
  const expired = useRef(onAuthExpired)
  useEffect(() => { expired.current = onAuthExpired }, [onAuthExpired])
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])

  const load = useCallback(async () => {
    try {
      const result = await adminCall<{ sets: SampleSetView[] }>(`/api/screen-backgrounds/samples${deviceKey ? `?device=${encodeURIComponent(deviceKey)}` : ''}`)
      if (!alive.current) return
      setSets((previous) => keepSampleUrls(previous ?? [], result.sets))
      setLoadError('')
    } catch (error) {
      if (!alive.current) return
      if (isAuthError(error)) {
        setLoadError('관리자 시간이 지났어요(10분). 창을 닫고 다시 열어 주세요.')
        expired.current?.()
      } else setLoadError(errorText(error, '샘플 목록을 불러오지 못했어요.'))
    }
  }, [deviceKey])
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    // 뽑는 동안 인증이 끝났다는 화면으로 넘어가 남은 장이 끊기지 않게 쉬어 간다
    const timer = window.setInterval(() => { if (!printing.current && !document.hidden) void load() }, POLL_MS)
    return () => { window.clearTimeout(first); window.clearInterval(timer) }
  }, [load])

  const print = async (items: SampleItemView[]) => {
    if (printing.current || blocked) return
    printing.current = true
    let pending = false, title = ''
    try {
      for (const [i, item] of items.entries()) {
        title = item.title
        setStatus({ tone: 'busy', text: `「${item.title}」 프린터로 보내는 중${items.length > 1 ? ` (${i + 1}/${items.length})` : ''}` })
        const response = await fetch(item.url, { signal: AbortSignal.timeout(60_000) })
        // 주소는 1시간짜리다 — 지났으면 목록을 새로 받는다
        if (!response.ok) { setSets(null); void load(); throw new Error('그림을 받지 못해 목록을 새로 받았어요. 다시 눌러 주세요.') }
        const image = await toDataUrl(await response.blob())
        // 창을 닫았으면 남은 장은 뽑지 않는다
        if (!alive.current) return
        const result = await answerInTime(send(image, copies))
        if (!result.ok) throw new Error(result.error || '프린터가 응답하지 않아요.')
        pending ||= Boolean(result.pending)
        if (!alive.current) return
      }
      setStatus({ tone: 'ok', text: `${items.length * copies}장을 프린터로 보냈어요.${pending ? ' 아직 찍는 중이니 다 나올 때까지 기다려 주세요.' : ' 종이를 보고 확인해 주세요.'}` })
    } catch (error) {
      console.error('[sample-print]', error)
      if (alive.current) setStatus({ tone: 'bad', text: `「${title}」 인쇄하지 못했어요. ${errorText(error, '프린터를 확인해 주세요.')}` })
    } finally {
      printing.current = false
    }
  }

  const busy = status?.tone === 'busy'
  const mine = (sets ?? []).map((set) => ({ ...set, items: set.items.filter((item) => item.kind === kind) })).filter((set) => set.items.length)
  return (
    <div className="smp">
      <div className="smp-bar">
        <span className="smp-copies" role="group" aria-label="장수">
          {COPIES.map((n) => <button key={n} type="button" className="rt-choice" aria-pressed={copies === n} disabled={busy} onClick={() => setCopies(n)}>{n}장씩</button>)}
        </span>
        <button type="button" className="rt-btn" disabled={busy} onClick={() => void load()}><RefreshCw size={18} aria-hidden="true" /> 새로고침</button>
      </div>
      {blocked && <p className="smp-msg" data-tone="bad" role="status">{blocked}</p>}
      {status && <p className="smp-msg" data-tone={status.tone} role={status.tone === 'bad' ? 'alert' : 'status'}>{busy && <Loader2 className="upd-spin" size={18} aria-hidden="true" />}{status.text}</p>}
      {loadError && <p className="smp-msg" data-tone="bad" role="alert">{loadError}</p>}
      {sets === null && !loadError && <p className="smp-empty" role="status">샘플을 불러오는 중…</p>}
      {sets !== null && !mine.length && <p className="smp-empty">아직 이 기기에서 뽑을 샘플이 없어요. 새로 올리면 여기에 저절로 나타나요.</p>}
      {mine.map((set) => (
        <section key={set.id} className="smp-set" aria-label={set.name}>
          <header>
            <div><b>{set.name}</b><span>{when(set.createdAt)} · {set.items.length}종</span></div>
            <button type="button" className="rt-btn rt-btn--primary" disabled={busy || !!blocked} onClick={() => void print(set.items)}>
              <Printer size={18} aria-hidden="true" /> {set.items.length > 1 ? `모두 인쇄 (${set.items.length * copies}장)` : `인쇄 (${copies}장)`}
            </button>
          </header>
          <ul data-kind={kind}>
            {set.items.map((item) => (
              <li key={item.url}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={item.thumbUrl || item.url} alt="" loading="lazy" decoding="async" />
                <span>{item.title}</span>
                {set.items.length > 1 && <button type="button" className="rt-btn" aria-label={`${item.title} 인쇄`} disabled={busy || !!blocked} onClick={() => void print([item])}>이것만 인쇄</button>}
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  )
}

/** 포토부스 — 4×6 카드 */
export function BoothSamplePrint({ deviceKey }: { /** 설치 기기 키 — 그 기기 몫만 */ deviceKey?: string } = {}) {
  // 프린터로 바로 보내지 못하면 앱이 화면 인쇄로 물러난다(booth:print 의 viaPage) — 그때 관리자 창이 아니라 이 그림이 찍히게 깔아 둔다
  const [sheet, setSheet] = useState<string | null>(null)
  const send = useCallback(async (image: string, copies: number): Promise<PrintResult> => {
    const shell = getBoothShell()
    if (!shell) return { ok: false, error: '부스 앱에서 눌러 주세요.' }
    setSheet(image)
    const result = await shell.print(image, copies > 1 ? { copies } : undefined)
    return { ok: result.ok, error: result.error ?? undefined }
  }, [])
  return (
    <>
      <div className="smp-scroll rt-scroll">
        <SamplePrint kind="card" deviceKey={deviceKey} send={send} blocked={getBoothShell() ? null : '지금은 브라우저에서 보고 있어요. 부스 앱에서 열면 인쇄할 수 있어요.'} />
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {sheet && createPortal(<div className="smp-sheet" aria-hidden="true"><img src={sheet} alt="" /></div>, document.body)}
    </>
  )
}

/** 키오스크 — 영수증 */
export function KioskSamplePrint({ kiosk, onAuthExpired }: { kiosk: KioskBridge | undefined; onAuthExpired: () => void }) {
  const send = useCallback(async (image: string, copies: number): Promise<PrintResult> => {
    if (!kiosk) return { ok: false, error: '키오스크 앱에서 눌러 주세요.' }
    let pending = false
    for (let i = 0; i < copies; i++) {
      // 0000 = 손님 발권 번호를 쓰지 않는다(시험 출력과 같다)
      const result = await kiosk.printReceipt({ receiptImageBase64: image.split(',')[1], ticket: '0000' })
      if (!result.success) return { ok: false, error: result.error }
      pending ||= Boolean(result.pending)
    }
    return { ok: true, pending }
  }, [kiosk])
  const blocked = kiosk?.hasPrinter ? null
    : kiosk?.isElectron ? '영수증 프린터를 찾지 못했어요. 프린터 전원과 선을 확인하고 앱을 껐다 켜 주세요.'
      : '지금은 브라우저에서 보고 있어요. 키오스크 앱에서 열면 인쇄할 수 있어요.'
  return <SamplePrint kind="receipt" send={send} blocked={blocked} onAuthExpired={onAuthExpired} />
}
