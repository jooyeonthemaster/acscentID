'use client'
/* eslint-disable @next/next/no-img-element -- 방금 찍은 사진(data: · blob:)과 기기 안에서 그린 인화물 */

// TONE! 퍼스널 컬러(catalog 'tone', kind 'tone') — 포토부스 영상판(2026-12-14). 화면 뒤에는 늘 영상(video-stage.tsx TONE): 컬러 디렉터 「유채」의 색 미술관
//   네 계절 문이 있는 둥근 홀(시작) → 색 비단이 걸린 세트(한 장, 2026-12-24 사용자 「한번만 촬영해서 깔끔하게」) → 비단이 떠도는 방(진단) → 손님의 계절(봄 · 여름 · 가을 · 겨울 중 하나 — 결과 · 인화 · 저장) → 다시 홀.
// 진단: 찍은 사진에서 얼굴 피부 · 머리카락 색을 기기가 재고(garment-recolor.ts — 옷 · 배경은 빼고) 8유형을 정한다(color-rules.ts · 셋 중 고르기 행사는 tone-judge.ts judgeToneGuest).
//   AI 는 그 유형의 풀이 글만(/api/photobooth/tone) — 늦거나 실패하면 미리 쓴 글(tone.ts). 사람 오리기 · 배경색 · 인화물은 모두 기기 안(tone-print.ts).
// 셋 중 고르기 행사(2026-12-24 사용자)는 찍은 사진을 AI 스튜디오 사진으로 바꿔 쓴다 — 단색 벽 앞에서 받은 뒤 벽을 지우고 손님 색을 놓는다(studio-retake.ts · chroma-key.ts).

import { ArrowLeft, ArrowRight, Camera, CameraOff, Check, Home, ImagePlus, Printer, RefreshCw, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { labToHex, SEASON_KO, TONE_TYPES, type ToneStory } from '@/lib/booth/programs/tone'
import { cardScores, nextSerial, TONE_CARD, TONE_EVENT, TONE_EVENT_ID } from '@/lib/booth/programs/tone-event'
import { PICK_MODE } from '@/lib/booth/modes'
import { basisLine, boothReference, FAST_REFERENCE, judgeToneGuest, judgeToneMixed, recentTypes, rememberMeasure, rememberToneGuest, rememberType, seenMeasures, toneGuests, usable } from '@/lib/booth/programs/tone-judge'
import { diagnoseFromMeasure } from '@/lib/kiosk/color-rules'
import { PERSONAL_COLOR_TYPES, personalColorType, readableInk } from '@/lib/kiosk/color-types'
import { colorFocusFor, prepareGarment, preloadGarmentModel, releaseGarment, setGarmentDownloadFast, warmGarmentEngine, type ColorFocus, type ColorMeasure } from '@/lib/kiosk/garment-recolor'
import { warmupWebcamCutout } from '@/lib/funground/cutout'
import type { PersonalColorTypeId } from '@/types/analysis'
import { onPaper } from './chroma-key'
import { ColorMirror, DRAPE_NAMES, MirrorBar, MirrorBulbs, MirrorDrapes } from './color-mirror'
import { FACE_STATE_TEXT, FaceTrack, type FaceState } from './face-track'
import { loadCanvasFonts } from './fonts'
import type { FlowCtx } from './flow'
import { PhoneSheet } from './PhotoFlow'
import { friendlyError, photoKeepLabel, savePhoto } from './save'
import { PrintCard, QrCard, useDonePress, usePrint, usePrintFailed, useSavedLink } from './SavePanel'
import { makeStripQr, type StripQr } from './strip-print'
import { startStudio, type StudioJob } from './studio-retake'
import { crop34, cutTone, isLandscape, renderTone, TONE_DESIGNS, TONE_EVENT_DESIGNS, type ToneCut, type ToneDesign, type ToneLook } from './tone-print'
import { loadToneEventArt } from './tone-card-print'
import { loadSheetFonts } from './sheet-kit'
import { CANON_EDGE, useCamera } from './use-camera'
import { FgAutoHint, framePerson, useFgAutoShot } from '@/components/funground/FgAutoShot'
import { josa } from '@/lib/kiosk/expansion/korean'
import './tone.css'

type Step = 'shoot' | 'analyze' | 'result' | 'print' | 'save'
const COUNT_S = 3
const HOLD_MS = 900
/** 진단 화면을 (영상이 도착한 뒤) 이만큼은 보여 준다 — 무엇을 재는지 보이게. 도착을 못 알려도 FALLBACK 뒤에는 넘어간다 */
const MIN_ANALYZE_MS = 7_000
const ARRIVE_FALLBACK_MS = 16_000
/** 첫 손님 — 기기가 색 재기 모델(26MB)을 아직 받는 중이면 이만큼 기다린다 */
const MODEL_WAIT_MS = 25_000
/** 풀이 글을 기다리는 한도 — 유형은 이미 정해졌으니 넘으면 미리 쓴 글로 */
const STORY_WAIT_MS = 14_000
const PRINT_QR_WAIT_MS = 15_000
/** COLOR! AI 화보를 기다리는 한도(요청부터) — 넘으면 찍은 컷으로 결과지를 만든다 */
const PORTRAIT_WAIT_MS = 45_000
/** 사람 오리기 — 한 컷을 이만큼까지 기다린다 */
const CUT_WAIT_MS = 20_000
/** 촬영 화면 옆 — 색을 잘 재고 사진도 잘 나오게 */
const TIPS = ['안경과 모자는 벗어요', '머리는 귀 뒤로 넘겨요', '정면을 보고 편하게']

function Say({ children }: { children: ReactNode }) {
  return <p className="tn-say" aria-live="polite"><span>유채 · 컬러 디렉터</span><b>{children}</b></p>
}

function Panel({ say, mark, children, actions, className = '', wide = false }: { say?: string; mark: string; children?: ReactNode; actions?: ReactNode; className?: string; wide?: boolean }) {
  return (
    <div className={`tn-layout ${className}`} data-wide={wide || undefined}>
      {say && <Say key={say}>{say}</Say>}
      <section className="tn-panel">
        <p className="tn-mark">{mark}</p>
        <div className="tn-content">{children}</div>
        {actions && <div className="tn-actions">{actions}</div>}
      </section>
    </div>
  )
}

export function ToneStart({ program, onStart }: { program: ProgramDef; onStart: () => void }) {
  const event = program.id === TONE_EVENT_ID
  // 첫 화면에서 미리 — 색 재기 · 오리기 모델(모두 우리 서버 파일). 부스 PC 는 유선이라 큰 조각으로 받는다
  useEffect(() => { setGarmentDownloadFast(true); preloadGarmentModel(); void warmupWebcamCutout(); void loadCanvasFonts(); if (event) void loadToneEventArt() }, [event])
  return (
    <Panel
      className="tn-start" mark={event ? '퍼스널 컬러 · 거울 앞 한 장' : '퍼스널 컬러 · 사진 한 장'} say={event ? '어서 오세요! AI 퍼스널컬러 진단이에요.\n나는 어느 계절의 사람일까요?' : '어서 오세요, 색 미술관이에요.\n당신은 어느 계절의 사람일까요?'}
      actions={<button type="button" className="pg-btn tn-go" onClick={onStart}><span>{program.startCta}</span><ArrowRight size={22} aria-hidden="true" /></button>}
    >
      {event ? (
        // 행사명이 이 칸을 다 채운다 — 배너 .ai 벡터 조각(첫 줄 · 둘째 줄 · 1999 · 별)을 패널 폭에 맞춰 다시 짜 맞춤(2026-12-16 사용자)
        <h1 className="tn-lockup" aria-label={`${TONE_EVENT.name} 1999`}>
          {(['line1', 'line2', 'star', '1999'] as const).map((k) => <img key={k} className={`tn-lk-${k}`} src={`${TONE_EVENT.nameParts}/name-${k}.svg`} alt="" />)}
        </h1>
      ) : (
        <>
          <span className="tn-wordmark">{program.wordmark}</span>
          <h1 className="tn-headline">{program.headline.split('\n').map((l) => <span key={l}>{l}</span>)}</h1>
        </>
      )}
      <div className="tn-seasons" aria-hidden="true">{(['spring', 'summer', 'autumn', 'winter'] as const).map((s) => <i key={s}>{PERSONAL_COLOR_TYPES.filter((t) => t.season === s).flatMap((t) => t.best.slice(0, 4)).map((c, i) => <u key={i} style={{ background: c }} />)}<b>{SEASON_KO[s]}</b></i>)}</div>
    </Panel>
  )
}

export function ToneFlow({ ctx, place }: { ctx: FlowCtx; /** 영상이 도착해 있는 장면 — 진단 방(silk)에 도착한 뒤부터 보여 준 시간을 센다 */ place: string | null }) {
  const [step, setStep] = useState<Step>('shoot')
  const [shot, setShot] = useState<HTMLCanvasElement | null>(null)
  const [done, setDone] = useState<{ look: ToneLook; cut: ToneCut } | null>(null)
  const event = ctx.program.id === TONE_EVENT_ID
  const [design, setDesign] = useState<ToneDesign>(event ? 'sheet-v' : 'card')
  const [order, setOrder] = useState<string | null>(null)
  const { setStep: showStep, setDirty, report, onResult, getTicket, show } = ctx
  // 셋 중 고르기 행사 — 찍자마자 AI 스튜디오 사진을 맡긴다(진단 화면이 끝날 때쯤 온다). 다시 찍거나 떠나면 그만둔다
  const studio = useRef<StudioJob | null>(null)
  const askStudio = useCallback((again = false) => {
    if (event || show !== PICK_MODE || !shot) return null
    if (again || !studio.current) { studio.current?.stop(); studio.current = startStudio([shot], getTicket, show) }
    return studio.current
  }, [event, show, shot, getTicket])
  useEffect(() => { askStudio(); return () => { studio.current?.stop(); studio.current = null } }, [askStudio])

  const season = done ? TONE_TYPES[done.look.typeId].season : null
  useEffect(() => { showStep(step === 'shoot' ? 1 : step === 'analyze' || step === 'result' ? 2 : 3) }, [step, showStep])
  useEffect(() => { setDirty(step !== 'shoot' || shot !== null) }, [step, shot, setDirty])
  // 장면 — 진단이 끝나면 손님의 계절로(video-stage.tsx TONE steps)
  // 그리기 전에 알린다 — 새 패널이 옛 장면의 '도착' 상태로 한 프레임 보이지 않게
  useLayoutEffect(() => { report?.(step === 'shoot' || step === 'analyze' ? step : season ?? 'analyze', null) }, [report, step, season])
  useEffect(() => { setGarmentDownloadFast(true); preloadGarmentModel(); void loadCanvasFonts(); return () => releaseGarment() }, [])
  useEffect(() => { if (!event) void loadSheetFonts() }, [event])

  const retake = () => { setShot(null); setDone(null); setStep('shoot') }
  return (
    <div className="tn-root" data-season={season ?? undefined}>
      {step === 'shoot' && <ShootStep ctx={ctx} place={place} shot={shot} onShot={setShot} onNext={() => setStep('analyze')} />}
      {step === 'analyze' && shot && <AnalyzeStep ctx={ctx} arrived={place === (event ? 'drape' : 'silk')} place={place} shot={shot} studio={askStudio} onRetake={retake} onDone={(r) => { setDone(event ? { ...r, look: { ...r.look, serial: nextSerial() } } : r); setStep(event ? 'print' : 'result'); onResult() }} />}
      {step === 'result' && done && <ResultStep {...done} event={event} onNext={() => setStep('print')} />}
      {step === 'print' && done && (
        <PrintStep {...done} event={event} design={design} onDesign={setDesign}
          onBack={() => setStep('result')} onPrint={(sheet) => { setOrder(sheet); setStep('save') }} />
      )}
      {step === 'save' && done && order && <SaveStep ctx={ctx} {...done} design={design} sheet={order} />}
    </div>
  )
}

// ───────────────────────── 저절로 넘어가기(COLOR!) ─────────────────────────

/** on 인 동안 seconds 초 아무 입력(누름 · 키)이 없으면 go. 누를 때마다 처음부터 다시 센다. onTick — 세는 동안 0.1초마다 */
function useAutoGo(on: boolean, seconds: number, go: () => void, onTick?: () => void) {
  const [left, setLeft] = useState(seconds)
  const [round, setRound] = useState(0)
  const goRef = useRef(go), tickRef = useRef(onTick)
  useEffect(() => { goRef.current = go; tickRef.current = onTick })
  useEffect(() => {
    if (!on) return
    let end = Date.now() + seconds * 1000
    const reset = () => { end = Date.now() + seconds * 1000; setLeft(seconds); setRound((n) => n + 1) }
    const tick = window.setInterval(() => {
      const rest = Math.ceil((end - Date.now()) / 1000)
      if (rest > 0) { setLeft(rest); tickRef.current?.(); return }
      window.clearInterval(tick); goRef.current()
    }, 100)
    window.addEventListener('pointerdown', reset, true); window.addEventListener('keydown', reset, true)
    return () => { window.clearInterval(tick); window.removeEventListener('pointerdown', reset, true); window.removeEventListener('keydown', reset, true) }
  }, [on, seconds])
  return { left, round }
}

/** 단추 안 남은 시간 고리 */
function AutoRing({ left, round, seconds, label }: { left: number; round: number; seconds: number; label: string }) {
  return <i key={round} className="cm-auto" style={{ animationDuration: `${seconds}s` }} aria-label={`${left}초 뒤 ${label}`}><b>{left}</b></i>
}

// ───────────────────────── 촬영(한 장) ─────────────────────────

/** 정면이 이만큼 이어지면 저절로 촬영 시작 */
const AUTO_HOLD_MS = 700
/** .tn-guide 타원(칸 너비 50% · 위에서 14%, 높이 50%) — 얼굴 자리 판정을 이 타원에 맞춘다. 크기 판정은 조금 넉넉히(0.4) */
const TONE_OVAL = { w: 0.4, cy: 0.39 }

function ShootStep({ ctx, place, shot, onShot, onNext }: { ctx: FlowCtx; place: string | null; shot: HTMLCanvasElement | null; onShot: (s: HTMLCanvasElement | null) => void; onNext: () => void }) {
  // COLOR!(행사) — 메이크업숍 거울 앞에서 한 장(2026-12-16 사용자). 거울 유리가 카메라 화면, 정면이면 저절로 셋둘하나
  const event = ctx.program.id === TONE_EVENT_ID
  const done = shot !== null
  const camera = useCamera({ enabled: !done })
  /** 남은 초 — 0 이면 사진을 기다리는 중, null 이면 찍는 중이 아님 */
  const [left, setLeft] = useState<number | null>(null)
  const busy = left !== null
  const [hold, setHold] = useState<string | null>(null)
  const [flash, setFlash] = useState(false)
  const [phone, setPhone] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => { timers.current.forEach((t) => window.clearTimeout(t)) }, [])
  // 옷 색 모델 미리 받기 — TONE!(기본)은 찍은 뒤에(2026-12-23 어사이드 점검 B6 — 촬영 중 얼굴 인식과 같이 돌아 자동 촬영이 8~26초 늦었다). COLOR! 는 그대로
  useEffect(() => { if (event || done) warmGarmentEngine() }, [done, event])
  const { setBusy } = ctx
  useEffect(() => { setBusy(busy); return () => setBusy(false) }, [busy, setBusy])
  const taken = useMemo(() => shot?.toDataURL('image/jpeg', 0.9), [shot])
  const later = (ms: number, fn: () => void) => { timers.current.push(window.setTimeout(fn, ms)) }

  const start = () => {
    if (busy || camera.state !== 'ready') return
    setError(null); onShot(null); setLeft(COUNT_S)
    for (let i = 1; i < COUNT_S; i++) later(i * 1000, () => setLeft(COUNT_S - i))
    later(COUNT_S * 1000, async () => {
      if (!event) setLeft(0) // 사진을 기다리는 동안 — 숫자 대신 「찰칵!」
      setFlash(true); later(260, () => setFlash(false))
      try {
        // TONE!(기본) — 그 한 명을 찾아 크기를 맞춘다. 어깨까지 들어가게 넉넉히(0.42)
        const seen = event ? null : await framePerson(await camera.still(CANON_EDGE), { aspect: 3 / 4, head: 0.42 })
        // 얼굴이 없거나 둘 이상이면 바로 알린다(2026-12-23 어사이드 점검 B17 · 사용자 결정 D8). 얼굴 모델을 못 불러왔으면(null) 막지 않는다
        if (seen && seen.people !== null && seen.people !== 1) {
          setLeft(null)
          setError(seen.people === 0 ? '얼굴이 보이지 않아요. 한 걸음 뒤에서 화면을 보고 다시 찍어 주세요.' : '두 사람 이상이 보여요. 한 명만 화면 앞에 서 주세요.')
          return
        }
        const pic = seen ? seen.pic : crop34(await camera.still())
        onShot(pic); setHold(pic.toDataURL('image/jpeg', 0.8))
        later(HOLD_MS, () => { setHold(null); setLeft(null) })
      } catch (cause) {
        onShot(null); setLeft(null); setError(friendlyError(cause, '촬영하지 못했어요. 다시 해 볼까요?'))
      }
    })
  }
  const off = camera.state === 'error' && !done
  /** 거울(카메라 화면)이 보이는 때 — 의자에 앉아 유채가 거울 옆에 선 뒤 */
  const seated = !event || place === 'vanity'
  // 정면을 보면 거울 테두리가 빨강 → 초록, 잠깐(AUTO_HOLD_MS) 그대로면 저절로 셋둘하나
  const [face, setFace] = useState<FaceState | null>(null)
  const watching = event && seated && !done && !off && !busy && camera.state === 'ready'
  const startRef = useRef(start)
  useEffect(() => { startRef.current = start })
  /** 촬영이 실패한 뒤에는 한 번 정면에서 벗어났다 돌아와야 다시 저절로 찍는다(실패가 되풀이되지 않게) */
  const fresh = useRef(true)
  useEffect(() => { if (face !== 'ok') fresh.current = true }, [face])
  useEffect(() => { if (error) fresh.current = false }, [error])
  useEffect(() => {
    if (!watching || face !== 'ok' || !fresh.current) return
    const t = window.setTimeout(() => startRef.current(), AUTO_HOLD_MS)
    return () => window.clearTimeout(t)
  }, [watching, face])
  const camSource = useCallback(() => (camera.source === 'dslr' ? camera.liveRef.current : camera.videoRef.current), [camera.source, camera.liveRef, camera.videoRef])
  // TONE!(기본) 자동 촬영(2026-12-23 사용자 「전부 자동 촬영 기능도 넣어」) — 촬영 장면에 도착한 뒤 정면을 1초 보면 찍는다(FgAutoShot · 기기 설정 「자동 촬영」을 끄면 단추로만).
  //   COLOR!(행사)는 위 거울 전구(FaceTrack) 그대로
  const autoShot = useFgAutoShot({ armed: !event && !done && !off && !busy && !phone && camera.state === 'ready', source: camSource, onShoot: () => startRef.current(), solo: true, cell: true })
  // COLOR! — 찍고 나서 AUTO_GO_S 초 동안 아무 입력(누름 · 키)이 없으면 저절로 「내 컬러 찾기」(2026-12-17 사용자). 누를 때마다 처음부터 다시 센다
  const autoOn = event && done && !busy
  const auto = useAutoGo(autoOn, AUTO_GO_S, onNext)

  if (event) {
    const say = off ? '카메라가 잠깐 쉬고 있네요.\n연결을 한 번만 확인해 주세요.'
      : done ? '잘 나왔어요!\n이제 천을 하나씩 대 볼게요.'
        : busy ? '그대로, 거울을 봐 주세요.\n얼굴빛을 담을게요.'
          : '편하게 앉아 거울 속 나를 봐 주세요.\n정면을 보면 저절로 찍어요.'
    return (
      <div className="tn-layout cm-layout" data-wide="">
        {seated && <Say key={say}>{say}</Say>}
        {/* 거울 전구 — 맞추는 동안 빨강, 정면이면 초록, 셋둘하나 동안도 초록 */}
        {seated && !done && !off && <MirrorBulbs state={busy ? 'ok' : watching ? (face === 'ok' ? 'ok' : 'wait') : undefined} />}
        <ColorMirror show={seated}>
          {off ? <div className="tn-cam-off"><CameraOff size={48} aria-hidden="true" /><p>{camera.error ?? '카메라 연결을 확인해 주세요'}</p></div>
            : done ? <img className="cm-photo" src={taken} alt="찍은 사진" />
              : (
                <>
                  <video ref={camera.videoRef} muted playsInline autoPlay className="pg-cam-video" hidden={camera.source === 'dslr'} />
                  <canvas ref={camera.liveRef} className="pg-cam-video" hidden={camera.source !== 'dslr'} />
                  {!hold && <i className="tn-guide" aria-hidden="true" />}
                  {camera.state === 'starting' && <p className="tn-cam-note">카메라를 켜는 중…</p>}
                  {busy && !hold && <b key={left} className="tn-count" aria-live="assertive">{left}</b>}
                  {hold && <img className="tn-hold cm-photo" src={hold} alt="방금 찍은 사진" />}
                  {watching && <FaceTrack source={camSource} mirrored={camera.source !== 'dslr'} onState={setFace} oval={TONE_OVAL} />}
                  {watching && face && <p className="tn-face-tip" data-state={face} aria-live="polite">{face === 'ok' ? '좋아요, 곧 찍어요' : FACE_STATE_TEXT[face]}</p>}
                </>
              )}
          {flash && <div className="pg-flash" aria-hidden="true" />}
          {error && <p className="tn-warn tn-cam-warn" role="alert">{error}</p>}
        </ColorMirror>
        <MirrorBar show={seated}>
          {done ? (
            <>
              <button type="button" className="pg-btn tn-line" onClick={() => onShot(null)}><RotateCcw size={20} />다시 찍기</button>
              <button type="button" className="pg-btn tn-go cm-auto-go" onClick={onNext}>
                {autoOn && <AutoRing {...auto} seconds={AUTO_GO_S} label="저절로 시작해요" />}
                <span>내 컬러 찾기</span><ArrowRight size={22} aria-hidden="true" />
              </button>
            </>
          ) : off
            ? <button type="button" className="pg-btn tn-go" onClick={camera.retry}><RefreshCw size={20} /><span>다시 연결하기</span></button>
            : <button type="button" className="pg-btn tn-go" onClick={start} disabled={busy || camera.state !== 'ready'}><Camera size={22} /><span>{busy ? '촬영 중' : '바로 찍기'}</span></button>}
        </MirrorBar>
      </div>
    )
  }

  const say = off ? '카메라가 잠깐 쉬고 있네요.\n연결을 한 번만 확인해 주세요.'
    : done ? '잘 나왔어요.\n이제 색을 대 볼게요.'
      : busy ? '얼굴빛을 볼 거예요.\n정면을 봐 주세요.' : '안경과 모자는 벗고, 머리는 귀 뒤로.\n혼자 찍을 때 가장 정확해요.'
  return (
    <>
    <Panel
      wide className="tn-shoot" mark={done ? '사진 확인' : '촬영 · 한 장'} say={say}
      actions={done ? (
        <>
          <button type="button" className="pg-btn tn-line" onClick={() => onShot(null)}><RotateCcw size={20} />다시 찍기</button>
          <button type="button" className="pg-btn tn-go" onClick={onNext}><span>컬러 진단하기</span><ArrowRight size={22} aria-hidden="true" /></button>
        </>
      ) : (
        <>
          <button type="button" className="pg-btn tn-line" onClick={() => setPhone(true)} disabled={busy}><ImagePlus size={20} />휴대폰 사진</button>
          {off
            ? <button type="button" className="pg-btn tn-go" onClick={camera.retry}><RefreshCw size={20} /><span>다시 연결하기</span></button>
            : <button type="button" className="pg-btn tn-go" onClick={start} disabled={busy || camera.state !== 'ready'}><Camera size={22} /><span>{busy ? '촬영 중' : '촬영하기'}</span></button>}
        </>
      )}
    >
      <div className="tn-cam">
        {off ? <div className="tn-cam-off"><CameraOff size={56} aria-hidden="true" /><p>{camera.error ?? '카메라 연결을 확인해 주세요'}</p></div>
          : done ? <img className="tn-hold" src={taken} alt="찍은 사진" />
            : (
              <>
                <video ref={camera.videoRef} muted playsInline autoPlay className="pg-cam-video" hidden={camera.source === 'dslr'} />
                <canvas ref={camera.liveRef} className="pg-cam-video" hidden={camera.source !== 'dslr'} />
                {camera.state === 'starting' && <p className="tn-cam-note">카메라를 켜는 중…</p>}
                {busy && !hold && left > 0 && <b key={left} className="tn-count" aria-live="assertive">{left}</b>}
                {hold && <img className="tn-hold" src={hold} alt="방금 찍은 사진" />}
                <FgAutoHint state={!busy ? autoShot : left === 0 && !hold ? 'wait' : null} />
              </>
            )}
        {flash && <div className="pg-flash" aria-hidden="true" />}
      </div>
      <div className="tn-side">
        {done
          ? <div className="tn-confirm"><h2 className="tn-title">이 사진으로 할까요?</h2><p className="tn-text">이 사진 한 장으로 색을 재고 인화물도 만들어요. 눈을 감았거나 흔들렸으면 다시 찍어 주세요.</p></div>
          : <ol className="tn-poses">{TIPS.map((p, i) => <li key={p}><b>{i + 1}</b><span>{p}</span></li>)}</ol>}
        {error && <p className="tn-warn" role="alert">{error}</p>}
        {!done && !busy && <p className="tn-consent"><b>정면을 보고 찍히거나 {ctx.show === PICK_MODE ? '아래' : '촬영'} 버튼을 누르면 동의한 것으로 봐요.</b> {ctx.show === PICK_MODE
          ? '사진은 AI 사진과 풀이 글을 만들려고 OpenRouter(미국) · Google(미국) · ByteDance(중국)로 보내고,'
          : '얼굴 사진 한 장은 풀이 글을 쓰려고 OpenRouter(미국)를 거쳐 Google Gemini로 보내고,'} 저희는 따로 저장하지 않아요. 완성 사진만 휴대폰 저장용으로 {photoKeepLabel()} 보관해요. 만 14세 미만은 보호자와 함께해 주세요.</p>}
      </div>
    </Panel>
    {phone && <PhoneSheet ctx={ctx} need={1} onClose={() => setPhone(false)} onPhotos={(pics) => { setPhone(false); if (pics[0]) { setError(null); onShot(crop34(pics[0])) } }} />}
    </>
  )
}

// ───────────────────────── 진단 ─────────────────────────

/** 천처럼 번갈아 대 보는 색 — 네 계절에서 둘씩 */
const DRAPES = ['#FF8C42', '#BFD9F2', '#A0522D', '#E4007C', '#FFB7A5', '#8E9AAF', '#556B2F', '#0B1F4B']
/** COLOR! 찍은 뒤 저절로 「내 컬러 찾기」까지(초) */
const AUTO_GO_S = 7
/** COLOR! 인화 · 저장 — 인쇄를 보내고 QR 이 뜬 뒤 아무 입력이 없으면 저절로 처음으로 */
const AUTO_HOME_S = 30
/** COLOR! 는 잰 색으로만 유형을 정한다 — 색 재는 모델(26MB, 첫 손님 때만 받는다)을 이만큼까지 기다리고, 그래도 없으면 짐작하지 않고 「다시 진단」 */
const EVENT_MODEL_WAIT_MS = 60_000
const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))
const STAGES = ['얼굴 찾기', '피부색 재기', '머리색과 견주기', '나의 계절 고르기']
/** 진단 첫 말(5.0초) · 「계절을 찾았어요! 그 색으로 AI 화보를 찍고 있어요」(3.9초) 녹음을 끊지 않게 */
const ANALYZE_SAY_MS = 5_200, FOUND_SAY_MS = 4_200

/** 색 재기 — 모델을 아직 받는 중이면 조금 기다린다(until 까지) */
async function focusOf(jpeg: string, until: number): Promise<{ focus: ColorFocus | null; ready: boolean }> {
  for (;;) {
    const prep = await prepareGarment(jpeg)
    if (prep.status !== 'unavailable') return { focus: prep.focus ?? (await colorFocusFor(jpeg)), ready: true }
    if (Date.now() > until) return { focus: null, ready: false }
    preloadGarmentModel()
    releaseGarment()
    await wait(700)
  }
}

async function askStory(body: object, signal: AbortSignal): Promise<{ typeId: PersonalColorTypeId; story: ToneStory } | 'no-face' | null> {
  try {
    const res = await fetch('/api/photobooth/tone', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal })
    if (res.status === 422) return 'no-face'
    const data = await res.json().catch(() => null)
    return res.ok && data?.story && TONE_TYPES[data.typeId as PersonalColorTypeId] ? data : null
  } catch { return null }
}

/** COLOR! 베스트 컬러 화보 — 찍은 사진(3:4)을 보내 AI 사진을 받아 캔버스로. 못 받으면 null */
async function askPortrait(ticket: string, typeId: PersonalColorTypeId, photo: string, signal: AbortSignal): Promise<HTMLCanvasElement | null> {
  try {
    const res = await fetch('/api/photobooth/tone/portrait', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ticket, typeId, photo }), signal })
    const data = await res.json().catch(() => null)
    if (!res.ok || typeof data?.image !== 'string') { console.warn('[color] 화보를 만들지 못했어요:', res.status, data?.error); return null }
    const img = new Image(); img.src = data.image; await img.decode()
    const c = document.createElement('canvas'); c.width = img.naturalWidth; c.height = img.naturalHeight
    c.getContext('2d')!.drawImage(img, 0, 0)
    return c
  } catch { return null }
}

/** 화면용 작은 그림(인화는 원본 크기) */
function shrink(src: HTMLCanvasElement, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas'); c.height = h; c.width = Math.round((h * src.width) / src.height)
  const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.drawImage(src, 0, 0, c.width, c.height)
  return c
}

function AnalyzeStep({ ctx, arrived, place, shot, studio, onRetake, onDone }: { ctx: FlowCtx; arrived: boolean; place: string | null; shot: HTMLCanvasElement; /** 맡긴 AI 스튜디오 사진(행사만) — again: 다시 맡긴다 */ studio: (again?: boolean) => StudioJob | null; onRetake: () => void; onDone: (r: { look: ToneLook; cut: ToneCut }) => void }) {
  const [stage, setStage] = useState(0)
  const [drape, setDrape] = useState(0)
  /** 천 대 보기 — 찍은 사진의 옷만 그 색으로 칠한 투명 PNG(색마다). 오려 낸 사람 대신 찍은 사진 그대로 위에 겹친다 */
  const [layers, setLayers] = useState<Record<string, string>>({})
  const [measure, setMeasure] = useState<ColorMeasure | null>(null)
  const [error, setError] = useState<{ kind: 'face' | 'net' } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const { setBusy, getTicket, show } = ctx
  const programId = ctx.program.id
  const event = programId === TONE_EVENT_ID
  const stages = event || show === PICK_MODE ? [...STAGES, 'AI 화보 찍기'] : STAGES
  const arrivedAt = useRef(0)
  useEffect(() => { if (arrived && !arrivedAt.current) arrivedAt.current = Date.now() }, [arrived])
  const doneRef = useRef(onDone)
  useEffect(() => { doneRef.current = onDone })
  useEffect(() => { const t = window.setInterval(() => setDrape((n) => n + 1), 1100); return () => window.clearInterval(t) }, [])
  const photo = useMemo(() => shot.toDataURL('image/jpeg', 0.92), [shot])

  useEffect(() => {
    const abort = new AbortController()
    const alive = () => !abort.signal.aborted
    setBusy(true)
    void (async () => {
      const started = Date.now()
      const shown = () => (arrivedAt.current ? Date.now() - arrivedAt.current >= MIN_ANALYZE_MS : Date.now() - started > ARRIVE_FALLBACK_MS)
      // 1) 색 재기
      const { focus, ready } = await focusOf(photo, started + (event ? EVENT_MODEL_WAIT_MS : MODEL_WAIT_MS))
      if (!alive()) return
      const merged = focus?.measure ?? null
      if (merged) { setStage(1); setMeasure(merged) }
      // 모델은 돌았는데 얼굴이 없다 — 지어내지 않고 다시 찍는다
      if (ready && !merged) { setError({ kind: 'face' }); setBusy(false); return }
      // COLOR! — 색을 못 쟀으면 AI 짐작으로 유형을 정하지 않는다(결과지의 「판정 근거」가 잰 숫자다)
      if (event && !merged) { setError({ kind: 'net' }); setBusy(false); return }
      // 조명이 심하게 치우쳐 피부색으로 볼 수 없는 값도 마찬가지 — 빛을 얼굴 앞으로 하고 다시 찍는다
      if (event && !usable(merged)) { setError({ kind: 'face' }); setBusy(false); return }
      // COLOR! 는 조사한 진단 기준 + 이 부스에서 찍은 사람들의 가운데(카메라 · 조명 차이)로 정한다(tone-judge.ts)
      // 2026-12-18 — 한 유형에 몰리지 않게 이 부스의 최근 결과와 섞는다(상위 4유형 안에서, judgeToneMixed). 서버도 같은 recent 로 같은 답
      // 셋 중 고르기 행사의 TONE! — 같은 기준으로 재되 잰 값과 가까운 유형 안에서만 나눈다(2026-12-24, judgeToneNear). 못 잰 사진은 예전처럼 AI 가 고른다
      const guests = !event && show === PICK_MODE ? toneGuests() : null
      const own = guests && judgeToneGuest(merged, guests)
      const reference = event ? boothReference(seenMeasures(), FAST_REFERENCE) : own?.reference ?? null
      const recent = event ? recentTypes() : []
      const measured = own ? own.measured : reference ? judgeToneMixed(merged, reference, recent) : diagnoseFromMeasure(merged)
      if (event) { rememberMeasure(merged); if (measured?.typeId) rememberType(measured.typeId) }
      if (guests && !own?.again && merged && measured?.typeId) rememberToneGuest(guests, merged, measured.typeId)
      setStage(2)
      // 천 대 보기 — 옷 영역을 다시 잡아 색마다 칠해 둔다(뒤에서, 진단을 늦추지 않게). 못 하면 사진 둘레 색 테두리로
      // COLOR! 는 옷 칠하기 대신 거울 속 목둘레 천(color-mirror.tsx)
      if (!event) void prepareGarment(photo).then(async (prep) => {
        if (prep.status !== 'ready') return
        for (const c of DRAPES) {
          const url = await prep.render(c).catch(() => null)
          if (!alive() || !url) return
          setLayers((l) => ({ ...l, [c]: url }))
        }
      })

      // 2) 풀이 글(서버) 과 사람 오리기(기기)를 같이
      const story = (async () => {
        const ticket = await getTicket().catch(() => null)
        if (!ticket) return null
        return askStory({ ticket, program: programId, show, photo: focus?.image ?? photo, focused: Boolean(focus), measure: merged, reference, recent, ...(own ? { typeId: measured?.typeId } : {}) }, abort.signal)
      })()
      const answer = Promise.race([story, wait(measured?.typeId ? STORY_WAIT_MS : 24_000).then(() => null)])
      // COLOR! — 유형을 알면 바로 화보를 맡긴다(잰 유형이 없으면 풀이 글이 고른 유형으로). 결과지는 화보까지 넣어 한 번에 보인다
      const portraitFor = (typeId: PersonalColorTypeId) => {
        const asked = Date.now()
        const job = (async () => { const ticket = await getTicket().catch(() => null); return ticket ? askPortrait(ticket, typeId, photo, abort.signal) : null })()
        return { typeId, done: Promise.race([job, wait(Math.max(0, PORTRAIT_WAIT_MS - (Date.now() - asked))).then(() => null)]) }
      }
      let portraitJob = event && measured?.typeId ? portraitFor(measured.typeId) : null
      const job = studio(attempt > 0)
      // 행사는 AI 스튜디오 사진에서(studio-retake.ts), 그 밖에는 기기 오리기 — 모델(26MB)이 안 오면 끝없이 기다리던 것, 넘으면 찍은 사진 그대로
      const cutting = job ? job.person(0) : Promise.race([cutTone(shot), wait(CUT_WAIT_MS).then(() => null)])
      if (!job) await cutting
      if (!alive()) return
      setStage(3)
      const ai = await answer
      if (!alive()) return
      const got = ai && ai !== 'no-face' ? ai : null
      const typeId = measured?.typeId ?? got?.typeId
      if (!typeId) { setError({ kind: ai === 'no-face' ? 'face' : 'net' }); setBusy(false); return }
      if (event && portraitJob?.typeId !== typeId) portraitJob = portraitFor(typeId)
      if (portraitJob) setStage(4)
      const portrait = portraitJob ? await portraitJob.done : null
      // 스튜디오 사진이 아직이면 — 첫 말이 끝난 뒤 계절을 찾았다고 알리고 기다린다
      while (job && alive() && !job.settled() && (arrivedAt.current ? Date.now() - arrivedAt.current < ANALYZE_SAY_MS : Date.now() - started < ARRIVE_FALLBACK_MS)) await wait(200)
      const told = job && !job.settled() ? wait(FOUND_SAY_MS) : null
      if (told) setStage(4)
      const person = await cutting
      await told
      while (alive() && !shown()) await wait(200)
      if (!alive()) return
      setBusy(false)
      doneRef.current({ look: { typeId, story: got?.typeId === typeId ? got.story : TONE_TYPES[typeId], scores: cardScores(measured, typeId), basis: event && measured?.typeId === typeId ? basisLine(measured) : null, portrait }, cut: { shot, person, shotUrl: photo } })
    })().catch((cause) => { if (alive()) { console.error('[tone] 진단 실패:', cause); setError({ kind: 'net' }); setBusy(false) } })
    return () => { abort.abort(); setBusy(false) }
  }, [shot, photo, studio, attempt, setBusy, getTicket, show, programId, event])

  if (error) {
    return (
      <Panel
        className="tn-error" mark="진단" say={error.kind === 'face' ? '얼굴빛이 잘 안 보였어요.\n한 번만 다시 찍어 볼까요?' : '잠깐 연결이 끊겼어요.\n다시 해 볼게요.'}
        actions={<>
          {error.kind === 'net' && <button type="button" className="pg-btn tn-line" onClick={() => { setError(null); setStage(0); setAttempt((n) => n + 1) }}><RefreshCw size={20} />다시 진단</button>}
          <button type="button" className="pg-btn tn-go" onClick={onRetake}><Camera size={20} /><span>다시 찍기</span></button>
        </>}
      >
        <h2 className="tn-title">{error.kind === 'face' ? '얼굴을 찾지 못했어요' : '진단을 마치지 못했어요'}</h2>
        <p className="tn-text">{error.kind === 'face' ? '조명이 얼굴 앞에서 비치게 서고, 얼굴이 화면 가운데에 크게 들어오게 해 주세요.' : '찍은 사진은 그대로 있어요. 다시 진단을 눌러 주세요.'}</p>
      </Panel>
    )
  }
  if (event) {
    const say = stage >= 4 ? '계절을 찾았어요!\n그 색으로 AI 화보를 찍고 있어요.' : '천을 하나씩 대 볼게요.\n거울 속 얼굴빛이 어떻게 달라지는지 보세요.'
    return (
      <div className="tn-layout cm-layout" data-wide="">
        {(place === 'vanity' || place === 'drape') && <Say key={say}>{say}</Say>}
        <ColorMirror show={place === 'vanity' || place === 'drape'}>
          <MirrorDrapes shot={shot} colors={DRAPES} names={DRAPE_NAMES} />
        </ColorMirror>
        <MirrorBar show={place === 'vanity' || place === 'drape'} className="cm-status">
          <ol className="cm-steps" aria-label="진단 단계">{stages.map((st, i) => <li key={st} data-state={i < stage ? 'done' : i === stage ? 'now' : undefined}><b>{i < stage ? <Check size={14} strokeWidth={3} /> : i + 1}</b><span>{st}</span></li>)}</ol>
        </MirrorBar>
      </div>
    )
  }
  const ready = DRAPES.filter((c) => layers[c])
  const hex = ready.length ? ready[drape % ready.length] : DRAPES[drape % DRAPES.length]
  return (
    <Panel wide className="tn-analyze" mark="진단 중" say={stage >= 4 ? '계절을 찾았어요!\n그 색으로 AI 화보를 찍고 있어요.' : '색을 하나씩 대 보고 있어요.\n얼굴빛이 어떻게 달라지는지 보세요.'}>
      <div className="tn-drape" data-mat={ready.length ? undefined : ''} style={{ '--c': hex } as CSSProperties}>
        <img src={photo} alt="" className="tn-drape-photo" />
        {ready.map((c) => <img key={c} src={layers[c]} alt="" className="tn-drape-cloth" data-on={c === hex || undefined} />)}
        {ready.length > 0 && <span className="tn-drape-tag"><i />지금 대 보는 색</span>}
      </div>
      <div className="tn-side">
        <ol className="tn-poses">{stages.map((s, i) => <li key={s} data-state={i < stage ? 'done' : i === stage ? 'now' : undefined}><b>{i < stage ? <Check size={16} strokeWidth={3} /> : i + 1}</b><span>{s}</span></li>)}</ol>
        {measure && (
          <div className="tn-chips">
            <span><i style={{ background: labToHex(measure.skin) }} />피부</span>
            {measure.hair && <span><i style={{ background: labToHex(measure.hair) }} />머리카락</span>}
            <p>사진에서 잰 실제 색이에요</p>
          </div>
        )}
      </div>
    </Panel>
  )
}

// ───────────────────────── 결과(손님의 계절) ─────────────────────────

const PAPER_FADE_MS = 320
/** 사진 뒤 배경색을 바꿔 보는 칸 — 그 색 종이 앞에 선 사진을 그린다(인화물과 같은 그림, chroma-key.ts). 못 오렸으면 찍은 사진 둘레에 색 테두리 */
function Portrait({ cut, hex }: { cut: ToneCut; hex: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const person = useMemo(() => cut.person && shrink(cut.person, 840), [cut])
  const drawn = useRef<HTMLCanvasElement | null>(null)
  useLayoutEffect(() => {
    const c = ref.current
    if (!c || !person) return
    const from = drawn.current === person ? shrink(c, c.height) : null, to = onPaper(person, hex), g = c.getContext('2d')!, start = performance.now()
    drawn.current = person
    let frame = 0
    const paint = () => {
      const t = from ? Math.min(1, (performance.now() - start) / PAPER_FADE_MS) : 1
      if (from) g.drawImage(from, 0, 0)
      g.globalAlpha = t; g.drawImage(to, 0, 0); g.globalAlpha = 1
      if (t < 1) frame = requestAnimationFrame(paint)
    }
    paint()
    return () => cancelAnimationFrame(frame)
  }, [person, hex])
  return (
    <div className="tn-portrait" data-plain={!person || undefined} style={{ '--c': hex } as CSSProperties}>
      {person ? <canvas ref={ref} width={person.width} height={person.height} role="img" aria-label="내 사진" /> : <img src={cut.shotUrl} alt="내 사진" />}
    </div>
  )
}

/** 스타일 네 칸 글 길이 — 1: 조금 김 · 2: 많이 김(칸마다 72자까지 온다, tone.ts storyFrom) */
const styleLength = (s: ToneStory) => { const n = s.makeup.length + s.hair.length + s.fashion.length + s.accessory.length; return n > 232 ? 2 : n > 132 ? 1 : undefined }

function ResultStep({ event, look, cut, onNext }: { event: boolean; look: ToneLook; cut: ToneCut; onNext: () => void }) {
  const t = TONE_TYPES[look.typeId], color = personalColorType(look.typeId), s = look.story
  const [page, setPage] = useState<0 | 1>(0)
  const [pick, setPick] = useState<{ bad: boolean; i: number }>({ bad: false, i: t.four[0] })
  const list = pick.bad ? color.avoid : color.best, names = pick.bad ? t.avoidNames : t.bestNames
  const hex = list[pick.i]
  return (
    <Panel
      wide className="tn-result" mark={`나의 계절 · ${SEASON_KO[t.season]}`}
      say={page === 0 ? `찾았어요! 당신은 ${josa(t.ko, '이에요/예요')}.\n색을 눌러 배경을 바꿔 보세요.` : '오늘부터 바로 써 볼 수 있어요.\n사진으로도 남겨 드릴게요.'}
      actions={page === 0 ? (
        <button type="button" className="pg-btn tn-go" onClick={() => { setPick({ bad: false, i: pick.bad ? t.four[0] : pick.i }); setPage(1) }}><span>스타일 안내 보기</span><ArrowRight size={22} aria-hidden="true" /></button>
      ) : (
        <>
          <button type="button" className="pg-btn tn-line" onClick={() => setPage(0)}><ArrowLeft size={20} />색 다시 보기</button>
          <button type="button" className="pg-btn tn-go" onClick={onNext}><span>사진 고르기</span><ArrowRight size={22} aria-hidden="true" /></button>
        </>
      )}
    >
      <div className="tn-pcol">
        <Portrait cut={cut} hex={hex} />
        <p className="tn-name"><i style={{ background: hex }} />{names[pick.i]}</p>
      </div>
      <div className="tn-side">
        <header className="tn-type"><em>{event ? TONE_CARD[look.typeId].en.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : t.en}</em><h2>{t.ko}</h2><p>{s.title}</p></header>
        {page === 0 ? (
          <>
            <p className="tn-text" data-long={s.summary.length > 100 || undefined}>{s.summary}</p>
            <div className="tn-seg" role="radiogroup" aria-label="색 보기">
              <button type="button" role="radio" aria-checked={!pick.bad} onClick={() => setPick({ bad: false, i: t.four[0] })}>잘 어울리는 색</button>
              <button type="button" role="radio" aria-checked={pick.bad} onClick={() => setPick({ bad: true, i: 0 })}>피하면 좋은 색</button>
            </div>
            <div className="tn-swatches" data-bad={pick.bad || undefined}>
              {list.map((c, i) => <button key={c} type="button" aria-pressed={i === pick.i} aria-label={names[i]} style={{ background: c, color: readableInk(c) }} onClick={() => setPick({ ...pick, i })}>{i === pick.i && <Check size={20} strokeWidth={3} />}</button>)}
            </div>
          </>
        ) : (
          // AI 글이 길면 줄 사이를 좁힌다 — 마지막 칸이 아래 단추에 가리지 않게(sticker.css data-long, 2026-12-23)
          <dl className="tn-style" data-long={styleLength(s)}>
            <div><dt>메이크업</dt><dd>{s.makeup}</dd></div>
            <div><dt>헤어</dt><dd>{s.hair}</dd></div>
            <div><dt>패션</dt><dd>{s.fashion}</dd></div>
            <div><dt>액세서리</dt><dd>{s.accessory}</dd></div>
          </dl>
        )}
      </div>
    </Panel>
  )
}

// ───────────────────────── 인화 고르기 ─────────────────────────

/** 인화물 글꼴을 이만큼만 기다린다 — 못 받으면 다른 글꼴로 그린다(tone-sheet.ts) */
const SHEET_FONT_WAIT_MS = 6_000

function PrintStep({ event, look, cut, design, onDesign, onBack, onPrint }: {
  event: boolean; look: ToneLook; cut: ToneCut; design: ToneDesign; onDesign: (d: ToneDesign) => void
  onBack: () => void; onPrint: (sheet: string) => void
}) {
  const designs = event ? TONE_EVENT_DESIGNS : TONE_DESIGNS
  const [sheets, setSheets] = useState<Partial<Record<ToneDesign, string>>>({})
  useEffect(() => {
    let alive = true
    void (event ? Promise.all([loadCanvasFonts(), loadToneEventArt()]) : Promise.race([Promise.all([loadCanvasFonts(), loadSheetFonts()]), wait(SHEET_FONT_WAIT_MS)])).then(() => { if (alive) setSheets(Object.fromEntries(designs.map((d) => [d.id, renderTone(d.id, look, cut).toDataURL('image/jpeg', 0.92)]))) })
    return () => { alive = false }
  }, [look, cut, event, designs])
  const sheet = sheets[design]
  return (
    <Panel
      wide className={`tn-print${event ? ' tn-print-event' : ''}`} mark={event ? `나의 결과지 · ${TONE_TYPES[look.typeId].ko}` : '사진 고르기'}
      say={event ? `찾았어요! 당신은 ${josa(TONE_TYPES[look.typeId].ko, '이에요/예요')}.\n결과지를 세로 · 가로 중에 골라 뽑아 가세요.` : '어떤 사진으로 가져가실래요?\n배경은 모두 당신의 색이에요.'}
      actions={<>
        {!event && <button type="button" className="pg-btn tn-line" onClick={onBack}><ArrowLeft size={20} />결과 보기</button>}
        <button type="button" className="pg-btn tn-go" disabled={!sheet} onClick={() => sheet && onPrint(sheet)}><Printer size={20} /><span>인화하기</span></button>
      </>}
    >
      <div className="tn-sheet" data-land={isLandscape(design) || undefined}>{sheet ? <img src={sheet} alt={`${designs.find((d) => d.id === design)?.name} 미리보기`} /> : <i aria-hidden="true" />}</div>
      <div className="tn-side">
        <div className="tn-designs" role="radiogroup" aria-label="사진 모양">
          {/* COLOR! 는 썸네일 + 「세로」 · 「가로」 한 단어만(2026-12-17 사용자) */}
          {designs.map((d) => <button key={d.id} type="button" role="radio" aria-checked={d.id === design} onClick={() => onDesign(d.id)}><span data-land={isLandscape(d.id) || undefined}>{sheets[d.id] && <img src={sheets[d.id]} alt="" />}</span><b>{event ? (isLandscape(d.id) ? '가로' : '세로') : d.name}</b>{!event && <small>{d.note}</small>}</button>)}
        </div>
      </div>
    </Panel>
  )
}

// ───────────────────────── 인화 · 저장 ─────────────────────────

function SaveStep({ ctx, look, cut, design, sheet }: { ctx: FlowCtx; look: ToneLook; cut: ToneCut; design: ToneDesign; sheet: string }) {
  const { markShot, setDirty } = ctx
  const event = ctx.program.id === TONE_EVENT_ID
  const make = useCallback(async () => savePhoto(await ctx.getTicket(), sheet), [ctx, sheet])
  const saved = useSavedLink(make, true)
  const [printed, setPrinted] = useState<string | null>(null)
  const decided = useRef(false)
  const { link } = saved, failed = !!saved.error
  // 폰 저장 주소를 받으면 QR 을 넣어 다시 그려 인쇄, 못 받거나 늦으면 QR 없이(CHEESE! · LATER! 와 같은 차례)
  useEffect(() => {
    if (decided.current) return
    const decide = (url: string) => { decided.current = true; void Promise.resolve().then(() => setPrinted(url)) }
    // 받기 주소 없이 인쇄 — 결과지 미리보기의 QR 자리 표시를 빼고 다시 그린다
    const bare = () => renderTone(design, look, cut, 'none').toDataURL('image/jpeg', 0.93)
    if (failed) { decide(bare()); return }
    if (link) {
      try {
        const qr: StripQr = makeStripQr(link.url)
        decide(renderTone(design, look, cut, qr).toDataURL('image/jpeg', 0.93))
      } catch (error) { console.error('[tone] 인화물 QR 넣기 실패:', error); decide(bare()) }
      return
    }
    const timer = window.setTimeout(() => { decided.current = true; setPrinted(bare()) }, PRINT_QR_WAIT_MS)
    return () => window.clearTimeout(timer)
  }, [link, failed, sheet, design, look, cut])
  const printer = usePrint(printed, () => markShot({ printed: true }), { check: !event }) // 늘 한 장(COLOR! 12/17 · TONE! 12/24 사용자 — 인화지 700장을 고르게)
  const printFailed = usePrintFailed(event ? 'idle' : printer.state) // COLOR!(수원)는 예전 그대로
  const { print } = printer
  const donePress = useDonePress(ctx.requestHome)
  const sent = useRef(false)
  useEffect(() => { if (!sent.current && printed) { sent.current = true; void print() } }, [print, printed])
  useEffect(() => { if (link) { markShot({ downloaded: true }); setDirty(false) } }, [link, markShot, setDirty])
  // COLOR! — 인쇄를 보냈고 QR 도 떴으면(또는 못 받았으면) AUTO_HOME_S 초 뒤 저절로 처음으로(2026-12-17 사용자).
  // 인쇄가 안 됐으면 세지 않는다 — 직원을 부를 시간을 두고 공통 무입력 안내창에 맡긴다. 세는 동안은 그 안내창이 겹쳐 뜨지 않게 stay
  const autoOn = event && printer.state === 'sent' && (!!link || failed)
  const auto = useAutoGo(autoOn, AUTO_HOME_S, ctx.home, ctx.stay)
  return (
    <Panel
      wide className="tn-save" mark="인화 · 저장" say={printFailed ? undefined : `${event ? '결과지가' : '사진이'} 나오고 있어요.\n오늘 찾은 색, 꼭 입어 보세요!`}
      actions={<button type="button" className={`pg-btn tn-go${event ? ' cm-auto-go' : ''}`} onClick={event ? ctx.requestHome : donePress}><Home size={20} /><span>완료 · 처음으로</span>{autoOn && <AutoRing {...auto} seconds={AUTO_HOME_S} label="처음 화면으로 돌아가요" />}</button>}
    >
      <div className="tn-sheet" data-land={isLandscape(design) || undefined}><img src={printed ?? sheet} alt="인화될 사진" /></div>
      <div className="tn-side">
        <PrintCard printer={printer} label={`${event ? '결과지' : '사진'} 1장 인쇄`} note="4×6 사진" preparing={!printed} />
        <QrCard state={saved} />
      </div>
      <div className="pg-print-area" aria-hidden="true"><img src={printed ?? sheet} alt="" /></div>
    </Panel>
  )
}
