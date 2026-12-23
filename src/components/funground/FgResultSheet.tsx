'use client'

// 펀그라운드 데모 「인쇄하기」 — 노트북 · 폰에서는 프린터가 없으니 인쇄물 미리보기 창을 띄우고, 같은 결과를 QR 로 휴대폰에 받게 한다.
// 설치 기기(부스 앱)에서는 같은 단추가 4×6 포토 프린터로 바로 보내고, 같은 창이 보냄 · 실패를 알린다(fgSendToPrinter, 2026-12-17).
// QR: 창을 처음 열 때 결과 그림을 우리 서버에 올린다(/api/kiosk/share — 키오스크 「휴대폰으로 받기」와 같은 저장소, 받기를 누른 결과만 24시간 보관,
// AI 호출 아님). 2026-11-14 사용자 결정: B안 결과도 QR 로 받는다. 받기 페이지는 /kiosk/get/<token>(머리 「FUN GROUND」).
// FgStage 안(1920×1080 좌표)에 그린다.

import { Download, Loader2, Printer, RotateCcw, Smartphone, X } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { createPortal } from 'react-dom'
import { uploadShare, type KxShare } from '@/app/kiosk/experience/kx-share'
import { anton } from '@/app/booth/programs/fonts'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { noteFgDeviceEvent } from '@/lib/funground/device-events'
import { countFgStat } from '@/lib/funground/stats'
import { useFgAutoPrint, useFgHomeAfterPrint } from '@/lib/funground/device-settings'
import { FgAutoPrintBar } from './FgAutoPrint'
import { fgSay, stopFgVoice } from './fg-sound'
import { FG_H, FG_W, fgAccentVars, fgReturnToStart, useFgScale, type FgProgramKey } from './FgStage'

export interface FgPrintable {
  /** 인쇄물 그림(data:image/jpeg|png) */
  image: string
  /** 받기 페이지 · 저장 파일에 보이는 이름(예: 「사주 결과지」) */
  label: string
  /** 저장 파일 이름(영문 소문자 · 숫자 · 하이픈) */
  fileName: string
  /** photo: 4×6 포토 프린터 · receipt: 영수증 프린터(80mm) */
  printer: 'photo' | 'receipt'
  /** 인쇄용 — 받기 주소의 QR 을 모서리에 넣어 다시 그린 그림(2026-12-08). 없으면 image 그대로 인쇄 */
  withQr?: (url: string) => Promise<string>
}

/** 창을 연 단추 — 인쇄하기 · QR로 받기. 제목과 안내가 다르다(2026-12-17 UX 점검 2차 #21) */
export type FgSheetMode = 'print' | 'qr'

/** 설치 기기(부스 앱 · DSLR 주소)인가 — 여러 손님이 쓰는 기기라 「이 기기에 저장」을 숨긴다(2026-12-17 사용자 결정) */
const onInstalledDevice = () => getBoothShell() !== null || new URLSearchParams(window.location.search).get('camera') === 'dslr'

const toBlob = async (dataUrl: string) => (await fetch(dataUrl)).blob()
const typeOf = (dataUrl: string) => (dataUrl.startsWith('data:image/png') ? 'image/png' as const : 'image/jpeg' as const)

/** 인쇄하기 단추 + 미리보기 · QR 창. 같은 그림이면 QR 을 다시 만들지 않는다 */
export function FgPrintButton({ printable, className = 'fg-btn fg-btn--primary', label = '인쇄하기', onOpen }: {
  printable: FgPrintable | null
  className?: string
  label?: string
  onOpen?: () => void
}) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <button type="button" className={className} disabled={!printable} onClick={() => { setOpen(true); onOpen?.() }}>
        <Printer size={40} strokeWidth={2.4} aria-hidden="true" />{label}
      </button>
      {open && printable && <FgResultSheet printable={printable} onClose={() => setOpen(false)} />}
    </>
  )
}

/** 그림마다 한 번만 올린다 — 창을 닫았다 열어도, 화면이 두 번 그려져도 같은 QR(실패하면 지워서 다시 할 수 있게) */
const shares = new Map<string, Promise<KxShare>>()
function shareOnce(printable: FgPrintable): Promise<KxShare> {
  let job = shares.get(printable.image)
  if (!job) {
    const type = typeOf(printable.image)
    job = toBlob(printable.image).then((blob) => uploadShare('funground', 'ko', [{
      name: `${printable.fileName}.${type === 'image/png' ? 'png' : 'jpg'}`, type, label: printable.label, blob,
    }]))
    job.catch(() => shares.delete(printable.image))
    shares.set(printable.image, job)
  }
  return job
}

/** 인쇄할 그림 — 먼저 올려(QR 없는 그림이 휴대폰으로 간다) 받기 주소를 얻고, 그 QR 을 모서리에 넣어 다시 그린다. 같은 그림은 한 번만 */
const printed = new Map<string, Promise<{ share: KxShare; image: string }>>()
export function fgPrintImage(printable: FgPrintable): Promise<{ share: KxShare; image: string }> {
  let job = printed.get(printable.image)
  if (!job) {
    job = shareOnce(printable).then(async (share) => ({
      share,
      image: printable.withQr ? await printable.withQr(share.url).catch((cause) => { console.warn('[funground] QR 인쇄물을 그리지 못했어요:', cause); return printable.image }) : printable.image,
    }))
    job.catch(() => printed.delete(printable.image))
    printed.set(printable.image, job)
  }
  return job
}

/** 받기 주소(QR)를 기다리는 상한 — 올리기가 늦으면 QR 없이 인쇄한다(인터넷이 느려도 사진은 나오게) */
const PRINT_QR_WAIT_MS = 15_000
/** 프린터로 보낸 그림 — 창을 닫았다 다시 열어도 같은 결과는 한 장만. 실패한 것은 지워 다시 보낼 수 있다 */
const sentPrints = new Map<string, Promise<boolean>>()

/** 부스 앱의 4×6 프린터로 바로 보낸다 — 됐으면 true. 부스 앱이 아니면 false */
export function fgSendToPrinter(printable: FgPrintable): Promise<boolean> {
  const shell = getBoothShell()
  if (!shell) return Promise.resolve(false)
  let job = sentPrints.get(printable.image)
  if (!job) {
    job = Promise.race([
      fgPrintImage(printable).then((made) => made.image, () => printable.image),
      new Promise<string>((resolve) => setTimeout(() => resolve(printable.image), PRINT_QR_WAIT_MS)),
    ]).then((image) => shell.print(image)).then((res) => {
      if (res.ok) countFgStat('print')
      // 원격 관리 · 알림(20분 안에 두 번이면 노션 알림) — lib/funground/device-beat
      else noteFgDeviceEvent('print-fail', res.error || '프린터가 응답하지 않음')
      return res.ok
    }, (cause) => {
      console.warn('[funground] 인쇄를 보내지 못했어요:', cause)
      noteFgDeviceEvent('print-fail', cause instanceof Error ? cause.message : String(cause))
      return false
    })
    sentPrints.set(printable.image, job)
    void job.then((ok) => { if (!ok) sentPrints.delete(printable.image) })
  }
  return job
}

/** 「QR로 받기」를 연 결과 — 같은 결과는 한 번만 센다 */
const countedQr = new Set<string>()

export function FgResultSheet({ printable, mode = 'print', onClose }: { printable: FgPrintable; mode?: FgSheetMode; onClose: () => void }) {
  const [installed] = useState(onInstalledDevice)
  // 별내 체험기 통계 — QR 창을 연 수(lib/funground/stats)
  useEffect(() => {
    if (mode !== 'qr' || countedQr.has(printable.image)) return
    countedQr.add(printable.image)
    countFgStat('qr')
  }, [mode, printable.image])
  /** 설치 기기의 「인쇄하기」 — 창이 열리면 바로 프린터로 */
  const [direct] = useState(() => mode === 'print' && printable.printer === 'photo' && getBoothShell() !== null)
  const [sending, setSending] = useState<'sending' | 'sent' | 'failed'>('sending')
  const [printTry, setPrintTry] = useState(0)
  useEffect(() => {
    if (!direct) return
    let alive = true
    void fgSendToPrinter(printable).then((ok) => { if (alive) setSending(ok ? 'sent' : 'failed') })
    return () => { alive = false }
  }, [direct, printable, printTry])
  // 인쇄를 보낸 뒤 시작 화면으로(이 기기 설정 「인쇄 뒤 처음으로」, 2026-12-21) — iframe 밖 시작 화면이 없으면 창만 닫는다
  // 인쇄하기 — 길잡이가 「사진을 인쇄 중이에요…」(2026-12-22 사용자 지시, 소리를 켠 프로그램만 · fg-sound). 설치 기기에서 보내기에 실패하면 말을 멈춘다
  useEffect(() => { if (mode === 'print' && printable.printer === 'photo') fgSay('printing') }, [mode, printable.printer, printTry])
  useEffect(() => { if (sending === 'failed') stopFgVoice() }, [sending])
  const homeAfter = useFgHomeAfterPrint(direct && sending === 'sent', () => { if (!fgReturnToStart()) onClose() })
  const heading = mode === 'qr' ? '휴대폰으로 받기' : direct ? '인쇄하기' : '인쇄 미리보기'
  const [share, setShare] = useState<KxShare | null>(null)
  /** 미리보기 · 저장 그림 — QR 을 넣은 인쇄용(만들어지기 전에는 처음 그림) */
  const [shown, setShown] = useState(printable.image)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let alive = true
    fgPrintImage(printable)
      .then((made) => { if (alive) { setShare(made.share); setShown(made.image); setError(null) } })
      .catch(() => { if (alive) setError('QR을 만들지 못했어요. 잠시 뒤 다시 해 주세요.') })
    return () => { alive = false }
  }, [printable, attempt])

  const retry = useCallback(() => { setError(null); setAttempt((n) => n + 1) }, [])

  return (
    <div className="fg-sheet" role="dialog" aria-modal="true" aria-label={`${printable.label} ${heading}`} onClick={onClose}>
      <div className="fg-sheet-card" onClick={(e) => e.stopPropagation()}>
        <figure className="fg-sheet-preview" data-printer={printable.printer}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shown} alt={`${printable.label} 미리보기`} />
          <figcaption>{printable.printer === 'photo' ? '4×6 사진 미리보기' : '영수증 미리보기'}</figcaption>
        </figure>
        <div className="fg-sheet-side">
          <p className="fg-kicker">{heading}</p>
          <h2 className="fg-sheet-title">{printable.label}</h2>
          <p className="fg-sheet-note" role={direct ? 'status' : undefined}>
            {direct ? (
              sending === 'sent' ? `프린터로 보냈어요. 1분쯤 뒤 출구에서 나와요.${homeAfter.left !== null ? ` ${homeAfter.left}초 뒤 처음 화면으로 돌아가요.` : ''}`
                : sending === 'failed' ? '지금은 인쇄할 수 없어요. 직원에게 프린터 확인을 요청해 주세요.'
                  : '프린터로 보내고 있어요…'
            ) : mode === 'qr' ? '휴대폰 카메라로 아래 QR을 찍으면 이 그림을 저장할 수 있어요.' : (
              <>설치 기기에서는 이 단추를 누르면 {printable.printer === 'photo' ? '4×6 사진이 바로 인쇄돼요' : '영수증 프린터로 바로 나와요'}. 지금은 미리보기로 보여 드려요.</>
            )}
          </p>
          <div className="fg-sheet-qr">
            <div className="fg-sheet-qr-code">
              {share ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={share.qr} alt="휴대폰으로 받는 QR" />
              ) : error ? (
                <button type="button" className="fg-sheet-retry" onClick={retry}><RotateCcw size={44} aria-hidden="true" />다시</button>
              ) : (
                <Loader2 className="fg-sheet-spin" size={64} aria-hidden="true" />
              )}
            </div>
            <div className="fg-sheet-qr-text">
              <b><Smartphone size={34} aria-hidden="true" />휴대폰으로 받기</b>
              {error ? <span role="alert">{error}</span> : share ? <span>{mode === 'qr' ? '' : '휴대폰 카메라로 QR을 찍으면 저장할 수 있어요. '}내일 이 시간까지 받을 수 있어요.</span> : <span>QR을 만드는 중이에요…</span>}
            </div>
          </div>
          <div className="fg-sheet-actions">
            {!installed && (
              <a className="fg-btn fg-btn--ghost" href={shown} download={`${printable.fileName}.${typeOf(shown) === 'image/png' ? 'png' : 'jpg'}`}>
                <Download size={38} aria-hidden="true" />이 기기에 저장
              </a>
            )}
            {direct && sending === 'failed' && (
              <button type="button" className="fg-btn fg-btn--ghost" onClick={() => { setSending('sending'); setPrintTry((n) => n + 1) }}><RotateCcw size={38} aria-hidden="true" />다시 인쇄</button>
            )}
            {homeAfter.left !== null
              ? <button type="button" className="fg-btn fg-btn--ghost" onClick={homeAfter.cancel}>더 볼래요</button>
              : null}
            <button type="button" className="fg-btn fg-btn--primary" onClick={onClose}><X size={38} aria-hidden="true" />닫기</button>
          </div>
          <p className="fg-sheet-fine">QR로 받은 결과는 24시간 뒤 지워져요.</p>
        </div>
      </div>
    </div>
  )
}

/**
 * 결과 화면 단추 둘(에디토리얼 · 늘 같은 자리) — 검정 「인쇄하기」 · 흰 테두리 「QR로 받기」. 둘 다 같은 미리보기 · QR 창을 연다
 * (설치 기기에서는 인쇄하기가 프린터로 바로 보낸다 — FgResultSheet direct)
 */
export function FgResultButtons({ printable, onOpen }: { printable: FgPrintable | null; onOpen?: () => void }) {
  const [open, setOpen] = useState<FgSheetMode | null>(null)
  const show = (mode: FgSheetMode) => { setOpen(mode); onOpen?.() }
  // 결과가 나오면 N초 뒤 인쇄(이 기기 설정 「자동 인쇄」) — 창이 열려 있는 동안은 멈춘다
  const auto = useFgAutoPrint({ ready: !!printable, paused: open !== null, resultKey: printable?.image ?? null, onPrint: () => show('print') })
  return (
    <>
      <FgAutoPrintBar left={auto.left} onNow={auto.now} onStop={auto.stop} />
      <div className="fge-actions">
        <button type="button" className="fge-btn" disabled={!printable} onClick={() => { auto.stop(); show('print') }}>인쇄하기</button>
        <button type="button" className="fge-btn fge-btn--ghost" disabled={!printable} onClick={() => show('qr')}>QR로 받기</button>
      </div>
      {open && printable && <FgResultSheet printable={printable} mode={open} onClose={() => setOpen(null)} />}
    </>
  )
}

/**
 * FgStage 밖 화면(노트북판 COLOR! · NEXT!, 부스 DREAM! · CHEESE!)에서 같은 인쇄 미리보기 · QR 창을 띄운다 — 창을 1920×1080 덮개에 그려 화면에 맞춰 줄인다.
 * 6종 인쇄 창을 하나로(2026-12-08 UX 점검 #5 — 예전에는 프로그램마다 창이 넷으로 갈렸다)
 */
export function FgPrintOverlay({ printable, program, mode, onClose }: { printable: FgPrintable; program: FgProgramKey; mode?: FgSheetMode; onClose: () => void }) {
  const scale = useFgScale()
  if (typeof document === 'undefined' || !scale) return null
  return createPortal(
    <div className={`fg-viewport fge-viewport fg-viewport--overlay ${anton.variable}`}>
      <div
        className="fg-stage fg-stage--overlay" data-theme="editorial" data-program={program}
        style={{ width: FG_W, height: FG_H, transform: `translate(-50%, -50%) scale(${scale})`, ...fgAccentVars(program) }}
      >
        <FgResultSheet printable={printable} mode={mode} onClose={onClose} />
      </div>
    </div>,
    document.body,
  )
}

/** 그림 Blob → data URL(FgPrintable.image) */
export function fgBlobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(String(reader.result))
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** 같은 결과는 한 번만 그린다(창을 닫았다 열어도 같은 그림 → 같은 QR) */
const lazyPrintables = new Map<string, Promise<FgPrintable>>()

/** 인쇄 그림을 그린 뒤 FgPrintOverlay 를 띄운다 — 그리는 동안은 같은 덮개에 「인쇄할 결과를 만들고 있어요」 */
export function FgPrintOverlayLazy({ cacheKey, make, program, mode, onClose }: {
  cacheKey: string
  make: () => Promise<FgPrintable>
  program: FgProgramKey
  mode?: FgSheetMode
  onClose: () => void
}) {
  const [made, setMade] = useState<{ key: string; printable: FgPrintable | null } | null>(null)
  const scale = useFgScale()
  useEffect(() => {
    let alive = true
    let job = lazyPrintables.get(cacheKey)
    if (!job) {
      job = make()
      job.catch(() => lazyPrintables.delete(cacheKey))
      lazyPrintables.set(cacheKey, job)
    }
    job.then((printable) => { if (alive) setMade({ key: cacheKey, printable }) }, (cause) => {
      console.warn('[funground] 인쇄 그림을 만들지 못했어요:', cause)
      if (alive) setMade({ key: cacheKey, printable: null })
    })
    return () => { alive = false }
    // make 는 화면이 다시 그려질 때마다 새 함수 — cacheKey 가 같으면 같은 그림
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey])
  const ready = made?.key === cacheKey ? made.printable : undefined
  if (ready) return <FgPrintOverlay printable={ready} program={program} mode={mode} onClose={onClose} />
  if (typeof document === 'undefined' || !scale) return null
  return createPortal(
    <div className={`fg-viewport fge-viewport fg-viewport--overlay ${anton.variable}`} onClick={onClose}>
      <div className="fg-stage fg-stage--overlay" data-theme="editorial" data-program={program} style={{ width: FG_W, height: FG_H, transform: `translate(-50%, -50%) scale(${scale})`, ...fgAccentVars(program) }}>
        <div className="fg-sheet" role="dialog" aria-modal="true" aria-label="인쇄 미리보기">
          <div className="fg-sheet-card fg-sheet-card--wait" role="status">
            {ready === null
              ? <><b>{mode === 'qr' ? '휴대폰으로 받을 결과를 만들지 못했어요.' : '인쇄할 결과를 만들지 못했어요.'}</b><button type="button" className="fg-btn fg-btn--primary" onClick={onClose}><X size={38} aria-hidden="true" />닫기</button></>
              : <><Loader2 className="fg-sheet-spin" size={64} aria-hidden="true" /><b>{mode === 'qr' ? '휴대폰으로 받을 결과를 만들고 있어요…' : '인쇄할 결과를 만들고 있어요…'}</b></>}
          </div>
        </div>
      </div>
    </div>,
    document.body,
  )
}
