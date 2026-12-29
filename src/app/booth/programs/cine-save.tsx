'use client'
/* eslint-disable @next/next/no-img-element -- 인쇄 원판(data:) · QR(data:) 그대로 */

// 롯데시네마 cine SALON 「AI 신년운세」(사주 + 손금) 저장 · 인화 화면 — 공용 SaveStep 대신(2026-12-26 어사이드 검토 C1 · 사용자 결정 「들어오면 바로 인쇄」).
//   · 들어오면 바로 한 장 인쇄(인화지 QR 을 켰으면 QR 넣은 판이 준비된 뒤). 결과 화면 단추가 「엽서 뽑기」라 단추 글과 동작이 맞다
//   · 맨 위 상태 줄 하나: 「1분쯤 뒤 아래 출구에서 나와요」 — 실패하면 「인쇄가 안 됐어요 · 직원을 불러 주세요」 + 단추 줄 왼쪽 「다시 인쇄」
//   · QR 카드: 「휴대폰에 두 장 저장」(휴대폰 페이지 = 사주 · 손금 결과지 두 장만, 2026-12-29 밤)
//   · 주 단추 「완료」 하나(카드 폭 꽉) — 확인 창 없이 처음으로(다 끝낸 손님에게 「저장하지 않은 결과는…」은 틀린 말, 검토 Q4)
//   · 인쇄를 보낸 뒤 30초면 저절로 처음으로 — 엽서를 받고 그냥 가면 앞사람 QR 이 75초 남았다(2026-12-26 어사이드 2차 C4 · 사용자 결정). 「완료」 아래 남은 시간 막대
import { AlertTriangle, ArrowRight, Loader2, Printer, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { makePrintQr } from '@/lib/booth/print-qr'
import { formatResultKeep, resultTokenTtlHours } from '@/lib/photobooth/result-photo'
import type { FlowCtx } from './flow'
import type { SavedLink } from './save'
import { useDonePress, usePrint, useSavedLink } from './SavePanel'
import { PanelHead, Split } from './ui'

/** 인쇄를 보낸 뒤 처음으로 돌아가기까지(초) */
const LEAVE_S = 30
/** 인화지 QR 을 기다리는 가장 긴 시간 — 올리기가 늦으면(현장 인터넷이 느림) QR 없이 먼저 인쇄한다. 화면 QR 은 올라가는 대로 나온다(2026-12-30 원격 기기 대비) */
const QR_WAIT_MS = 20_000

interface CineMade {
  print: string
  render: (qr: HTMLImageElement | null) => string
  /** 화면용 — 세운 두 줄(사주 · 손금) */
  view: string
}

export function CineSave({ ctx, made, link, printQr }: { ctx: FlowCtx; made: CineMade; link: () => Promise<SavedLink>; printQr: boolean }) {
  const { program, markShot, setDirty } = ctx
  const saved = useSavedLink(link, true)
  const savedLink = saved.link
  // 인화지 QR — 폰 주소가 나온 뒤 QR 을 넣어 다시 그린다(못 그리면 QR 없이)
  const [qrPrint, setQrPrint] = useState<{ of: string; image: string } | null>(null)
  useEffect(() => {
    if (!printQr || !savedLink) return
    let alive = true
    makePrintQr(savedLink.url)
      .then((qr) => { if (alive) setQrPrint({ of: savedLink.url, image: made.render(qr.image) }) })
      .catch((cause) => { console.warn('[lotte-cine] QR 인쇄본을 그리지 못했어요:', cause); if (alive) setQrPrint({ of: savedLink.url, image: made.print }) })
    return () => { alive = false }
  }, [printQr, savedLink, made])
  const [qrLate, setQrLate] = useState(false)
  useEffect(() => {
    if (!printQr) return
    const t = window.setTimeout(() => setQrLate(true), QR_WAIT_MS)
    return () => window.clearTimeout(t)
  }, [printQr])
  /** 올리기가 인터넷 문제로 안 됨 — 손님에게는 인화지로 받으라고만(2026-12-30 끊김 대비) */
  const offline = Boolean(saved.error) && ((typeof navigator !== 'undefined' && navigator.onLine === false) || saved.error!.startsWith('인터넷'))
  const printImage = !printQr ? made.print : qrPrint && qrPrint.of === savedLink?.url ? qrPrint.image : saved.error || qrLate ? made.print : null
  // 2×6 필름 두 줄 — 프린터 2인치 자르기로 가운데를 자른다(ANSAN 과 같은 방식, 2026-12-26)
  const printer = usePrint(printImage, () => markShot({ printed: true }), { cut: '2inch' })
  useEffect(() => { if (savedLink) { markShot({ downloaded: true }); setDirty(false) } }, [savedLink, markShot, setDirty])
  // 들어올 때 한 번만(인쇄본이 준비되면)
  const sentOnce = useRef(false)
  const { print } = printer
  useEffect(() => {
    if (!printImage || sentOnce.current) return
    sentOnce.current = true
    void print()
  }, [printImage, print])
  const done = useDonePress(ctx.home)
  const retry = useCallback(() => void print(true), [print])
  const failed = printer.state === 'failed'
  // 인쇄를 보낸 뒤 LEAVE_S 초면 처음으로(인쇄가 안 됐으면 기다린다 — 직원이 올 수 있게. 그때는 보통 무입력 창이 처리)
  const leaving = printer.state === 'sent'
  const { home } = ctx
  useEffect(() => {
    if (!leaving) return
    const t = window.setTimeout(home, LEAVE_S * 1000)
    return () => window.clearTimeout(t)
  }, [leaving, home])

  return (<>
    {/* 영상판 — 인쇄를 기다리는 1분 동안 왼쪽 빈 스크린에 방금 만든 인화물(두 줄)을 영사한다(2026-12-29 어사이드 3차 3-2 · 목업 m3).
        카드(Split) 밖에 둔다 — 카드 안은 움직임(transform)이 있어 화면 기준 자리가 어긋났다 */}
    {ctx.report && (
      <div className="cs-save-screen" aria-hidden="true">
        <div className="cs-save-film"><img src={made.view} alt="" /><i /></div>
      </div>
    )}
    <Split className="pg-save pg-sp-save" visual={<div className="pg-print-preview"><img src={made.view} alt="인화될 사주 · 손금 결과지 두 장" width={900} height={620} /></div>}>
      <PanelHead title={failed ? '인쇄가 안 됐어요' : program.save.title} />
      <p className="pg-sp-print" data-state={failed ? 'bad' : printer.state} role="status">
        {failed ? <AlertTriangle size={26} aria-hidden="true" /> : <Printer size={26} aria-hidden="true" />}
        <span>
          {failed ? '직원을 불러 주세요 · QR로도 받을 수 있어요' : printer.browser && printer.state === 'sent' ? '인쇄 창을 열었어요 · 부스에서는 바로 나와요' : '1분쯤 뒤 아래 출구에서 나와요'}
          {!failed && <i aria-hidden="true" />}
        </span>
      </p>
      <section className="pg-card pg-sp-qr" aria-label="휴대폰 저장 QR">
        <div className="pg-qr-code">
          {savedLink ? <img src={savedLink.qr} alt="휴대폰 저장 QR" width={220} height={220} /> : saved.error ? <AlertTriangle size={44} aria-hidden="true" /> : <Loader2 className="pg-spin" size={44} aria-hidden="true" />}
        </div>
        <div>
          <b>휴대폰에 두 장 저장</b>
          {saved.error ? <>
            <p className="pg-error-text" role="alert">{offline ? '인터넷이 잠시 끊겨 휴대폰 저장은 쉬어요 · 인화지로 받아 가세요' : saved.error}</p>
            <button type="button" className="pg-btn pg-btn--line" onClick={() => void saved.retry()}><RotateCcw size={18} />다시 시도</button>
          </> : savedLink ? <>
            <p>휴대폰 카메라로 찍으세요</p>
            <small>{formatResultKeep(resultTokenTtlHours(savedLink.token))} 동안 볼 수 있어요</small>
          </> : <p>QR을 만드는 중이에요…</p>}
        </div>
      </section>
      <div className="pg-actions">
        {failed && <button type="button" className="pg-btn pg-btn--line" onClick={retry}><RotateCcw size={20} />다시 인쇄</button>}
        <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={done}>완료<ArrowRight size={22} aria-hidden="true" /></button>
      </div>
      {leaving && <i className="cs-leave" style={{ animationDuration: `${LEAVE_S}s` }} aria-hidden="true" />}

      <div className="pg-print-area" aria-hidden="true"><img src={printImage ?? made.print} alt="" /></div>
    </Split>
  </>)
}
