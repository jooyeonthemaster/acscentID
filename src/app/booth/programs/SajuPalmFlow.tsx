'use client'
/* eslint-disable @next/next/no-img-element -- 찍은 사진 · 합성한 data: 원판(최적화할 원격 그림이 아니다) */

// 사주 + 손금 이어 하기(롯데시네마 월드타워 신규관 오픈 lotte-cine-saju-palm, 2026-12-25) — SAJU!(nh-saju) · PALM!(nh-palm)을 한 번에.
//   생년월일 → 손 촬영 → 얼굴 촬영 → 만드는 중 → 결과 → 저장 · 인화
// 기다림을 줄이려고 미리 시작한다:
//   · 생년월일을 넣자마자 사주 글(/api/photobooth/reading — nh-saju 와 같은 엔진 · 10초 넘으면 미리 쓴 문장)
//   · 손 사진을 찍자마자 손 · 손금 재기(palm-scan.ts — 기기 안, AI 없음)
//   · 얼굴 사진을 찍자마자 앞사람 찾기(front-people.ts) → AI 사주 초상(/api/photobooth/portrait — 앞에 선 사람만, 뒷사람은 흐려 보낸다)
//   만드는 중에는 셋을 함께 기다린다 — 보통 초상이 가장 늦다(NH 사주 하나와 같다). 손금 정밀 분석 그림(PalmChart)이 끝날 때까지는 보여 준다.
// 얼굴은 설정(관리자 「이 프로그램 설정」 · 주소 &face=photo)으로 「찍은 사진 그대로」도 된다 — AI 그림 없음, 뒷사람은 흐리게.
// 영상판(video-stage.tsx LOTTE_CINE — 살롱 안내원 서아의 옛 영화관 살롱 조각, 2026-12-26 새 영상, 기기는 늘 · 데모는 &lab=video): 단계마다 장면을 알리고(report), 결과는 막이 걷히는 극장 무대(cine-reveal.tsx).
// 행사 디자인(cine SALON 「살롱 데스티니」 — 크림 초대장 · 새틴 · 브랜드 RED/GOLD)은 lotte-cine.css 하나, 영상은 그대로(2026-12-25).
// 2026-12-26 어사이드 1차 검토(design-review/lotte-cine-review/round-1): 글 줄이기 · 단추 줄 하나(왼쪽 보조 · 오른쪽 주) · 손 확인은 창 대신 카드 안 한 줄 ·
//   저장 화면은 들어오면 바로 인쇄(cine-save.tsx) · 동의 · 저장 안내 글은 화면에 내지 않는다(사용자 결정).
// 결과는 4×6 한 장(saju-palm-print.ts). 휴대폰 QR 페이지(/booth/photo/<token>?v=l)에는 그 한 장 + 자세한 풀이 세 장(사주 카드 · 손금 감정서 · 掌圖).

import { AlertTriangle, Camera, Check, RefreshCw, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { localComboStory, sajuViewOf, type ReadingStory, type SajuView } from '@/lib/booth/programs/reading'
import { palmReportOf, type PalmReport } from '@/lib/booth/programs/palm-reading'
import type { FgBirth } from '@/lib/funground/saju-reading'
import { preloadVision } from '@/app/kiosk/experience/kx-vision'
import { readLotteSettings, type LotteSettings } from '@/lib/booth/lotte-cine/settings'
import { LOTTE_CINE_ID } from '@/lib/booth/lotte-cine/brand'
import { toRequestJpeg, type FlowCtx } from './flow'
import { CaptureStep, type BurstCue } from './PhotoFlow'

/** 분장 거울 전구 열여섯 중 서아에 가리지 않는 열하나 — 장면 그림 s4b-mirror-1080.jpg(2026-12-28 거울을 키운 판)에서 잰 가운데(카메라 반지름 1 기준).
 *  225 · 247.5 · 270 · 291도(왼쪽)는 서아 머리 · 어깨 뒤거나 대기 영상에서 서아가 몸을 기울이면 얼굴에 겹쳐 그리지 않는다.
 *  313.8도도 뺐다 — 서아가 거울 쪽으로 기울 때 이마 위에 얹혔다(2026-12-29 어사이드 3차 7번) */
const MIRROR_BULBS = [
  [358.6, 1.161], [21.3, 1.148], [44.2, 1.134], [67.5, 1.122], [91.1, 1.125], [114.5, 1.141], [137.5, 1.176],
  [159.7, 1.209], [181.1, 1.23], [202.5, 1.226], [336.3, 1.165],
].map(([a, r]) => ({ a, r }))
import { BirthStep } from './ReadingFlow'
import { cutHand, type HandCutout } from './palm-cutout'
import { scanPalm, type PalmScan } from './palm-scan'
import { PALM_ANALYSIS_MS, PalmChart } from './PalmChart'
import { renderPalmPrint } from './palm-print'
import { loadReadingPrintAssets } from './reading-print'
import { loadSajuPrintAssets, renderSajuPrint } from './saju-print'
import { fortuneSentences, loadSajuPalmPrintAssets, renderSajuPalmPrint } from './saju-palm-print'
import { frontBoxOf, frontPeopleSource, readFront, type FrontRead } from './front-people'
import { makeScreenQr, savePhoto, type SavedLink } from './save'
import { PanelHead, Split, Stages, useElapsed } from './ui'
import { CineReveal } from './cine-reveal'
import { CineSave } from './cine-save'
import { loadImage } from './video'
import './palm.css'
import './lotte-cine.css'

type Step = 'birth' | 'palm' | 'face' | 'generating' | 'result' | 'save'
type Shot = HTMLCanvasElement | HTMLImageElement
const shotUrl = (shot: Shot) => (shot instanceof HTMLCanvasElement ? shot.toDataURL('image/jpeg', 0.88) : shot.src)

/** 손 촬영 문구(얼굴 촬영 문구는 catalog capture) — 제목은 한 줄로, 영상판은 카메라가 렌즈(원) 안이라 「원 안에」(2026-12-26 어사이드 2차 T1) */
const palmCapture = (video: boolean): ProgramDef['capture'] => ({
  title: '손바닥을 펴 주세요', hint: video ? '손가락 끝까지 원 안에' : '손가락 끝까지 화면 안에', people: 1, shots: 1,
})
/** 만드는 중 — 남은 초를 이 값에서 센다(화면이 바뀐 때부터 결과가 다 될 때까지 실측 약 20~24초, 2026-12-26 어사이드 2차 T2) */
const MAKE_S = 24
/** 장면을 옮기는 동안 아래 띠 「다음 · ○○」(영상판, 덮개 대신 — 2026-12-26 어사이드 2차 V1 · 사용자 결정) */
const NEXT_LABEL: Record<Step, string> = { birth: '생년월일', palm: '손바닥 촬영', face: '얼굴 촬영', generating: '신년운세 쓰기', result: '운세 보기', save: '사진 받기' }

interface SajuText { story: ReadingStory; saju: SajuView; engine: 'ai' | 'local' }
interface PalmDone { scan: PalmScan; report: PalmReport }

/** 사주 글 — 실패해도 미리 쓴 문장(무인 운영: 손님을 막지 않는다) */
async function requestSaju(ctx: FlowCtx, birth: FgBirth): Promise<SajuText> {
  const local = (): SajuText => { const saju = sajuViewOf(birth); return { story: localComboStory(saju, birth), saju, engine: 'local' } }
  try {
    const ticket = await ctx.getTicket()
    const res = await fetch('/api/photobooth/reading', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ ticket, program: ctx.program.id, birth, facts: {} }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.story) { console.warn('[lotte-cine] 사주 글', res.status, data.error); return local() }
    return { story: data.story as ReadingStory, saju: (data.saju as SajuView | undefined) ?? sajuViewOf(birth), engine: data.engine === 'ai' ? 'ai' : 'local' }
  } catch (error) {
    console.warn('[lotte-cine] 사주 글', error instanceof Error ? error.message : error)
    return local()
  }
}

/** AI 사주 초상 — 앞에 선 사람만(뒷사람은 흐려 보내고, 지시문도 빼라고). 실패하면 null(찍은 사진으로) */
async function requestPortrait(ctx: FlowCtx, shot: Shot, front: Promise<FrontRead | null>): Promise<{ url: string | null; ms: number }> {
  const started = Date.now()
  try {
    const [ticket, read] = await Promise.all([ctx.getTicket(), front])
    const source = frontPeopleSource(shot, read)
    const photo = toRequestJpeg(source, 1024)
    if (source !== shot && source instanceof HTMLCanvasElement) source.width = source.height = 0
    const res = await fetch('/api/photobooth/portrait', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(70_000),
      body: JSON.stringify({ ticket, program: LOTTE_CINE_ID, photo, people: read?.front.length }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || typeof data.image !== 'string') { console.warn('[lotte-cine] 초상', res.status, data.error); return { url: null, ms: Date.now() - started } }
    return { url: data.image as string, ms: Date.now() - started }
  } catch (error) {
    console.warn('[lotte-cine] 초상', error instanceof Error ? error.message : error)
    return { url: null, ms: Date.now() - started }
  }
}

interface Made {
  /** 4×6 원판(QR 없음) — 화면 미리보기 = 폰 저장 */
  print: string
  /** 인쇄본 — QR 을 넣어 다시 그린다 */
  render: (qr: HTMLImageElement | null) => string
  /** 휴대폰 자세한 풀이(s1 사주 카드 · p1 손금 감정서 · p2 掌圖) */
  parts: { part: string; jpeg: string }[]
  story: ReadingStory
  /** 운세 3~4문장(인화 오른쪽 줄과 같은 글) — 상영관 스크린 타이틀 카드에도 */
  fortune: string[]
  saju: SajuView
  palm: PalmReport | null
  portrait: boolean
  engine: 'ai' | 'local'
}

/** 휴대폰 자세한 풀이 한 장 — 방금 올린 사진 토큰에 덧붙인다(/api/photobooth/result group · part) */
async function savePart(ticket: string, jpeg: string, group: string, part: string): Promise<void> {
  const res = await fetch('/api/photobooth/result', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({ ticket, imageBase64: jpeg, site: 'lotte', group, part }),
  })
  if (!res.ok) throw new Error(`풀이 올리기 실패 (${res.status})`)
}

/** 폰 결과 페이지 = 4×6 한 장 + 자세한 풀이(?v=l). 화면 QR 과 인화지 QR 이 같은 주소 */
async function saveWithParts(ticket: string, made: Made): Promise<SavedLink> {
  const saved = await savePhoto(ticket, made.print)
  // 풀이는 사진 뒤에(같은 토큰에 덧붙인다). 못 올려도 사진은 받을 수 있다
  await Promise.all(made.parts.map((p) => savePart(ticket, p.jpeg, saved.token, p.part).catch((e) => console.warn('[lotte-cine]', p.part, e instanceof Error ? e.message : e))))
  const url = `${saved.url}&v=l`
  return { ...saved, url, qr: await makeScreenQr(url) }
}

export function SajuPalmFlow({ ctx }: { ctx: FlowCtx }) {
  const { program } = ctx
  const [settings] = useState<LotteSettings>(() => readLotteSettings())
  const [step, setStep] = useState<Step>('birth')
  const [birth, setBirth] = useState<FgBirth | null>(null)
  const [palmShot, setPalmShot] = useState<{ shot: Shot | null; url: string | null }>({ shot: null, url: null })
  const [faceShot, setFaceShot] = useState<{ shot: Shot | null; url: string | null }>({ shot: null, url: null })
  /** 얼굴 세 컷(연속 촬영) — 2×6 필름 왼쪽 줄(2026-12-26 사용자 「내 얼굴 3장과 손바닥 1장」). 첫 컷 = faceShot */
  const [faces, setFaces] = useState<string[]>([])
  // 얼굴 세 컷 — 찍기 전 「세 컷을 이어서 찍어요」, 컷 사이 「두 번째 컷 · 마지막 컷」을 글과 서아 목소리로 먼저 알린다(2026-12-27 사용자 「기습적으로 찍는다」)
  const sayer = useRef<HTMLAudioElement | null>(null)
  useEffect(() => () => sayer.current?.pause(), [])
  const faceBurst = useMemo(() => ({
    more: 2,
    onShots: (all: Shot[]) => setFaces(all.map(shotUrl)),
    // 2026-12-29 사용자 「세 컷 찍을 때 너무 느려 답답하다」 — 약 17초 → 약 10초.
    //   들어가기 말은 앞 문장 「세 컷을 이어서 찍어요」만(2.5초, 뒤 문장은 화면 글로) · 컷 사이는 안내 1초 남짓 뒤 2 · 1(0.8초씩) — 말 끝이 세기와 살짝 겹친다.
    //   말 길이: 들어가기 2.5초 · 두 번째 2.0초 · 마지막 1.4초
    waits: { intro: 2300, next: 1100, last: 900 },
    count: 2,
    step: 800,
    say: (k: BurstCue) => {
      if (typeof Audio === 'undefined') return
      const a = (sayer.current ??= new Audio())
      a.pause(); a.src = `/assets/booth-programs/lotte-cine-video/burst-${k}.mp3`; a.volume = 0.45
      a.play().catch(() => undefined)
    },
  }), [])
  const [saju, setSaju] = useState<Promise<SajuText> | null>(null)
  const [palmScan, setPalmScan] = useState<Promise<PalmScan | null> | null>(null)
  const [front, setFront] = useState<Promise<FrontRead | null> | null>(null)
  const [portrait, setPortrait] = useState<Promise<{ url: string | null; ms: number }> | null>(null)
  /** 손을 찾았나(손 사진을 찍자마자 잰다) — null 은 재는 중. 못 찾으면 확인 카드에 한 줄 · 단추를 「이대로 할게요 · 다시 찍기」로(창 없이, 검토 E2) */
  const [palmFound, setPalmFound] = useState<boolean | null>(null)
  const palmTurn = useRef(0)
  const [made, setMade] = useState<Made | null>(null)

  // 사진 읽는 도구 · 글꼴을 미리(첫 손님도 기다리지 않게)
  useEffect(() => {
    const stops = [preloadVision('faces'), preloadVision('hand')]
    void loadReadingPrintAssets(program.id); void loadSajuPrintAssets(program.id); void loadSajuPalmPrintAssets()
    return () => stops.forEach((stop) => stop())
  }, [program.id])

  const { setStep: showStep, setDirty, report } = ctx
  /** 영상판 — 장면은 VIDEO_PLANS['lotte-cine-saju-palm'] 의 steps(단계 이름 그대로) */
  const video = Boolean(report)
  /** 손 촬영 화면은 손 문구로 — 촬영 부품(CaptureStep)이 program.capture 를 읽는다 */
  const PALM_CAPTURE = useMemo(() => palmCapture(video), [video])
  const palmCtx = useMemo<FlowCtx>(() => ({ ...ctx, program: { ...program, capture: PALM_CAPTURE } }), [ctx, program, PALM_CAPTURE])
  // 그리기 전에 알린다 — 새 단계 화면이 장면보다 먼저 보이지 않게(ReadingFlow 와 같다)
  useLayoutEffect(() => { report?.(step, null) }, [report, step])
  // ① 생년월일 ② 손 · 얼굴 촬영(만드는 중까지) ③ 카드
  useEffect(() => { showStep(step === 'birth' ? 1 : step === 'result' || step === 'save' ? 3 : 2) }, [step, showStep])
  useEffect(() => { setDirty(step !== 'birth' || Boolean(birth)) }, [step, birth, setDirty])
  // 무입력 시간(45초)은 단계가 바뀔 때마다 새로 — 자동 촬영 · 5초 저절로 넘김은 「손 댄 것」이 아니라, 결과를 읽기 시작한 지 23초 만에
  //   「계속 이용하고 계신가요?」가 결과를 덮었다(2026-12-29 어사이드 3차 2-1). 결과는 상영관에 앉아 영사가 시작될 때(약 8초 뒤) 한 번 더
  const { stay } = ctx
  useEffect(() => {
    stay?.()
    if (step !== 'result') return
    const t = window.setTimeout(() => stay?.(), 8000)
    return () => window.clearTimeout(t)
  }, [step, stay])

  const onBirth = (b: FgBirth) => {
    setBirth(b)
    // 생년월일을 넣자마자 사주 글을 받기 시작한다(손 · 얼굴을 찍는 동안 끝난다)
    setSaju(requestSaju(ctx, b))
    setStep('palm')
  }
  const setPalm = (_: number, shot: Shot | null) => {
    setPalmShot({ shot, url: shot ? shotUrl(shot) : null })
    const turn = ++palmTurn.current
    const scan = shot ? scanPalm(shot).catch((e) => { console.warn('[lotte-cine] 손 재기', e instanceof Error ? e.message : e); return null }) : null
    setPalmScan(scan)
    setPalmFound(null)
    void scan?.then((r) => { if (palmTurn.current === turn) setPalmFound(Boolean(r)) })
  }
  const afterPalm = async () => {
    // 손금은 손이 보여야 — 못 찾으면 카드 안 한 줄로 다시 찍기를 권한다(그래도 「이대로 할게요」로 갈 수 있다)
    if (palmScan && !(await palmScan)) { setPalmFound(false); return }
    setStep('face')
  }
  const setFace = (_: number, shot: Shot | null) => {
    const url = shot ? shotUrl(shot) : null
    if (!shot) setFaces([])
    setFaceShot({ shot, url })
    const read = url ? readFront(url) : null
    setFront(read)
    // 찍자마자 초상을 시작한다(NH 사주와 같다 — 「이 사진으로」를 누르는 동안 그린다). 표 하나로 초상 2장까지, 넘으면 찍은 사진으로
    setPortrait(shot && read && settings.face === 'ai' ? requestPortrait(ctx, shot, read) : null)
  }
  // 결과에서 다시 찍기는 얼굴만 — 손 사진 · 손금은 그대로(다시 찍고 싶은 건 거의 얼굴 사진, 2026-12-26 어사이드 2차 C3)
  const restart = () => { setMade(null); setFace(0, null); setStep('face') }

  return (
    <>
      {step === 'birth' && <BirthStep initial={birth} single={video} lean onBack={ctx.requestHome} onNext={onBirth} />}
      {step === 'palm' && (
        <CaptureStep
          ctx={palmCtx} shots={[palmShot.shot]} shotUrls={[palmShot.url]} setShot={setPalm} onNext={() => void afterPalm()} track="hand"
          panel={{
            back: { label: '← 생년월일', onClick: () => setStep('birth') },
            hint: <p className="pg-sp-hint">{PALM_CAPTURE.hint}</p>,
            // 못 찾았으면 제목이 곧 경고(제목 「이 손으로 할까요?」와 빨간 줄이 서로 다른 말을 하지 않게, 2026-12-26 어사이드 2차 T4)
            doneTitle: palmFound === false ? '손금이 잘 안 보여요' : '이 손으로 할까요?',
            doneNote: palmFound === false
              ? <p className="pg-sp-check" data-state="bad" role="alert"><AlertTriangle size={22} aria-hidden="true" />손가락을 펴고 다시 찍어 주세요</p>
              : <p className="pg-sp-check" data-state={palmFound ? 'ok' : 'wait'} role="status"><Check size={22} aria-hidden="true" />{palmFound ? '손금을 잘 찾았어요' : '손금을 찾는 중…'}</p>,
            doneActions: palmFound === false ? (
              <div className="pg-actions">
                <button type="button" className="pg-btn pg-btn--line" onClick={() => setStep('face')}>이대로 할게요</button>
                <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setPalm(0, null)}><RotateCcw size={20} />다시 찍기</button>
              </div>
            ) : undefined,
            // 손금을 찾았으면 5초 뒤 저절로 얼굴로(2026-12-28 사용자) — 찾는 중 · 못 찾음일 때는 기다린다
            autoNext: palmFound === true ? 5 : undefined,
          }}
        />
      )}
      {step === 'face' && (
        <CaptureStep
          ctx={ctx} shots={[faceShot.shot]} shotUrls={[faceShot.url]} setShot={setFace} onNext={() => setStep('generating')}
          panel={{
            back: { label: '← 손 다시', onClick: () => setStep('palm') },
            hint: <p className="pg-sp-hint">세 컷을 이어서 찍어요 · 컷마다 표정을 바꿔 보세요</p>,
            doneTitle: '이 세 컷으로 할까요?',
            // 세 컷 작은 그림 — 필름에 이 순서로 들어간다
            doneNote: faces.length > 1 ? <div className="cs-faces" aria-label="찍은 세 컷">{faces.map((u, i) => <img key={i} src={u} alt={`${i + 1}번째 컷`} />)}</div> : undefined,
            burst: faceBurst,
            autoNext: 5,
            bulbs: video ? MIRROR_BULBS : undefined,
          }}
        />
      )}
      {step === 'generating' && faceShot.shot && birth && saju && (
        <Generate
          ctx={ctx} faceUrl={faceShot.url!} faceUrls={faces.length ? faces : [faceShot.url!]} palmShot={palmShot.shot} palmUrl={palmShot.url}
          saju={saju} palmScan={palmScan} front={front} portrait={portrait} settings={settings}
          onDone={(m) => { setMade(m); setStep('result'); ctx.onResult() }}
          onBack={() => { setFace(0, null); setStep('face') }}
        />
      )}
      {step === 'result' && made && video && <>
        {/* 내려온 막 — 이동하는 동안 보이고, 결과에 도착해 새틴 막이 걷힐 때 사라진다(book-panel.css pg-book-only · lotte-cine.css) */}
        <Split className="pg-book-only" visual={<div />}>{null}</Split>
        <CineReveal card={made.print} keyword={made.story.keyword} title={made.story.title} lines={made.fortune} onRetake={restart} onPrint={() => setStep('save')} />
      </>}
      {step === 'result' && made && !video && (
        <Split className="pg-result pg-reading-result pg-sp-result" visual={<div className="pg-print-preview"><img src={made.print} alt="인화될 2027 신년운세 사진" width={600} height={900} /></div>}>
          {/* 키워드가 제목(머리말 · 「나의 2027 신년운세 엽서」 · QR 안내 · 「자세히」 줄은 뺐다 — 검토 T4) */}
          <header className="pg-head pg-reading-story">
            <h2>{made.story.keyword}</h2>
            <p>{made.story.title}</p>
          </header>
          <dl className="pg-sp-facts">
            <div><dt>사주</dt><dd>{made.saju.zodiac}띠 · {made.saju.dayMaster.image}</dd></div>
            {made.palm && <div><dt>손금</dt><dd>{plainTitle(made.palm.hero.title)}</dd></div>}
          </dl>
          <div className="pg-actions">
            <button type="button" className="pg-btn pg-btn--line" onClick={restart}><Camera size={20} />얼굴 다시 찍기</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setStep('save')}>사진 받기<span aria-hidden="true">→</span></button>
          </div>
        </Split>
      )}
      {step === 'save' && made && <SaveFor ctx={ctx} made={made} printQr={settings.printQr} />}
      {/* 영상판 — 장면을 옮기는 동안(도착 전) 카드 자리 맨 아래 띠 「다음 · ○○」 + 진행 막대. 단계마다 새로(막대가 처음부터) */}
      {video && <p key={step} className="cs-next" aria-hidden="true"><small>다음</small><b>{NEXT_LABEL[step]}</b><i /></p>}
    </>
  )
}

/** 저장 · 인화 — 폰 주소(사진 + 풀이)를 만들고, 인화지 QR 을 켰으면 그 주소로 QR 을 넣어 다시 그린 것을 인쇄 */
function SaveFor({ ctx, made, printQr }: { ctx: FlowCtx; made: Made; printQr: boolean }) {
  // 같은 결과는 한 번만 올린다(화면이 두 번 그려져도 주소 · 파일이 두 벌 생기지 않게) — 실패하면 다시 시도할 수 있게 비운다
  const once = useRef<{ of: Made; job: Promise<SavedLink> } | null>(null)
  const link = useCallback(() => {
    if (once.current?.of === made) return once.current.job
    const job = (async () => saveWithParts(await ctx.getTicket(), made))()
    once.current = { of: made, job }
    job.catch(() => { if (once.current?.job === job) once.current = null })
    return job
  }, [ctx, made])
  return <CineSave ctx={ctx} made={made} link={link} printQr={printQr} />
}

/** 손금 이름 앞 한자 낱말을 뺀다(「天紋 감정선이 빼어난 손」 → 「감정선이 빼어난 손」, 검토 T2) */
const plainTitle = (title: string) => title.replace(/^[\u4e00-\u9fff]+\s*/, '')

// ───────────────────────── 생성 ─────────────────────────

function Generate({ ctx, faceUrl, faceUrls, palmShot, palmUrl, saju, palmScan, front, portrait, settings, onDone, onBack }: {
  ctx: FlowCtx
  faceUrl: string
  /** 얼굴 세 컷(필름 왼쪽 줄) — 첫 컷 = faceUrl */
  faceUrls: string[]
  palmShot: Shot | null
  palmUrl: string | null
  saju: Promise<SajuText>
  palmScan: Promise<PalmScan | null> | null
  front: Promise<FrontRead | null> | null
  portrait: Promise<{ url: string | null; ms: number }> | null
  settings: LotteSettings
  onDone: (m: Made) => void
  onBack: () => void
}) {
  const { program } = ctx
  const [stage, setStage] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [palm, setPalm] = useState<PalmDone | null>(null)
  const elapsed = useElapsed(!error)
  const doneRef = useRef(onDone)
  doneRef.current = onDone

  useEffect(() => {
    let stop = false
    ctx.setBusy(true)
    setError(null); setStage(0)
    ;(async () => {
      const started = Date.now()
      try {
        // 손금은 대개 이미 끝나 있다(손 사진을 찍자마자 시작) — 바로 정밀 분석 그림을 그린다
        const ps = await (palmScan ?? Promise.resolve(null))
        const palmDone: PalmDone | null = ps ? { scan: ps, report: palmReportOf(ps.measure, Boolean(ps.lines.find((l) => l.id === 'fate')?.present)) } : null
        if (palmDone && !stop) setPalm(palmDone)
        const [text, fr] = await Promise.all([saju, front ?? readFront(faceUrl)])
        if (stop) return
        setStage(1)
        // 초상(가장 늦다) · 글꼴 · 손 오리기를 함께
        const [art, , handCut, faceImage] = await Promise.all([
          portrait ?? Promise.resolve(null),
          Promise.all([loadReadingPrintAssets(program.id), loadSajuPrintAssets(program.id), loadSajuPalmPrintAssets()]),
          palmDone && palmShot ? cutHand(palmShot, palmDone.scan).catch((e) => { console.warn('[lotte-cine] 손 오리기', e instanceof Error ? e.message : e); return null as HandCutout | null }) : Promise.resolve(null),
          loadImage(faceUrl),
        ])
        // 필름 왼쪽 줄 — 세 컷(못 받은 컷은 첫 컷으로) · 손바닥 사진
        const [shots, palmPhoto] = await Promise.all([
          Promise.all(faceUrls.slice(0, 3).map((u) => loadImage(u).catch(() => faceImage))),
          palmUrl ? loadImage(palmUrl).catch(() => null) : Promise.resolve(null),
        ])
        if (stop) return
        setStage(2)
        const painted = art?.url ? await loadImage(art.url).catch(() => null) : null
        // 찍은 사진 그대로(또는 초상을 못 받음) — 뒷사람은 흐리게, 얼굴(들) 가운데로
        const photo = painted ?? frontPeopleSource(faceImage, fr)
        const fb = frontBoxOf(fr)
        const focus = painted ? null : fb ? { x: (fb.x0 + fb.x1) / 2, y: (fb.y0 + fb.y1) / 2 } : null
        const palmInput = palmDone ? { report: palmDone.report, scan: palmDone.scan, cut: handCut } : null
        // 세 컷도 뒷사람은 흐리게 — 손님이 들고 가는 인화물에 모르는 사람 얼굴이 또렷이 남았다(2026-12-29 어사이드 3차 9-1 · 사용자 결정).
        //   앞사람 자리는 첫 컷에서 찾은 것(세 컷은 1~2초 사이라 거의 그대로)
        const strip = (shots.length ? shots : [faceImage]).map((pic) => frontPeopleSource(pic, fr))
        const input = { photo, portrait: Boolean(painted), focus, story: text.story, saju: text.saju, palm: palmInput, shots: strip, palmPhoto }
        const print = renderSajuPalmPrint(program, input)
        // 휴대폰 자세한 풀이 — SAJU! 사주 카드(한지) · PALM! 손금 감정서 · 掌圖 그대로(맨 아래 한 줄은 롯데 띠 문구, nh-awards/brand.ts)
        const parts = [{ part: 's1', jpeg: renderSajuPrint(program, 1, { photo, focus, story: text.story, saju: text.saju, tag: `${text.saju.zodiac}띠 · ${text.saju.dayMaster.gan}(${text.saju.dayMaster.hanja}) 일간`, portrait: Boolean(painted) }) }]
        if (palmInput) parts.push({ part: 'p1', jpeg: renderPalmPrint(program, 0, palmInput) }, { part: 'p2', jpeg: renderPalmPrint(program, 1, palmInput) })
        // 손금 정밀 분석(PalmChart)이 다 지나간 뒤에 결과로 — 손님이 손금이 그어지는 것을 끝까지 본다
        if (palmDone) { const rest = PALM_ANALYSIS_MS - (Date.now() - started); if (rest > 0) await new Promise((r) => window.setTimeout(r, rest)) }
        if (stop) return
        const timing = { total: Date.now() - started, portrait: art?.ms ?? null, painted: Boolean(painted), engine: text.engine, face: settings.face, people: fr ? { front: fr.front.length, back: fr.back.length } : null }
        console.log('[lotte-cine] 결과까지', JSON.stringify(timing))
        ;(window as unknown as { __lotteTiming?: unknown }).__lotteTiming = timing
        doneRef.current({ print, render: (qr) => renderSajuPalmPrint(program, { ...input, qr, more: parts.length }), parts, story: text.story, fortune: fortuneSentences(text.story, palmInput), saju: text.saju, palm: palmDone?.report ?? null, portrait: Boolean(painted), engine: text.engine })
      } catch (cause) {
        if (stop) return
        console.warn('[lotte-cine] 만들기', cause)
        setError(cause instanceof Error ? cause.message : '신년운세 사진을 만들지 못했어요.')
      } finally {
        ctx.setBusy(false)
      }
    })()
    return () => { stop = true; ctx.setBusy(false) }
    // 다시 만들기(attempt)마다 새로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  if (error) {
    return (
      <Split className="pg-generating pg-generating--error" visual={<figure className="pg-photo-frame"><img src={faceUrl} alt="촬영한 사진" /></figure>}>
        <div className="pg-error-icon" aria-hidden="true"><AlertTriangle size={44} /></div>
        <PanelHead title="잠시 문제가 생겼어요" sub="찍은 사진과 생년월일은 그대로예요" />
        <p className="pg-error-text" role="alert">{error}</p>
        <div className="pg-stack">
          <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={() => setAttempt((n) => n + 1)}><RefreshCw size={20} />다시 만들기</button>
          <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={onBack}><RotateCcw size={20} />얼굴 다시 찍기</button>
          <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={ctx.home}>체험 마치기</button>
        </div>
      </Split>
    )
  }
  return (
    // 손금이 그어지는 그림(작은 숫자 · 한자 이름은 lotte-cine.css 가 숨긴다) + 세 칸 진행 + 남은 초(검토 D2 · E5 · 2차 T2). 안내 글 없음
    <Split className="pg-generating pg-sp-generating" visual={<div className="pg-scan"><figure className="pg-photo-frame"><img src={faceUrl} alt="촬영한 사진" /></figure><i aria-hidden="true" /></div>}>
      <PanelHead title={program.generating.title} />
      {palm && palmUrl && <PalmChart scan={palm.scan} photo={palmUrl} report={palm.report} />}
      <div className="pg-sp-progress" role="status" aria-live="polite">
        <Stages labels={program.generating.stages} active={stage} />
        {/* 지난 초 대신 남은 초 — 「20초쯤」이 실제보다 짧았다(2026-12-26 어사이드 2차 T2) */}
        <p className="pg-reading-elapsed">{elapsed < MAKE_S ? <><span>약</span>{MAKE_S - elapsed}<span>초 남았어요</span></> : <span>거의 다 됐어요</span>}</p>
      </div>
    </Split>
  )
}
