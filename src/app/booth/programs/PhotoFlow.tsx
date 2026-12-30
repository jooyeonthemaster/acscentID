'use client'

// 사진 프로그램 12종 흐름 — 촬영(또는 휴대폰 사진) → 옵션 → AI 생성(/api/photobooth/program) → 결과(인화 디자인 2종) → 저장(QR·인쇄).
// 생성 실패 때는 찍은 사진·고른 옵션을 그대로 두고 다시 만들기 / 스타일 바꾸기를 준다.

import { GUIDED_PHOTO } from './IdolSay'
import { AlertTriangle, Camera, CameraOff, Check, Download, ImagePlus, Loader2, Printer, RefreshCw, RotateCcw, Smartphone, Sparkles, Timer, UserRound, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { defaultChoices, optionOf, type ProgramId, type ProgramOptionGroup } from '@/lib/booth/programs/catalog'
import { PICK_MODE } from '@/lib/booth/modes'
import { countFaces } from '@/lib/booth/face-detect'
import { CANON_EDGE, useCamera } from './use-camera'
import { resetMirrorUnder, setMirrorUnder } from './mirror-under'
import { keptUrl } from './kept-files'
import { toRequestJpeg, useAlbum, type FlowCtx } from './flow'
import { loadCanvasFonts } from './fonts'
import { loadPrintArt, renderProgramPrint, type PrintInput } from './print-designs'
import { renderDreamPrints } from './dream-print'
import { fgWithPrintQr } from '@/lib/funground/fg-card'
import { fgStickerWithin } from '@/lib/funground/fg-sticker'
import { friendlyError, photoKeepLabel, savePhoto, type SavedLink } from './save'
import { composeMoveIn, preloadMoveIn } from './movein-composite'
import { finishMoveIn } from './movein-blend'
import { POLICY_CONSENT } from '@/lib/booth/programs/housing-policy'
import { PrintCard, QrCard, useDonePress, usePrint, useSavedLink } from './SavePanel'
import { Creative, Modal, OptionGroups, PanelHead, Progress, Split, Stages, useElapsed, usePlain } from './ui'
import { loadImage } from './video'
import { FUNGROUND_SITE, fungroundWebcamOnly, isFungroundSite } from '@/lib/funground/demo'
import { FgeOptions, FgeResult, useFgEditorial, type FgeArt } from './funground-editorial'
import { FgPrintOverlay, type FgSheetMode } from '@/components/funground/FgResultSheet'
import { FG_DEVICE_MAKES, FG_MIN_LOADING_MS } from '@/lib/funground/demo'
import { fgInstalledHere } from '@/lib/funground/device-events'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { HousingAsk, HousingCapture, HousingMaking, HousingResult, HousingSave } from './HousingScreens'
import { HAND_STATE_TEXT, HandTrack, PalmGuide, type HandState } from './hand-track'
import { FACE_STATE_TEXT, FaceTrack, type FaceState } from './face-track'
import { robotVoice } from './robot-voice'
import { FgAutoHint, framePerson, useFgAutoShot } from '@/components/funground/FgAutoShot'
import { useFgSettings } from '@/lib/funground/device-settings'
import { loadVision } from '@/app/kiosk/experience/kx-vision'
import { fgSay, useFgCountSound } from '@/components/funground/fg-sound'
import { FgAutoPrintBar } from '@/components/funground/FgAutoPrint'
import { FG_SHOT_COUNT_S, useFgAutoPrint, useFgHomeAfterPrint } from '@/lib/funground/device-settings'

type Step = 'capture' | 'options' | 'generating' | 'result' | 'save'
type Shot = HTMLCanvasElement | HTMLImageElement

/** 얼굴 수를 4초까지만 기다린다(펀그라운드) — 모델이 늦거나 멈추면 -1(못 셈). 기기 성능 · 인터넷 때문에 손님이 멈춰 서지 않게 */
const countFacesSoon = (shot: Shot) => Promise.race([countFaces(shot), new Promise<number>((resolve) => window.setTimeout(() => resolve(-1), 4000))])
const groupWarning = (faces: number) => faces === 0 ? '얼굴이 보이지 않아요. 모두 화면에 들어오게 다시 찍는 걸 권해요.' : faces > 4 ? `얼굴이 ${faces}명 보여요. 4명까지 가장 잘 나와요.` : null

const shotUrl = (shot: Shot) => (shot instanceof HTMLCanvasElement ? shot.toDataURL('image/jpeg', 0.85) : shot.src)

/** IDOL! 영상판 손님 한 명이 만들 수 있는 수 — 서버의 IDOL_TICKET_USES(idol-generate.ts)와 같게 */
const IDOL_MAKES = 2
/** 셋 중 고르기 행사 IDOL! — 나이는 손님이 직접 고른다(고르기 전에는 만들기를 누를 수 없다). 19세 미만은 얼굴 · 옷을 그대로 두고 배경 · 조명만 바꾼다(서버 idol-event.ts) */
const AGE_GROUP: ProgramOptionGroup = { id: 'age', label: '나이', look: 'chips', options: [{ id: 'adult', label: '만 19세 이상' }, { id: 'minor', label: '만 19세 미만' }] }
const MINOR_ONLY: ProgramOptionGroup = { ...AGE_GROUP, options: AGE_GROUP.options.slice(1) }
/** 가장 큰 얼굴의 가로 자리(0~1) — 서버가 19세 미만 사진을 2:3 으로 자를 때 얼굴이 가운데 오게(옆에 선 손님 · 휴대폰 가로 사진). 못 찾으면 사진 가운데 */
async function faceAcross(shot: Shot): Promise<number | undefined> {
  try {
    const engine = await Promise.race([loadVision('faces'), new Promise<null>((resolve) => { window.setTimeout(() => resolve(null), 4000) })])
    if (!engine) return undefined
    const w = shot instanceof HTMLImageElement ? shot.naturalWidth : shot.width, h = shot instanceof HTMLImageElement ? shot.naturalHeight : shot.height, k = Math.min(1, 640 / Math.max(w, h))
    const c = document.createElement('canvas'); c.width = Math.round(w * k); c.height = Math.round(h * k)
    c.getContext('2d')!.drawImage(shot, 0, 0, c.width, c.height)
    const main = engine.detect(c).faceLandmarks.sort((a, b) => (b[152].y - b[10].y) - (a[152].y - a[10].y))[0]
    return main && (main[234].x + main[454].x) / 2
  } catch { return undefined }
}

export function PhotoFlow({ ctx }: { ctx: FlowCtx }) {
  const { program } = ctx
  const need = program.capture.shots
  const [step, setStep] = useState<Step>('capture')
  const [shots, setShots] = useState<(Shot | null)[]>(() => Array(need).fill(null))
  const [shotUrls, setShotUrls] = useState<(string | null)[]>(() => Array(need).fill(null))
  const [choices, setChoices] = useState(() => defaultChoices(program))
  const [result, setResult] = useState<{ image: HTMLImageElement; prints: [string, string]; comment?: string; withQr?: (url: string) => Promise<[string, string]> } | null>(null)
  const [design, setDesign] = useState<0 | 1>(0)
  /** DREAM!(펀그라운드) 인쇄본 — 폰 저장 주소 QR 을 왼쪽 아래에 넣어 다시 그린 고른 디자인(2026-12-08) */
  const printWithQr = useMemo(() => {
    const draw = result?.withQr
    return draw ? (url: string) => draw(url).then((p) => p[design]) : undefined
  }, [result, design])
  // 펀그라운드 데모(DREAM!)의 에디토리얼 화면(funground-editorial.tsx) — 아니면 null, 아래 화면은 모두 예전 그대로
  const fge = useFgEditorial(program)
  // MOVE IN! 은 기기 안에서 사람을 오려 집 배경에 얹는다(movein-composite.ts) — 오리기 모델 · 배경을 미리 받아 둔다
  useEffect(() => { if (program.id === 'housing-movein') preloadMoveIn() }, [program.id])
  // 펀그라운드 영상판(DREAM!) — 단계가 바뀌면 길잡이 장면을 옮긴다(ProgramApp 의 FgVideo)
  const onStep = ctx.onStep
  useEffect(() => { onStep?.(step) }, [onStep, step])
  // 영상판(IDOL! — VIDEO_PLANS['idol-makeup'])이면 단계마다 영상 장면을 옮긴다(ProgramApp 의 VideoStage). 계획이 없으면 report 가 없어 아무 일 없다
  const report = ctx.report
  useEffect(() => { report?.(step, null) }, [report, step])
  /** IDOL! 영상판(2026-12-23 어사이드 점검 A3) — 결과에서 「인화하기」를 누르면 받기 화면에 오자마자 인쇄(TONE! · SKIN! 처럼). 단추 말도 「인화」 · 「다시 찍기」 · 「콘셉트 바꾸기」로 */
  const idolVideo = Boolean(report) && program.id === 'idol-makeup'
  /** 길잡이 영상판(IDOL! · ERA! · FAMILY!) — 단추 말 · 바로 인화는 같게, 만들기 두 번 제한은 IDOL! 만(표가 그렇다) */
  const guided = Boolean(report) && GUIDED_PHOTO.has(program.id)
  /** 펀그라운드 브라우저 — 인쇄 · QR 을 같은 창(FgPrintOverlay)으로 */
  const [fgSheet, setFgSheet] = useState<FgSheetMode | null>(null)
  const openFgSheet = (mode: FgSheetMode) => { setFgSheet(mode); ctx.markShot(mode === 'print' ? { printed: true } : { downloaded: true }) }
  /** 펀그라운드 — 이 손님의 만들기 실패 수. 한 번 만들 때마다 AI 비용이 들어 다시 만들기는 두 번까지(2026-12-17 사용자 결정) */
  const [fails, setFails] = useState(0)
  /** 별내 설치 기기 — 이 손님이 AI 그림을 만들려 한 수(성공 · 실패 모두). FG_DEVICE_MAKES(10) 를 다 쓰면 다시 만들기 · 스타일 변경 · 다시 찍기를 숨긴다(2026-12-23) */
  const [made, setMade] = useState(0)
  const deviceMakes = useMemo(() => (fgInstalledHere() ? FG_DEVICE_MAKES : null), [])
  /** IDOL! 영상판 — 표 하나로 두 번까지 만든다(idol-generate.ts IDOL_TICKET_USES). 다 쓴 뒤에 더 누르면 오류만 나와서 단추를 숨긴다(2026-12-24) */
  const makes = deviceMakes ?? (idolVideo ? IDOL_MAKES : null)
  const canMakeMore = makes === null || made < makes
  const askAge = program.id === 'idol-makeup' && ctx.show === PICK_MODE
  /** 19세 미만으로 만든 사진은 그 답을 지킨다 — 결과를 본 뒤 「콘셉트 바꾸기」에서 나이만 바꿔 누르지 않게. 새로 찍으면 다시 묻는다 */
  const [minorShot, setMinorShot] = useState(false)
  /** 에디토리얼 결과 화면의 「인쇄하기」로 저장 화면에 왔는가 — 오자마자 인쇄(펀그라운드 브라우저는 인쇄 미리보기 창) */
  const [printNow, setPrintNow] = useState(false)

  // ctx 의 함수는 화면 틀의 상태 설정 함수라 바뀌지 않는다 — ctx 객체(매번 새로 만듦)가 아니라 함수에 묶는다
  const { setStep: showStep, setDirty } = ctx
  // 위 막대 단계 — 에디토리얼은 시작 · 하기 · 결과 세 묶음(촬영 · 고르기 · 만드는 중 = 02, 결과 · 저장 = 03)
  useEffect(() => {
    showStep(fge ? (step === 'result' || step === 'save' ? 3 : 2) : step === 'capture' ? 1 : step === 'options' ? 2 : 3)
  }, [step, showStep, fge])
  useEffect(() => { setDirty(step !== 'capture' || shots.some(Boolean)) }, [step, shots, setDirty])

  const setShot = (i: number, shot: Shot | null) => {
    setShots((list) => list.map((s, j) => (j === i ? shot : s)))
    setShotUrls((list) => list.map((s, j) => (j === i ? (shot ? shotUrl(shot) : null) : s)))
    // 나이는 그 사진의 답이다 — 다시 찍을 때 다른 사람(부모 · 아이)이 설 수 있어 비우고 다시 묻는다
    if (askAge) { setMinorShot(false); setChoices((c) => Object.fromEntries(Object.entries(c).filter(([g]) => g !== 'age'))) }
  }

  const labels = useMemo(
    () => Object.fromEntries(program.options.groups.map((g) => [g.id, optionOf(program, g.id, choices[g.id])?.label ?? ''])),
    [program, choices],
  )
  // 펀그라운드 DREAM! 자동 인쇄(이 기기 설정, 2026-12-21) — 결과가 나오고 N초 손대지 않으면 「인쇄하기」와 같이(설치 기기는 저장 화면에서 바로 인쇄)
  const fgPrint = () => (fge && !getBoothShell() ? openFgSheet('print') : (setPrintNow(true), setStep('save')))
  const fgAutoPrint = useFgAutoPrint({ ready: step === 'result' && !!result && !!fge, paused: fgSheet !== null, resultKey: result?.image.src ?? null, onPrint: fgPrint })

  return (
    <>
      {step === 'capture' && (program.id === 'housing-movein'
        // MOVE IN! 만 — 화면 가득 거울 카메라 촬영 화면(2026-12-08 2차, HousingScreens.tsx). 다른 프로그램은 그대로
        ? <HousingCapture ctx={ctx} shot={shots[0]} shotUrl={shotUrls[0]} setShot={(s) => setShot(0, s)} onNext={() => setStep('options')} />
        : <CaptureStep ctx={ctx} shots={shots} shotUrls={shotUrls} setShot={setShot} onNext={() => setStep('options')} fge={fge} />
      )}
      {step === 'options' && fge && (
        <FgeOptions
          program={program} art={fge} shotUrl={shotUrls[0]} choices={choices}
          onChange={(g, o) => setChoices((c) => ({ ...c, [g]: o }))}
          onRetake={() => setStep('capture')} onGo={() => setStep('generating')}
        />
      )}
      {/* MOVE IN! — 고르기 · 만드는 중 · 결과도 새 틀(2026-12-08 3차, HousingScreens.tsx) */}
      {step === 'options' && !fge && program.id === 'housing-movein' && (
        <HousingAsk
          ctx={ctx} step={2} title={program.options.title} sub="고른 집 배경에 모두를 그대로 옮겨요" look="tile"
          items={program.options.groups[0].options.map((o) => ({ id: o.id, label: o.label, sub: o.sub, image: o.image }))}
          picked={choices.home} onPick={(id) => setChoices((c) => ({ ...c, home: id }))}
          back="다시 찍기" onBack={() => setStep('capture')} next="이 집으로 입주" onNext={() => setStep('generating')}
        />
      )}
      {step === 'options' && !fge && program.id !== 'housing-movein' && (
        <Split
          className="pg-options"
          visual={<ShotsVisual urls={shotUrls} program={program.id} />}
        >
          <PanelHead title={program.options.title} sub={program.options.sub} />
          <OptionGroups groups={askAge ? [...program.options.groups, minorShot ? MINOR_ONLY : AGE_GROUP] : program.options.groups} choices={choices} onChange={(g, o) => setChoices((c) => ({ ...c, [g]: o }))} />
          {askAge && <p className="id-age">{minorShot ? '이 사진은 배경과 조명만 바꿔요. 나이를 바꾸려면 다시 찍어 주세요.' : '만 19세 미만은 얼굴과 옷을 그대로 두고 배경과 조명만 바꿔요.'}</p>}
          <Creative text={program.creative} keep={program.id === 'future-family'} />
          <div className="pg-actions">
            <button type="button" className="pg-btn pg-btn--line" onClick={() => setStep('capture')}><RotateCcw size={20} />다시 촬영</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" disabled={askAge && !choices.age} onClick={() => setStep('generating')}>{askAge && !choices.age ? '나이를 골라 주세요' : <>{program.options.cta}<span aria-hidden="true">→</span></>}</button>
          </div>
        </Split>
      )}
      {step === 'generating' && (
        <Generate
          ctx={ctx} shots={shots as Shot[]} shotUrls={shotUrls as string[]} choices={choices} labels={labels}
          onDone={(r) => { setResult(r); setDesign(0); setStep('result'); ctx.onResult() }}
          onStyle={() => setStep('options')}
          fge={fge} onStart={() => { setMade((n) => n + 1); if (choices.age === 'minor') setMinorShot(true) }} onFail={() => setFails((n) => n + 1)}
          canRetry={idolVideo ? canMakeMore : !fge || (deviceMakes === null ? fails <= FG_RETRY_MAX : canMakeMore)}
          onBack={idolVideo && result ? () => setStep('result') : undefined}
        />
      )}
      {step === 'result' && result && fge && <FgAutoPrintBar left={fgAutoPrint.left} onNow={fgAutoPrint.now} onStop={fgAutoPrint.stop} />}
      {step === 'result' && result && fge && (
        <FgeResult
          program={program} art={fge} image={result.image.src} prints={result.prints} comment={result.comment}
          design={design} onDesign={setDesign} label={Object.values(labels)[0] ?? program.name}
          onRetake={() => { setResult(null); shots.forEach((_, i) => setShot(i, null)); setStep('capture') }}
          onStyle={() => setStep('options')} canRemake={canMakeMore}
          onPrint={() => { fgAutoPrint.stop(); fgPrint() }}
          onQr={() => (fge && !getBoothShell() ? openFgSheet('qr') : (setPrintNow(false), setStep('save')))}
        />
      )}
      {/* 펀그라운드 브라우저(프린터 없음) — 6종 같은 인쇄 미리보기 · QR 창(2026-12-08 UX 점검 #5). 설치 기기는 저장 화면에서 바로 인쇄 */}
      {fgSheet && result && (
        <FgPrintOverlay
          program="dream" mode={fgSheet} onClose={() => setFgSheet(null)}
          printable={{ image: result.prints[design], label: '꿈의 직업 사진', fileName: 'funground-dream', printer: 'photo', withQr: printWithQr }}
        />
      )}
      {step === 'result' && result && !fge && program.id === 'housing-movein' && (
        <HousingResult
          ctx={ctx} image={result.prints[design]} title={program.result.title} sub="인화할 디자인을 골라 주세요"
          note={result.comment ? `“${result.comment}”` : undefined}
          designs={result.prints.map((src, i) => ({ src, label: program.designs[i] }))} design={design} onDesign={(i) => setDesign(i as 0 | 1)}
          back="다시 찍기" onBack={() => { setResult(null); shots.forEach((_, i) => setShot(i, null)); setStep('capture') }}
          next="이 디자인으로 인화" onNext={() => setStep('save')}
        />
      )}
      {step === 'result' && result && !fge && program.id !== 'housing-movein' && (
        <Split className="pg-result" visual={<PrintPreview src={result.prints[design]} />}>
          <PanelHead title={program.result.title} sub={program.result.sub} />
          {result.comment && <p className="pg-comment"><span aria-hidden="true">“</span>{result.comment}<span aria-hidden="true">”</span></p>}
          <div className="pg-designs" role="radiogroup" aria-label="디자인">
            {result.prints.map((src, i) => (
              <button key={i} type="button" role="radio" aria-checked={design === i} className="pg-design" onClick={() => setDesign(i as 0 | 1)}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={src} alt="" width={120} height={180} />
                <span>{program.designs[i]}</span>
                {design === i && <i aria-hidden="true"><Check size={16} strokeWidth={3} /></i>}
              </button>
            ))}
          </div>
          <Creative text={program.creative} keep={program.id === 'future-family'} />
          <div className="pg-actions">
            {/* IDOL! — 다시 만들기가 실패하면 돌아올 수 있게 만든 사진은 남겨 둔다 */}
            {(!idolVideo || canMakeMore) && <button type="button" className="pg-btn pg-btn--line" onClick={() => { if (!idolVideo) setResult(null); shots.forEach((_, i) => setShot(i, null)); setStep('capture') }}><Camera size={20} />{guided ? '다시 찍기' : '다시 촬영'}</button>}
            {!program.quiet && (!idolVideo || canMakeMore) && <button type="button" className="pg-btn pg-btn--line" onClick={() => setStep('options')}><Sparkles size={20} />{idolVideo ? '콘셉트 바꾸기' : guided ? '다시 고르기' : '스타일 변경'}</button>}
            {program.quiet && <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setStep('save')}>저장하고 인쇄하기<span aria-hidden="true">→</span></button>}
          </div>
          {!program.quiet && <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={() => setStep('save')}>{guided ? <><Printer size={20} aria-hidden="true" />이 디자인으로 인화하기</> : '저장하고 인쇄하기'}<span aria-hidden="true">→</span></button>}
        </Split>
      )}
      {step === 'save' && result && (program.id === 'housing-movein'
        ? <HousingSave ctx={ctx} image={result.prints[design]} />
        : <SaveStep ctx={ctx} image={result.prints[design]} printNow={fge ? printNow : guided} printWithQr={printWithQr} />)}
    </>
  )
}

function ShotsVisual({ urls, program }: { urls: (string | null)[]; program: string }) {
  return (
    <div className={`pg-shots pg-shots--${urls.length}`} data-program={program}>
      {urls.map((url, i) => (
        <figure key={i} className="pg-photo-frame">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {url && <img src={url} alt={urls.length > 1 ? `${i + 1}번째 사람 사진` : '촬영한 사진'} />}
          {urls.length > 1 && <figcaption>{i === 0 ? '첫 번째 사람' : '두 번째 사람'}</figcaption>}
        </figure>
      ))}
    </div>
  )
}

function PrintPreview({ src }: { src: string }) {
  return (
    <div className="pg-print-preview">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt="인화될 사진" width={600} height={900} />
    </div>
  )
}

// ───────────────────────── 촬영 ─────────────────────────

/** 「이 사진으로」 + 저절로 넘어가기 — seconds 가 지나면 onNext 한 번(누르면 바로). 단추 안 띠가 차오르고 남은 초를 보인다 */
function AutoNextButton({ seconds, onNext }: { seconds: number; onNext: () => void }) {
  const [left, setLeft] = useState(seconds)
  const fired = useRef(false)
  const next = useRef(onNext)
  useEffect(() => { next.current = onNext }, [onNext])
  useEffect(() => {
    const t0 = Date.now()
    const id = window.setInterval(() => {
      const l = Math.max(0, seconds - Math.floor((Date.now() - t0) / 1000))
      setLeft(l)
      if (l === 0 && !fired.current) { fired.current = true; window.clearInterval(id); next.current() }
    }, 200)
    return () => window.clearInterval(id)
  }, [seconds])
  const go = () => { if (fired.current) return; fired.current = true; next.current() }
  return (
    <button type="button" className="pg-btn pg-btn--accent pg-btn--grow pg-btn--auto" onClick={go} style={{ '--auto': `${seconds}s` } as CSSProperties}>
      <span className="pg-auto-fill" aria-hidden="true" />
      이 사진으로<span className="pg-auto-left" aria-label={`${left}초 뒤 저절로 넘어가요`}>{left}</span>
    </button>
  )
}

/** 롯데시네마 사주 + 손금(reading.combo) 촬영 패널 — 2026-12-26 어사이드 검토 B1 · B3 · E2: 단추 줄 하나(왼쪽 뒤로 · 오른쪽 촬영), 확인 화면 제목 · 손 확인 한 줄 · 단추 바꾸기 */
export interface CapturePanel {
  /** 단추 줄 왼쪽 보조 — 「← 생년월일」 · 「← 손 다시」(카드 밖에 떠 있던 뒤로 단추 대신) */
  back?: { label: string; onClick: () => void }
  /** 찍기 전 한 줄(「둘이 함께 서도 돼요」) — 영상판에서도 보인다(PanelHead 설명 줄은 영상판에서 숨는다). 있으면 PanelHead 설명 줄 대신 */
  hint?: ReactNode
  /** 찍은 뒤 제목(「이 손으로 할까요?」) — 있으면 아래 설명 줄은 없다 */
  doneTitle?: string
  /** 찍은 뒤 단추 줄 위 한 줄(손 확인 결과) */
  doneNote?: ReactNode
  /** 찍은 뒤 단추 줄을 통째로(손을 못 찾았을 때 「이대로 할게요 · 다시 찍기」) */
  doneActions?: ReactNode
  /** 거울 전구(영상판 둥근 카메라 둘레) — 카메라 지름의 반을 1로 둔 자리(a 도 · r 배). 얼굴을 찾기 전 빨강, 정면이면 초록(2026-12-28 롯데 사용자) */
  bulbs?: { a: number; r: number }[]
  /** 카메라 · 찍은 사진 · 전구 빛을 영상 밑 겹으로(mirror-under.ts) — 거울 장면 영상이 유리 · 전구 자리만 뚫린 알파 영상이라 서아 손이 카메라 앞에 온다(2026-12-30 롯데 사용자).
   *  켜면 이 칸의 카메라 그림 · 테 · 전구(bulbs)는 숨긴다(lotte-cine.css) — 얼굴 찾기 · 셋둘하나 · 안내는 그대로 */
  under?: boolean
  /** 찍은 뒤 「이 사진으로」를 안 눌러도 이 초가 지나면 저절로 넘어간다 — 단추에 남은 초 · 차오르는 띠(2026-12-28 롯데 사용자 「5초 타이머」) */
  autoNext?: number
  /** 연속 촬영 — 첫 컷 뒤 more 장을 짧게 세며 더 찍고(카메라가 켜진 채), 모두(첫 컷 포함)를 onShots 로 넘긴다. 첫 컷이 이 칸의 사진(2026-12-26 롯데 2×6 필름 — 얼굴 세 컷) */
  burst?: {
    more: number
    onShots: (shots: Shot[]) => void
    /** 안내 말(2026-12-27 롯데 「기습적으로 찍는다 · 안내가 먼저」) — intro 첫 컷 세기 전 · next 다음 컷 · last 마지막 컷.
     *  no = 이번 컷 번호(1 = 들어가기, 2 부터 컷 사이) — 같은 next 라도 두 번째 · 세 번째 목소리를 따로 고른다(2026-12-29 네 컷) */
    say?: (k: BurstCue, no: number) => void
    /** 안내를 띄워 두는 시간(ms) — 그 뒤에 3 · 2 · 1 */
    waits?: Partial<Record<BurstCue, number>>
    /** 둘째 컷부터 세는 수(기본 3) · 한 칸 길이(ms, 기본 1000) — 롯데는 2 · 0.8초(2026-12-29 「세 컷이 너무 느려 답답하다」) */
    count?: number
    step?: number
  }
}

export function CaptureStep({ ctx, shots, shotUrls, setShot, onNext, fge, track, panel }: {
  ctx: FlowCtx
  shots: (Shot | null)[]
  shotUrls: (string | null)[]
  setShot: (i: number, shot: Shot | null) => void
  onNext: () => void
  /** 펀그라운드 에디토리얼(단계 라벨 · 카운트 중 오른쪽 큰 숫자) — 없으면 예전 그대로 */
  fge?: FgeArt | null
  /** 'hand' — 손금: 카메라 위에 손 뼈대를 실시간으로 그리고 패널에 상태 한 줄(hand-track.tsx)
   *  'face' — 관상: 얼굴 선을 실시간으로 그리고, 정면 · 타원 안이면 초록으로(face-track.tsx — 상태는 카메라 칸 아래쪽 한 줄) */
  track?: 'hand' | 'face'
  /** 롯데시네마 사주 + 손금만(CapturePanel) — 넘기지 않으면 예전 그대로 */
  panel?: CapturePanel
}) {
  const { program } = ctx
  const need = program.capture.shots
  const active = shots.findIndex((s) => !s)
  const done = active === -1
  // 펀그라운드 데모(노트북 확인)는 웹캠만 — DSLR 브리지를 찾지 않는다(src/lib/funground/demo.ts fungroundWebcamOnly)
  const [allowDslr] = useState(() => !fungroundWebcamOnly())
  // 롯데(panel)만 라이브뷰 초점을 몇 초마다 다시 잡는다 — 다른 프로그램은 예전 그대로(2026-12-30)
  const camera = useCamera({ enabled: !done, allowDslr, liveAf: Boolean(panel) })
  const [delay, setDelay] = useState<3 | 5>(3)
  /** 부스 영상판(&lab=video — ctx.report 가 있다): 타이머는 3초 고정, 휴대폰 사진 · 촬영하기를 한 줄에(2026-11-18 사용자 지시).
   *  카메라도 오른쪽 패널 안에 — 사주는 영상 속 구리거울, 손금은 둥근 자수틀 안에 카메라가 뜨므로 그대로 둔다 */
  const video = Boolean(ctx.report)
  // 로봇판(ctx.robot)은 관상도 구리거울 안에(robot.css)
  // 사주 + 손금(롯데시네마 — reading.combo)도 손은 자수틀 · 얼굴은 구리거울 안에
  const camInRound = video && (Boolean(ctx.robot) || program.id === 'nh-saju' || program.id === 'nh-palm' || Boolean(program.reading?.combo))
  const camInPanel = video && !camInRound
  const [count, setCount] = useState<number | null>(null)
  const [handState, setHandState] = useState<HandState | null>(null)
  const [faceState, setFaceState] = useState<FaceState | null>(null)
  const { source: camSource, liveRef: camLive, videoRef: camVideo } = camera
  const handSource = useCallback(() => (camSource === 'dslr' ? camLive.current : camVideo.current), [camSource, camLive, camVideo])
  const [flash, setFlash] = useState(false)
  /** 연속 촬영 중 몇 번째 컷인가(panel.burst) — 카메라 위 「2 / 3」 */
  const [burstNo, setBurstNo] = useState<number | null>(null)
  /** 연속 촬영 안내(세기 전) — 이 동안은 큰 숫자 대신 안내 글 */
  const [burstMsg, setBurstMsg] = useState<BurstCue | null>(null)
  /** 연속 촬영에서 방금 찍은 컷들(작은 그림) — 카드의 컷 칸에 바로 들어간다(2026-12-29 롯데 어사이드 3차 4-1 목업 m1) */
  const [burstPics, setBurstPics] = useState<string[]>([])
  // 새해 이야기(reading)는 체크 상자 없이 「촬영하기」를 누르면 동의한 것으로 본다(안내 문구만 둔다, 2026-11-17 사용자 지시 — ANSAN 과 같은 방식)
  /** 주거복지대전 프로그램 — 체크 상자 · 타이머 없이 바로 촬영. 동의 문구는 화면에 내지 않는다(2026-12-07 사용자: 「동의 문구는 싹다 삭제해도 돼」, 버튼도 「촬영하기」) */
  const consentRows = program.kind === 'policy' ? POLICY_CONSENT : program.consent
  const [consent, setConsent] = useState(program.kind === 'reading' || Boolean(consentRows))
  // 펀그라운드 별내 — 체크 상자 없이 「촬영하기」를 누르면 동의한 것으로 본다(안내 한 줄만, 2026-12-08 사용자 지시 · CHEESE! 와 같은 방식)
  // IDOL! 영상판 — 정면을 보면 저절로 찍으니(아래 useFgAutoShot) 체크 상자 대신 안내 한 줄(2026-12-23 사용자 「전부 자동 촬영 기능도 넣어」)
  // ERA! 영상판도 한 사람 · 한 컷이라 같은 방식(2026-12-31). FAMILY! 는 성인 두 사람을 번갈아 찍어 동의 체크 · 단추 그대로
  const idolAuto = video && (program.id === 'idol-makeup' || program.id === 'fashion-time')
  const consentOk = consent || Boolean(fge) || idolAuto
  const [phone, setPhone] = useState(false)
  const [faceWarning, setFaceWarning] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])
  /** 뒤에서 세는 얼굴 수의 차례 — 다시 찍으면 앞 사진의 안내는 버린다 */
  const faceCheck = useRef(0)
  const { setBusy } = ctx
  useEffect(() => { setBusy(count !== null) }, [count, setBusy])

  const shoot = useCallback(() => {
    if (count !== null || camera.state !== 'ready' || !consentOk || done) return
    setError(null)
    // 펀그라운드 — 6종 같이 5초(2026-12-21 사용자 지시)
    const n = fge ? FG_SHOT_COUNT_S : delay
    setCount(n)
    // 연속 촬영 — 먼저 「세 컷을 이어서 찍어요」 안내를 띄우고 말한 뒤에 세기 시작
    const lead = panel?.burst ? (panel.burst.waits?.intro ?? 2500) : 0
    if (panel?.burst) {
      setBurstNo(1); setBurstMsg('intro'); setBurstPics([]); panel.burst.say?.('intro', 1)
      timers.current.push(window.setTimeout(() => setBurstMsg(null), lead))
    }
    for (let i = 1; i <= n; i++) {
      timers.current.push(window.setTimeout(() => setCount(n - i > 0 ? n - i : 0), lead + i * 1000))
    }
    timers.current.push(window.setTimeout(async () => {
      setFlash(true)
      timers.current.push(window.setTimeout(() => setFlash(false), 260))
      try {
        // IDOL! 영상판 — 그 한 명을 찾아 크기를 맞춘다. 화면에 보인 만큼만 쓴다(칸 밖에 선 일행이 AI 메이크업 사진에 같이 들어가지 않게, 2026-12-23)
        const seen = idolAuto ? handSource()?.getBoundingClientRect() : null
        const still = seen ? (await framePerson(await camera.still(CANON_EDGE), { aspect: seen.width / seen.height, head: 0.5 })).pic : await camera.still()
        // 연속 촬영(롯데 얼굴 세 컷) — 카메라가 켜진 채 2초씩 세며 더 찍는다. 다 찍은 뒤에 이 칸을 채운다(채우면 카메라가 꺼진다)
        const burst = panel?.burst
        if (burst && burst.more > 0) {
          const all = [still]
          setBurstPics([thumbOf(still)])
          const wait = (ms: number) => new Promise((r) => window.setTimeout(r, ms))
          for (let k = 0; k < burst.more; k++) {
            // 컷 사이 — 「좋아요! 두 번째 컷」 안내 · 말 → 3 · 2 · 1(기습 촬영처럼 느껴지지 않게, 2026-12-27)
            const cue: BurstCue = k === burst.more - 1 ? 'last' : 'next'
            setBurstNo(k + 2); setBurstMsg(cue); burst.say?.(cue, k + 2)
            await wait(burst.waits?.[cue] ?? 1500)
            setBurstMsg(null)
            for (let c = burst.count ?? 3; c >= 1; c--) { setCount(c); await wait(burst.step ?? 1000) }
            setCount(0); setFlash(true); window.setTimeout(() => setFlash(false), 260)
            const pic = await camera.still()
            all.push(pic)
            setBurstPics((p) => [...p, thumbOf(pic)])
          }
          setBurstNo(null)
          burst.onShots(all)
        }
        setShot(active, still)
        // 펀그라운드 — 얼굴 세기를 기다리지 않고 바로 확인 화면으로. 기다리면 모델이 늦을 때 단추가 숨은 채 멈추고 무입력 복귀도 안 된다(2026-12-17). 안내는 뒤에 붙인다
        if (fge) {
          if (!program.capture.group) return
          const mine = ++faceCheck.current
          void countFacesSoon(still).then((faces) => {
            if (faceCheck.current === mine) setFaceWarning(groupWarning(faces))
          })
          return
        }
        // 두 사람이 한 컷에 서는 웨딩 — 얼굴이 둘 다 보이는지 확인(모델을 못 쓰면 넘어간다)
        if (program.capture.people === 2 && need === 1) {
          const faces = await countFaces(still)
          setFaceWarning(faces >= 0 && faces < 2 ? `얼굴이 ${faces}명만 보여요. 두 분 모두 화면에 들어오게 다시 찍는 걸 권해요.` : null)
        }
        // 여럿이 서는 입주 기념사진 — 얼굴이 없거나 너무 많으면 다시 찍기를 권한다
        if (program.capture.group) {
          const faces = await countFaces(still)
          setFaceWarning(groupWarning(faces))
        }
      } catch (cause) {
        setError(friendlyError(cause, '촬영하지 못했어요.'))
      } finally {
        setCount(null)
        setBurstMsg(null)
      }
    }, lead + n * 1000 + 50))
  }, [count, camera, consentOk, done, delay, active, setShot, program.capture.people, program.capture.group, need, fge, idolAuto, handSource, panel?.burst])

  // 로봇판 자동 촬영(2026-12-09 사용자 지시: 얼굴이 제대로 들어오면 자동으로, 음성으로도 안내) — 얼굴 · 손 상태가 「좋아요」로 1초 이어지면
  // 로봇이 「좋아요, 바로 찍을게요」 하고 3초를 센다(촬영하기를 누른 것과 같다). 로봇이 안내 · 띠 이야기를 하는 동안은 기다렸다가 말이 끝난 뒤부터 1초를 잰다
  // 영상판 관상도 — 정면이 1초 이어지면 3초를 세고 찍는다(2026-12-15 사용자 지시: 버튼을 누르지 않아도 시작). 촬영하기 버튼은 그대로 둔다
  /** 이 기기 「자동 촬영」(관리자 창 · 기기 설정, 기본 켬) */
  const fgSettings = useFgSettings()
  const autoFace = video && program.id === 'nh-face' && track === 'face'
  // 사주 + 손금(롯데시네마 무인 부스, 2026-12-25 사용자 「자동 촬영 활성화」) — 손은 손 추적이 「좋아요」로 1.5초 이어지면 센다(이 기기 「자동 촬영」을 끄면 단추로만).
  //   얼굴은 아래 useFgAutoShot(정면을 보면 — 웃어도 · 둘이어도 찍힌다. 관상 FaceTrack 은 웃음 · 타원 가운데 한 명을 따져 이 프로그램에 맞지 않는다)
  const combo = Boolean(program.reading?.combo)
  const autoHand = combo && track === 'hand' && fgSettings.autoShot
  const comboFace = combo && !track
  const autoState = ctx.robot ? (track === 'face' ? faceState : track === 'hand' ? handState : null) : autoFace ? faceState : autoHand ? handState : null
  const autoReady = autoState === 'ok' && count === null && !done && !phone && camera.state === 'ready' && consentOk
  const { cue, robot } = ctx
  useEffect(() => {
    if (!autoReady) return
    let since = 0
    const id = window.setInterval(() => {
      if (robotVoice.talking) { since = 0; return }
      // 영상판 — 영상이 촬영 장면에 도착해 카메라 패널이 뜬 뒤부터 잰다(도착 전엔 손님이 카메라 · 숫자를 못 본다). 패널이 떠오르는 동안까지 1.5초
      //   사주 + 손금(롯데)은 도착 뒤 2.5초(data-hold)까지 기다린다 — 길잡이 대사를 끝까지 듣게(2026-12-26 어사이드 2차 V2)
      if ((autoFace || (autoHand && video)) && (!document.querySelector('.pg[data-arrived]') || document.querySelector('.pg[data-hold]'))) { since = 0; return }
      since ||= Date.now()
      if (Date.now() - since < (autoFace || autoHand ? 1500 : 1000)) return
      window.clearInterval(id)
      if (robot) cue?.('auto-shot')
      shoot()
    }, 150)
    return () => window.clearInterval(id)
  }, [autoReady, autoFace, autoHand, video, cue, robot, shoot])
  // 펀그라운드(DREAM!) 소리(2026-12-22, fg-sound.ts) — 셋둘하나 · 찰칵, 찍은 사진이 뜨면 길잡이가 「이 사진으로 할까요?」(찰칵 뒤에)
  // 롯데 사주 + 손금도 셋둘하나 똑 · 찰칵 — 세 컷이 언제 찍혔는지 몰라 다음 표정이 늦었다(2026-12-29 어사이드 3차 4-2)
  useFgCountSound(fge || combo ? count : null)
  const askPhoto = Boolean(fge) && done
  useEffect(() => {
    if (!askPhoto) return
    const t = window.setTimeout(() => fgSay('photo-ok'), 450)
    return () => window.clearTimeout(t)
  }, [askPhoto])
  // 펀그라운드(DREAM!) — 정면을 보면 자동으로 센다(2026-12-18, FgAutoShot.tsx). 촬영하기 단추와 같다
  const fgAuto = useFgAutoShot({
    armed: (Boolean(fge) || idolAuto || comboFace) && !ctx.robot && !autoFace && count === null && !done && !phone && camera.state === 'ready' && consentOk,
    source: handSource,
    onShoot: shoot,
    // 롯데 사주 + 손금 얼굴도 한 사람만 — 둘 이상이 카메라 앞에 서면 세지 않는다(2026-12-29 밤 사용자 「한 번에 한 분씩만」)
    solo: idolAuto || comboFace,
    cell: idolAuto,
    // 롯데 사주 + 손금 얼굴 — 도착 뒤 2.5초를 이미 기다린다. 4.2초를 더 기다려 초록 전구 · 「그대로 있으면 찍혀요」 뒤 5초가 멈춘 것 같았다(어사이드 3차 2-2)
    warmupMs: comboFace ? 1000 : undefined,
  })

  // 영상 밑 겹(panel.under) — 카메라 흐름 · 찍은 사진 · 전구 빛을 알린다. 떠나도 사진은 남겨 둔다(지금 조각을 마저 트는 동안 거울에 사진이 남게), 새로 오면 비운다
  const under = Boolean(panel?.under)
  const firstUrl = shotUrls[0] ?? null
  const underBulbs = !done && camera.state === 'ready' && (fgAuto !== null || count !== null) ? (count !== null || fgAuto === 'ok' ? 'ok' : 'wait') : null
  const dslrFlow = useRef<{ canvas: HTMLCanvasElement; stream: MediaStream } | null>(null)
  useEffect(() => {
    if (!under) return
    resetMirrorUnder()
    return () => setMirrorUnder({ stream: null, bulbs: null })
  }, [under])
  useEffect(() => {
    if (!under) return
    let stream: MediaStream | null = null
    if (!done && camera.state === 'ready') {
      if (camera.source === 'dslr') {
        const canvas = camera.liveRef.current
        if (canvas && dslrFlow.current?.canvas !== canvas) dslrFlow.current = { canvas, stream: canvas.captureStream(30) }
        stream = dslrFlow.current?.stream ?? null
      } else stream = camera.stream
    }
    setMirrorUnder({ stream, mirrored: camera.source !== 'dslr', photo: firstUrl, bulbs: underBulbs })
  }, [under, done, camera.state, camera.source, camera.stream, camera.liveRef, firstUrl, underBulbs])

  // 롯데 얼굴 — 둘 이상이 잡히면 서아 목소리 「한 번에 한 분씩만 할 수 있어요」(글은 카메라 아래 줄). 계속 둘이면 8초마다 한 번
  const crowd = comboFace && fgAuto === 'many' && count === null && !done
  useEffect(() => {
    if (!crowd || typeof Audio === 'undefined') return
    const voice = new Audio(keptUrl('/assets/booth-programs/lotte-cine-video/one-at-a-time.mp3'))
    voice.volume = 0.45
    const say = () => { voice.currentTime = 0; void voice.play().catch(() => undefined) }
    say()
    const id = window.setInterval(say, 8000)
    return () => { window.clearInterval(id); voice.pause() }
  }, [crowd])

  const retake = (i: number) => { faceCheck.current += 1; setShot(i, null); setFaceWarning(null) }
  /** 휴대폰에서 받은 사진을 빈 칸부터(빈 칸이 없으면 앞에서부터) 채운다 */
  const fillShots = (pics: HTMLImageElement[]) => {
    const empty = shots.map((s, i) => (!s ? i : -1)).filter((i) => i >= 0)
    const slots = empty.length ? empty : shots.map((_, i) => i)
    slots.forEach((slot, k) => { if (pics[k]) setShot(slot, pics[k]) })
  }

  /** 펀그라운드 — 저장되는 사진 전체(16:9)를 자르지 않고 보인다. 예전엔 칸에 맞춰 양옆이 잘려, 화면에 없던 친구가 사진에는 나왔다(2026-12-17 UX 점검 2차 #2).
   *  카메라를 위로 붙이고 아래 빈 자리에 길잡이 작은 창 · 한 줄 안내 */
  const fgWhole = Boolean(fge) && need === 1
  // 실시간 카메라는 한 요소로 둔다 — 두 사람 차례 촬영에서 칸마다 새 video 를 만들면 두 번째가 재생되지 않았다(2026-10-15 QA)
  const visual = (
    <div className={`pg-capture pg-capture--${need}${fgWhole ? ' pgf-whole' : ''}`} data-under={under || undefined}>
      {Array.from({ length: need }, (_, i) => (
        <figure key={i} className="pg-cam" style={{ gridColumn: i + 1, gridRow: 1 }}>
          {shotUrls[i] ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={shotUrls[i]!} alt="촬영한 사진" />
          ) : i !== active ? (
            <p className="pg-cam-note"><UserRound size={56} aria-hidden="true" />다음 차례</p>
          ) : null}
          {need > 1 && <figcaption>{i === 0 ? '첫 번째 사람' : '두 번째 사람'}{shotUrls[i] ? ' · 완료' : i === active ? ' · 촬영 중' : ''}</figcaption>}
          {/* 영상판은 사진 위 「다시 촬영」 없이 — 패널의 「모두 다시 촬영」 하나로(2026-11-19 사용자 지시: 사주 구리거울 안 버튼 빼기) */}
          {shotUrls[i] && !video && !fge && (
            <button type="button" className="pg-btn pg-btn--chip pg-cam-retake" onClick={() => retake(i)}><RotateCcw size={18} />다시 촬영</button>
          )}
        </figure>
      ))}
      {/* 도착 뒤 기다리는 동안(fgAuto null)은 그리지 않는다 — 빨강이 「얼굴을 못 찾음」으로 읽혔다(어사이드 3차 7번) */}
      {panel?.bulbs && !under && !done && camera.state === 'ready' && (fgAuto !== null || count !== null) && (
        <div className="pg-bulbs" data-state={count !== null || fgAuto === 'ok' ? 'ok' : 'wait'} aria-hidden="true">
          {panel.bulbs.map((b, k) => <i key={k} style={{ left: `${50 + Math.sin((b.a * Math.PI) / 180) * b.r * 50}%`, top: `${50 - Math.cos((b.a * Math.PI) / 180) * b.r * 50}%` }} />)}
        </div>
      )}
      {!done && (
        <div className="pg-cam pg-cam--live" data-live data-hand={track === 'hand' && camera.state === 'ready' ? handState ?? undefined : undefined} data-face={track === 'face' && camera.state === 'ready' ? faceState ?? undefined : undefined} style={{ gridColumn: active + 1, gridRow: 1 }}>
          <video ref={camera.videoRef} muted playsInline autoPlay className="pg-cam-video" hidden={camera.source === 'dslr'} />
          <canvas ref={camera.liveRef} className="pg-cam-video" hidden={camera.source !== 'dslr'} />
          {track === 'hand' && camera.state === 'ready' && <HandTrack source={handSource} mirrored={camera.source !== 'dslr'} onState={setHandState} />}
          {track === 'face' && camera.state === 'ready' && <FaceTrack source={handSource} mirrored={camera.source !== 'dslr'} onState={setFaceState} />}
          {track === 'hand' ? <PalmGuide /> : !idolAuto && <div className={`pg-guide pg-guide--${program.capture.group ? 'group' : program.capture.people === 2 && need === 1 ? 2 : 1}`} aria-hidden="true"><i /><i /></div>}
          {camera.state === 'starting' && <p className="pg-cam-note">카메라를 켜는 중…</p>}
          {/* 영상판 사주는 카메라가 둥근 구리거울 안에 떠서, 이 표시가 거울 속 버튼처럼 보였다 — 그리지 않는다(2026-11-18 사용자 지시) */}
          {camera.state === 'ready' && !camInRound && !(track === 'face' && faceState) && !((fge || idolAuto || comboFace) && (fgAuto || count !== null)) && <p className="pg-cam-ready"><i />카메라 준비 완료</p>}
          {/* 사주 + 손금(롯데)은 카메라 위 알약 대신 카드 안 한 줄(손 촬영과 같은 자리 · 같은 모양, 2026-12-26 어사이드 2차 T6) */}
          {!comboFace && <FgAutoHint state={idolAuto && count === 0 ? 'wait' : fgAuto} />}
          {track === 'face' && camera.state === 'ready' && faceState && count === null && <p className="pg-face-state" data-state={faceState} role="status"><i aria-hidden="true" />{FACE_STATE_TEXT[faceState]}</p>}
          {need > 1 && <p className="pg-cam-turn" data-turn={active + 1}>{active === 0 ? '첫 번째 사람' : '두 번째 사람'} · 촬영 중</p>}
          {panel?.burst && count !== null && <p className="pg-cam-turn pg-cam-burst">{burstNo ?? 1} / {panel.burst.more + 1}</p>}
          {panel?.burst && burstMsg && <BurstNote cue={burstMsg} no={burstNo ?? 1} total={panel.burst.more + 1} />}
          {count !== null && count > 0 && !burstMsg && <b className="pg-count" aria-live="assertive">{count}</b>}
        </div>
      )}
      {fgWhole && (
        <p className="pgf-cam-tip">
          <b>{done ? '이 사진으로 만들어요' : '보이는 그대로 찍혀요'}</b>
          <span>{done ? '모두 잘 나왔는지 확인해 주세요' : '함께 찍는 친구가 모두 들어왔는지 봐 주세요'}</span>
        </p>
      )}
      {flash && <div className="pg-flash" aria-hidden="true" />}
    </div>
  )

  if (camera.state === 'error' && !done) {
    return (
      <Split className="pg-capture-step" visual={<div className="pg-cam pg-cam--off"><CameraOff size={96} aria-hidden="true" /><p>카메라가 연결되지 않았어요</p></div>}>
        <PanelHead title="카메라가 연결되지 않았어요" sub={camera.error ?? '연결을 확인한 뒤 다시 시도해 주세요'} />
        <div className="pg-stack">
          <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={camera.retry}><RefreshCw size={20} />다시 연결하기</button>
          <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={() => setPhone(true)}><ImagePlus size={20} />휴대폰 사진 가져오기</button>
          <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={ctx.home}>처음으로</button>
          <p className="pg-muted">계속 안 되면 직원에게 도움을 요청해 주세요.</p>
        </div>
        {phone && <PhoneSheet ctx={ctx} need={shots.filter((s) => !s).length || need} onClose={() => setPhone(false)} onPhotos={(pics) => { fillShots(pics); setPhone(false) }} />}
      </Split>
    )
  }

  return (
    <Split className={`pg-capture-step${fge && count !== null ? ' pgf-counting' : ''}${camInPanel ? ' pg-capture-step--panel' : ''}${done ? ' pg-capture-step--done' : ''}`} visual={camInPanel ? <div /> : visual}>
      <PanelHead
        title={done ? panel?.doneTitle ?? '사진을 확인해 주세요' : need > 1 ? `${active === 0 ? '첫 번째' : '두 번째'} 사람을 찍어 주세요` : program.capture.title}
        sub={done ? (panel?.doneTitle ? undefined : '마음에 들면 다음으로, 아니면 다시 찍을 수 있어요') : panel?.hint ? undefined : program.capture.hint}
        eyebrow={need > 1 ? `${shots.filter(Boolean).length} / ${need}` : fge ? '02 / 촬영' : undefined}
      />
      {!done && !(panel?.burst && count !== null) && panel?.hint}
      {/* 연속 촬영 — 카드에도 크게: 지금 몇 번째 컷인지 · 안내 · 세는 숫자(카메라 위 글은 작아 잘 안 읽혔다, 2026-12-27) */}
      {panel?.burst && !done && count !== null && <BurstCard cue={burstMsg} no={burstNo ?? 1} total={panel.burst.more + 1} count={count} pics={burstPics} />}
      {/* 펀그라운드 — 큰 숫자만(0 이 되는 순간의 큰 「찰칵」은 뺐다, 2026-12-08 사용자 지시) */}
      {fge && count !== null && <b className="pgf-count" aria-hidden="true">{count || ''}</b>}
      {track === 'hand' && !done && camera.state === 'ready' && handState && <p className="pg-hand-state" data-state={handState} role="status"><i aria-hidden="true" />{HAND_STATE_TEXT[handState]}{autoHand && handState === 'ok' && count === null ? ' · 그대로 있으면 찍혀요' : ''}</p>}
      {comboFace && !done && camera.state === 'ready' && fgAuto && count === null && <p className="pg-hand-state" data-state={fgAuto === 'ok' ? 'ok' : fgAuto === 'many' ? 'bad' : 'wait'} role="status"><i aria-hidden="true" />{fgAuto === 'ok' ? '좋아요, 그대로 있으면 찍혀요' : fgAuto === 'many' ? '한 번에 한 분씩만 할 수 있어요' : '화면을 똑바로 보면 자동으로 찍혀요'}</p>}
      {camInPanel && visual}
      {faceWarning && <p className="pg-warn" role="alert"><AlertTriangle size={18} aria-hidden="true" />{faceWarning}</p>}
      {error && <p className="pg-error-text" role="alert">{error}</p>}
      {!done ? (
        <>
          {/* 펀그라운드 — 타이머 고르기 · 휴대폰 사진 가져오기 없이 「촬영하기」 하나(다른 다섯 프로그램과 같이, 2026-12-08 사용자 지시). 타이머는 3초 */}
          {!video && !consentRows && !fge && !combo && (
            <div className="pg-timer" role="radiogroup" aria-label="타이머">
              {([3, 5] as const).map((s) => (
                <button key={s} type="button" role="radio" aria-checked={delay === s} disabled={count !== null} onClick={() => setDelay(s)}><Timer size={18} />{s}초 타이머</button>
              ))}
            </div>
          )}
          {consentRows ? (
            // 주거복지대전 — 아래 버튼 줄의 「촬영하기」만. 버튼 위 받는 곳 · 보관 안내 한 줄은 2026-12-07 사용자 지시로 뺐다
            //   (문구 데이터 consent · consentLine() 은 검수본 · 시험용으로 남긴다)
            null
          ) : combo ? (
            // 롯데시네마 사주 + 손금 — 동의 · 저장 안내 글을 화면에 내지 않는다(2026-12-26 사용자 「넣지마」)
            null
          ) : program.kind === 'reading' ? (video ? null :
            // 새해 이야기(관상 · 사주 · 손금) — 그림은 만들지 않고 글만 AI 가 쓴다. 사주는 사진을 AI 에 보내지 않는다(카드에만)
            <p className="pg-consent pg-consent--note"><span><b>촬영하기를 누르면</b> 사진 촬영과 AI 새해 이야기 만들기에 동의한 것으로 봐요. {program.reading?.birth ? '사진은 새해 카드에만 들어가고 AI에 보내지 않아요.' : '찍은 사진은 이야기를 쓰는 데만 쓰고 저장하지 않아요.'} 결과 카드는 QR로 받을 때만 7일 보관해요.</span></p>
          ) : idolAuto ? (
            <p className="pg-consent pg-consent--note"><span><b>정면을 보고 찍히거나 촬영하기를 누르면</b> 사진 촬영과 AI {program.id === 'idol-makeup' ? '메이크업 ' : ''}사진 생성에 동의한 것으로 봐요. {ctx.show === PICK_MODE ? '사진은 OpenRouter(미국) · Google(미국) · ByteDance(중국)로 보내 만들기에만 쓰고,' : '찍은 사진은 생성에만 쓰고,'} 저장을 누른 결과만 {photoKeepLabel()} 보관해요.</span></p>
          ) : fge ? (
            <p className="pg-consent pg-consent--note"><span><b>촬영하기를 누르면</b> 사진 촬영과 AI 사진 생성에 동의한 것으로 봐요. 찍은 사진은 생성에만 쓰고, 저장을 누른 결과만 {photoKeepLabel()} 보관해요.</span></p>
          ) : (
            <label className="pg-consent">
              <input type="checkbox" checked={consent} onChange={(e) => setConsent(e.target.checked)} disabled={count !== null} />
              <span><span>사진 촬영과 AI 사진 생성에 동의해요.</span> 찍은 사진은 생성에만 쓰고, 저장을 누른 결과만 {photoKeepLabel()} 보관해요.</span>
            </label>
          )}
          {video || combo ? (
            // 영상판 — 왼쪽 휴대폰 사진 · 오른쪽 촬영하기(앞으로 가는 버튼 자리)
            // 롯데시네마 사주 + 손금 — 기본판도 같은 한 줄, 왼쪽은 뒤로(panel.back). 휴대폰 사진은 카메라가 안 될 때 화면에만(검토 Q7). 세는 동안은 흐린 숫자 대신 「찍는 중…」(E1)
            <div className="pg-actions pg-capture-actions">
              {combo ? panel?.back && (
                <button type="button" className="pg-btn pg-btn--line" onClick={panel.back.onClick} disabled={count !== null}>{panel.back.label}</button>
              ) : (
                <button type="button" className="pg-btn pg-btn--line" onClick={() => setPhone(true)} disabled={count !== null || !consentOk}>
                  <ImagePlus size={20} />휴대폰 사진
                </button>
              )}
              <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" data-counting={combo && count !== null ? '' : undefined} onClick={shoot} disabled={count !== null || camera.state !== 'ready' || !consentOk || crowd}>
                <Camera size={22} />{count !== null ? (combo ? '찍는 중…' : `${count || '찰칵'}…`) : '촬영하기'}
              </button>
            </div>
          ) : consentRows ? (
            // 주거복지대전 — 버튼 줄은 늘 패널 맨 아래, 앞으로 가는 버튼은 오른쪽
            <div className="pg-actions">
              <button type="button" className="pg-btn pg-btn--line" onClick={() => setPhone(true)} disabled={count !== null}><ImagePlus size={20} />휴대폰 사진</button>
              <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={shoot} disabled={count !== null || camera.state !== 'ready'}><Camera size={24} />{count !== null ? `${count || '찰칵'}…` : program.capture.group && !fge ? '함께 촬영하기' : '촬영하기'}</button>
            </div>
          ) : <>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--shoot" onClick={shoot} disabled={count !== null || camera.state !== 'ready' || !consentOk}>
              <Camera size={30} />{count !== null ? `${count || '찰칵'}…` : !fge && ((program.capture.people === 2 && need === 1) || program.capture.group) ? '함께 촬영하기' : '촬영하기'}
            </button>
            {!fge && (
              <button type="button" className="pg-btn pg-btn--line" onClick={() => setPhone(true)} disabled={count !== null || !consentOk}>
                <ImagePlus size={20} />{need > 1 ? '사진 두 장 가져오기' : '휴대폰 사진 가져오기'}
              </button>
            )}
          </>}
          {!consentOk && <p className="pg-muted">촬영하려면 위 동의를 눌러 주세요.</p>}
        </>
      ) : <>
        {panel?.doneNote}
        {panel?.doneActions ?? (
          <div className="pg-actions">
            <button type="button" className="pg-btn pg-btn--line" onClick={() => shots.forEach((_, i) => retake(i))}><RotateCcw size={20} />{fge || ctx.robot || idolAuto || combo ? '다시 찍기' : '모두 다시 촬영'}</button>
            {panel?.autoNext
              ? <AutoNextButton key={panel.autoNext} seconds={panel.autoNext} onNext={onNext} />
              : <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={onNext}>이 사진으로<span aria-hidden="true">→</span></button>}
          </div>
        )}
      </>}
      {phone && (
        <PhoneSheet
          ctx={ctx}
          need={shots.filter((s) => !s).length || need}
          onClose={() => setPhone(false)}
          onPhotos={(pics) => { fillShots(pics); setPhone(false) }}
        />
      )}
    </Split>
  )
}

/** 휴대폰 사진 가져오기 — QR 로 올리면 받아서 빈 칸에 넣는다 */
export function PhoneSheet({ ctx, need, onClose, onPhotos }: { ctx: FlowCtx; need: number; onClose: () => void; onPhotos: (pics: HTMLImageElement[]) => void }) {
  const album = useAlbum(ctx.getTicket, true, `n=${need}&for=photo`)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const ready = album.photos.length >= need
  const take = async () => {
    setLoading(true); setError(null)
    try {
      const pics = await Promise.all(album.photos.slice(-need).map((p) => loadImage(p.url)))
      onPhotos(pics)
    } catch (cause) {
      setError(friendlyError(cause, '사진을 불러오지 못했어요.'))
    } finally {
      setLoading(false)
    }
  }
  // 스티커 셋(TONE! · SKIN! · IDOL! 영상판)은 도움말 창처럼 무대 전체를 덮는다 — 패널 안에 그리면 어두운 막이 패널 네모만큼만 깔렸다(2026-12-23)
  const stage = document.querySelector('.pg[data-sticker] .pg-stage')
  const sheet = (
    <Modal label="휴대폰 사진 가져오기" onClose={onClose}>
      <h3>휴대폰 사진 가져오기</h3>
      <p>휴대폰 카메라로 QR을 찍고 사진 {need}장을 올려 주세요.</p>
      <div className="pg-sheet-qr">
        {album.qr ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={album.qr} alt="사진 올리기 QR" width={220} height={220} />
        ) : album.status === 'error' ? <AlertTriangle size={48} /> : <span className="pg-spin-box" aria-busy="true" />}
        <div>
          <b>{album.photos.length} / {need}장 받음</b>
          {album.status === 'error' && <p className="pg-error-text">{album.error}</p>}
          {album.status === 'expired' && <button type="button" className="pg-btn pg-btn--line" onClick={album.reissue}>QR 다시 받기</button>}
          {error && <p className="pg-error-text">{error}</p>}
        </div>
      </div>
      <div className="pg-actions">
        <button type="button" className="pg-btn pg-btn--line" onClick={onClose}>닫기</button>
        <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" disabled={!ready || loading} onClick={() => void take()}>{loading ? '불러오는 중…' : '이 사진으로'}</button>
      </div>
    </Modal>
  )
  return stage ? createPortal(sheet, stage) : sheet
}

// ───────────────────────── 생성 ─────────────────────────

/** 펀그라운드 — 실패했을 때 「다시 만들기」를 할 수 있는 횟수 */
const FG_RETRY_MAX = 2

function Generate({ ctx, shots, shotUrls, choices, labels, onDone, onStyle, fge, onStart, onFail, canRetry = true, onBack }: {
  ctx: FlowCtx
  shots: Shot[]
  shotUrls: string[]
  choices: Record<string, string>
  labels: Record<string, string>
  onDone: (r: { image: HTMLImageElement; prints: [string, string]; comment?: string; withQr?: (url: string) => Promise<[string, string]> }) => void
  onStyle: () => void
  fge?: FgeArt | null
  /** 만들기에 실패할 때마다(펀그라운드가 횟수를 센다) */
  /** 만들기를 시작할 때마다(별내 설치 기기가 손님당 만든 수를 센다) */
  onStart?: () => void
  onFail?: () => void
  canRetry?: boolean
  /** 앞서 만든 사진이 있으면 — 실패 화면에서 그 사진으로 돌아가기 */
  onBack?: () => void
}) {
  const { program } = ctx
  const [stage, setStage] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const elapsed = useElapsed(!error)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const failRef = useRef(onFail)
  failRef.current = onFail
  const startRef = useRef(onStart)
  startRef.current = onStart
  // 펀그라운드 영상판 — 실패하면 길잡이 말도 바꾼다(FgVideo stepLines.error, 2026-12-17 UX 점검 2차 #12)
  const { onStep } = ctx
  useEffect(() => { onStep?.(error ? 'error' : 'generating') }, [onStep, error])

  useEffect(() => {
    const abort = new AbortController()
    // IDOL! 은 표를 받은 뒤에 센다 — 인터넷이 끊겨 서버까지 못 간 시도는 두 번에 넣지 않는다
    const countLater = program.id === 'idol-makeup' && !fge
    if (!countLater) startRef.current?.()
    ctx.setBusy(true)
    setError(null); setStage(0)
    // 펀그라운드 — 만드는 화면을 일부러 최소 10초(2026-12-08 사용자 지시: 6종 모두, 너무 빨리 끝나면 제대로 만들었는지 미덥다)
    const started = Date.now()
    // 서버는 120초 안에 답한다 — 그보다 오래 아무 답이 없으면(멈춘 인터넷) 오류 화면으로
    const late = new AbortController()
    let lateTimer = 0
    abort.signal.addEventListener('abort', () => late.abort())
    ;(async () => {
      try {
        // MOVE IN!(2026-12-07 사용자 결정 1안) — AI 가 사람을 다시 그리지 않게, 찍은 사진에서 사람만 오려 고른 집 배경에 얹은 사진을 보낸다.
        //   서버는 그림을 새로 만들지 않고 이 사진으로 한 줄 축하만 쓴다(program 라우트 COMPOSITE_PROGRAMS)
        const photos = program.id === 'housing-movein'
          ? [await composeMoveIn(toRequestJpeg(shots[0], 2000), choices.home)] // 오릴 사진은 크게(부스 DSLR 은 해상도가 넉넉하다)
          : shots.map((s) => toRequestJpeg(s))
        // DREAM!(펀그라운드 A안) — 인화물 앞에 붙일 AI 캐릭터 스티커를 꿈 사진과 함께 만든다(src/lib/funground/fg-sticker.ts, 실패하면 오린 사진)
        const dreamCard = program.id === 'dream' && isFungroundSite()
        const sticker = dreamCard ? fgStickerWithin(photos[0], 'ai', 90_000) : Promise.resolve(null)
        // 여럿 프로그램은 얼굴 수도 보낸다 — DRAW! 캐리커처는 혼자면 세로, 여럿이면 가로 그림(촬영 때 센 결과가 남아 있어 바로 나온다, 못 세면 -1)
        const people = program.capture.group ? await (isFungroundSite() ? countFacesSoon(shots[0]) : countFaces(shots[0])) : undefined
        const faceX = choices.age ? await faceAcross(shots[0]) : undefined
        setStage(1)
        const ticket = await ctx.getTicket()
        if (countLater && !abort.signal.aborted) startRef.current?.()
        lateTimer = window.setTimeout(() => late.abort(), 135_000)
        const res = await fetch('/api/photobooth/program', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: late.signal,
          // 펀그라운드 데모(주소 site=funground)면 표시를 같이 보낸다 — 서버가 펀그라운드 모델 표(Seedream 먼저)로 만든다(src/lib/booth/image-models.ts)
          // MOVE IN!(2026-12-09) — 찍은 원본도 보낸다: 서버가 합성을 AI 로 「그 자리에서 찍은 사진」처럼 다시 찍는다(blend)
          body: JSON.stringify({ ticket, program: program.id, choices, photos, people, show: ctx.show, ...(choices.age ? { adult: choices.age === 'adult', faceX } : {}), ...(program.id === 'housing-movein' ? { webcam: toRequestJpeg(shots[0], 1280) } : {}), ...(isFungroundSite() ? { site: FUNGROUND_SITE } : {}) }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || typeof data.image !== 'string') throw new Error(data.error || `AI 사진을 만들지 못했어요 (${res.status}).`)
        // MOVE IN! — 다시 찍은 사진에 원본 얼굴 세부를 덮는다. 구도 · 얼굴이 어긋나면 합성 그대로(movein-blend.ts)
        if (program.id === 'housing-movein' && typeof data.blend === 'string') data.image = await finishMoveIn(data.image, data.blend)
        setStage(2)
        const [image] = await Promise.all([loadImage(data.image), loadCanvasFonts(), loadPrintArt(program)])
        const original = shots[0]
        // 코멘트(주거복지대전 제안서 '코멘트 및 사진 인쇄') — 있으면 결과 화면과 인화물에
        const comment = typeof data.comment === 'string' ? data.comment : undefined
        const input: PrintInput = { result: image, original, choices, labels, comment }
        // DREAM! 은 FORTUNE! 카드와 같은 틀(dream-print.ts, 2026-11-26) — 나머지 프로그램은 예전 그대로
        const dreamInput = dreamCard ? { ...input, sticker: await sticker } : null
        const prints: [string, string] = dreamInput
          ? await renderDreamPrints(dreamInput)
          : [renderProgramPrint(program, 0, input), renderProgramPrint(program, 1, input)]
        // 인쇄본은 폰 저장 주소가 나온 뒤 QR 을 넣어 다시 그린다(폰으로 받는 그림은 QR 없는 처음 그림)
        const withQr = dreamInput ? (url: string) => fgWithPrintQr(url, () => renderDreamPrints(dreamInput)) : undefined
        const hold = isFungroundSite() ? FG_MIN_LOADING_MS - (Date.now() - started) : 0
        if (hold > 0) await new Promise((resolve) => window.setTimeout(resolve, hold))
        if (!abort.signal.aborted) doneRef.current({ image, prints, comment, withQr })
      } catch (cause) {
        if (abort.signal.aborted) return
        setError(friendlyError(cause, 'AI 사진을 만들지 못했어요.'))
        failRef.current?.()
      } finally {
        window.clearTimeout(lateTimer)
        // 취소된 요청은 건드리지 않는다 — 뒤늦게 끝나면서 새 요청의 「만드는 중」을 꺼, 무입력으로 처음 화면에 돌아갔다(2026-12-17, 개발 서버에서)
        if (!abort.signal.aborted) ctx.setBusy(false)
      }
    })()
    return () => { abort.abort(); ctx.setBusy(false) }
    // 다시 만들기(attempt)마다 새로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  if (program.id === 'housing-movein') {
    return (
      <HousingMaking
        ctx={ctx} bg={shotUrls[0]} title="새 집에 입주하는 중이에요" sub={program.generating.sub}
        stages={program.generating.stages} active={stage} expect={50}
        error={error} onRetry={() => setAttempt((n) => n + 1)} onRetake={onStyle} retakeLabel="집 다시 고르기"
      />
    )
  }
  if (error) {
    // IDOL! 영상판 — 두 번을 다 썼고 받을 사진도 없다. 처음부터 하면 표를 새로 받는다(작은 설명은 영상판에서 안 보여서 글로 따로)
    const over = !canRetry && !onBack && program.id === 'idol-makeup' && !fge
    return (
      <Split className={`pg-generating pg-generating--error${onBack ? ' pg-generating--keep' : ''}`} visual={<ShotsVisual urls={shotUrls} program={program.id} />}>
        <div className="pg-error-icon" aria-hidden="true"><AlertTriangle size={44} /></div>
        <PanelHead title="잠시 문제가 생겼어요" sub={canRetry ? '촬영한 사진과 선택한 스타일은 그대로예요' : '지금은 사진을 만들 수 없어요. 직원에게 알려 주세요'} />
        <p className="pg-error-text" role="alert">{error}{over && <><br />처음부터 하면 다시 만들 수 있어요. 계속 안 되면 직원에게 알려 주세요.</>}</p>
        <div className="pg-stack">
          {onBack && <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={onBack}><Check size={20} />앞서 만든 사진 받기</button>}
          {canRetry && <button type="button" className={`pg-btn ${onBack ? 'pg-btn--line' : 'pg-btn--accent'} pg-btn--wide`} onClick={() => setAttempt((n) => n + 1)}><RefreshCw size={20} />다시 만들기</button>}
          {canRetry && <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={onStyle}><Sparkles size={20} />{program.id === 'idol-makeup' ? '콘셉트 바꾸기' : '스타일 바꾸기'}</button>}
          <button type="button" className={`pg-btn ${over ? 'pg-btn--accent' : 'pg-btn--line'} pg-btn--wide`} onClick={ctx.home}>{over ? '처음부터 다시 하기' : '체험 마치기'}</button>
        </div>
      </Split>
    )
  }

  return (
    <Split className="pg-generating" visual={<div className="pg-scan"><ShotsVisual urls={shotUrls} program={program.id} /><i aria-hidden="true" /></div>}>
      <PanelHead title={program.generating.title} sub={program.generating.sub} eyebrow={fge ? '02 / 만드는 중' : undefined} />
      <Progress caption={`${elapsed}초 지남 · 보통 20~40초 걸려요`} />
      <Stages labels={program.generating.stages} active={stage} />
      <Creative text={program.creative} keep={program.id === 'future-family'} />
      {/* 펀그라운드는 위 막대 「처음으로」 하나(6종 같게, 2026-12-08 UX 점검 #19) */}
      {!fge && <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={ctx.requestHome}>처음으로</button>}
    </Split>
  )
}

// ───────────────────────── 저장 ─────────────────────────

/** 로봇판 받기 — 인쇄되는 것의 이름 */
const ROBOT_PRINT_LABEL: Partial<Record<ProgramId, string>> = { 'nh-saju': '사주 카드 1장 인쇄', 'nh-face': '관상 감정서 1장 인쇄', 'nh-palm': '손금 감정서 1장 인쇄' }

export function SaveStep({ ctx, image, printNow = false, link, printWithQr, previewPrinted = false }: {
  ctx: FlowCtx
  image: string
  /** 저장 화면 미리보기도 인쇄할 판(QR 넣은 판)으로 — 롯데시네마 사주 + 손금만 켠다(화면 · 인화물 같은 그림) */
  previewPrinted?: boolean
  /** 인쇄본에 폰 저장 QR 을 넣어 다시 그리기(펀그라운드 DREAM!) — 있으면 QR 이 나온 뒤 그 그림을 인쇄 · 미리보기 */
  printWithQr?: (url: string) => Promise<string>
  /** 펀그라운드 에디토리얼 결과 화면의 「인쇄하기」로 왔으면 바로 인쇄(브라우저는 인쇄 미리보기 창) — 그 밖에는 늘 false */
  printNow?: boolean
  /** 폰 저장 주소를 따로 만드는 흐름(주거 처방 — 인화물 QR 과 같은 주소 · 정책 버튼) — 없으면 인화 원판을 올린다 */
  link?: () => Promise<SavedLink>
}) {
  const plain = usePlain()
  const { program } = ctx
  const idolPlain = plain && GUIDED_PHOTO.has(program.id)
  const make = useCallback(async () => link ? link() : savePhoto(await ctx.getTicket(), image), [ctx, image, link])
  const saved = useSavedLink(make, true)
  const [qrPrint, setQrPrint] = useState<{ of: string; image: string } | null>(null)
  const savedLink = saved.link
  useEffect(() => {
    if (!printWithQr || !savedLink) return
    let alive = true
    printWithQr(savedLink.url)
      .then((made) => { if (alive) setQrPrint({ of: savedLink.url, image: made }) })
      .catch((cause) => { console.warn('[booth] QR 인쇄본을 그리지 못했어요:', cause); if (alive) setQrPrint({ of: savedLink.url, image }) })
    return () => { alive = false }
  }, [printWithQr, savedLink, image])
  // QR 판을 기다리는 동안은 인쇄하지 않는다(저장 주소를 못 받으면 QR 없이)
  const printImage = !printWithQr ? image : qrPrint && qrPrint.of === savedLink?.url ? qrPrint.image : saved.error ? image : null
  const printer = usePrint(printImage, () => ctx.markShot({ printed: true }), { check: idolPlain })
  const donePress = useDonePress(ctx.requestHome)
  const { markShot, setDirty } = ctx
  useEffect(() => { if (saved.link) { markShot({ downloaded: true }); setDirty(false) } }, [saved.link, markShot, setDirty])
  // 펀그라운드 데모를 노트북 · 폰 브라우저로 열면(프린터 없음) 인쇄하기 = 인쇄 미리보기 창 + 같은 QR(인쇄 창 대신, 2026-11-14 사용자 지시)
  const [previewOnly] = useState(() => isFungroundSite() && printer.browser)
  const [preview, setPreview] = useState(() => printNow && previewOnly)
  const printedNow = useRef(false)
  // 펀그라운드 설치 기기 — 인쇄를 보내면 몇 초 뒤 시작 화면으로(이 기기 설정 「인쇄 뒤 처음으로」, 2026-12-21)
  const homeAfter = useFgHomeAfterPrint(isFungroundSite() && printer.state === 'sent', ctx.home)
  useEffect(() => {
    // IDOL! 영상판은 부스 앱(프린터)에서만 저절로 인화 — 노트북 · 데모 브라우저에서는 인쇄 창을 저절로 띄우지 않는다
    if (!printNow || printedNow.current || (idolPlain && printer.browser)) return
    if (previewOnly) { printedNow.current = true; markShot({ printed: true }); return }
    if (!printImage) return
    printedNow.current = true
    void printer.print()
    // 저장 화면에 들어올 때 한 번만(인쇄본이 준비되면)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [printImage])
  return (
    <Split className="pg-save" visual={<PrintPreview src={previewPrinted ? printImage ?? image : image} />}>
      <PanelHead title={program.save.title} sub={program.save.sub} />
      <div className="pg-save-cards">
        {/* 로봇판 — QR 을 어떻게 쓰는지 · 무엇이 인쇄되는지 이름에 바로(2026-12-09 검토 R1-14 · R1-25) */}
        {/* IDOL! 영상판 — 손님 말은 「QR로 받기」 · 「인화」(2026-12-23 어사이드 점검 용어표) */}
        <QrCard state={saved} label={isFungroundSite() ? '휴대폰으로 받기' : ctx.robot ? '휴대폰 카메라로 QR을 찍으면 저장돼요' : idolPlain ? 'QR로 받기' : undefined} />
        {previewOnly ? (
          <section className="pg-card pg-print" aria-label="사진 1장 인쇄">
            <Printer size={44} aria-hidden="true" />
            <b>사진 1장 인쇄</b>
            {!plain && <p>4×6 사진 한 장 · 화면과 같은 디자인</p>}
            <button type="button" className="pg-btn pg-btn--line" onClick={() => { setPreview(true); markShot({ printed: true }) }}>인쇄하기</button>
          </section>
        ) : (
          <PrintCard printer={printer} label={ctx.robot ? ROBOT_PRINT_LABEL[program.id] : idolPlain ? '사진 1장 인화' : undefined} action={idolPlain ? '인화하기' : undefined} />
        )}
      </div>
      {/* 다 끝낸 손님에게 「저장하지 않은 결과…」 경고를 띄우지 않는다(펀그라운드, UX 점검 #15) */}
      <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={isFungroundSite() ? ctx.home : idolPlain ? donePress : ctx.requestHome}>완료 · 처음으로{homeAfter.left !== null ? ` (${homeAfter.left})` : ''}</button>
      {preview && (
        <Modal label="인쇄 미리보기" onClose={() => setPreview(false)}>
          <div className="pg-fg-sheet">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img className="pg-fg-sheet-print" src={printImage ?? image} alt="인쇄할 4×6 사진 미리보기" />
            <div className="pg-fg-sheet-side">
              <h3>인쇄 미리보기</h3>
              <p className="pg-muted">설치 기기에서는 「인쇄하기」를 누르면 4×6 사진이 바로 인쇄돼요. 지금은 미리보기로 보여 드려요.</p>
              <div className="pg-fg-sheet-qr">
                {saved.link ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={saved.link.qr} alt="휴대폰 저장 QR" width={180} height={180} />
                ) : saved.error ? (
                  <button type="button" className="pg-btn pg-btn--line" onClick={() => void saved.retry()}><RotateCcw size={18} />다시</button>
                ) : (
                  <Loader2 className="pg-spin" size={40} aria-hidden="true" />
                )}
                <p><b><Smartphone size={18} aria-hidden="true" />휴대폰으로 받기</b>{saved.error ? saved.error : saved.link ? '휴대폰 카메라로 QR을 찍으면 저장할 수 있어요.' : 'QR을 만드는 중이에요…'}</p>
              </div>
              <div className="pg-fg-sheet-actions">
                <a className="pg-btn pg-btn--line" href={printImage ?? image} download={`funground-${program.id}.jpg`}><Download size={18} />이 기기에 저장</a>
                <button type="button" className="pg-btn pg-btn--accent" onClick={() => setPreview(false)}><X size={18} />닫기</button>
              </div>
            </div>
          </div>
        </Modal>
      )}
      <div className="pg-print-area" aria-hidden="true">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={printImage ?? image} alt="" />
      </div>
    </Split>
  )
}


export type BurstCue = 'intro' | 'next' | 'last'
/** 연속 촬영 작은 그림 — 긴 변 360px JPEG(원본 캔버스를 통째로 data: 로 바꾸면 컷 사이가 느려진다) */
function thumbOf(shot: HTMLCanvasElement | HTMLImageElement): string {
  const w = shot instanceof HTMLCanvasElement ? shot.width : shot.naturalWidth
  const h = shot instanceof HTMLCanvasElement ? shot.height : shot.naturalHeight
  const k = Math.min(1, 360 / Math.max(w, h, 1))
  const c = document.createElement('canvas')
  c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k))
  c.getContext('2d')?.drawImage(shot, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.8)
}
const KO_COUNT = ['', '한', '두', '세', '네', '다섯']
const ORD = ['', '첫', '두', '세', '네', '다섯']
const burstText = (cue: BurstCue, no: number, total: number) => cue === 'intro' ? [`${KO_COUNT[total] ?? total} 컷을 이어서 찍어요`, '컷마다 표정을 바꿔 보세요']
  : cue === 'last' ? ['마지막 컷이에요', '가장 마음에 드는 표정으로'] : [`좋아요! ${ORD[no] ?? no} 번째 컷`, '이번엔 다른 표정으로']
/** 연속 촬영 — 카드 안 큰 안내. 안내 중엔 안내 글, 세는 동안엔 「○ 번째 컷」 + 숫자 · 컷 칸(찍은 칸 채움) */
function BurstCard({ cue, no, total, count, pics = [] }: { cue: BurstCue | null; no: number; total: number; count: number; pics?: string[] }) {
  const [title, sub] = cue ? burstText(cue, no, total) : [`${ORD[no] ?? no} 번째 컷`, count > 0 ? '곧 찍어요' : '찰칵!']
  return (
    <div className="pg-burst-card" role="status" aria-live="polite">
      {/* 컷 칸 — 찍힌 컷은 그 칸에 작은 그림으로 바로 들어간다(표정을 바꿀 차례가 말 없이 보이게) */}
      <ol aria-label={`${total}컷 중 ${no}번째`}>{Array.from({ length: total }, (_, k) => (
        <li key={k} data-done={k < no - 1 || undefined} data-now={k === no - 1 || undefined} data-pic={pics[k] ? '' : undefined}>
          {/* eslint-disable-next-line @next/next/no-img-element -- 방금 찍은 컷(data:) */}
          {pics[k] ? <img src={pics[k]} alt="" /> : <span>{k + 1}</span>}
        </li>
      ))}</ol>
      <b key={title}>{title}</b>
      <span>{sub}</span>
      {!cue && count > 0 && <em key={count}>{count}</em>}
    </div>
  )
}
/** 연속 촬영 안내 — 카메라 위 가운데. 점은 찍은 컷(채움) · 남은 컷 */
function BurstNote({ cue, no, total }: { cue: BurstCue; no: number; total: number }) {
  const [title, sub] = burstText(cue, no, total)
  return (
    <div className="pg-burst-note" role="status" aria-live="assertive" key={cue + no}>
      <b>{title}</b>
      <span>{sub}</span>
      <i aria-hidden="true">{Array.from({ length: total }, (_, k) => <em key={k} data-done={k < no - 1 || undefined} data-now={k === no - 1 || undefined} />)}</i>
    </div>
  )
}
