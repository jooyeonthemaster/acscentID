'use client'
/* eslint-disable @next/next/no-img-element -- 찍은 사진 · 합성한 data: 원판(최적화할 원격 그림이 아니다) */

// 「2027 정미년 새해 이야기」 흐름(관상 FACE! · 사주 SAJU! · 손금 PALM! — 연말 시상식, kind 'reading').
//   사주: 생년월일 → 촬영 → (생성) → 결과 → 저장
//   관상: 촬영 → 주제 하나 → (생성) → 결과 → 저장
//   손금: 촬영(얼굴 옆에 손바닥) → (생성) → 결과 → 저장
// 생성 = 기기 안에서 사진 읽기(표정 · 기울기 / 손 펼친 정도, 키오스크 read-photo 그대로) → /api/photobooth/reading 에서 글 → 기기 안에서 4×6 두 가지 합성.
// 사주(2026-11-17~): 관상처럼 촬영 직후 초상(후광 · 구름 · 한복)을 만들기 시작하고, 가로 6×4 접는 카드로 합성한다(saju-print.ts).
// 손금은 그림을 AI 로 만들지 않는다 — 대기는 AI 글 3~6초(늦으면 10초에 미리 쓴 문장). 촬영 · 저장 화면은 사진 프로그램(PhotoFlow)과 같은 부품.
// 관상(2026-11-17~): 촬영 직후 /api/photobooth/portrait 로 동양풍 초상을 만들기 시작하고(주제를 고르는 동안, 보통 10초),
//   글과 초상을 함께 받아 초상 위에 붓글씨로 얹는다(portrait-print.ts). 초상을 못 받으면 찍은 사진을 세피아로 같은 원판에.
// 관상(2026-12-08~): 실제 관상처럼 — 촬영 직후 기기 안에서 얼굴을 잰다(face-scan.ts · 478점 · 머리털 선). 궁 · 나이를 고르는 동안 끝난다.
//   서버는 잰 비율로 정해진 표대로 풀고(face-reading.ts, 귀만 AI 가 사진을 본다), 만드는 중에는 손님 얼굴로 그린 상도(FaceChart)가 그어지고,
//   결과는 「관상 감정서」(face-print.ts — 초상 · 상도 · 오관 · 삼정 · 궁 · 유년). 얼굴을 못 찾으면 예전 새해 이야기 길로.

import { AlertTriangle, Camera, Check, Clock, Delete, Home, Printer, RefreshCw, RotateCcw, X } from 'lucide-react'
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { optionOf } from '@/lib/booth/programs/catalog'
import {
  FACE_MOOD_LABEL, faceMood, PALM_OPEN_LABEL, palmOpen, READING_NOTICE, sajuNatureOf, sajuViewOf, sajuYearOf,
  type FaceTopic, type ReadingFacts, type ReadingStory, type SajuView,
} from '@/lib/booth/programs/reading'
import { FG_HOURS, type FgBirth } from '@/lib/funground/saju-reading'
import { faceReportOf, isAgeBand, isMood, isPalace, OFFICES, type AgeBand, type EarTraits, type FaceReport, type MoodId } from '@/lib/booth/programs/face-reading'
import type { Measures, Problem } from '@/lib/booth/programs/face-measure'
import { PHOTO_PLANS, type PhotoReading } from '@/lib/kiosk/expansion/photo'
import { readPhoto } from '@/app/kiosk/experience/expansion/read-photo'
import { loadVision, photoCanvas, preloadVision } from '@/app/kiosk/experience/kx-vision'
import { toRequestJpeg, type FlowCtx } from './flow'
import { CaptureStep, SaveStep } from './PhotoFlow'
import { FACE_ANALYSIS_MS, FaceChart, ScrollMarks, type ZoomPart } from './FaceChart'
import { FACE_PAGE_PART, FACE_RESULT_PAGES, facePage, type FaceResultData } from './FaceResultPages'
import { chartOf, type ChartGeometry } from './face-chart'
import { renderFacePrint } from './face-print'
import { cutHand } from './palm-cutout'
import { renderPalmPrint } from './palm-print'
import { preloadFaceScan, scanFace, soloPhoto, soloPortraitSource, type FaceScan } from './face-scan'
import { loadReadingPrintAssets, renderReadingPrint } from './reading-print'
import { cover, renderPortraitPrint, sepia, type FaceBox } from './portrait-print'
import { loadSajuPrintAssets, renderSajuPrint } from './saju-print'
import { SajuScroll } from './saju-scroll'
import { Creative, Modal, OptionGroups, PanelHead, Split, Stages, useElapsed, usePlain } from './ui'
import { loadImage } from './video'
import { silkCover } from './video-stage'
import './face.css'
import { scanPalm, type PalmScan } from './palm-scan'
import { PALM_ANALYSIS_MS, PalmChart } from './PalmChart'
import { palmPage, PalmResultPages, PALM_RESULT_PAGES, type PalmResultData } from './PalmResultPages'
import { faceSay, palmSay, sajuSay, sayKeys } from './robot-narration'
import { sayKey } from './robot-say'
import { RobotBook, type BookPage } from './robot-book'
import { palmReportOf, type PalmReport } from '@/lib/booth/programs/palm-reading'
import './palm.css'

type Step = 'birth' | 'capture' | 'topic' | 'generating' | 'result' | 'save'
type Shot = HTMLCanvasElement | HTMLImageElement
const shotUrl = (shot: Shot) => (shot instanceof HTMLCanvasElement ? shot.toDataURL('image/jpeg', 0.88) : shot.src)

/** 관상 동양풍 초상 — 실패해도 null(찍은 사진으로 원판을 만든다) */
async function requestPortrait(ctx: FlowCtx, shot: Shot, reading: Promise<Read> | null, scan?: Promise<FaceScan | null> | null): Promise<string | null> {
  try {
    // 기기가 센 얼굴 수(여럿이면 단체 초상) — 사진 읽기는 1초 안팎
    const [ticket, read, sc] = await Promise.all([ctx.getTicket(), reading?.catch(() => null) ?? null, scan?.catch(() => null) ?? null])
    // 관상은 맨 앞 한 사람만 — 그 사람 둘레만 잘라(뒤 사람은 흐리게) 한 사람 초상으로(2026-12-15 사용자 지시)
    const solo = ctx.program.id === 'nh-face'
    const photo = solo && sc ? soloPortraitSource(shot, sc) : shot
    const res = await fetch('/api/photobooth/portrait', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket, program: ctx.program.id, photo: toRequestJpeg(photo, 1024), people: solo ? 1 : read?.people, solo: solo || undefined }),
    })
    if (photo !== shot && photo instanceof HTMLCanvasElement) photo.width = photo.height = 0
    const data = await res.json().catch(() => ({}))
    if (!res.ok || typeof data.image !== 'string') { console.warn('[nh-portrait]', res.status, data.error); return null }
    return data.image as string
  } catch (error) {
    console.warn('[nh-portrait]', error instanceof Error ? error.message : error)
    return null
  }
}

/** AI 초상 안 모든 얼굴을 감싼 상자(0~1) — 원판에서 얼굴이 글 칸에 묻히지 않게. 못 찾으면 null(가운데 기준). largest: 가장 큰 얼굴 하나만(관상 — 맨 앞 한 사람) */
async function faceBoxOf(image: HTMLImageElement, largest = false): Promise<FaceBox | null> {
  const canvas = await photoCanvas(image.src, 960)
  try {
    const faces = (await loadVision('faces')).detect(canvas).faceLandmarks
    if (!faces.length) return null
    const width = (f: { x: number }[]) => Math.max(...f.map((p) => p.x)) - Math.min(...f.map((p) => p.x))
    const pts = largest ? faces.reduce((a, b) => (width(b) > width(a) ? b : a)) : faces.flat()
    return { x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) }
  } catch { return null } finally { canvas.width = canvas.height = 0 }
}

/** 영상판 관상 — 족자에 걸 그림(AI 초상 · 세피아 사진)에서 얼굴 점을 다시 찾는다(풀이 쪽마다 비단 위에 잰 부위를 덧그린다). 못 찾으면 null(패널 확대로) */
async function portraitChartOf(src: string): Promise<FaceResultData['scroll'] | null> {
  const image = await loadImage(src)
  const canvas = await photoCanvas(src, 960)
  try {
    const faces = (await loadVision('faces')).detect(canvas).faceLandmarks
    if (!faces.length) return null
    const area = (f: { x: number; y: number }[]) => (Math.max(...f.map((p) => p.x)) - Math.min(...f.map((p) => p.x))) * (Math.max(...f.map((p) => p.y)) - Math.min(...f.map((p) => p.y)))
    const face = faces.reduce((a, b) => (area(b) > area(a) ? b : a))
    const w = image.naturalWidth, h = image.naturalHeight
    return { chart: chartOf(face.map((p) => ({ x: p.x * w, y: p.y * h, z: p.z * w }))), width: w, height: h }
  } catch { return null } finally { canvas.width = canvas.height = 0 }
}

/** 초상을 못 받았을 때 족자 비단에 그릴 그림 — 찍은 사진을 얼굴 가운데로 세로(2:3) 자르고 세피아로 */
function portraitFallback(image: HTMLImageElement, focus: { x: number; y: number } | null, box?: { x0: number; y0: number; x1: number; y1: number } | null): string {
  const canvas = document.createElement('canvas')
  canvas.width = 800; canvas.height = 1200
  const ctx = canvas.getContext('2d', { willReadFrequently: true })!
  const iw = image.naturalWidth, ih = image.naturalHeight
  const fw = box ? (box.x1 - box.x0) * iw : 0
  if (box && fw > 0 && fw / iw > 0.3) {
    // 얼굴이 사진을 꽉 채우면(가까이 찍음) 초상처럼 얼굴이 폭의 4할쯤 되게 물려 찍고, 사진 밖은 한지빛으로 — 족자 위 잰 부위 이름표가 비단 안에 들어오게
    const cw = fw / 0.42
    const cx = ((box.x0 + box.x1) / 2) * iw, cy = ((box.y0 + box.y1) / 2) * ih
    const k = 800 / cw
    ctx.fillStyle = '#d8c7a4'; ctx.fillRect(0, 0, 800, 1200)
    const x0 = 400 - cx * k, y0 = 1200 * 0.36 - cy * k, x1 = x0 + iw * k, y1 = y0 + ih * k
    ctx.drawImage(image, x0, y0, iw * k, ih * k)
    // 사진 가장자리를 한지빛으로 번지게(네모 경계가 보이지 않게)
    const f = 70
    for (const [gx0, gy0, gx1, gy1, rx, ry, rw, rh] of [[x0, 0, x0 + f, 0, x0, y0, f, y1 - y0], [x1, 0, x1 - f, 0, x1 - f, y0, f, y1 - y0], [0, y0, 0, y0 + f, x0, y0, x1 - x0, f], [0, y1, 0, y1 - f, x0, y1 - f, x1 - x0, f]] as const) {
      const g = ctx.createLinearGradient(gx0, gy0, gx1, gy1); g.addColorStop(0, '#d8c7a4'); g.addColorStop(1, 'rgba(216, 199, 164, 0)')
      ctx.fillStyle = g; ctx.fillRect(rx, ry, rw, rh)
    }
  } else cover(ctx, image, focus, 0, 0, 800, 1200)
  sepia(ctx, 0, 0, 800, 1200)
  const url = canvas.toDataURL('image/jpeg', 0.9)
  canvas.width = canvas.height = 0
  return url
}

/** 기기에서 읽은 값 — 사진 읽기를 못 해도 흐름은 멈추지 않는다(값 없이 미리 쓴 문장 · AI 는 사진만 보고) */
interface Read { facts: ReadingFacts; focus: { x: number; y: number } | null; problem: 'no-face' | 'no-hand' | null; people?: number }

/** 손바닥 가운데(0~1) — 손금 카드 사진 자르기에만 쓴다(키오스크 손 도구 그대로, 이미 받아 둔 것) */
async function handCentre(url: string): Promise<{ x: number; y: number } | null> {
  const canvas = await photoCanvas(url, 960)
  try {
    const marks = (await loadVision('hand')).detect(canvas).landmarks[0]
    if (!marks?.length) return null
    return { x: marks.reduce((a, p) => a + p.x, 0) / marks.length, y: marks.reduce((a, p) => a + p.y, 0) / marks.length }
  } finally { canvas.width = canvas.height = 0 }
}

async function readShot(url: string, subject: 'face' | 'palm'): Promise<Read> {
  try {
    if (subject === 'palm') {
      const hand = await readPhoto(url, PHOTO_PLANS.palm)
      // 카드 사진은 얼굴과 손바닥이 함께 나오게 — 둘의 가운데를 자르는 기준으로(못 찾으면 가운데)
      const face = await readPhoto(url, { ...PHOTO_PLANS.face, outfit: false }).catch(() => null)
      const f = face?.faces[0]
      const h = await handCentre(url).catch(() => null)
      const focus = f && h ? { x: (f.x + h.x) / 2, y: Math.min(f.y, h.y) } : f ? { x: f.x, y: f.y } : h
      return { facts: { spread: hand.hand?.spread, thumb: hand.hand?.thumb }, focus, problem: null }
    }
    const made: PhotoReading = await readPhoto(url, { ...PHOTO_PLANS.face, outfit: false })
    const f = made.faces[0]
    return { facts: { smile: f?.smile, tilt: f?.tilt }, focus: f ? { x: f.x, y: f.y } : null, problem: null, people: made.faces.length || undefined }
  } catch (error) {
    const problem = error instanceof Error && (error.message === 'no-face' || error.message === 'no-hand') ? error.message : null
    return { facts: {}, focus: null, problem }
  }
}

interface Made { story: ReadingStory; engine: 'ai' | 'local'; saju?: SajuView; prints: [string, string]; /** AI 초상(받았으면) — 영상판 족자에 그린다 */ art?: string; /** 관상 — 잰 얼굴로 푼 감정서 · 상도(얼굴을 못 찾았으면 없음) */ face?: FaceResultData; /** 손금 — 잰 손 · 손금 선으로 푼 풀이(손을 못 찾았으면 없음) */ palm?: PalmResultData }

/** 관상 — 찍은 얼굴로는 재기 어려울 때 다시 찍기를 권하는 말(한 번만 묻고, 그래도 이 사진으로 갈 수 있다) */
function faceWarning(scan: FaceScan | null): string | null {
  if (!scan) return '얼굴을 찾지 못했어요. 얼굴이 가이드 안에 들어오게 정면으로 다시 찍어 주세요.'
  const has = (...p: Problem[]) => p.some((x) => scan.measure.problems.includes(x))
  if (has('turned', 'tilted')) return '고개가 조금 돌아가 있어요. 카메라를 정면으로 보고 찍으면 눈 · 코 · 입을 더 정확히 재요.'
  if (has('smile', 'mouth-open')) return '관상은 웃지 않은 얼굴로 봐요. 입을 편히 다물고 다시 찍으면 입 모양까지 재요.'
  if (has('blink')) return '눈을 감으셨어요. 눈을 뜨고 다시 찍어 주세요.'
  return null
}

/** 생년월일 칸의 옅은 예시(연 · 월 · 일 8자리) */
const BIRTH_EXAMPLE = '19900515'

export function ReadingFlow({ ctx }: { ctx: FlowCtx }) {
  const { program } = ctx
  const subject = program.reading?.subject ?? 'face'
  const needsBirth = Boolean(program.reading?.birth)
  const [step, setStep] = useState<Step>(needsBirth ? 'birth' : 'capture')
  const [birth, setBirth] = useState<FgBirth | null>(null)
  const [shots, setShots] = useState<(Shot | null)[]>([null])
  const [shotUrls, setShotUrls] = useState<(string | null)[]>([null])
  const [choices, setChoices] = useState<Record<string, string>>({ topic: 'work' })
  const [made, setMade] = useState<Made | null>(null)
  const [design, setDesign] = useState<0 | 1>(0)
  /** 촬영이 끝나자마자 사진을 읽기 시작한다(주제를 고르는 동안 끝난다) */
  const [reading, setReading] = useState<Promise<Read> | null>(null)
  /** 관상: 촬영이 끝나자마자 초상을 만들기 시작한다 */
  const [portrait, setPortrait] = useState<Promise<string | null> | null>(null)
  const withPortrait = program.id === 'nh-face' || program.id === 'nh-saju'
  const [readWarning, setReadWarning] = useState<string | null>(null)
  /** 관상 — 촬영이 끝나자마자 얼굴을 잰다(궁 · 나이를 고르는 동안 끝난다) */
  const faceMode = program.id === 'nh-face'
  const [scan, setScan] = useState<Promise<FaceScan | null> | null>(null)
  /** 관상 고르기 쪽(궁 → 나이 → 기색, catalog groups 차례) · 풀이 쪽(一~四) */
  const [pick, setPick] = useState(0)
  const [resultPage, setResultPage] = useState(0)
  /** 손금 — 촬영이 끝나자마자 손 · 손금 선을 잰다(palm-scan.ts). 풀이 쪽(一~三) 다음이 새해 손금 카드 */
  const palmMode = program.id === 'nh-palm'
  const [palmScan, setPalmScan] = useState<Promise<PalmScan | null> | null>(null)

  // 사진 읽는 도구를 미리 받아 둔다(첫 손님도 기다리지 않게)
  useEffect(() => {
    const stops = [preloadVision('faces'), ...(subject === 'palm' ? [preloadVision('hand')] : []), ...(program.id === 'nh-face' ? [preloadFaceScan()] : [])]
    void loadReadingPrintAssets(program.id)
    if (program.id === 'nh-saju') void loadSajuPrintAssets(program.id)
    return () => stops.forEach((stop) => stop())
  }, [subject, program.id])

  const { setStep: showStep, setDirty, report } = ctx
  /** 영상판 관상 — 결과는 초상 포스터 하나, 인쇄하기를 누르면 바로 인쇄 */
  const simple = Boolean(report) && program.id === 'nh-face'
  /** 영상판 사주 · 손금 — 결과는 위에서 펼쳐지는 족자 한 폭(카드 하나, 고르기 없음 · saju-scroll.tsx). 손금은 WHITE 컬러 한 가지(2026-12-08 사용자 결정) */
  const scroll = Boolean(report) && (program.id === 'nh-saju' || program.id === 'nh-palm')
  /** 로봇판 — 결과는 화면 가득 펼친 책(robot-book.tsx, 2026-12-09 사용자 지시) */
  const book = Boolean(ctx.robot)
  // 영상판 — 단계가 바뀌면 장면을, 결과 · 저장에서는 고른 인화물을 족자에 얹게 알린다
  // 관상은 AI 초상을 족자 비단에 그리고, 사주는 고른 사주 카드(인화물)를 받침대 종이에 얹는다
  // 그리기 전에 알린다(useLayoutEffect) — 새 단계 화면이 한 프레임이라도 장면보다 먼저 보이지 않게(영상이 넘어간 뒤에 패널이 열린다)
  useLayoutEffect(() => {
    const face = program.id === 'nh-face'
    // 관상 — 풀이 쪽마다 족자 초상 위에 잰 부위를(一 삼정 · 二 눈썹과 눈 · 三 코 · 입 · 귀 · 四 종합), 인쇄 화면에서는 종합(2026-12-08 사용자 지시)
    const fs = face ? made?.face : undefined
    // 영상판(한 쪽 요약)은 결과에서도 종합
    const part: ZoomPart = step === 'save' || (simple && !book) ? 'all' : FACE_PAGE_PART[resultPage] ?? 'all'
    const sf = fs?.scroll
    const deco = fs && sf ? function FaceScrollMarks(silk: { w: number; h: number }) {
      return <ScrollMarks chart={sf.chart} part={part} report={fs.report} w={silk.w} h={silk.h} place={silkCover(sf.width, sf.height, silk.w, silk.h)} />
    } : undefined
    report?.(step, (step === 'result' || step === 'save') && made ? { art: face ? made.art ?? made.prints[design] : made.prints[design], painted: face && Boolean(made.art), title: made.story.keyword, deco, decoKey: deco ? `face-${part}` : undefined } : null)
  }, [report, step, made, design, program.id, resultPage, simple, book])
  // 영상판 관상 — 다음 쪽(나이 · 기색) 타일 그림을 미리 받아 둔다(쪽이 넘어갈 때 그림이 늦게 뜨지 않게)
  useEffect(() => {
    if (!faceMode || !report || step !== 'topic') return
    for (const g of program.options.groups) for (const o of g.options) if (o.art) new Image().src = o.art
  }, [faceMode, report, step, program.options.groups])
  // 사주는 ① 생년월일 ② 촬영 ③ 새해 카드 — 촬영 · 만드는 중이 ②(2026-12-09 로봇판 검토 R1-09: 촬영 중에 ①, 만드는 중에 ② 「촬영」이 켜졌다)
  useEffect(() => {
    showStep(program.id === 'nh-saju'
      ? (step === 'birth' ? 1 : step === 'capture' || step === 'generating' ? 2 : 3)
      : (step === 'birth' || step === 'capture' ? 1 : step === 'topic' || step === 'generating' ? 2 : 3))
  }, [step, showStep, program.id])
  // 로봇판 관상 — 고르기 묶음(궁 → 나이 → 기색)이 바뀌면 로봇이 그 묶음의 질문을 말한다(검토 R1-04 — 묶음 제목이 숨어 무엇을 고르는지 몰랐다)
  const lastPick = useRef(0)
  useEffect(() => {
    if (!book || !faceMode || step !== 'topic') { lastPick.current = 0; return }
    if (pick !== lastPick.current) ctx.cue?.(`face-pick:${pick}`)
    lastPick.current = pick
  }, [book, faceMode, step, pick, ctx])
  useEffect(() => { setDirty(step !== 'birth' && step !== 'capture' ? true : shots.some(Boolean) || Boolean(birth)) }, [step, shots, birth, setDirty])

  const setShot = (i: number, shot: Shot | null) => {
    setShots((list) => list.map((s, j) => (j === i ? shot : s)))
    const url = shot ? shotUrl(shot) : null
    setShotUrls((list) => list.map((s, j) => (j === i ? url : s)))
    const read = url ? readShot(url, subject) : null
    setReading(read)
    // 관상은 사진을 확정한 뒤에 초상을 시작한다(startFacePortrait) — 다시 찍을 때마다 초상을 만들면 이용권당 초상 횟수(2장)를 다 써
    // 확정한 사진의 초상이 안 나왔다(2026-12-08 사용자 발견: 족자에 초상 대신 감정서가 걸렸다)
    setPortrait(shot && withPortrait && !faceMode ? requestPortrait(ctx, shot, read) : null)
    setPalmScan(shot && palmMode ? scanPalm(shot).catch((error) => { console.warn('[palm-scan]', error instanceof Error ? error.message : error); return null }) : null)
    setScan(shot && faceMode ? scanFace(shot).catch((error) => { console.warn('[face-scan]', error instanceof Error ? error.message : error); return null }) : null)
    setReadWarning(null)
    // 로봇판 — 찍히면 「잘 나왔나요? … 「이 사진으로」」(검토 R1-10)
    if (shot && ctx.robot) ctx.cue?.('review')
  }
  /** 관상 — 확정한 사진으로 초상을 한 번만 시작한다 */
  const startFacePortrait = () => {
    if (faceMode && shots[0] && !portrait) setPortrait(requestPortrait(ctx, shots[0], reading, scan))
  }
  const afterCapture = async () => {
    // 손금은 손이 보여야 이야기가 된다 — 못 찾으면 다시 찍기를 권한다(그래도 이 사진으로 갈 수 있다)
    if (subject === 'palm' && reading) {
      const read = await reading
      if (read.problem === 'no-hand' && !readWarning) { setReadWarning('손바닥을 찾지 못했어요. 손가락을 펴고 손바닥이 카메라를 보게 다시 찍어 주세요.'); ctx.cue?.('warn'); return }
    }
    // 관상은 웃지 않은 정면 얼굴로 잰다 — 아니면 한 번 다시 찍기를 권한다
    if (faceMode && scan && !readWarning) {
      const warning = faceWarning(await scan)
      if (warning) { setReadWarning(warning); ctx.cue?.('warn'); return }
    }
    setPick(0)
    startFacePortrait()
    setStep(program.id === 'nh-face' ? 'topic' : 'generating')
  }
  const restart = () => { setMade(null); setShot(0, null); setStep(needsBirth ? 'birth' : 'capture') }

  return (
    <>
      {step === 'birth' && <BirthStep initial={birth} single={Boolean(report)} roll={Boolean(ctx.robot)} onAsk={() => ctx.cue?.('birth-check')} onBack={ctx.requestHome} onNext={(b) => { setBirth(b); ctx.cue?.(`zodiac:${sajuViewOf(b).zodiac}`); setStep('capture') }} />}
      {step === 'capture' && (
        <>
          <CaptureStep ctx={ctx} shots={shots} shotUrls={shotUrls} setShot={setShot} onNext={() => void afterCapture()} track={subject === 'palm' ? 'hand' : faceMode || ctx.robot ? 'face' : undefined} />
          {/* 로봇판 사주 — 찍기 전에는 생년월일을 고치러 돌아갈 수 있다(검토 R1-08). 넣은 값 · 양음력 · 시간은 그대로 */}
          {book && needsBirth && !shots[0] && <button type="button" className="pg-btn pg-btn--line rb-birth-back" onClick={() => setStep('birth')}>← 생년월일 고치기</button>}
          {readWarning && (
            <Modal label={faceMode ? '얼굴을 다시 찍어 주세요' : '손바닥을 다시 찍어 주세요'} onClose={() => setReadWarning(null)}>
              <h3>{faceMode ? '관상은 정면 얼굴로 봐요' : '손바닥이 잘 안 보여요'}</h3>
              <p>{readWarning}</p>
              <div className="pg-actions">
                <button type="button" className="pg-btn pg-btn--line pg-btn--grow" onClick={() => { setPick(0); startFacePortrait(); setStep(faceMode ? 'topic' : 'generating') }}>이 사진으로 할게요</button>
                <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => { setShot(0, null) }}><RotateCcw size={20} />다시 찍기</button>
              </div>
            </Modal>
          )}
        </>
      )}
      {step === 'topic' && faceMode && (() => {
        // 관상 — 한 쪽에 한 무리씩 고른다(궁 → 나이 → 기색). 고르기만 하고, 넘어가는 건 「다음」 · 「관상 풀기」를 눌렀을 때만(2026-12-08 사용자 지시: 누르자마자 넘어가지 않게)
        const groups = program.options.groups
        const group = groups[Math.min(pick, groups.length - 1)]
        const last = pick >= groups.length - 1
        const choose = (g: string, o: string) => setChoices((c) => ({ ...c, [g]: o }))
        return (
          <Split key={`pick-${pick}`} className={`pg-options pg-face-pick pg-face-pick--${group.id}`} visual={<Photo url={shotUrls[0]} />}>
            <PanelHead title={pick === 0 ? program.options.title : group.label} sub={pick === 0 ? program.options.sub : undefined} />
            <OptionGroups groups={[{ ...group, label: pick === 0 ? group.label : '' }]} choices={choices} onChange={choose} art={Boolean(report)} />
            {last && <Creative text={program.creative} />}
            <div className="pg-actions">
              <button type="button" className="pg-btn pg-btn--line" onClick={() => { if (pick) setPick(pick - 1); else { setShot(0, null); setStep('capture') } }}>{pick ? <>← 이전</> : <><RotateCcw size={20} />다시 촬영</>}</button>
              <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" disabled={!choices[group.id]} onClick={() => (last ? setStep('generating') : setPick(pick + 1))}>{last ? program.options.cta : '다음'}<span aria-hidden="true">→</span></button>
            </div>
          </Split>
        )
      })()}
      {step === 'topic' && !faceMode && (
        <Split className="pg-options" visual={<Photo url={shotUrls[0]} />}>
          <PanelHead title={program.options.title} sub={program.options.sub} />
          <OptionGroups groups={program.options.groups} choices={choices} onChange={(g, o) => setChoices((c) => ({ ...c, [g]: o }))} art={Boolean(report)} />
          <Creative text={program.creative} />
          <div className="pg-actions">
            <button type="button" className="pg-btn pg-btn--line" onClick={() => { setShot(0, null); setStep('capture') }}><RotateCcw size={20} />다시 촬영</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setStep('generating')}>{program.options.cta}<span aria-hidden="true">→</span></button>
          </div>
        </Split>
      )}
      {/* 영상판 사주 · 손금 — 「이 사진으로」를 누르면 구리거울(손금은 둥근 자수틀) 속 사진이 한 번에 꺼지지 않고 거울 자리에서 스르륵 사라진다(2026-11-19 사용자 지시).
          촬영 칸은 단계가 바뀌면 바로 없어지므로, 같은 자리 · 같은 모양의 사진을 split 밖(pg-body 바로 아래 — 도착 전 숨김 규칙을 안 받는다)에 그려 흐리게 지운다(video-stage.css pg-mirror-fade) */}
      {scroll && step === 'generating' && shotUrls[0] && (
        <div className="pg-mirror-fade" aria-hidden="true"><img src={shotUrls[0]} alt="" /></div>
      )}
      {step === 'generating' && shots[0] && (
        <Generate
          ctx={ctx} shot={shots[0]} shotUrl={shotUrls[0]!} subject={subject} birth={birth}
          topic={(choices.topic ?? 'work') as FaceTopic} reading={reading} portrait={withPortrait ? portrait ?? Promise.resolve(null) : null}
          scan={faceMode ? scan : null} palmScan={palmMode ? palmScan : null} age={isAgeBand(choices.age) ? choices.age : null} mood={isMood(choices.mood) ? choices.mood : null} video={Boolean(report)}
          onDone={(m) => { setMade(m); setDesign(0); setResultPage(0); setStep('result'); ctx.onResult() }}
          onBack={() => setStep(program.id === 'nh-face' ? 'topic' : 'capture')}
        />
      )}
      {step === 'result' && made && book && (
        <RobotBook label={`${program.wordmark} ${program.name}`} pages={bookPages(program.id, made, birth)} onHome={ctx.requestHome} onPrint={() => setStep('save')}
          onSpread={(i) => { const pages = bookPages(program.id, made, birth); const keys = sayKeys([...(pages[2 * i]?.say ?? []), ...(pages[2 * i + 1]?.say ?? [])]); if (keys.length) ctx.cue?.(`narrate:${i === 0 ? 1 : 0}:${keys.join(',')}`) }} />
      )}
      {step === 'result' && made && !book && simple && made.face && (
        // 영상판 관상 — 한 쪽에 인화하는 초상 감정서(얼굴 크게 · 짧은 풀이)만 크게, 처음으로 · 인쇄하기(2026-12-15 현장 사용자 지시: 여섯 쪽 풀이가 너무 길다 — 예전처럼 한 쪽 요약만).
        // 여섯 쪽 풀이(facePage)는 로봇판 책이 그대로 쓴다
        <Split className="pg-result pg-reading-result pg-reading-simple pg-face-summary" visual={<div className="pg-print-preview"><img src={made.prints[0]} alt="인화될 관상 감정서" width={600} height={900} /></div>}>
          {/* 같은 날 다시 지시: 인화 감정서 그림은 글씨가 너무 작다 — 얼굴을 크게, 핵심만 큰 글씨로 */}
          <figure className="pg-face-summary-face"><img src={made.art ?? made.face.photo} alt="그대의 관상 초상" /></figure>
          {(() => {
            // 사람마다 다르게 — 주인공 부위 · 유형, 그 한 줄, 나머지 세 부위의 유형, 고른 궁의 조언(2026-12-15 현장: 사람마다 비슷하다)
            const r = made.face.report
            const others = (['brow', 'eye', 'nose', 'mouth'] as const).filter((o) => o !== r.hero.office)
            return <>
              <div className="pg-face-summary-hero">
                <b>{r.hero.type?.hanja ?? r.hero.label}</b>
                <span>{OFFICES[r.hero.office].part} · {r.hero.type?.ko ?? r.hero.label}</span>
              </div>
              <p className="pg-face-summary-line">{r.hero.reading.split(/(?<=[.?!])\s+/).filter(Boolean).slice(-1)[0]?.replace(/^그래서\s+/, '') ?? r.hero.reading}</p>
              <ul className="pg-face-summary-parts">
                {others.map((o) => <li key={o}><small>{OFFICES[o].part}</small>{r.offices[o].type?.hanja ?? r.offices[o].short ?? r.offices[o].label}</li>)}
              </ul>
              <p className="pg-face-summary-advice"><b>{r.palace.hanja}</b>{r.palace.advice}</p>
            </>
          })()}
          <div className="pg-actions">
            <button type="button" className="pg-btn pg-btn--line pg-btn--grow" onClick={ctx.requestHome}><Home size={20} />처음으로</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setStep('save')}><Printer size={20} />인쇄하기</button>
          </div>
        </Split>
      )}
      {step === 'result' && made && !book && simple && !made.face && (
        // 영상판 관상 — 초상 포스터 한 가지만(고르지 않는다), 고르기 자리에 짧은 관상 이야기, 아래 처음으로 · 인쇄하기 둘(2026-11-18 사용자 지시)
        <Split className="pg-result pg-reading-result pg-reading-simple" visual={<div className="pg-print-preview"><img src={made.prints[0]} alt="인화될 새해 초상" width={600} height={900} /></div>}>
          <PanelHead title={program.result.title} sub="오늘의 표정에서 착안한 새해 덕담이에요" eyebrow={made.engine === 'ai' ? 'AI가 쓴 새해 이야기' : '미리 써 둔 새해 이야기'} />
          <div className="pg-reading-story">
            <b>{made.story.keyword}</b>
            <span>{made.story.title}</span>
          </div>
          <div className="pg-reading-lines">
            {made.story.lines.map((line) => <p key={line}>{line}</p>)}
            <p className="pg-reading-wish">{made.story.wish}</p>
          </div>
          <Creative text={program.creative} />
          <div className="pg-actions">
            <button type="button" className="pg-btn pg-btn--line pg-btn--grow" onClick={ctx.requestHome}><Home size={20} />처음으로</button>
            <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" onClick={() => setStep('save')}><Printer size={20} />인쇄하기</button>
          </div>
        </Split>
      )}
      {step === 'result' && made?.palm && !book && resultPage < PALM_RESULT_PAGES && (
        // 손금 — 세 쪽 풀이(손 바탕 → 세 큰 손금 → 운명선 · 종합), 마지막 쪽 다음이 새해 손금 카드(2026-12-08)
        <PalmResultPages data={made.palm} page={resultPage} setPage={setResultPage} onHome={ctx.requestHome} onCard={() => setResultPage(PALM_RESULT_PAGES)} />
      )}
      {step === 'result' && made && !book && scroll && (!made.palm || resultPage >= PALM_RESULT_PAGES) && <>
        {/* 덮인 책 — 이동하는 동안 보이고, 도착해 족자가 펼쳐질 때 사라진다(book-panel.css pg-book-only) */}
        <Split className="pg-book-only" visual={<div />}>{null}</Split>
        <SajuScroll card={made.prints[0]} variant={program.id === 'nh-palm' ? 'palm' : 'saju'} keyword={made.story.keyword} title={made.story.title} onHome={ctx.requestHome} onPrint={() => setStep('save')} />
      </>}
      {step === 'result' && made && !book && !simple && !scroll && (!made.palm || resultPage >= PALM_RESULT_PAGES) && (
        <Split className="pg-result pg-reading-result" visual={<div className="pg-print-preview"><img src={made.prints[design]} alt="인화될 새해 카드" width={600} height={900} /></div>}>
          <PanelHead title={program.result.title} sub={program.result.sub} eyebrow={made.face ? `얼굴 ${made.face.report.measured}곳을 재어 본 관상` : made.palm ? `손 ${made.palm.report.measured}곳을 재어 본 손금` : made.engine === 'ai' ? 'AI가 쓴 새해 이야기' : '미리 써 둔 새해 이야기'} />
          <div className="pg-reading-story">
            <b>{made.story.keyword}</b>
            <span>{made.story.title}</span>
          </div>
          <div className="pg-designs" role="radiogroup" aria-label="디자인">
            {made.prints.map((src, i) => (
              <button key={i} type="button" role="radio" aria-checked={design === i} className="pg-design" onClick={() => setDesign(i as 0 | 1)}>
                <img src={src} alt="" width={120} height={180} />
                <span>{program.designs[i]}</span>
                {design === i && <i aria-hidden="true"><Check size={16} strokeWidth={3} /></i>}
              </button>
            ))}
          </div>
          <Creative text={program.creative} />
          <div className="pg-actions">
            <button type="button" className="pg-btn pg-btn--line" onClick={restart}><Camera size={20} />처음부터 다시</button>
          </div>
          <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={() => setStep('save')}>저장하고 인쇄하기<span aria-hidden="true">→</span></button>
        </Split>
      )}
      {step === 'save' && made && <SaveStep ctx={ctx} image={made.prints[simple || scroll || book ? 0 : design]} printNow={simple || book} />}
    </>
  )
}

/** 로봇판 책의 쪽들 — 여는 쪽(그림 · 덕담 키워드) → 풀이 쪽들 → 인화될 카드. 사주는 원국 · 새해 이야기 */
/** 결과 책 쪽들 + 쪽마다 로봇이 읽을 문장(화면에 적힌 그대로, robot-narration.ts). 얼굴 · 손을 못 찾은 새해 이야기 책은 카드 안내만 */
function bookPages(id: string, made: Made, birth: FgBirth | null): BookPage[] {
  const pages = bookPagesOf(id, made, birth)
  let v = id === 'nh-saju' ? made.saju : undefined
  if (id === 'nh-saju' && !v && birth) { try { v = sajuViewOf(birth) } catch { v = undefined } }
  const say = id === 'nh-face' && made.face ? faceSay(made.face.report) : id === 'nh-palm' && made.palm ? palmSay(made.palm.report) : v ? sajuSay(v) : null
  return say ? pages.map((p) => ({ ...p, say: say[p.key] ?? p.say })) : pages
}

function bookPagesOf(id: string, made: Made, birth: FgBirth | null): BookPage[] {
  const opener = (art: string | undefined, eyebrow: string): BookPage => ({
    key: 'open', className: 'rb-open-page',
    body: <div className="rb-open">
      {art && <figure className="rb-open-art"><img src={art} alt="" /></figure>}
      <p className="rb-open-eyebrow">{eyebrow}</p>
      <b className="rb-open-keyword">{made.story.keyword}</b>
      <span className="rb-open-title">{made.story.title}</span>
    </div>,
  })
  const card = (num: string, title: string): BookPage => {
    const note = `「인쇄하기」를 누르면 이 ${title}가 나와요`
    return {
      key: 'card', className: 'rb-card-page', title: `${num}. ${title}`, say: [note],
      body: <><figure className="rb-card"><img src={made.prints[0]} alt={`인화될 ${title}`} /></figure><p className="rb-card-note" data-say={sayKey(note)}>{note}</p></>,
    }
  }
  if (id === 'nh-face' && made.face) {
    const face = made.face
    return [
      opener(made.art ?? face.photo, '그대의 관상'),
      // 부위가 둘인 쪽은 서서 읽기 좋게 부위 하나에 한 쪽씩(검토 R1-11 · R2-02, 2026-12-09 아쉬운 점이 들어가 四 코 · 인중 · 五 입 · 턱도) — 인중 · 턱을 못 쟀으면 한 쪽
      ...Array.from({ length: FACE_RESULT_PAGES }, (_, i) => (i <= 2 || (i === 3 && face.report.philtrum) || (i === 4 && face.report.chin) ? [0, 1] as const : [undefined]).map((only) => ({ key: `face-${i}-${only ?? 'all'}`, ...facePage(face, i, { zoom: true, portrait: made.art, only }) }))).flat(),
      card('七', '관상 감정서'),
    ]
  }
  if (id === 'nh-palm' && made.palm) {
    const palm = made.palm
    return [
      opener(palm.photo, '그대의 손금'),
      ...Array.from({ length: PALM_RESULT_PAGES }, (_, i) => ({ key: `palm-${i}`, ...palmPage(palm, i) })),
      card('十', '손금 감정서'),
    ]
  }
  // 관상 · 손금인데 얼굴 · 손을 못 찾았으면(「이 사진으로 할게요」) 새해 이야기 책 — 사주 원국 쪽은 넣지 않는다(검토 R1-20)
  const saju = id === 'nh-saju'
  // 서버가 원국을 안 보냈으면(미리 쓴 이야기 등) 넣은 생일로 기기에서 세운다
  let v = saju ? made.saju : undefined
  if (saju && !v && birth) { try { v = sajuViewOf(birth) } catch { v = undefined } }
  const story = made.story
  return [
    opener(made.art ?? (id === 'nh-palm' ? made.palm?.photo : undefined), saju ? '2027 정미년 사주 이야기' : id === 'nh-palm' ? '그대의 손금' : '그대의 관상'),
    ...(v ? [{
      key: 'saju', className: 'rb-saju-page', title: '一. 사주 원국',
      body: <>
        <div className="rb-pillars">{v.pillars.map((p) => <div key={p.label} data-empty={!p.hanja || undefined}><b>{p.hanja ? [...p.hanja].map((c, i) => <span key={i}>{c}</span>) : '?'}</b><small>{p.label}</small></div>)}</div>
        <dl className="rb-facts">
          <div><dt>띠</dt><dd>{v.zodiac}띠</dd></div>
          <div><dt>일간</dt><dd>{v.dayMaster.gan}({v.dayMaster.hanja}) · {v.dayMaster.image}</dd></div>
          <div><dt>도움 기운</dt><dd>{v.yongsin}</dd></div>
          <div><dt>생년월일</dt><dd>{v.solarLabel}</dd></div>
        </dl>
        {v.isThreePillar && <p className="rb-note">태어난 시간을 몰라 세 기둥으로 봤어요</p>}
      </>,
    }, {
      // 타고난 기운 — 일간의 강점 · 약점(2026-12-09 사용자 지시: 좋은 말만 하지 말고 객관적으로)
      key: 'nature', className: 'rb-story-page rb-nature-page', title: '二. 타고난 기운',
      body: <>
        <p className="rb-nature-image"><b>{v.dayMaster.hanja}</b><span>{v.dayMaster.gan} 일간 · {sajuNatureOf(v.dayMaster.gan).image}</span></p>
        <dl className="rb-facts">
          <div><dt>강점</dt><dd data-say={sayKey(sajuNatureOf(v.dayMaster.gan).good)}>{sajuNatureOf(v.dayMaster.gan).good}</dd></div>
          <div data-minus=""><dt>약점</dt><dd data-say={sayKey(sajuNatureOf(v.dayMaster.gan).weak)}>{sajuNatureOf(v.dayMaster.gan).weak}</dd></div>
          <div><dt>도움 기운</dt><dd>{v.yongsin} — 모자란 기운을 채워 주는 오행이에요</dd></div>
        </dl>
      </>,
    }] : []),
    {
      key: 'story', className: 'rb-story-page', title: saju ? `${v ? '三' : '一'}. 정미년 새해 이야기` : '一. 새해 이야기',
      body: <>
        {v && <dl className="rb-facts">
          <div><dt>올해의 흐름</dt><dd data-say={sayKey(sajuYearOf(v.sipseong).line)}>{sajuYearOf(v.sipseong).line}</dd></div>
          <div data-minus=""><dt>조심할 점</dt><dd data-say={sayKey(sajuYearOf(v.sipseong).caution.replace(/^다만\s*/, ''))}>{sajuYearOf(v.sipseong).caution.replace(/^다만\s*/, '')}</dd></div>
        </dl>}
        <div className="rb-story">{story.lines.filter((line) => !v || (line !== sajuYearOf(v.sipseong).line && line !== sajuYearOf(v.sipseong).caution)).map((line) => <p key={line}>{line}</p>)}</div>
        <dl className="rb-facts"><div><dt>행운의 색</dt><dd>{story.lucky.color}</dd></div><div><dt>행운의 물건</dt><dd>{story.lucky.item}</dd></div></dl>
        <p className="rb-wish">{story.wish}</p>
      </>,
    },
    saju ? card(v ? '四' : '二', '사주 카드') : card('二', id === 'nh-palm' ? '손금 감정서' : '관상 감정서'),
  ]
}

function Photo({ url }: { url: string | null }) {
  return <figure className="pg-photo-frame">{url && <img src={url} alt="촬영한 사진" />}</figure>
}

// ───────────────────────── 생성 ─────────────────────────

function Generate({ ctx, shot, shotUrl, subject, birth, topic, reading, portrait, scan, palmScan = null, age, mood, video = false, onDone, onBack }: {
  ctx: FlowCtx
  shot: Shot
  shotUrl: string
  subject: 'face' | 'palm'
  birth: FgBirth | null
  topic: FaceTopic
  reading: Promise<Read> | null
  /** 관상 초상(먼저 시작한 요청) — null 이면 초상 없는 프로그램 */
  portrait: Promise<string | null> | null
  /** 관상 — 기기에서 잰 얼굴(먼저 시작한 것). null 이면 재지 않는 프로그램 */
  scan: Promise<FaceScan | null> | null
  /** 손금 — 기기에서 잰 손 · 손금 선(먼저 시작한 것). null 이면 재지 않는 프로그램 */
  palmScan?: Promise<PalmScan | null> | null
  age: AgeBand | null
  mood: MoodId | null
  /** 영상판 — 족자에 건 그림에서 얼굴을 다시 찾는다(portraitChartOf) */
  video?: boolean
  onDone: (m: Made) => void
  onBack: () => void
}) {
  /** 영상판 — 기다림 안내 글 없음 */
  const plain = usePlain()
  const { program } = ctx
  const [stage, setStage] = useState(0)
  const [error, setError] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)
  const elapsed = useElapsed(!error)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  /** 관상 — 상도(잰 얼굴) · 풀이(서버 답이 오면 이름표가 유형 이름으로 바뀐다) */
  const [chart, setChart] = useState<{ geo: ChartGeometry; width: number; height: number; values: Measures; photo: string } | null>(null)
  const [faceReport, setFaceReport] = useState<FaceReport | null>(null)
  /** 손금 — 잰 손(정밀 분석 그림) · 풀이(기기에서 바로 — 서버와 같은 표) */
  const [palm, setPalm] = useState<{ scan: PalmScan; report: PalmReport } | null>(null)

  useEffect(() => {
    const abort = new AbortController()
    ctx.setBusy(true)
    setError(null); setStage(0)
    ;(async () => {
      const started = Date.now()
      try {
        const [read, sc, ps] = await Promise.all([reading ?? readShot(shotUrl, subject), scan ?? null, palmScan ?? null])
        const palmDone = ps ? { scan: ps, report: palmReportOf(ps.measure, Boolean(ps.lines.find((l) => l.id === 'fate')?.present)) } : null
        if (palmDone && !abort.signal.aborted) setPalm(palmDone)
        // 관상 — 뒤에 걸린 사람은 흐린 사진(맨 앞 한 사람만 또렷하게). 크기는 원본 그대로라 잰 점이 그대로 맞는다
        const soloCanvas = sc ? soloPhoto(shot, sc) : null
        const photoUrl = soloCanvas ? soloCanvas.toDataURL('image/jpeg', 0.9) : shotUrl
        if (soloCanvas) soloCanvas.width = soloCanvas.height = 0
        // 사진 가운데 기준도 맨 앞 사람 얼굴로(사진 읽기는 다른 얼굴을 먼저 줄 수 있다)
        if (sc) read.focus = { x: (sc.box.x0 + sc.box.x1) / 2, y: (sc.box.y0 + sc.box.y1) / 2 }
        if (sc && !abort.signal.aborted) setChart({ geo: chartOf(sc.marks, sc.measure.points.hairline), width: sc.width, height: sc.height, values: sc.measure.values, photo: photoUrl })
        setStage(1)
        const ticket = await ctx.getTicket()
        // 사주는 사진을 보내지 않는다(생일만) — 사진은 카드에만
        // 손금은 잰 값만 보낸다(사진 · 점은 보내지 않는다 — 규칙표가 푼다)
        const photo = program.reading?.birth || palmDone ? undefined : toRequestJpeg(shot, 640)
        // 관상 — 잰 비율(점 · 사진은 보내지 않는다) · 고른 나이대
        const face = sc ? { values: sc.measure.values, problems: sc.measure.problems } : undefined
        const res = await fetch('/api/photobooth/reading', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: abort.signal,
          body: JSON.stringify({ ticket, program: program.id, topic: program.id === 'nh-face' ? topic : undefined, birth: birth ?? undefined, facts: read.facts, photo, face, palm: palmDone ? { values: palmDone.scan.measure.values, hand: palmDone.scan.measure.hand, count: palmDone.scan.measure.count, fate: Boolean(palmDone.scan.lines.find((l) => l.id === 'fate')?.present) } : undefined, age: age ?? undefined, mood: mood ?? undefined }),
        })
        const data = await res.json().catch(() => ({}))
        if (!res.ok || !data.story) throw new Error(data.error || `새해 이야기를 만들지 못했어요 (${res.status}).`)
        // 서버와 같은 표로 감정서를 푼다(귀는 서버가 AI 로 본 것)
        const faceReport = sc && isPalace(topic) ? faceReportOf({ measure: sc.measure, palace: topic, age, mood, ear: (data.ear ?? null) as EarTraits | null }) : null
        if (faceReport && !abort.signal.aborted) setFaceReport(faceReport)
        setStage(2)
        const [image, , painted] = await Promise.all([loadImage(photoUrl), Promise.all([loadReadingPrintAssets(program.id), program.id === 'nh-saju' ? loadSajuPrintAssets(program.id) : null]), portrait ? portrait.then((url) => url ? loadImage(url).catch(() => null) : null) : null])
        const story = data.story as ReadingStory
        const saju = data.saju as SajuView | undefined
        const tag = program.id === 'nh-face'
          ? [optionOf(program, 'topic', topic)?.label, faceMood(read.facts) ? FACE_MOOD_LABEL[faceMood(read.facts)!] : null].filter(Boolean).join(' · ')
          : program.id === 'nh-palm' ? PALM_OPEN_LABEL[palmOpen(read.facts)] : saju ? `${saju.zodiac}띠 · ${saju.dayMaster.gan}(${saju.dayMaster.hanja}) 일간` : undefined
        const input = { photo: image, focus: read.focus, story, saju, tag, wide: subject === 'palm' }
        // 사주: 가로 6×4 접는 카드(왼쪽 초상 · 오른쪽 오행 색 원국과 풀이, saju-print.ts)
        const faces = painted && program.id === 'nh-face' ? await faceBoxOf(painted, true) : null
        // 손금 — 손만 오려 낸 그림(palm-cutout.ts)으로 동양풍 감정서(palm-print.ts, 2026-12-08 사용자 지시: 관상 결과물처럼)
        const handCut = palmDone ? await cutHand(image, palmDone.scan).catch((e) => { console.warn('[palm-cutout]', e instanceof Error ? e.message : e); return null }) : null
        const prints: [string, string] = palmDone
          ? [0, 1].map((d) => renderPalmPrint(program, d as 0 | 1, { report: palmDone.report, scan: palmDone.scan, cut: handCut })) as [string, string]
          : faceReport && sc
          ? [0, 1].map((d) => renderFacePrint(program, d as 0 | 1, { report: faceReport, chart: chartOf(sc.marks, sc.measure.points.hairline), photo: image, photoScale: image.naturalWidth / sc.width, focus: read.focus, portrait: painted, faces })) as [string, string]
          : program.id === 'nh-saju'
          ? [0, 1].map((d) => renderSajuPrint(program, d as 0 | 1, { ...input, photo: painted ?? image, portrait: Boolean(painted) })) as [string, string]
          : portrait
          ? [0, 1].map((d) => renderPortraitPrint(program, d as 0 | 1, { ...input, photo: painted ?? image, portrait: Boolean(painted), faces })) as [string, string]
          : [renderReadingPrint(program, 0, input), renderReadingPrint(program, 1, input)]
        // 관상 — 초상을 못 받으면 족자에는 감정서가 아니라 찍은 사진을 세피아 초상으로(portraitFallback)
        const art = painted?.src ?? (faceReport ? portraitFallback(image, read.focus, sc?.box) : undefined)
        // 정밀 분석을 끝까지 보여 준다 — 초상 · 인화가 일찍 끝나도 분석 단계(FaceChart)가 다 지나간 뒤에 결과로
        const scrollFace = video && faceReport && sc && art ? await portraitChartOf(art).catch(() => null) : null
        if (sc) { const rest = FACE_ANALYSIS_MS - (Date.now() - started); if (rest > 0) await new Promise((r) => window.setTimeout(r, rest)) }
        // 손금도 정밀 분석(PalmChart)이 다 지나간 뒤에 결과로
        if (palmDone) { const rest = PALM_ANALYSIS_MS - (Date.now() - started); if (rest > 0) await new Promise((r) => window.setTimeout(r, rest)) }
        if (!abort.signal.aborted) doneRef.current({ story, engine: data.engine === 'ai' ? 'ai' : 'local', saju, prints, art,
          face: faceReport && sc ? { report: faceReport, chart: chartOf(sc.marks, sc.measure.points.hairline), width: sc.width, height: sc.height, photo: photoUrl, scroll: scrollFace ?? undefined } : undefined,
          palm: palmDone ? { ...palmDone, photo: shotUrl } : undefined })
      } catch (cause) {
        if (abort.signal.aborted) return
        setError(cause instanceof Error ? cause.message : '새해 이야기를 만들지 못했어요.')
      } finally {
        ctx.setBusy(false)
      }
    })()
    return () => { abort.abort(); ctx.setBusy(false) }
    // 다시 만들기(attempt)마다 새로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  if (error) {
    return (
      <Split className="pg-generating pg-generating--error" visual={<Photo url={shotUrl} />}>
        <div className="pg-error-icon" aria-hidden="true"><AlertTriangle size={44} /></div>
        <PanelHead title="잠시 문제가 생겼어요" sub="촬영한 사진과 고른 것은 그대로예요" />
        <p className="pg-error-text" role="alert">{error}</p>
        <div className="pg-stack">
          <button type="button" className="pg-btn pg-btn--accent pg-btn--wide" onClick={() => setAttempt((n) => n + 1)}><RefreshCw size={20} />다시 만들기</button>
          <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={onBack}><RotateCcw size={20} />이전으로</button>
          <button type="button" className="pg-btn pg-btn--line pg-btn--wide" onClick={ctx.home}>체험 마치기</button>
        </div>
      </Split>
    )
  }
  return (
    <Split className="pg-generating" visual={<div className="pg-scan"><Photo url={shotUrl} /><i aria-hidden="true" /></div>}>
      <PanelHead title={ctx.robot && program.id === 'nh-face' ? '관상을\n풀고 있어요' : program.generating.title} sub={program.generating.sub} />
      {/* 관상 — 잰 얼굴로 그린 상도가 그어진다(초는 작게) */}
      {chart && <FaceChart chart={chart.geo} photo={chart.photo} width={chart.width} height={chart.height} report={faceReport} values={chart.values} />}
      {/* 손금 — 잰 손에 손금이 그어진다(palm-scan.ts · PalmChart) */}
      {palm && <PalmChart scan={palm.scan} photo={shotUrl} report={palm.report} />}
      {/* 모노 갤러리 대기 — 지난 초(실제 값)를 크게, 가는 선이 오간다(가짜 % 없음) */}
      {/* 관상은 분석 단계 목록(FaceChart 아래)이 지난 초 · 단계를 대신한다 */}
      {!chart && !palm && <>
        <div className="pg-reading-wait" role="status" aria-live="polite">
          <p className="pg-reading-elapsed">{elapsed}<span>초</span></p>
          <i className="pg-reading-line" aria-hidden="true" />
          {!plain && <p>{portrait ? '초상까지 보통 10~20초 걸려요' : '보통 5~10초 걸려요'}</p>}
        </div>
        <Stages labels={program.generating.stages} active={stage} />
      </>}
      <Creative text={READING_NOTICE} />
    </Split>
  )
}

// ───────────────────────── 생년월일(사주) ─────────────────────────

/** 숫자 여덟 자리(YYYYMMDD)를 누르는 키패드 + 양력 · 음력 + 태어난 시간(모름이 기본) — 중장년 손님도 한 번에 */
export function BirthStep({ initial, onBack, onNext, onAsk, single = false, roll = false, lean = false }: { initial: FgBirth | null; onBack: () => void; onNext: (birth: FgBirth) => void; /** 로봇판 — 굴림판을 안 만지고 넘어가려 해 날짜를 되물을 때(로봇이 말로도 묻는다, 검토 R2-01) */ onAsk?: () => void; /** 영상판 — 날짜 · 양음력 · 시간까지 키패드 패널 하나에(2026-11-18 사용자 지시: 팝업창 두 개 말고 하나로) */ single?: boolean; /** 로봇판 — 키패드 대신 연 · 월 · 일 굴림판(2026-12-09 사용자 지시) */ roll?: boolean
  /** 글 줄이기(롯데시네마 사주 + 손금, 2026-12-26 어사이드 검토) — 예시 한 줄만 · 저장 안내 · 제목 아래 줄 없음 · 단추 「다음」. 넘기지 않으면 예전 그대로 */
  lean?: boolean }) {
  const [digits, setDigits] = useState(() => initial ? `${initial.year}${String(initial.month).padStart(2, '0')}${String(initial.day).padStart(2, '0')}` : roll ? ROLL_DEFAULT : '')
  const [calendar, setCalendar] = useState<'solar' | 'lunar'>(initial?.calendar ?? 'solar')
  const [leap, setLeap] = useState(Boolean(initial?.isLeapMonth))
  const [hourIndex, setHourIndex] = useState<number | null>(initial?.hourIndex ?? null)
  const [hourOpen, setHourOpen] = useState(false)
  const [error, setError] = useState<string | null>(null)
  /** 로봇판 굴림판 — 손님이 연 · 월 · 일을 한 번이라도 바꿨나(돌아와서 고치는 길이면 이미 넣은 값). 안 바꾸고 「다음」을 누르면 한 번 묻는다(검토 R1-05) */
  const [touched, setTouched] = useState(Boolean(initial))
  const [confirming, setConfirming] = useState(false)
  const press = (key: string) => { setError(null); setDigits((d) => key === 'back' ? d.slice(0, -1) : (d + key).slice(0, 8)) }
  const birth = useMemo<FgBirth | null>(() => digits.length === 8 ? { year: Number(digits.slice(0, 4)), month: Number(digits.slice(4, 6)), day: Number(digits.slice(6, 8)), calendar, isLeapMonth: calendar === 'lunar' && leap, hourIndex } : null, [digits, calendar, leap, hourIndex])
  const go = useCallback(() => {
    if (!birth) return
    const now = new Date()
    if (birth.year < 1930 || birth.year > now.getFullYear()) { setError('태어난 해를 다시 확인해 주세요(1930년부터).'); return }
    try { sajuViewOf(birth) } catch (cause) { setError(cause instanceof Error ? cause.message : '날짜를 다시 확인해 주세요.'); return }
    if (roll && !touched && !confirming) { setConfirming(true); onAsk?.(); return }
    onNext(birth)
  }, [birth, onNext, onAsk, roll, touched, confirming])
  // 아무것도 누르지 않았을 때만 예시 날짜를 옅게 — 점(····)만 있으면 어떤 꼴로 넣는지 몰랐다(2026-11-18 사용자 지시).
  // 한 자리라도 누르면 예시는 사라지고, 아직 안 누른 자리는 숫자 폭의 옅은 밑줄 — 예시 숫자가 섞여 넣은 값처럼 보이면 안 된다(같은 날 사용자 지시: 「2」만 눌렀는데 2990 처럼 보였다)
  const slot = (from: number, to: number) => {
    const part = digits.slice(from, to)
    const open = Array.from({ length: to - from - part.length }, (_, i) => digits ? <span key={i} className="pg-birth-blank" aria-hidden="true">0</span> : null)
    return <span className="pg-birth-part" data-empty={!part || undefined} data-active={digits.length >= from && digits.length < to || undefined}>
      {digits ? <>{part}{open}</> : <span className="pg-birth-ghost" aria-hidden="true">{BIRTH_EXAMPLE.slice(from, to)}</span>}
    </span>
  }
  const display = <div className="pg-birth-display" aria-live="polite" aria-label={digits ? undefined : `예: ${BIRTH_EXAMPLE.slice(0, 4)}년 ${Number(BIRTH_EXAMPLE.slice(4, 6))}월 ${Number(BIRTH_EXAMPLE.slice(6))}일`}>{slot(0, 4)}<i>.</i>{slot(4, 6)}<i>.</i>{slot(6, 8)}</div>
  const cal = (
    <div className="pg-birth-cal" role="radiogroup" aria-label="양력 · 음력">
      {(['solar', 'lunar'] as const).map((c) => <button key={c} type="button" role="radio" aria-checked={calendar === c} onClick={() => { setCalendar(c); setError(null) }}>{c === 'solar' ? '양력' : '음력'}</button>)}
      {calendar === 'lunar' && <button type="button" role="checkbox" aria-checked={leap} onClick={() => setLeap((v) => !v)}>윤달</button>}
    </div>
  )
  // 영상판(한 패널)은 줄여서 — 「시간 · 모름」 / 「시간 · 자시」
  const hour = single
    ? <button type="button" className="pg-birth-hour" onClick={() => setHourOpen(true)} aria-label={`태어난 시간 · ${hourIndex == null ? '모름' : FG_HOURS[hourIndex].label}`}><Clock size={18} />시간 · <b>{hourIndex == null ? '모름' : FG_HOURS[hourIndex].label}</b></button>
    : <button type="button" className="pg-birth-hour" onClick={() => setHourOpen(true)}><Clock size={22} />태어난 시간 · <b>{hourIndex == null ? '모름' : `${FG_HOURS[hourIndex].label} (${FG_HOURS[hourIndex].range})`}</b></button>
  return (
    <Split className={`pg-birth${single ? ' pg-birth--single' : ''}${roll ? ' pg-birth--roll' : ''}`} visual={single ? <div /> :
      <div className="pg-birth-visual">
        <p className="pg-birth-label">생년월일 8자리</p>
        {display}
        {cal}
        {hour}
        <p className="pg-muted">{lean ? '예) 1975년 3월 8일 → 19750308' : '예) 1975년 3월 8일 → 1 9 7 5 0 3 0 8 · 생년월일은 이야기를 만드는 데만 쓰고 저장하지 않아요'}</p>
      </div>
    }>
      {single ? <>
        <PanelHead title={roll ? '생년월일을 골라 주세요' : '생년월일을 눌러 주세요'} />
        {roll ? <BirthRoll digits={digits} calendar={calendar} onChange={(d) => { setDigits(d); setError(null); setTouched(true); setConfirming(false) }} /> : display}
        {roll && !touched && !confirming && <p className="pg-roll-hint" aria-hidden="true">↕ 위아래로 밀어서 고르세요</p>}
        {roll && confirming && birth && <p className="pg-roll-confirm" role="status">{birth.year}년 {birth.month}월 {birth.day}일이 맞나요? 아니면 아래 숫자판을 밀어 바꿔 주세요.</p>}
        <div className="pg-birth-opts">{cal}{hour}</div>
      </> : <PanelHead title={'생년월일을\n눌러 주세요'} sub={lean ? undefined : '숫자 여덟 자리면 바로 다음으로 갈 수 있어요'} />}
      {!roll && <div className="pg-keypad pg-birth-keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'back', '0'].map((k) => (
          <button key={k} type="button" onClick={() => press(k)} aria-label={k === 'back' ? '지우기' : k}>{k === 'back' ? <Delete size={26} /> : k}</button>
        ))}
        <button type="button" onClick={() => { setDigits(''); setError(null) }} aria-label="모두 지우기">지움</button>
      </div>}
      {error && <p className="pg-error-text" role="alert">{error}</p>}
      {!single && !lean && <p className="pg-muted pg-birth-note">예) 1975년 3월 8일 → 19750308 · 생년월일은 이야기를 만드는 데만 쓰고 저장하지 않아요</p>}
      <div className="pg-actions">
        <button type="button" className="pg-btn pg-btn--line" onClick={onBack}>처음으로</button>
        <button type="button" className="pg-btn pg-btn--accent pg-btn--grow" disabled={!birth} onClick={go}>{confirming ? '네, 맞아요' : lean ? '다음' : '다음 · 사진 찍기'}<span aria-hidden="true">→</span></button>
      </div>
      {hourOpen && (
        <Modal label="태어난 시간" onClose={() => setHourOpen(false)}>
          <h3>태어난 시간</h3>
          {/* lean(롯데) — 「모름」 단추가 바로 아래라 안내 줄은 빼고, 고른 시간 그대로 닫는 단추를 둔다(2026-12-26 어사이드 2차 T5 · B4) */}
          {lean ? <button type="button" className="pg-modal-x" aria-label="닫기" onClick={() => setHourOpen(false)}><X size={24} aria-hidden="true" /></button>
            : <p>모르시면 「모름」으로 두셔도 돼요. 세 기둥으로 이야기를 만들어요.</p>}
          <div className="pg-birth-hours">
            <button type="button" aria-pressed={hourIndex == null} onClick={() => { setHourIndex(null); setHourOpen(false) }}>모름</button>
            {FG_HOURS.map((h, i) => <button key={h.label} type="button" aria-pressed={hourIndex === i} onClick={() => { setHourIndex(i); setHourOpen(false) }}><b>{h.label}</b><small>{h.range}</small></button>)}
          </div>
        </Modal>
      )}
    </Split>
  )
}

// ───────────────────────── 생년월일 굴림판(로봇판) ─────────────────────────

/** 굴림판 처음 값 — 손님 나이대 가운데쯤 */
const ROLL_DEFAULT = '19850101'
/** 굴림판 한 칸 높이(무대 px) — robot.css .pg-roll 과 같게 */
const ROLL_ROW = 58

/** 연 · 월 · 일 굴림판 세 개 — 손가락으로 굴리거나(스크롤 스냅) 칸을 눌러 고른다. 값은 늘 여덟 자리(YYYYMMDD) */
function BirthRoll({ digits, calendar, onChange }: { digits: string; calendar: 'solar' | 'lunar'; onChange: (digits: string) => void }) {
  const y = Number(digits.slice(0, 4)) || 1985, m = Number(digits.slice(4, 6)) || 1, d = Number(digits.slice(6, 8)) || 1
  const thisYear = new Date().getFullYear()
  const years = useMemo(() => Array.from({ length: thisYear - 1930 + 1 }, (_, i) => 1930 + i), [thisYear])
  // 음력 달은 29 · 30일 — 30까지 두고 만세력이 확인한다(BirthStep go)
  const last = calendar === 'lunar' ? 30 : new Date(y, m, 0).getDate()
  const days = useMemo(() => Array.from({ length: last }, (_, i) => i + 1), [last])
  const set = (ny: number, nm: number, nd: number) => {
    const max = calendar === 'lunar' ? 30 : new Date(ny, nm, 0).getDate()
    onChange(`${ny}${String(nm).padStart(2, '0')}${String(Math.min(nd, max)).padStart(2, '0')}`)
  }
  return (
    <div className="pg-birth-roll" aria-label="생년월일">
      <Wheel label="년" values={years} value={y} onChange={(v) => set(v, m, d)} />
      <Wheel label="월" values={MONTHS} value={m} onChange={(v) => set(y, v, d)} pad />
      <Wheel label="일" values={days} value={Math.min(d, last)} onChange={(v) => set(y, m, v)} pad />
    </div>
  )
}
const MONTHS = Array.from({ length: 12 }, (_, i) => i + 1)

function Wheel({ label, values, value, onChange, pad = false }: { label: string; values: number[]; value: number; onChange: (v: number) => void; pad?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const idx = Math.max(0, values.indexOf(value))
  const shown = useRef(false)
  const drag = useRef<{ y: number; top: number; moved: boolean; scale: number } | null>(null)
  const timer = useRef(0)
  // 값이 바뀌면(칸을 눌렀거나 날짜가 줄었거나) 그 칸으로 — 처음에는 바로, 그 뒤로는 부드럽게
  useLayoutEffect(() => {
    const el = ref.current
    if (!el || drag.current) return
    const top = idx * ROLL_ROW
    if (Math.abs(el.scrollTop - top) > 2) el.scrollTo({ top, behavior: shown.current ? 'smooth' : 'instant' })
    shown.current = true
  }, [idx])
  const settle = () => {
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => {
      const el = ref.current
      if (!el || drag.current) return
      const i = Math.min(values.length - 1, Math.max(0, Math.round(el.scrollTop / ROLL_ROW)))
      if (values[i] !== value) onChange(values[i])
    }, 140)
  }
  useEffect(() => () => window.clearTimeout(timer.current), [])
  // 마우스로도 끌어 굴린다(터치는 브라우저 스크롤 그대로). 끄는 동안 스냅을 끄고, 놓으면 가까운 칸으로
  const down = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== 'mouse' || !ref.current) return
    const el = ref.current
    drag.current = { y: e.clientY, top: el.scrollTop, moved: false, scale: el.getBoundingClientRect().height / el.offsetHeight || 1 }
  }
  const move = (e: ReactPointerEvent<HTMLDivElement>) => {
    const g = drag.current
    if (!g || !ref.current) return
    const dy = (e.clientY - g.y) / g.scale
    // 조금이라도 끌기 시작해야 붙잡는다 — 처음부터 붙잡으면 칸을 누른 것(click)이 목록으로 가 칸이 안 골라졌다
    if (!g.moved && Math.abs(dy) > 4) { g.moved = true; ref.current.style.scrollSnapType = 'none'; ref.current.setPointerCapture(e.pointerId) }
    if (g.moved) ref.current.scrollTop = g.top - dy
  }
  const up = () => {
    const g = drag.current, el = ref.current
    if (!g || !el) return
    drag.current = null
    el.style.scrollSnapType = ''
    const i = Math.min(values.length - 1, Math.max(0, Math.round(el.scrollTop / ROLL_ROW)))
    el.scrollTo({ top: i * ROLL_ROW, behavior: 'smooth' })
    if (g.moved && values[i] !== value) onChange(values[i])
    if (g.moved) { const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault() }; el.addEventListener('click', stop, { capture: true, once: true }); window.setTimeout(() => el.removeEventListener('click', stop, { capture: true }), 50) }
  }
  const step = (n: number) => { const i = Math.min(values.length - 1, Math.max(0, idx + n)); if (values[i] !== value) onChange(values[i]) }
  return (
    <div className="pg-roll" data-unit={label}>
      <div
        ref={ref} className="pg-roll-list" role="spinbutton" tabIndex={0} aria-label={label} aria-valuenow={value} aria-valuemin={values[0]} aria-valuemax={values[values.length - 1]}
        onScroll={settle} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); step(-1) } else if (e.key === 'ArrowDown') { e.preventDefault(); step(1) } }}
      >
        {values.map((v) => (
          <button key={v} type="button" tabIndex={-1} className="pg-roll-item" data-on={v === value || undefined} onClick={() => onChange(v)}>{pad ? String(v).padStart(2, '0') : v}</button>
        ))}
      </div>
      <span className="pg-roll-unit" aria-hidden="true">{label}</span>
    </div>
  )
}
