'use client'
/* eslint-disable @next/next/no-img-element -- 찍은 사진 · 합성한 data: 원판(최적화할 원격 그림이 아니다) */

// 사주 + 손금 이어 하기(롯데시네마 월드타워 신규관 오픈 lotte-cine-saju-palm, 2026-12-25) — SAJU!(nh-saju) · PALM!(nh-palm)을 한 번에.
//   생년월일 → 손 촬영 → 얼굴 촬영 → 만드는 중 → 결과 → 저장 · 인화
// 기다림을 줄이려고 미리 시작한다:
//   · 생년월일을 넣자마자 사주 글(/api/photobooth/reading — nh-saju 와 같은 엔진 · 10초 넘으면 미리 쓴 문장)
//   · 손 사진을 찍자마자 손 · 손금 재기(palm-scan.ts — 기기 안, AI 없음)
//   · 얼굴 한 컷을 찍자마자 앞사람 찾기(front-people.ts) — 뒷사람은 흐리게. 카메라 앞에 둘 이상이면 찍지 않고 「한 번에 한 분씩만 할 수 있어요」(PhotoFlow 롯데 얼굴, 2026-12-29 밤)
//   만드는 중에는 셋을 함께 기다린다. 손금 정밀 분석 그림(PalmChart)이 끝날 때까지는 보여 준다.
// 얼굴은 늘 찍은 사진 그대로 — AI 사주 초상(옷 합성)은 2026-12-29 뺐다(사용자 「옷 합성하는 것도 필요가 없어」). 관리자 「카드 얼굴」 설정도 없앰.
// 영상판(video-stage.tsx LOTTE_CINE — 살롱 안내원 서아의 옛 영화관 살롱 조각, 2026-12-26 새 영상, 기기는 늘 · 데모는 &lab=video): 단계마다 장면을 알리고(report), 결과는 막이 걷히는 극장 무대(cine-reveal.tsx).
// 행사 디자인(cine SALON 「살롱 데스티니」 — 크림 초대장 · 새틴 · 브랜드 RED/GOLD)은 lotte-cine.css 하나, 영상은 그대로(2026-12-25).
// 2026-12-26 어사이드 1차 검토(design-review/lotte-cine-review/round-1): 글 줄이기 · 단추 줄 하나(왼쪽 보조 · 오른쪽 주) · 손 확인은 창 대신 카드 안 한 줄 ·
//   저장 화면은 들어오면 바로 인쇄(cine-save.tsx) · 동의 · 저장 안내 글은 화면에 내지 않는다(사용자 결정).
// 결과는 4×6 한 장(saju-palm-print.ts) = 잘라 나오는 가로 두 줄(사주 · 손금). 휴대폰 QR 페이지(/booth/photo/<token>?v=l)에는 그 두 줄만 세워서 한 장씩 저장(2026-12-29 밤 사용자 「사주 풀이 · 손금 감정서는 필요 없고 결과지 두 장만」).

import { AlertTriangle, Camera, Check, RefreshCw, RotateCcw } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { localComboStory, sajuViewOf, type ReadingStory, type SajuView } from '@/lib/booth/programs/reading'
import { palmReportOf, type PalmReport } from '@/lib/booth/programs/palm-reading'
import type { FgBirth } from '@/lib/funground/saju-reading'
import { preloadVision } from '@/app/kiosk/experience/kx-vision'
import { readLotteSettings, type LotteSettings } from '@/lib/booth/lotte-cine/settings'
import { noteAct } from '@/lib/ops-monitor/acts-client'
import type { FlowCtx } from './flow'
import { CaptureStep } from './PhotoFlow'
import { BirthStep } from './ReadingFlow'
import { cutHand, type HandCutout } from './palm-cutout'
import { randomScan, scanPalm, type PalmScan } from './palm-scan'
import { PALM_ANALYSIS_MS, PalmChart } from './PalmChart'
import { loadReadingPrintAssets } from './reading-print'
import { loadSajuPalmPrintAssets, palmKeyword, palmSentences, renderSajuPalmPrint, renderSajuPalmStrip, sajuSentences } from './saju-palm-print'
import { buildLotteReport, type LotteReport } from '@/lib/booth/programs/lotte-report'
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

interface SajuText { story: ReadingStory; saju: SajuView; engine: 'ai' | 'local'; /** 미리 쓴 글로 대신한 까닭(상황판 기록) */ why?: string }
interface PalmDone { scan: PalmScan; report: PalmReport }

/** 사주 글을 기다리는 가장 긴 시간(표 받기 + AI 글 모두) — 공유기는 되고 바깥 인터넷만 끊기면 기기는 연결된 줄 안다(2026-12-30) */
const SAJU_WAIT_MS = 15_000

/** 사주 글 — 실패해도 미리 쓴 문장(무인 운영: 손님을 막지 않는다) */
function requestSaju(ctx: FlowCtx, birth: FgBirth): Promise<SajuText> {
  let timer = 0
  const late = new Promise<SajuText>((resolve) => {
    timer = window.setTimeout(() => { const saju = sajuViewOf(birth); resolve({ story: localComboStory(saju, birth, 1 + Math.floor(Math.random() * 1_000_000)), saju, engine: 'local', why: '15초 안에 응답 없음' }) }, SAJU_WAIT_MS)
  })
  return Promise.race([fetchSaju(ctx, birth), late]).finally(() => window.clearTimeout(timer))
}

async function fetchSaju(ctx: FlowCtx, birth: FgBirth): Promise<SajuText> {
  // 미리 쓴 글은 손님마다 섞는다(같은 생일이어도 다른 조합 — 일간 · 십성마다 세 벌씩, 81가지). 사주 네 기둥 · 띠는 그대로 생일로 계산
  const local = (why: string): SajuText => { const saju = sajuViewOf(birth); return { story: localComboStory(saju, birth, 1 + Math.floor(Math.random() * 1_000_000)), saju, engine: 'local', why } }
  // 기기가 인터넷이 없다고 알면 기다리지 않는다
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return local('인터넷 끊김')
  try {
    const ticket = await ctx.getTicket()
    const res = await fetch('/api/photobooth/reading', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(15_000),
      body: JSON.stringify({ ticket, program: ctx.program.id, birth, facts: {} }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok || !data.story) { console.warn('[lotte-cine] 사주 글', res.status, data.error); return local(`서버 ${res.status}${data.error ? ` · ${String(data.error).slice(0, 80)}` : ''}`) }
    return { story: data.story as ReadingStory, saju: (data.saju as SajuView | undefined) ?? sajuViewOf(birth), engine: data.engine === 'ai' ? 'ai' : 'local', why: data.engine === 'ai' ? undefined : '서버가 미리 쓴 글을 줌(AI 응답 실패 · 형식 틀림)' }
  } catch (error) {
    console.warn('[lotte-cine] 사주 글', error instanceof Error ? error.message : error)
    return local(error instanceof Error && error.name === 'TimeoutError' ? '15초 안에 응답 없음' : '연결 실패')
  }
}

interface Made {
  /** 4×6 원판(QR 없음) — 인화지 QR 을 끄면 이것을 인쇄 */
  print: string
  /** 인쇄본 — QR 을 넣어 다시 그린다 */
  render: (qr: HTMLImageElement | null) => string
  /** 세운 두 줄(1800×600) — 휴대폰 저장(사주 = 사진 · 손금 = p1) */
  strips: { saju: string; palm: string }
  /** 화면용 — 세운 두 줄을 위아래로(1800×1240) */
  view: string
  story: ReadingStory
  saju: SajuView
  palm: PalmReport | null
  engine: 'ai' | 'local'
  /** 휴대폰 「자세한 결과지」 데이터 — 사진 토큰-r1 로 올린다(lotte-report.ts) */
  report: LotteReport
}

/** 휴대폰 둘째 장(손금 줄) — 방금 올린 사진 토큰에 덧붙인다(/api/photobooth/result group · part) */
async function savePart(ticket: string, jpeg: string, group: string, part: string): Promise<void> {
  const res = await fetch('/api/photobooth/result', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(45_000),
    body: JSON.stringify({ ticket, imageBase64: jpeg, site: 'lotte', group, part }),
  })
  if (!res.ok) throw new Error(`풀이 올리기 실패 (${res.status})`)
}

/** 휴대폰 「자세한 결과지」 — 풀이 데이터(JSON)를 사진 토큰-r1 에(2026-12-30 사용자 「QR 로 들어가면 자세한 결과지」) */
async function saveReport(ticket: string, report: LotteReport, group: string): Promise<void> {
  const res = await fetch('/api/photobooth/result', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(30_000),
    body: JSON.stringify({ ticket, site: 'lotte', group, part: 'r1', report }),
  })
  if (!res.ok) throw new Error(`결과지 올리기 실패 (${res.status})`)
}

/** 폰 결과 페이지 = 사주 줄(사진) + 손금 줄(p1), ?v=l. 화면 QR 과 인화지 QR 이 같은 주소 */
async function saveWithParts(ticket: string, made: Made): Promise<SavedLink> {
  const saved = await savePhoto(ticket, made.strips.saju)
  // 손금 줄 · 자세한 결과지 데이터는 사진 뒤에(같은 토큰에 덧붙인다). 못 올려도 사주 줄은 받을 수 있다
  await Promise.all([
    savePart(ticket, made.strips.palm, saved.token, 'p1').catch((e) => console.warn('[lotte-cine] p1', e instanceof Error ? e.message : e)),
    saveReport(ticket, made.report, saved.token).catch((e) => console.warn('[lotte-cine] r1', e instanceof Error ? e.message : e)),
  ])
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
  const [saju, setSaju] = useState<Promise<SajuText> | null>(null)
  const [palmScan, setPalmScan] = useState<Promise<PalmScan | null> | null>(null)
  const [front, setFront] = useState<Promise<FrontRead | null> | null>(null)
  /** 손을 찾았나(손 사진을 찍자마자 잰다) — null 은 재는 중. 못 찾으면 확인 카드에 한 줄 · 단추를 「이대로 할게요 · 다시 찍기」로(창 없이, 검토 E2) */
  const [palmFound, setPalmFound] = useState<boolean | null>(null)
  const palmTurn = useRef(0)
  const [made, setMade] = useState<Made | null>(null)

  // 사진 읽는 도구 · 글꼴을 미리(첫 손님도 기다리지 않게)
  useEffect(() => {
    const stops = [preloadVision('faces'), preloadVision('hand')]
    void loadReadingPrintAssets(program.id); void loadSajuPalmPrintAssets()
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
    // 엔진을 못 띄우면(인터넷이 끊긴 채 켜서 파일이 없음 등) 손님을 세우지 않고 섞은 손금 풀이로 — 손을 못 찾은 것(null)과 다르다(2026-12-30)
    const scan = shot ? scanPalm(shot).catch((e) => { console.warn('[lotte-cine] 손 재기 — 섞은 풀이로', e instanceof Error ? e.message : e); return randomScan() }) : null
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
    setFaceShot({ shot, url })
    const read = url ? readFront(url) : null
    setFront(read)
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
            // 얼굴은 한 컷 — 사주 줄 첫 칸(2026-12-29 밤 사용자 「얼굴은 딱 한 컷 · 한 사람씩만」)
            hint: <p className="pg-sp-hint">한 분씩 · 화면을 똑바로 보면 찍혀요</p>,
            doneTitle: '이 사진으로 할까요?',
            autoNext: 5,
            // 카메라 · 찍은 사진 · 전구 열여섯은 영상 밑에 — 거울 영상이 유리 · 전구 자리만 뚫린 알파 영상이라 서아 손이 카메라 앞에 오고 전구는 서아에 가린 만큼만(2026-12-30 사용자, video-stage.tsx LOTTE_MIRROR)
            under: video,
          }}
        />
      )}
      {step === 'generating' && faceShot.shot && birth && saju && (
        <Generate
          ctx={ctx} faceUrl={faceShot.url!} palmShot={palmShot.shot} palmUrl={palmShot.url}
          saju={saju} palmScan={palmScan} front={front}
          onDone={(m) => { setMade(m); setStep('result'); ctx.onResult() }}
          onBack={() => { setFace(0, null); setStep('face') }}
        />
      )}
      {step === 'result' && made && video && <>
        {/* 내려온 막 — 이동하는 동안 보이고, 결과에 도착해 새틴 막이 걷힐 때 사라진다(book-panel.css pg-book-only · lotte-cine.css) */}
        <Split className="pg-book-only" visual={<div />}>{null}</Split>
        <CineReveal strips={[made.strips.saju, made.strips.palm]} keyword={made.story.keyword} onRetake={restart} onPrint={() => setStep('save')} />
      </>}
      {step === 'result' && made && !video && (
        <Split className="pg-result pg-reading-result pg-sp-result" visual={<div className="pg-print-preview"><img src={made.view} alt="인화될 사주 · 손금 결과지 두 장" width={900} height={620} /></div>}>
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

/** 화면용 — 세운 두 줄(사주 위 · 손금 아래)을 한 장으로(1800×1240, 사이 40px 검정) */
async function stackStrips(saju: string, palm: string): Promise<string> {
  const [a, b] = await Promise.all([loadImage(saju), loadImage(palm)])
  const c = document.createElement('canvas')
  c.width = 1800; c.height = 1240
  const g = c.getContext('2d')!
  g.fillStyle = '#070605'; g.fillRect(0, 0, c.width, c.height)
  g.drawImage(a, 0, 0, 1800, 600); g.drawImage(b, 0, 640, 1800, 600)
  const out = c.toDataURL('image/jpeg', 0.9)
  c.width = c.height = 0
  return out
}

/** 손금 이름 앞 한자 낱말을 뺀다(「天紋 감정선이 빼어난 손」 → 「감정선이 빼어난 손」, 검토 T2) */
const plainTitle = (title: string) => title.replace(/^[\u4e00-\u9fff]+\s*/, '')

// ───────────────────────── 생성 ─────────────────────────

function Generate({ ctx, faceUrl, palmShot, palmUrl, saju, palmScan, front, onDone, onBack }: {
  ctx: FlowCtx
  faceUrl: string
  palmShot: Shot | null
  palmUrl: string | null
  saju: Promise<SajuText>
  palmScan: Promise<PalmScan | null> | null
  front: Promise<FrontRead | null> | null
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
        if (palmDone && !ps?.random && !stop) setPalm(palmDone)
        const [text, fr] = await Promise.all([saju, front ?? readFront(faceUrl)])
        if (stop) return
        setStage(1)
        // 글꼴 · 손 오리기를 함께
        const [, handCut, faceImage] = await Promise.all([
          Promise.all([loadReadingPrintAssets(program.id), loadSajuPalmPrintAssets()]),
          palmDone && palmShot && !palmDone.scan.random ? cutHand(palmShot, palmDone.scan).catch((e) => { console.warn('[lotte-cine] 손 오리기', e instanceof Error ? e.message : e); return null as HandCutout | null }) : Promise.resolve(null),
          loadImage(faceUrl),
        ])
        // 손금 줄 첫 칸 — 오린 손이 없을 때 손바닥 사진
        const palmPhoto = palmUrl ? await loadImage(palmUrl).catch(() => null) : null
        if (stop) return
        setStage(2)
        // 찍은 사진 그대로 — 뒷사람은 흐리게, 얼굴(들) 가운데로
        const photo = frontPeopleSource(faceImage, fr)
        const fb = frontBoxOf(fr)
        const focus = fb ? { x: (fb.x0 + fb.x1) / 2, y: (fb.y0 + fb.y1) / 2 } : null
        const palmInput = palmDone ? { report: palmDone.report, scan: palmDone.scan, cut: handCut } : null
        const input = { photo, focus, story: text.story, saju: text.saju, palm: palmInput, palmPhoto }
        const print = renderSajuPalmPrint(program, input)
        const strips = { saju: renderSajuPalmStrip('saju', input), palm: renderSajuPalmStrip('palm', input) }
        const view = await stackStrips(strips.saju, strips.palm)
        // 손금 정밀 분석(PalmChart)이 다 지나간 뒤에 결과로 — 손님이 손금이 그어지는 것을 끝까지 본다
        if (palmDone) { const rest = PALM_ANALYSIS_MS - (Date.now() - started); if (rest > 0) await new Promise((r) => window.setTimeout(r, rest)) }
        if (stop) return
        const timing = { total: Date.now() - started, engine: text.engine, people: fr ? { front: fr.front.length, back: fr.back.length } : null }
        console.log('[lotte-cine] 결과까지', JSON.stringify(timing))
        // 상황판 「AI 풀이」 — 미리 쓴 글로 대신한 것이 몰리면 키 · 인터넷을 보라고 알린다(ops-monitor watch.ts ai-local)
        noteAct('ai', text.engine === 'ai', text.engine === 'ai' ? 'AI 풀이 받음' : `미리 쓴 글로 대신 — ${text.why ?? '까닭 모름'}`, { program: program.id })
        ;(window as unknown as { __lotteTiming?: unknown }).__lotteTiming = timing
        const pk = palmInput ? palmKeyword(palmInput) : null
        const report = buildLotteReport({
          saju: text.saju, story: text.story, sajuSaid: sajuSentences(text.story, text.saju), ai: text.engine === 'ai',
          palm: palmInput && pk ? { report: palmInput.report, fate: Boolean(palmInput.scan.lines.find((l) => l.id === 'fate')?.present), random: Boolean(palmInput.scan.random), keyword: pk.keyword, title: pk.title, said: palmSentences(text.story, palmInput) } : null,
        })
        doneRef.current({ print, render: (qr) => renderSajuPalmPrint(program, { ...input, qr }), strips, view, story: text.story, saju: text.saju, palm: palmDone?.report ?? null, engine: text.engine, report })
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
      {palm && palmUrl && <PalmChart scan={palm.scan} photo={palmUrl} report={palm.report} bare />}
      <div className="pg-sp-progress" role="status" aria-live="polite">
        <Stages labels={program.generating.stages} active={stage} />
        {/* 지난 초 대신 남은 초 — 「20초쯤」이 실제보다 짧았다(2026-12-26 어사이드 2차 T2) */}
        <p className="pg-reading-elapsed">{elapsed < MAKE_S ? <><span>약</span>{MAKE_S - elapsed}<span>초 남았어요</span></> : <span>거의 다 됐어요</span>}</p>
      </div>
    </Split>
  )
}
