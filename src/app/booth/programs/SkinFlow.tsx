'use client'
/* eslint-disable @next/next/no-img-element -- 방금 찍은 사진(data:)과 기기 안에서 그린 결과지 */

// SKIN! AI 스킨케어 분석(catalog 'skin', kind 'skin') — 포토부스 영상판(2026-12-23). 화면 뒤에는 늘 영상(video-stage.tsx SKIN): 스킨케어 연구원 「이슬」의 식물 연구소
//   입구(시작) → 상담 탁자(질문 둘: 세안 뒤 느낌 · 요즘 고민) → 둥근 조명 거울(얼굴 한 장) → 분석 책상(AI 가 사진을 본다) → 루틴 카운터(결과 · 결과지 인화 · QR) → 다시 입구.
// AI 는 사진과 답으로 다섯 항목 점수 · 아침 / 저녁 루틴(/api/photobooth/skin). 늦거나 실패하면 답으로 만든 결과(skin.ts fallbackReport)로 잇는다 — 손님이 멈춰 서지 않게.
// 결과지는 기기 안에서 그린다(skin-print.ts). 저장 · 인쇄는 CHEESE! 와 같은 순서(폰 저장 주소를 받으면 QR 을 넣어 다시 그려 인쇄, 15초 안에 못 받으면 QR 없이).
// 의학적 진단이 아닌 뷰티 체험 — 화면 · 결과지에 그렇게 적는다.

import { ArrowRight, Camera, CameraOff, Check, Home, ImagePlus, Printer, RefreshCw, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { ProgramDef } from '@/lib/booth/programs/catalog'
import {
  SKIN_CONCERNS, SKIN_CONCERN_MAX, SKIN_FEELS, SKIN_METRICS, SKIN_STEPS, fallbackReport, scoreWord,
  type SkinConcern, type SkinFeel, type SkinMetricId, type SkinReport,
} from '@/lib/booth/programs/skin'
import { loadCanvasFonts } from './fonts'
import { toRequestJpeg, type FlowCtx } from './flow'
import { PhoneSheet } from './PhotoFlow'
import { friendlyError, photoKeepLabel, savePhoto } from './save'
import { PrintCard, QrCard, useDonePress, usePrint, usePrintFailed, useSavedLink } from './SavePanel'
import { makeStripQr } from './strip-print'
import { loadSheetFonts } from './sheet-kit'
import { mapSkin, SKIN_MAP_ORDER, type SkinMap } from './skin-map'
import { renderSkin } from './skin-print'
import { crop34 } from './tone-print'
import { CANON_EDGE, useCamera } from './use-camera'
import { FgAutoHint, framePerson, useFgAutoShot } from '@/components/funground/FgAutoShot'
import { useFgSettings } from '@/lib/funground/device-settings'
import './skin.css'

type Step = 'ask' | 'shoot' | 'analyze' | 'result' | 'save'
const COUNT_S = 3
/** 분석 화면을 이만큼은 보여 준다 — 무엇을 보는지 보이게(이슬이 책상에 앉아 화면을 보는 동안) */
const MIN_ANALYZE_MS = 6_000
/** 분석 책상 도착을 이만큼까지만 기다린다(영상이 멈춰도 손님이 갇히지 않게) */
const ARRIVE_WAIT_MS = 14_000
/** AI 를 기다리는 한도 — 넘으면 답으로 만든 결과로 */
const ANALYZE_WAIT_MS = 26_000
const PRINT_QR_WAIT_MS = 15_000
/** 결과지 글꼴을 이만큼까지만 기다린다 */
const FONT_WAIT_MS = 6_000
const STAGES = ['윤기와 수분감을 보고 있어요', '모공과 피부결을 보고 있어요', '톤과 붉은기를 보고 있어요', '나에게 맞는 순서를 고르고 있어요']
/** 어느 단계에서 그 항목의 자리에 점을 찍나 — STAGES 의 글과 같다 */
const SPOT_STAGE: Record<SkinMetricId, number> = { oil: 0, moisture: 0, texture: 1, tone: 2, calm: 2 }
const labelOf = (id: SkinMetricId) => SKIN_METRICS.find((m) => m.id === id)!.label

function Say({ children }: { children: ReactNode }) {
  return <p className="sk-say" aria-live="polite"><span>이슬 · 스킨케어 연구원</span><b>{children}</b></p>
}

function Panel({ say, mark, children, actions, className = '', wide = false }: { say?: string; mark: string; children?: ReactNode; actions?: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className={`sk-layout ${className}`} data-wide={wide || undefined}>
      {say && <Say key={say}>{say}</Say>}
      <section className="sk-panel">
        <p className="sk-mark">{mark}</p>
        <div className="sk-content">{children}</div>
        {actions && <div className="sk-actions">{actions}</div>}
      </section>
    </div>
  )
}

export function SkinStart({ program, onStart }: { program: ProgramDef; onStart: () => void }) {
  useEffect(() => { void loadCanvasFonts(); void loadSheetFonts() }, [])
  return (
    <Panel
      className="sk-start" mark="AI SKIN CARE · 사진 한 장" say={'어서 오세요, 스킨 랩입니다.\n오늘 피부 컨디션을 같이 볼까요?'}
      actions={<button type="button" className="pg-btn sk-go" onClick={onStart}><span>{program.startCta}</span><ArrowRight size={22} aria-hidden="true" /></button>}
    >
      <span className="sk-wordmark">{program.wordmark}</span>
      <h1 className="sk-headline">{program.headline.split('\n').map((l, i) => <span key={i}>{l}</span>)}</h1>
      <p className="sk-lead">{program.lead}</p>
      <ol className="sk-steps">{program.steps.map((s, i) => <li key={s}><b>{String(i + 1).padStart(2, '0')}</b>{s}</li>)}</ol>
    </Panel>
  )
}

export function SkinFlow({ ctx, place }: { ctx: FlowCtx; /** 영상이 도착해 있는 장면 — 분석 책상(scan)에 도착한 뒤부터 분석 화면을 보여 준 시간을 센다 */ place: string | null }) {
  const [step, setStep] = useState<Step>('ask')
  const [feel, setFeel] = useState<SkinFeel | null>(null)
  const [concerns, setConcerns] = useState<SkinConcern[]>([])
  const [photo, setPhoto] = useState<HTMLCanvasElement | null>(null)
  const [report, setReport] = useState<SkinReport | null>(null)
  const [warn, setWarn] = useState<string | null>(null)
  const [print, setPrint] = useState(true)
  const { setStep: showStep, setDirty, report: reportStep, onResult } = ctx
  useEffect(() => { showStep(step === 'ask' || step === 'shoot' ? 1 : step === 'save' ? 3 : 2) }, [step, showStep])
  useEffect(() => { setDirty(step !== 'ask' || feel !== null) }, [step, feel, setDirty])
  useEffect(() => { reportStep?.(step, null) }, [reportStep, step])
  const [map, setMap] = useState<SkinMap | null>(null)
  const [fonts, setFonts] = useState(false)
  useEffect(() => {
    let alive = true
    void Promise.race([Promise.all([loadCanvasFonts(), loadSheetFonts()]), new Promise((r) => window.setTimeout(r, FONT_WAIT_MS))]).then(() => { if (alive) setFonts(true) })
    return () => { alive = false }
  }, [])
  // 얼굴 자리는 분석하는 동안 찾아 둔다 — 분석 화면의 점과 결과지의 선이 같은 자리를 쓴다
  useEffect(() => {
    if (!photo) return
    let alive = true
    void mapSkin(photo).then((m) => { if (alive) setMap(m) })
    return () => { alive = false }
  }, [photo])
  const sheet = useMemo(() => (photo && report && fonts ? renderSkin(photo, report, map).toDataURL('image/jpeg', 0.92) : null), [photo, report, map, fonts])

  return (
    <>
      {step === 'ask' && (
        <AskStep feel={feel} concerns={concerns} onFeel={setFeel} onConcerns={setConcerns} onNext={() => { setWarn(null); setStep('shoot') }} />
      )}
      {step === 'shoot' && (
        <ShootStep ctx={ctx} warn={warn} onBack={() => setStep('ask')} onShot={(pic) => { setPhoto(pic); setMap(null); setReport(null); setStep('analyze') }} />
      )}
      {step === 'analyze' && photo && feel && (
        <AnalyzeStep
          ctx={ctx} photo={photo} map={map} feel={feel} concerns={concerns} here={place === 'scan'}
          onDone={(r) => { setReport(r); onResult(); setStep('result') }}
          onNoFace={() => { setWarn('얼굴이 잘 보이지 않았어요. 거울 조명을 정면으로 보고 다시 찍어 볼까요?'); setStep('shoot') }}
        />
      )}
      {step === 'result' && report && sheet && (
        <ResultStep
          report={report} sheet={sheet}
          onRetake={() => { setWarn(null); setStep('shoot') }}
          onPrint={() => { setPrint(true); setStep('save') }} onQr={() => { setPrint(false); setStep('save') }}
        />
      )}
      {step === 'save' && photo && report && sheet && <SaveStep ctx={ctx} photo={photo} report={report} map={map} sheet={sheet} printNow={print} />}
    </>
  )
}

// ───────────────────────── 질문 둘(상담 탁자) ─────────────────────────

function AskStep({ feel, concerns, onFeel, onConcerns, onNext }: {
  feel: SkinFeel | null; concerns: SkinConcern[]; onFeel: (f: SkinFeel) => void; onConcerns: (c: SkinConcern[]) => void; onNext: () => void
}) {
  const toggle = (id: SkinConcern) => onConcerns(concerns.includes(id) ? concerns.filter((c) => c !== id) : concerns.length >= SKIN_CONCERN_MAX ? [...concerns.slice(1), id] : [...concerns, id])
  return (
    <Panel
      wide className="sk-ask" mark="01 · 상담" say={feel ? '좋아요. 요즘 신경 쓰이는 것도\n두 개까지 골라 주세요.' : '먼저 두 가지만 여쭤볼게요.\n세안하고 10분 뒤, 피부가 어때요?'}
      actions={<button type="button" className="pg-btn sk-go" disabled={!feel} onClick={onNext}><span>거울 앞으로</span><ArrowRight size={22} aria-hidden="true" /></button>}
    >
      <fieldset className="sk-q">
        <legend>세안하고 10분 뒤 느낌</legend>
        <div className="sk-feels" role="radiogroup" aria-label="세안하고 10분 뒤 느낌">
          {SKIN_FEELS.map((f) => (
            <button key={f.id} type="button" role="radio" aria-checked={feel === f.id} data-on={feel === f.id || undefined} onClick={() => onFeel(f.id)}>
              {feel === f.id && <Check size={18} strokeWidth={2.8} aria-hidden="true" />}<b>{f.label}</b><span>{f.sub}</span>
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset className="sk-q">
        <legend>요즘 신경 쓰이는 것 <small>두 개까지 · 없으면 넘어가도 돼요</small></legend>
        <div className="sk-chips">
          {SKIN_CONCERNS.map((c) => (
            <button key={c.id} type="button" aria-pressed={concerns.includes(c.id)} data-on={concerns.includes(c.id) || undefined} onClick={() => toggle(c.id)}>{c.label}</button>
          ))}
        </div>
      </fieldset>
    </Panel>
  )
}

// ───────────────────────── 얼굴 한 장(둥근 조명 거울) ─────────────────────────

function ShootStep({ ctx, warn, onBack, onShot }: { ctx: FlowCtx; warn: string | null; onBack: () => void; onShot: (pic: HTMLCanvasElement) => void }) {
  const camera = useCamera({ enabled: true })
  const [left, setLeft] = useState<number | null>(null)
  const [flash, setFlash] = useState(false)
  const [phone, setPhone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** 찍은 사진을 이 기기에서 먼저 본 결과(2026-12-23 사용자 결정 D9 — 얼굴이 없거나 둘이면 서버 · AI 에 보내지 않고 바로 다시 찍게) */
  const [check, setCheck] = useState<'noface' | 'many' | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  const { setBusy } = ctx
  useEffect(() => { setBusy(left !== null) }, [left, setBusy])
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)) }
  const start = () => {
    if (left !== null || camera.state !== 'ready') return
    setError(null); setCheck(null); setLeft(COUNT_S)
    for (let i = 1; i < COUNT_S; i++) later(i * 1000, () => setLeft(COUNT_S - i))
    later(COUNT_S * 1000, async () => {
      setLeft(0) // 사진을 기다리는 동안 — 숫자 대신 「찰칵!」
      setFlash(true); later(260, () => setFlash(false))
      try {
        const { pic, people } = await framePerson(await camera.still(CANON_EDGE), { aspect: 3 / 4, head: 0.55 })
        setLeft(null)
        if (people === 0) { setCheck('noface'); return }
        if (people !== null && people > 1) { setCheck('many'); return }
        onShot(pic)
      } catch (cause) { setLeft(null); setError(cause instanceof Error ? cause.message : '촬영하지 못했어요.') }
    })
  }
  // 자동 촬영(2026-12-23 사용자 「전부 자동 촬영 기능도 넣어」) — 거울에 도착한 뒤 정면을 1초 보면 셋을 세고 찍는다(FgAutoShot · 기기 설정 「자동 촬영」을 끄면 단추로만)
  const camSource = useCallback(() => (camera.source === 'dslr' ? camera.liveRef.current : camera.videoRef.current), [camera.source, camera.liveRef, camera.videoRef])
  /** 기기 설정 「자동 촬영」 — 대사는 이것으로(얼굴을 보기 시작한 때가 아니라 — 도착하자마자 말이 바뀌어 목소리가 끊기지 않게) */
  const autoOn = useFgSettings().autoShot
  // AI 가 「얼굴 없음」(422)이라고 한 뒤(warn)에는 저절로 다시 찍지 않는다 — 정면 얼굴인데 AI 만 못 본 경우 8초마다 찍어 AI 를 거듭 부르게 된다. 단추로 다시
  const auto = useFgAutoShot({ armed: left === null && !phone && !warn && camera.state === 'ready', source: camSource, onShoot: start, solo: true, cell: true })
  const phoneSheet = phone && <PhoneSheet ctx={ctx} need={1} onClose={() => setPhone(false)} onPhotos={(pics) => { setPhone(false); if (pics[0]) onShot(crop34(pics[0])) }} />

  if (camera.state === 'error') {
    return (
      <Panel
        className="sk-shoot" mark="02 · 촬영" say={'어라, 카메라가 응답이 없네요.\n연결을 한 번만 확인해 주세요.'}
        actions={<>
          <button type="button" className="pg-btn sk-line" onClick={() => setPhone(true)}><ImagePlus size={20} />휴대폰 사진</button>
          <button type="button" className="pg-btn sk-go" onClick={camera.retry}><RefreshCw size={20} />다시 연결하기</button>
        </>}
      >
        <div className="sk-cam sk-cam--off"><CameraOff size={64} aria-hidden="true" /><p>{camera.error ?? '카메라 연결을 확인해 주세요'}</p></div>
        {phoneSheet}
      </Panel>
    )
  }
  return (
    <Panel
      className="sk-shoot" mark="02 · 촬영"
      say={left !== null ? '그대로, 움직이지 마세요!' : check === 'many' ? '한 명만 거울 앞에 서 주세요.\n혼자 찍을 때 가장 정확해요.' : check === 'noface' || warn ? '얼굴이 잘 안 보였어요.\n조명을 정면으로 보고 한 번 더 찍어요.' : (autoOn ? '조명을 정면으로 보고 서 주세요.\n똑바로 보면 자동으로 찍혀요.' : '조명을 정면으로 보고 서 주세요.\n앞머리는 살짝 넘기면 더 잘 보여요.')}
      actions={<>
        <button type="button" className="pg-btn sk-line" onClick={onBack} disabled={left !== null}><RotateCcw size={20} />질문 다시</button>
        <button type="button" className="pg-btn sk-go" onClick={start} disabled={left !== null || camera.state !== 'ready'}><Camera size={22} /><span>{left !== null ? '촬영 중' : '촬영하기'}</span></button>
      </>}
    >
      <div className="sk-cam" data-live>
        <video ref={camera.videoRef} muted playsInline autoPlay className="pg-cam-video" hidden={camera.source === 'dslr'} />
        <canvas ref={camera.liveRef} className="pg-cam-video" hidden={camera.source !== 'dslr'} />
        {camera.state === 'starting' && <p className="sk-cam-note">카메라를 켜는 중…</p>}
        {left !== null && left > 0 && <b key={left} className="sk-count" aria-live="assertive">{left}</b>}
        <FgAutoHint state={left === 0 ? 'wait' : left === null ? auto : null} />
        {flash && <div className="pg-flash" aria-hidden="true" />}
      </div>
      {(warn || error || check) && <p className="sk-warn" role="alert">{error ?? (check === 'many' ? '두 사람 이상이 찍혔어요. 한 명씩 찍어야 피부를 정확히 볼 수 있어요.' : check === 'noface' ? '얼굴이 잘 보이지 않았어요. 거울 조명을 정면으로 보고 다시 찍어 볼까요?' : warn)}</p>}
      <p className="sk-consent"><b>정면을 보고 찍히거나 촬영 버튼을 누르면 동의한 것으로 봐요.</b> 사진은 피부 분석에만 쓰려고 OpenRouter(미국) · Google(미국)로 보내고, 저희는 따로 저장하지 않아요. 결과지만 휴대폰 저장용으로 {photoKeepLabel()} 보관해요. 만 14세 미만은 보호자와 함께해 주세요.</p>
      <button type="button" className="sk-phone" onClick={() => setPhone(true)} disabled={left !== null}><ImagePlus size={16} />휴대폰 사진으로 하기</button>
      {phoneSheet}
    </Panel>
  )
}

// ───────────────────────── 분석(분석 책상) ─────────────────────────

function AnalyzeStep({ ctx, photo, map, feel, concerns, here, onDone, onNoFace }: {
  ctx: FlowCtx; photo: HTMLCanvasElement; map: SkinMap | null; feel: SkinFeel; concerns: SkinConcern[]; here: boolean; onDone: (r: SkinReport) => void; onNoFace: () => void
}) {
  /** 분석 책상에 도착한 때 — 결과는 그 뒤 MIN_ANALYZE_MS 가 지나야 낸다(걸어가는 8초 동안 끝나 분석 화면을 못 보는 일이 없게) */
  const hereAt = useRef<number | null>(null)
  useEffect(() => { if (here && hereAt.current === null) hereAt.current = Date.now() }, [here])
  const [stage, setStage] = useState(0)
  const shot = useMemo(() => photo.toDataURL('image/jpeg', 0.85), [photo])
  const done = useRef(onDone); done.current = onDone
  const noFace = useRef(onNoFace); noFace.current = onNoFace
  useEffect(() => {
    const t = window.setInterval(() => setStage((s) => Math.min(STAGES.length - 1, s + 1)), 1800)
    return () => window.clearInterval(t)
  }, [])
  useEffect(() => {
    const abort = new AbortController()
    const started = Date.now()
    ctx.setBusy(true)
    const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
    // 도착을 기다리되(영상이 안 오면 ARRIVE_WAIT_MS 뒤엔 그냥) 도착 뒤 MIN_ANALYZE_MS 는 보여 준다
    const hold = async () => {
      while (hereAt.current === null && Date.now() - started < ARRIVE_WAIT_MS) await sleep(150)
      const wait = MIN_ANALYZE_MS - (Date.now() - (hereAt.current ?? started))
      if (wait > 0) await sleep(wait)
    }
    const giveUp = window.setTimeout(() => abort.abort(), ANALYZE_WAIT_MS)
    /** 화면이 내려갔다(처음으로 · 개발 모드 두 번 실행) — 늦게 끝난 이 분석은 결과를 내지 않는다. 26초 넘김(abort)과는 다르다 */
    let gone = false
    ;(async () => {
      let report: SkinReport | null = null
      try {
        const ticket = await ctx.getTicket()
        const res = await fetch('/api/photobooth/skin', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
          body: JSON.stringify({ ticket, photo: toRequestJpeg(photo, 1024), feel, concerns, show: ctx.show }),
        })
        // 얼굴 없음은 기다리지 않고 바로 촬영으로(2026-12-23 어사이드 점검 B4 — 분석 연출 7초를 다 보고서야 「안 보였어요」가 나왔다)
        if (res.status === 422) { if (!gone) noFace.current(); return }
        const data = await res.json().catch(() => ({}))
        if (res.ok && data?.report) report = data.report as SkinReport
        else console.warn('[skin] 분석 실패 — 답으로 만든 결과로', res.status, data?.error)
      } catch (cause) {
        if (!gone) console.warn('[skin] 분석 실패 — 답으로 만든 결과로', friendlyError(cause, '분석하지 못했어요.'))
      }
      await hold()
      if (!gone) done.current(report ?? fallbackReport(feel, concerns))
    })().finally(() => { window.clearTimeout(giveUp); if (!gone) ctx.setBusy(false) })
    return () => { gone = true; window.clearTimeout(giveUp); abort.abort(); ctx.setBusy(false) }
    // 한 번만 — 다시 찍으면 새로 들어온다
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  return (
    <Panel className="sk-analyze" mark="03 · 분석" say={'잠깐만요, 사진을 꼼꼼히 볼게요.\n보통 10초쯤 걸려요.'}>
      <div className="sk-scan">
        {/* 사진(3:4)을 정사각 창에 — 얼굴이 가운데 오게 올린다. 점은 사진과 같이 움직인다 */}
        <div style={{ top: `${Math.max(-100 / 3, Math.min(0, 50 - ((map?.face.y ?? 0.42) * 400) / 3))}%` }}>
          <img src={shot} alt="방금 찍은 얼굴 사진" />
          {map && SKIN_MAP_ORDER.filter((id) => SPOT_STAGE[id] <= stage).map((id) => {
            const side = id === 'calm' || id === 'moisture' ? 'left' : 'right', at = map[side][id]
            return <span key={id} data-side={side} style={{ left: `${at.x * 100}%`, top: `${at.y * 100}%` }}><b>{labelOf(id)}</b></span>
          })}
        </div>
        <i aria-hidden="true" />
      </div>
      <ol className="sk-stages">
        {STAGES.map((s, i) => <li key={s} data-state={i < stage ? 'done' : i === stage ? 'now' : 'todo'}>{i < stage ? <Check size={16} strokeWidth={3} aria-hidden="true" /> : <i aria-hidden="true" />}{s}</li>)}
      </ol>
    </Panel>
  )
}

// ───────────────────────── 결과(루틴 카운터) ─────────────────────────

function ResultStep({ report, sheet, onRetake, onPrint, onQr }: { report: SkinReport; sheet: string; onRetake: () => void; onPrint: () => void; onQr: () => void }) {
  const low = SKIN_METRICS.slice().sort((a, b) => report.metrics[a.id].score - report.metrics[b.id].score)[0]
  /** 「먼저」 표시 — 가장 낮은 항목도 좋은 편이면 붙이지 않는다(결과지와 같게, skin-print.ts) */
  const weak = report.metrics[low.id].score < 68 ? low.id : null
  return (
    <>
      <figure className="sk-sheet-float"><img src={sheet} alt="나의 스킨케어 결과지" /></figure>
      <Panel
        className="sk-result" mark="04 · 나의 피부" say={`결과가 나왔어요!\n${low.label}부터 챙겨 볼까요?`} /* 길잡이 목소리로 미리 녹음한 글(voice-lines/skin.json) — AI 가 쓴 머리말은 패널에 */
        actions={<>
          <button type="button" className="pg-btn sk-line" onClick={onRetake}>다시 찍기</button>
          <button type="button" className="pg-btn sk-line" onClick={onQr}>QR로 받기</button>
          <button type="button" className="pg-btn sk-go" onClick={onPrint}><Printer size={20} /><span>결과지 인화</span></button>
        </>}
      >
        <div className="sk-head">
          <div><p className="sk-type">{report.skinType}</p><p className="sk-one">{report.headline}</p></div>
          <p className="sk-score"><b>{report.score}</b><span>/ 100</span></p>
        </div>
        <p className="sk-summary">{report.summary}</p>
        {/* 결과지와 같은 차례(이마 → 턱) */}
        <ul className="sk-bars">
          {SKIN_MAP_ORDER.map((id) => {
            const { score, note } = report.metrics[id]
            return <li key={id} data-low={id === weak || undefined} style={{ ['--v' as string]: `${score}%` }}><span>{labelOf(id)}</span><em>{note || scoreWord(score)}</em>{id === weak && !(note || scoreWord(score)).startsWith('먼저') && <small>먼저</small>}<b>{score}</b></li>
          })}
        </ul>
        <dl className="sk-routine">
          {(['am', 'pm'] as const).map((when) => (
            <div key={when}><dt>{when === 'am' ? '아침' : '저녁'}</dt><dd>{report[when].map((s) => <span key={s.id}>{SKIN_STEPS[s.id]}</span>)}</dd></div>
          ))}
        </dl>
        <p className="sk-tip"><b>오늘부터</b>{report.tip}</p>
      </Panel>
    </>
  )
}

// ───────────────────────── 받기(인화 · QR) ─────────────────────────

function SaveStep({ ctx, photo, report, map, sheet, printNow }: { ctx: FlowCtx; photo: HTMLCanvasElement; report: SkinReport; map: SkinMap | null; sheet: string; printNow: boolean }) {
  const { markShot, setDirty } = ctx
  const make = useCallback(async () => savePhoto(await ctx.getTicket(), sheet), [ctx, sheet])
  const saved = useSavedLink(make, true)
  const [printed, setPrinted] = useState<string | null>(null)
  const decided = useRef(false)
  const link = saved.link
  const failed = !!saved.error
  useEffect(() => {
    if (decided.current) return
    const decide = (url: string) => { decided.current = true; void Promise.resolve().then(() => setPrinted(url)) }
    if (failed) { decide(sheet); return }
    if (link) {
      try { decide(renderSkin(photo, report, map, makeStripQr(link.url)).toDataURL('image/jpeg', 0.93)) } catch (error) { console.error('[skin] 결과지 QR 넣기 실패:', error); decide(sheet) }
      return
    }
    const timer = window.setTimeout(() => { decided.current = true; setPrinted(sheet) }, PRINT_QR_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [link, failed, sheet, photo, report, map])
  const printer = usePrint(printed, () => markShot({ printed: true }), { check: true })
  const printFailed = usePrintFailed(printer.state)
  const sent = useRef(false)
  const { print } = printer
  const donePress = useDonePress(ctx.requestHome)
  useEffect(() => {
    if (sent.current || !printed || !printNow) return
    sent.current = true
    void print()
  }, [print, printed, printNow])
  useEffect(() => { if (saved.link) { markShot({ downloaded: true }); setDirty(false) } }, [saved.link, markShot, setDirty])
  return (
    <>
      <figure className="sk-sheet-float"><img src={printed ?? sheet} alt="인화될 결과지" /></figure>
      <Panel
        className="sk-save" mark="05 · 받기" say={printFailed ? undefined : printNow ? '결과지가 나오고 있어요.\n오늘 루틴, 꼭 해 보세요!' : 'QR을 찍으면 휴대폰으로 받을 수 있어요.\n오늘 루틴, 꼭 해 보세요!'}
        actions={<button type="button" className="pg-btn sk-go" onClick={donePress}><Home size={20} /><span>완료 · 처음으로</span></button>}
      >
        <PrintCard printer={printer} label="결과지 1장 인쇄" note="4×6 결과지 · 루틴 · 점수" preparing={!printed} />
        <QrCard state={saved} />
        <div className="pg-print-area" aria-hidden="true"><img src={printed ?? sheet} alt="" /></div>
      </Panel>
    </>
  )
}
