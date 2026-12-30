'use client'

// 미래 직업 탐색(NEXT!) — 좋아하는 활동(8개 중 여럿) → MBTI(선택) → 상황 질문 다섯 개 → 관상(선택) → 탐색해 볼 직업 세 가지와 작은 첫 도전.
// 목업 06-future-career. 관심사가 중심이고, MBTI·관상은 재미로 곁들이는 단서다(data.ts · face.ts).
// 적성·미래를 단정하지 않는다 — 문구도 '탐색해 볼'·'첫 도전'·'재미로 보는'으로 쓴다.
// 2026-10-26 주거복지대전 제안서(질문 → 관상 찍기(AI 분석) → 사진 인화): 직업은 규칙이 고르고, AI(/api/kiosk/experience/career)가 사진·답을 보고 풀이를 쓴다.
// 관상 사진은 AI 분석에만 보내고 저장하지 않는다. 결과는 영수증 인쇄(KxReceiptSheet)와 휴대폰 저장(KxSaveSheet) 둘 다.

import { useCallback, useEffect, useMemo, useRef, useState, type ComponentType } from 'react'
import {
  ArrowRight, CalendarDays, Check, Download, Printer, Ear, FlaskConical, Gift, GraduationCap, Hammer, HeartHandshake, Image as ImageIcon, Lightbulb, Megaphone, MessagesSquare, Palette, Presentation, Puzzle, ScanFace,
  Search, Sparkles, Users, X,
} from 'lucide-react'
import { KX_IDLE, KxCamView, KxFoot, KxHome, KxLang, KxPage, KxReceiptSheet, KxSaveSheet, KxSpinner, KxStart, KxSteps, KxTop, useKx, useKxCamera, useKxScreen, type KxShareFile } from '../kx'
import { FgAutoHint, useFgAutoShot } from '@/components/funground/FgAutoShot'
import { useFgCountSound } from '@/components/funground/fg-sound'
import { FgAutoPrintBar } from '@/components/funground/FgAutoPrint'
import { FG_SHOT_COUNT_S, useFgAutoPrint } from '@/lib/funground/device-settings'
import type { KxReceipt } from '../kx-receipt'
import type { CareerAiAnalysis } from '@/lib/kiosk/career-ai'
import { FG_CAPTURE_IDLE_SILENT_S } from '@/lib/kiosk/idle'
import { kxText } from '../kx-i18n'
import { canvasBlob, drawCover, fillLines, fontsReady, kxFontFamily, loadImage, makeCanvas, roundRect, wrapLines } from '../kx-canvas'
import { PC_PHOTO_NOTE } from '@/lib/kiosk/pc'
import { useDemoLink, useFungroundLink } from '../../pc/demo-link'
import { drawCareerPrint } from '@/app/booth-demo/funground/career/career-print'
import { fgWithPrintQr } from '@/lib/funground/fg-card'
import { FgPrintOverlayLazy, type FgSheetMode } from '@/components/funground/FgResultSheet'
import { pickCareerCombo } from '@/lib/funground/career-combos'
import { fgSticker, fgStickerWithin } from '@/lib/funground/fg-sticker'
import { FG_MIN_LOADING_MS } from '@/lib/funground/demo'
import { loadVision, photoCanvas, preloadVision } from '../kx-vision'
import { CAREERS, CAREER_AXES, CAREER_INTERESTS, CAREER_QUESTIONS, CAREER_TOTAL, MBTI_TYPES, exploreCareers, mbtiLetters, shuffled, type CareerAxis, type CareerInterest, type CareerResult, type FaceTrait, type MbtiType } from './data'
import { readFace, type FaceReading } from './face'
import { FgBackdrop } from '@/components/funground/FgBackdrop'
import { FgCareerGrid, useFgCareerLooks, useFgLookModel } from './FgCareerLooks'
import { CAREER_TEXT, type CareerText } from './text'
import './career.css'

type IconType = ComponentType<{ size?: number; strokeWidth?: number; 'aria-hidden'?: boolean | 'true' }>
const ICONS: Record<string, IconType> = {
  palette: Palette, puzzle: Puzzle, chat: MessagesSquare, search: Search, team: Users, present: Presentation, poster: ImageIcon, plan: CalendarDays,
  megaphone: Megaphone, ear: Ear, bulb: Lightbulb, gift: Gift, hammer: Hammer, heart: HeartHandshake, spark: Sparkles, flask: FlaskConical, cap: GraduationCap,
}
export const axisArt = (axis: CareerAxis) => `/assets/kiosk-experiences/career-${axis}.webp`
/** 펀그라운드 데모 — 얼굴을 못 찾았을 때 방금 찍은 사진으로 관상 단서 없이 넘어가는 단추(2026-12-07 사용자 지시) */
const FG_NO_FACE_CONTINUE = '관상 없이 계속'
const FG_FACE_FAIL: [string, string] = ['얼굴을 찾지 못했어요.', `정면을 보고 다시 찍거나 「${FG_NO_FACE_CONTINUE}」을 눌러 주세요.`]
/** 펀그라운드 결과 풀이 칸 머리 — AI 풀이든 규칙표 풀이든 늘 보인다 */
const FG_READING_LABEL = '재미로 보는 풀이'

/**
 * 저장용 탐색 가이드 한 장 — AI 풀이가 있으면 직업 셋 위에 함께 싣는다(휴대폰으로 받는 결과가 화면 결과와 같게).
 * photo: 관상에 쓴 손님 사진 — 노트북 화면에서만 넘긴다(머리 오른쪽, 2026-10-29 사용자 지시). 매장 키오스크는 사진 없이.
 */
export async function drawGuideCard(t: CareerText, result: CareerResult, clues: string[], analysis: CareerAiAnalysis | null, photo: string | null): Promise<Blob> {
  const family = kxFontFamily()
  await fontsReady(`800 40px ${family}`, `500 30px ${family}`)
  const picture = photo ? await loadImage(photo).catch(() => null) : null
  const W = 1080, pad = 80
  // 사진 칸(3:4) — 머리 글(제목·부제·태그)은 그 왼쪽 폭 안에서
  const photoW = 260, photoH = 347, photoX = W - pad - photoW, photoY = 70
  const headRight = picture ? photoX - 30 : W - pad
  const bodyTop = picture ? Math.max(410, photoY + photoH + 40) : 410
  const ink = '#10358f', soft = '#4a5f8f', accent = '#1946cd', orange = '#f2702a'
  const measure = makeCanvas(W, 10)[1]
  // AI 풀이 상자 — 한 줄 제목 · 풀이 · 짚어 본 것들(점 목록)
  const aiInner = W - pad * 2 - 40
  measure.font = `800 36px ${family}`
  const aiHead = analysis ? wrapLines(measure, analysis.headline, aiInner) : []
  measure.font = `500 30px ${family}`
  const aiBody = analysis ? wrapLines(measure, analysis.insight, aiInner) : []
  measure.font = `500 27px ${family}`
  const aiPoints = analysis ? [...analysis.photo, ...analysis.tips].map((line) => wrapLines(measure, line, aiInner - 30)) : []
  const aiH = analysis ? 96 + aiHead.length * 48 + 14 + aiBody.length * 44 + (aiPoints.length ? 18 + aiPoints.reduce((sum, lines) => sum + lines.length * 38 + 10, 0) : 0) + 34 : 0
  measure.font = `500 31px ${family}`
  const cards = result.careers.map((id) => ({ id, lines: wrapLines(measure, t.careers[id].desc, W - pad * 2 - 80) }))
  const top = result.careers[0]
  const guide = t.guides[CAREERS[top].primary]
  measure.font = `700 36px ${family}`
  const firstLines = wrapLines(measure, t.careers[top].first, W - pad * 2 - 80)
  measure.font = `500 30px ${family}`
  const guideLines = guide.map((line) => wrapLines(measure, line, W - pad * 2 - 150))
  const H = bodyTop - 10 + (analysis ? aiH + 24 : 0) + cards.reduce((sum, card) => sum + 150 + card.lines.length * 44, 0) + 150 + firstLines.length * 50 + guideLines.reduce((sum, lines) => sum + lines.length * 42 + 22, 0) + 190
  const [canvas, ctx] = makeCanvas(W, H)
  const sky = ctx.createLinearGradient(0, 0, 0, H)
  sky.addColorStop(0, '#dff0fe')
  sky.addColorStop(0.5, '#f4faff')
  sky.addColorStop(1, '#ffffff')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, W, H)
  ctx.textBaseline = 'top'
  ctx.fillStyle = accent
  ctx.font = `900 64px Impact, ${family}`
  ctx.fillText('NEXT!', pad, 70)
  ctx.fillStyle = ink
  ctx.font = `900 74px ${family}`
  ctx.fillText(t.resultTitle, pad, 160, headRight - pad)
  ctx.fillStyle = soft
  ctx.font = `500 32px ${family}`
  ctx.fillText(t.resultSub, pad, 258, headRight - pad)
  if (picture) {
    ctx.save()
    ctx.shadowColor = 'rgba(16, 53, 143, 0.22)'
    ctx.shadowBlur = 24
    ctx.shadowOffsetY = 8
    ctx.fillStyle = '#ffffff'
    roundRect(ctx, photoX - 10, photoY - 10, photoW + 20, photoH + 20, 26)
    ctx.fill()
    ctx.restore()
    ctx.save()
    roundRect(ctx, photoX, photoY, photoW, photoH, 18)
    ctx.clip()
    drawCover(ctx, picture, photoX, photoY, photoW, photoH, 0.3)
    ctx.restore()
  }
  ctx.font = `700 30px ${family}`
  let tx = pad
  // 관심 축 둘 + 곁들인 단서(MBTI · 관상에서 가장 눈에 띈 인상) — 넘치면 거기서 멈춘다
  const tags: [string, boolean][] = [...result.axes.slice(0, 2).map((axis): [string, boolean] => [`#${t.axes[axis]}`, false]), ...clues.map((clue): [string, boolean] => [clue, true])]
  for (const [label, soft] of tags) {
    const w = ctx.measureText(label).width + 44
    if (tx + w > headRight) break
    ctx.fillStyle = soft ? '#fde9dc' : '#dfeafd'
    roundRect(ctx, tx, 318, w, 54, 27)
    ctx.fill()
    ctx.fillStyle = soft ? orange : accent
    ctx.fillText(label, tx + 22, 329)
    tx += w + 14
  }
  let y = bodyTop
  if (analysis) {
    ctx.fillStyle = '#eef3ff'
    roundRect(ctx, pad - 20, y, W - (pad - 20) * 2, aiH, 28)
    ctx.fill()
    ctx.strokeStyle = '#c9d6ff'
    ctx.lineWidth = 3
    ctx.stroke()
    let ay = y + 34
    ctx.fillStyle = accent
    ctx.font = `800 26px ${family}`
    ctx.fillText(`✦ ${t.aiTitle}`, pad, ay)
    ay += 52
    ctx.fillStyle = ink
    ctx.font = `800 36px ${family}`
    ay = fillLines(ctx, aiHead, pad, ay, 48) + 14
    ctx.fillStyle = '#33415f'
    ctx.font = `500 30px ${family}`
    ay = fillLines(ctx, aiBody, pad, ay, 44)
    if (aiPoints.length) {
      ay += 18
      ctx.font = `500 27px ${family}`
      for (const lines of aiPoints) {
        ctx.fillStyle = accent
        ctx.beginPath()
        ctx.arc(pad + 8, ay + 17, 5, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = soft
        ay = fillLines(ctx, lines, pad + 30, ay, 38) + 10
      }
    }
    y += aiH + 24
  }
  cards.forEach((card, index) => {
    const h = 122 + card.lines.length * 44
    ctx.fillStyle = '#ffffff'
    roundRect(ctx, pad - 20, y, W - (pad - 20) * 2, h, 28)
    ctx.fill()
    ctx.fillStyle = index === 0 ? orange : accent
    ctx.font = `900 34px ${family}`
    ctx.fillText(String(index + 1).padStart(2, '0'), pad + 16, y + 34)
    ctx.fillStyle = ink
    ctx.font = `900 46px ${family}`
    ctx.fillText(t.careers[card.id].name, pad + 86, y + 26)
    ctx.fillStyle = soft
    ctx.font = `500 31px ${family}`
    fillLines(ctx, card.lines, pad + 86, y + 92, 44)
    y += h + 20
  })
  // 작은 첫 도전
  y += 14
  ctx.fillStyle = orange
  ctx.font = `800 32px ${family}`
  ctx.fillText(t.firstLabel, pad, y)
  ctx.fillStyle = ink
  ctx.font = `700 36px ${family}`
  y = fillLines(ctx, firstLines, pad, y + 50, 50) + 22
  guideLines.forEach((lines, i) => {
    ctx.fillStyle = '#dfeafd'
    ctx.beginPath()
    ctx.arc(pad + 24, y + 22, 24, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = accent
    ctx.font = `800 26px ${family}`
    ctx.textAlign = 'center'
    ctx.fillText(String(i + 1), pad + 24, y + 8)
    ctx.textAlign = 'left'
    ctx.fillStyle = soft
    ctx.font = `500 30px ${family}`
    y = fillLines(ctx, lines, pad + 70, y + 4, 42) + 22
  })
  ctx.fillStyle = soft
  ctx.font = `500 25px ${family}`
  ctx.fillText(t.resultFoot, pad, H - 90)
  return canvasBlob(canvas, 'image/jpeg', 0.92)
}

/** 관상 촬영 화면의 실시간 카메라(흐린 배경용) */
const faceVideo = () => document.querySelector<HTMLVideoElement>('[data-page="career-face"] .kx-cam video')

/** 관상 계산용 사진의 긴 변 — readFace 의 점 좌표가 이 크기 기준이라 FaceScan 도 같은 크기로 그린다 */
export const FACE_EDGE = 960

/** 관상을 읽는 동안 — 사진 위에 얼굴 윤곽과 특징점을 찍어 보인다 */
export function FaceScan({ photo, reading }: { photo: string; reading: FaceReading | null }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas || !reading) return
    const image = new Image()
    image.onload = () => {
      // 점 좌표는 긴 변 FACE_EDGE 로 줄인 사진 기준 — 원본 크기 캔버스에 그리면 DSLR(긴 변 수천 px) 사진에서 선이 왼쪽 위로 작게 몰렸다(2026-12-20 별내 실기)
      const scale = Math.min(1, FACE_EDGE / Math.max(image.naturalWidth, image.naturalHeight))
      canvas.width = Math.round(image.naturalWidth * scale)
      canvas.height = Math.round(image.naturalHeight * scale)
      const ctx = canvas.getContext('2d')
      if (!ctx) return
      const unit = canvas.width / 360
      ctx.strokeStyle = 'rgba(255,255,255,0.9)'
      ctx.lineWidth = 1.6 * unit
      ctx.beginPath()
      reading.outline.forEach((point, i) => (i ? ctx.lineTo(point.x, point.y) : ctx.moveTo(point.x, point.y)))
      ctx.closePath()
      ctx.stroke()
      ctx.fillStyle = '#ffb347'
      for (const point of reading.points) { ctx.beginPath(); ctx.arc(point.x, point.y, 2.4 * unit, 0, Math.PI * 2); ctx.fill() }
    }
    image.src = photo
  }, [photo, reading])
  return (
    <div className="crr-scan">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={photo} alt="" draggable={false} />
      <canvas ref={ref} data-on={reading ? '' : undefined} />
      <i aria-hidden="true" />
    </div>
  )
}

export default function CareerMode() {
  const { lang, t: k, pc } = useKx()
  /** 노트북 영업용 데모(…?demo=) — 결과 [인쇄하기] → 인쇄 미리보기 창. 행사 링크·매장 키오스크는 그대로 */
  const demoLink = useDemoLink()
  const printPreview = pc && demoLink
  /** 펀그라운드 데모(…&site=funground) 노트북 화면 — 「FUN GROUND Editorial」 테마(pc/funground-editorial.css). 결과 왼쪽에 관상 사진을 크게 */
  const fungroundLink = useFungroundLink()
  const fgTheme = pc && fungroundLink
  // 노트북 — 결과 그림에 관상 사진이 들어가므로 '저장하지 않아요' 안내를 바꾼다
  const t = useMemo(() => {
    const base = kxText(CAREER_TEXT, lang)
    if (!pc) return base
    // 펀그라운드 — 얼굴을 못 찾으면 [관상 없이 계속] 단추가 나온다(안내 문구를 단추 이름에 맞춘다)
    return { ...base, facePrivacy: PC_PHOTO_NOTE[lang], ...(fgTheme && lang === 'ko' ? { faceFail: FG_FACE_FAIL } : {}) }
  }, [lang, pc, fgTheme])
  const [step, setStep] = useState<'start' | 'ask' | 'face' | 'ai' | 'result'>('start')
  /** 0 = 활동 고르기(여러 개) · 1 = MBTI · 2~6 = 상황 질문 */
  const [index, setIndex] = useState(0)
  const [picks, setPicks] = useState<CareerInterest[]>([])
  const [mbti, setMbti] = useState<MbtiType | null>(null)
  const [answers, setAnswers] = useState<(number | null)[]>(() => CAREER_QUESTIONS.map(() => null))
  /** 관상 — 찍은 사진(읽는 동안만 쓴다)과 읽은 결과 */
  const [shot, setShot] = useState<string | null>(null)
  const [reading, setReading] = useState<FaceReading | null>(null)
  /** 관상에 쓴 사진 — 노트북 화면에서 결과 그림에 넣는다 */
  const [facePhoto, setFacePhoto] = useState<string | null>(null)
  const [traits, setTraits] = useState<FaceTrait[]>([])
  // 펀그라운드 별내 — 손님마다 활동 칸 · 보기 차례와 동점 축 순서를 섞는다(2026-12-22: 첫 칸 · 첫 보기만 눌러도, 점수가 비겨도 늘 「만들기」가 앞서
  // 운영 로그 여섯 번이 모두 제품 디자이너 · 개발자 · 공간 디자이너였다). 키오스크 studio-career 는 그대로(같은 답 = 같은 결과)
  const [mix] = useState(() => ({
    tiles: shuffled(CAREER_INTERESTS.map((_, i) => i)),
    options: CAREER_QUESTIONS.map((q) => shuffled(q.options.map((_, i) => i))),
    tie: shuffled(CAREER_AXES),
  }))
  const tieOrder = fgTheme ? mix.tie : CAREER_AXES
  const [noFace, setNoFace] = useState(false)
  /** 얼굴을 못 찾은 사진 — 펀그라운드는 [관상 없이 계속]을 누르면 이 사진을 결과 카드 사진으로 쓴다(다시 찍으면 버린다) */
  const [missShot, setMissShot] = useState<string | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  const [cluesOpen, setCluesOpen] = useState(false)
  const [saving, setSaving] = useState(false)
  /** 펀그라운드 — 인쇄 미리보기 · QR 창(FgPrintOverlayLazy) */
  const [fgPrinting, setFgPrinting] = useState<FgSheetMode | null>(null)
  const [printing, setPrinting] = useState(false)
  /** AI 분석 — 결과에 붙는 풀이(실패·건너뛰기면 null) */
  const [analysis, setAnalysis] = useState<CareerAiAnalysis | null>(null)
  // 펀그라운드 — 결과 왼쪽 2×2 「직업 모습」(지금의 나 + 추천 직업 셋을 입은 나). AI 풀이를 시작할 때 만들기 시작한다
  const { looks: fgLooks, start: startFgLooks } = useFgCareerLooks()
  useFgLookModel(fgTheme)
  const aiRun = useRef(0)
  // 펀그라운드 — 셔터 카운트다운 5초(6종 같이, 2026-12-21 사용자 지시)
  const cam = useKxCamera(step === 'face' && !shot, fgTheme ? { count: FG_SHOT_COUNT_S } : undefined)
  const QUESTIONS_FROM = 2
  const lastAsk = QUESTIONS_FROM + CAREER_QUESTIONS.length - 1

  useKxScreen(step === 'start' ? 'start' : step === 'ai' || shot || cam.countdown !== null ? 'busy' : saving || guideOpen || cluesOpen ? KX_IDLE.save : step === 'result' ? KX_IDLE.result : step === 'face' ? (fgTheme ? FG_CAPTURE_IDLE_SILENT_S : KX_IDLE.camera) : KX_IDLE.step)

  // 질문에 답하는 동안 얼굴 인식 도구를 조금씩 받아 둔다(관상 단계에서 기다리지 않게)
  useEffect(() => {
    if (step !== 'ask') return
    return preloadVision('face')
  }, [step])
  useEffect(() => { if (step === 'face') void loadVision('face').catch(() => {}) }, [step])

  const result = useMemo(() => (step === 'result' ? exploreCareers(picks, answers.map((a) => a ?? 0), mbti, traits, [], tieOrder) : null), [step, picks, answers, mbti, traits, tieOrder])
  const clueTags = useMemo(() => [...(mbti ? [mbti] : []), ...(traits[0] ? [t.traits[traits[0]][0]] : [])], [mbti, traits, t])
  // 펀그라운드 A안 — 카드 앞 AI 캐릭터 스티커(src/lib/funground/fg-sticker.ts → /api/funground/avatar)는 사진이 확정된 뒤에만 만들기 시작한다:
  // 관상 읽기가 끝나 AI 풀이로 넘어갔거나 [관상 없이 계속]을 눌렀을 때(step 'ai' · 'result'). 얼굴을 못 찾아 다시 찍은 사진은 보내지 않는다
  const stickerReady = step === 'ai' || step === 'result'
  useEffect(() => { if (fgTheme && facePhoto && stickerReady) void fgSticker(facePhoto, 'ai') }, [fgTheme, facePhoto, stickerReady])
  /** 펀그라운드 카드 그리기 — 인쇄용(QR)은 fgWithPrintQr 안에서 다시 그린다 */
  const drawFgCareer = useCallback(async (): Promise<string> => {
    if (!result) throw new Error('결과가 없습니다')
    const combo = pickCareerCombo(result.axes)
    const top = result.careers[0]
    const image = await drawCareerPrint({
      ai: true,
      photo: facePhoto,
      sticker: await fgStickerWithin(facePhoto, 'ai'),
      tags: result.axes.slice(0, 2).map((axis) => t.axes[axis]),
      mbti,
      combo: analysis
        ? { title: analysis.headline, axes: `${t.axes[result.axes[0]]} × ${t.axes[result.axes[1]]}`, body: [analysis.insight, ...analysis.tips] }
        : { title: combo.title, axes: `${t.axes[combo.primary]} × ${t.axes[combo.secondary]}`, body: combo.body },
      careers: result.careers.map((id) => ({ name: t.careers[id].name, desc: t.careers[id].desc })),
      first: t.careers[top].first,
      date: new Date(),
      // 결과 왼쪽 2×2 「직업 모습」을 카드 사진 칸에도(2026-12-08 사용자 지시)
      looks: result.careers.map((id) => { const look = fgLooks[id]; return look?.status === 'ready' ? look.url : null }),
    })
    return image
  }, [result, t, analysis, facePhoto, mbti, fgLooks])
  const build = useCallback(async (): Promise<KxShareFile[]> => {
    if (!result) throw new Error('결과가 없습니다')
    if (fgTheme) {
      // 펀그라운드 데모(노트북판) — 4×6 「AI 미래 직업 탐색 카드」(FORTUNE! 카드와 같은 틀, 2026-11-26). AI 풀이가 없으면 B안의 축 조합 풀이로
      return [{ name: 'funground-career.jpg', type: 'image/jpeg', label: 'AI 미래 직업 탐색 카드', blob: await (await fetch(await drawFgCareer())).blob() }]
    }
    return [{ name: 'career-guide.jpg', type: 'image/jpeg', label: t.cardLabel, blob: await drawGuideCard(t, result, clueTags, analysis, pc ? facePhoto : null) }]
  }, [result, t, clueTags, analysis, pc, facePhoto, fgTheme, drawFgCareer])

  /** AI 분석 — 규칙이 고른 직업 셋과 답·관상 사진(있으면)을 보내 풀이를 받는다. 실패하거나 건너뛰면 풀이 없이 결과로 */
  const analyze = useCallback(async (photo: string | null, faceTraits: FaceTrait[]) => {
    const run = ++aiRun.current
    const started = Date.now()
    setAnalysis(null)
    setStep('ai')
    const r = exploreCareers(picks, answers.map((a) => a ?? 0), mbti, faceTraits, [], tieOrder)
    if (fgTheme && photo) startFgLooks(photo, r.careers)
    try {
      // 펀그라운드 — 사진은 AI 풀이에 보내지 않고(사진 속 외모 · 옷 · 표정을 말하지 않게), 관상은 기기가 읽은 인상의 풀이 문장만 「재미로 보는 인상」으로 보낸다
      const small = photo && !fgTheme ? (await photoCanvas(photo, 768)).toDataURL('image/jpeg', 0.85) : null
      const res = await fetch('/api/kiosk/experience/career', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: AbortSignal.timeout(100_000),
        body: JSON.stringify({
          lang, photo: small, mbti,
          interests: picks.map((id) => t.interests[id]),
          answers: CAREER_QUESTIONS.map((_, i) => ({ label: t.questions[i].title.join(' '), value: answers[i] === null ? '' : t.questions[i].options[answers[i]!] })),
          careers: r.careers.map((id) => ({ name: t.careers[id].name, desc: t.careers[id].desc })),
          traits: faceTraits.map((trait) => t.traits[trait][fgTheme ? 1 : 0]),
          ...(fgTheme ? { site: 'funground' } : {}),
        }),
      })
      const data = await res.json().catch(() => null)
      if (run === aiRun.current && res.ok && data?.analysis) setAnalysis(data.analysis as CareerAiAnalysis)
    } catch (error) {
      console.error('[kiosk] 직업 탐색 AI 분석 실패:', error)
    }
    // 펀그라운드 — AI 분석 화면을 일부러 최소 10초(2026-12-08 사용자 지시, 6종 같이)
    const hold = fgTheme ? FG_MIN_LOADING_MS - (Date.now() - started) : 0
    if (hold > 0) await new Promise((resolve) => window.setTimeout(resolve, hold))
    if (run === aiRun.current) setStep('result')
  }, [picks, answers, mbti, lang, t, fgTheme, startFgLooks, tieOrder])

  /** 관상 — 찍은 사진에서 인상을 읽는다. 읽는 동안 특징점이 찍히는 것을 잠깐 보여 준 뒤 AI 분석으로 */
  const read = useCallback(async (photo: string) => {
    setShot(photo)
    setReading(null)
    try {
      const found = await readFace(await photoCanvas(photo, FACE_EDGE))
      if (!found) { setNoFace(true); setMissShot(photo); setShot(null); return }
      setNoFace(false)
      setMissShot(null)
      setReading(found)
      setTraits(found.traits)
      setFacePhoto(photo)
      window.setTimeout(() => { setShot(null); void analyze(photo, found.traits) }, 2400)
    } catch (error) {
      console.error('[kiosk] 얼굴을 읽지 못했습니다:', error)
      setNoFace(true)
      setMissShot(photo)
      setShot(null)
    }
  }, [analyze])

  // 펀그라운드 NEXT! — 셋둘하나 · 찰칵 소리(2026-12-22, fg-sound.ts). 찍은 뒤 확인 없이 바로 넘어가 「이 사진으로 할까요?」는 없다
  useFgCountSound(fgTheme ? cam.countdown : null)
  // 펀그라운드 — 정면을 보면 자동으로 5초를 센다(2026-12-18, FgAutoShot.tsx · 5초는 2026-12-21). 촬영하기 단추와 같다
  const autoShot = useFgAutoShot({
    armed: Boolean(fgTheme) && step === 'face' && !shot && cam.state === 'ready' && cam.countdown === null,
    source: cam.element,
    onShoot: () => cam.shoot((photo) => void read(photo)),
  })
  // 펀그라운드 자동 인쇄(이 기기 설정, 2026-12-21) — 직업 화보 넷이 다 나온(또는 실패한) 뒤부터 센다. 한 손님 결과에 한 번
  const fgNextKey = fgTheme && printPreview && result ? `${result.careers.join()}|${facePhoto?.length ?? 0}|${facePhoto?.slice(-40) ?? ''}` : null
  const fgNextAuto = useFgAutoPrint({
    ready: !!fgNextKey && !!result && result.careers.every((id) => fgLooks[id] && fgLooks[id].status !== 'loading') && !guideOpen && !cluesOpen,
    paused: fgPrinting !== null,
    resultKey: fgNextKey,
    onPrint: () => setFgPrinting('print'),
  })

  if (step === 'start') {
    return (
      <KxStart
        brand={<KxHome />}
        wordmark="NEXT!"
        headline={t.headline}
        // eslint-disable-next-line @next/next/no-img-element
        art={<img className="kx-art-blend" src="/assets/kiosk-experiences/career-hero.webp" alt="" draggable={false} />}
        cta={fgTheme ? '시작하기' : t.cta}
        onStart={() => { setIndex(0); setStep('ask') }}
        foot={t.foot}
      >
        <p className="crr-sub">{t.sub}</p>
        <p className="crr-note">{t.note}</p>
      </KxStart>
    )
  }

  const top = <KxTop left={<KxHome />} center={<p className="crr-mark"><b>NEXT!</b><span>{t.tagline}</span></p>} right={<KxLang />} />
  const dots = (current: number) => <KxSteps labels={Array.from({ length: CAREER_TOTAL }, () => '')} current={current} compact />

  if (step === 'ask') {
    const kind = index === 0 ? 'interests' : index === 1 ? 'mbti' : 'question'
    const at = index - QUESTIONS_FROM
    const question = kind === 'question' ? CAREER_QUESTIONS[at] : null
    const text = kind === 'question' ? t.questions[at] : null
    const answered = kind === 'interests' ? picks.length > 0 : kind === 'mbti' ? true : answers[at] !== null
    const next = () => { if (index >= lastAsk) { setNoFace(false); setMissShot(null); setStep('face') } else setIndex(index + 1) }
    return (
      <KxPage name="career-ask">
        {top}
        {dots(index)}
        {/* 질문이 바뀔 때마다 새로 올라온다 */}
        <div className="crr-question" key={index}>
          <p className="crr-count"><b>{index + 1}</b> / {CAREER_TOTAL}</p>
          <h1 className="kx-title">{kind === 'interests' ? t.q1Title : kind === 'mbti' ? t.mbtiTitle : text!.title.map((line, i) => <span key={i}>{line}</span>)}</h1>
          <p className="kx-desc">{kind === 'interests' ? t.q1Sub : kind === 'mbti' ? t.mbtiSub : t.qSub}</p>
          {kind === 'interests' && (
            <div className="crr-tiles" role="group" aria-label={t.q1Title}>
              {(fgTheme ? mix.tiles : CAREER_INTERESTS.map((_, n) => n)).map((n, i) => {
                const { id, icon } = CAREER_INTERESTS[n]
                const Icon = ICONS[icon]
                const on = picks.includes(id)
                return (
                  <button key={id} type="button" aria-pressed={on} className="kx-tile crr-tile" data-on={on || undefined} data-tone={i % 4 === 1 || i % 4 === 2 ? 'warm' : undefined}
                    onClick={() => setPicks((list) => (on ? list.filter((a) => a !== id) : [...list, id]))}>
                    {on && <i className="crr-check" aria-hidden="true"><Check size={18} strokeWidth={3} /></i>}
                    <span className="crr-tile-icon"><Icon size={38} strokeWidth={1.6} aria-hidden="true" /></span>
                    <b>{t.interests[id]}</b>
                  </button>
                )
              })}
            </div>
          )}
          {kind === 'mbti' && (
            <div className="crr-mbti" role="radiogroup" aria-label={t.mbtiTitle}>
              {MBTI_TYPES.map((type) => (
                <button key={type} type="button" role="radio" aria-checked={mbti === type} data-on={mbti === type || undefined} onClick={() => setMbti(mbti === type ? null : type)}>{type}</button>
              ))}
            </div>
          )}
          {kind === 'mbti' && <p className="crr-mbti-note" key={mbti ?? 'none'}>{mbti ? mbtiLetters(mbti).slice(0, 2).map((letter) => t.mbtiLetters[letter]).join(' · ') : t.mbtiSkip}</p>}
          {kind === 'question' && (
            <div className="crr-options" role="radiogroup" aria-label={text!.title.join(' ')}>
              {(fgTheme ? mix.options[at] : question!.options.map((_, n) => n)).map((i) => {
                const Icon = ICONS[question!.icons[i]]
                const on = answers[at] === i
                return (
                  <button key={i} type="button" role="radio" aria-checked={on} className="kx-tile crr-option" data-on={on || undefined}
                    onClick={() => setAnswers((list) => list.map((value, n) => (n === at ? i : value)))}>
                    <span className="crr-option-icon"><Icon size={40} strokeWidth={1.6} aria-hidden="true" /></span>
                    <b>{text!.options[i]}</b>
                    <i className="crr-radio" aria-hidden="true">{on && <Check size={20} strokeWidth={3} />}</i>
                  </button>
                )
              })}
            </div>
          )}
        </div>
        <div className="kx-spacer" />
        {kind === 'interests'
          ? <p className="crr-pill" aria-live="polite">{t.picked(picks.length)}</p>
          : <button type="button" className="crr-pill crr-pill--btn" onClick={() => setIndex(index - 1)}>{t.prevQ}</button>}
        <button type="button" className="kx-btn kx-btn--primary kx-btn--wide crr-next" disabled={!answered} onClick={next}>
          {kind === 'mbti' && !mbti ? t.mbtiSkip : t.nextQ}<ArrowRight size={28} strokeWidth={2.4} aria-hidden="true" />
        </button>
        <KxFoot>{t.foot}</KxFoot>
      </KxPage>
    )
  }

  if (step === 'face') {
    return (
      <KxPage name="career-face">
        {top}
        {dots(CAREER_TOTAL - 1)}
        <h1 className="kx-title crr-face-title">{t.faceTitle.map((line, i) => <span key={i}>{line}</span>)}</h1>
        <p className="kx-desc">{t.faceSub}</p>
        <div className="kx-cam-slot">
          {/* 펀그라운드 노트북판 — 3:4 칸 둘레 검정 띠 대신 같은 장면을 흐리게(2026-12-20) */}
          {fgTheme && pc && <FgBackdrop src={shot} live={faceVideo} />}
          {shot
            ? <FaceScan photo={shot} reading={reading} />
            : (
              <KxCamView cam={cam}>
                <svg className="crr-face-guide" viewBox="0 0 300 400" aria-hidden="true"><ellipse cx="150" cy="182" rx="94" ry="126" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="2.2" strokeDasharray="7 7" /></svg>
                <FgAutoHint state={autoShot} />
              </KxCamView>
            )}
        </div>
        {shot
          ? <p className="crr-reading" role="status"><KxSpinner size={24} />{t.faceReading}</p>
          : noFace
            ? <p className="crr-alert" role="alert"><b>{t.faceFail[0]}</b>{t.faceFail[1]}</p>
            : <p className="crr-privacy">{t.facePrivacy}</p>}
        <div className="crr-face-actions">
          {/* 노트북 — 결과 그림에 사진이 들어가야 해서 건너뛰기는 카메라가 안 될 때만 */}
          {(!pc || cam.state === 'error') && (
            <button type="button" className="kx-btn" disabled={Boolean(shot) || cam.countdown !== null} onClick={() => { setTraits([]); setFacePhoto(null); void analyze(null, []) }}>{t.faceSkip}</button>
          )}
          {/* 펀그라운드 — 얼굴을 한 번 못 찾으면: 방금 찍은 사진을 결과 카드 사진으로 쓰고 관상 단서만 빼고 풀이로 */}
          {fgTheme && noFace && missShot && !shot && cam.state !== 'error' && (
            <button type="button" className="kx-btn crr-noface-go" disabled={cam.countdown !== null}
              onClick={() => { const photo = missShot; setNoFace(false); setMissShot(null); setTraits([]); setFacePhoto(photo); void analyze(photo, []) }}>{FG_NO_FACE_CONTINUE}</button>
          )}
          <button type="button" className="kx-btn kx-btn--primary" disabled={Boolean(shot) || cam.state !== 'ready' || cam.countdown !== null} onClick={() => cam.shoot((photo) => void read(photo))}>
            <ScanFace size={26} strokeWidth={2} aria-hidden="true" />{fgTheme ? '촬영하기' : t.faceShoot /* 펀그라운드 — 「관상 보기」 대신(2026-12-08 사용자 지시) */}
          </button>
        </div>
        <KxFoot>{t.faceDisclaimer}</KxFoot>
      </KxPage>
    )
  }

  if (step === 'ai') {
    return (
      <KxPage name="career-ai">
        {top}
        <div className="crr-ai-wait" role="status" aria-live="polite">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/assets/kiosk-experiences/career-hero.webp" alt="" draggable={false} />
          <KxSpinner size={40} />
          <h1 className="kx-title">{t.aiWait}</h1>
          <p className="kx-desc">{t.aiWaitSub}</p>
        </div>
        <div className="kx-spacer" />
        <button type="button" className="kx-btn kx-btn--wide" onClick={() => { aiRun.current++; setStep('result') }}>{t.aiSkip}</button>
        <KxFoot>{t.faceDisclaimer}</KxFoot>
      </KxPage>
    )
  }

  if (!result) return null
  const topCareer = result.careers[0]
  /** 영수증 — 탐색해 볼 직업 셋 · AI 풀이 · 작은 첫 도전(QR 은 영수증 창이 붙인다) */
  const receipt = (): KxReceipt => ({
    tag: 'NEXT!', title: t.resultTitle, subtitle: t.tagline,
    blocks: [
      { kind: 'image', src: axisArt(CAREERS[topCareer].primary), width: 300, tone: 160 },
      { kind: 'text', text: [...result.axes.slice(0, 2).map((axis) => `#${t.axes[axis]}`), ...clueTags.map((clue) => `#${clue}`)].join('  '), small: true, bold: true, center: true },
      { kind: 'rule' }, { kind: 'heading', text: t.receiptCareers },
      { kind: 'list', items: result.careers.map((id) => `${t.careers[id].name} — ${t.careers[id].desc}`) },
      ...(analysis ? [{ kind: 'rule' as const }, { kind: 'heading' as const, text: `${t.aiTitle} · ${analysis.headline}` }, { kind: 'text' as const, text: analysis.insight }, { kind: 'list' as const, items: [...analysis.photo, ...analysis.tips] }] : []),
      { kind: 'rule' }, { kind: 'heading', text: t.firstLabel }, { kind: 'text', text: t.careers[topCareer].first, bold: true },
      { kind: 'list', items: t.guides[CAREERS[topCareer].primary] },
      { kind: 'text', text: t.resultFoot, small: true, center: true },
    ],
    foot: t.facePrivacy,
  })
  const hasClues = Boolean(mbti) || traits.length > 0
  // 받는 그림에 AI 풀이도 들어간다 — 풀이가 다르면 다른 결과로 보고 다시 올린다
  const shareKey = `${lang}|${result.careers.join()}|${clueTags.join()}|${analysis?.headline ?? ''}|${pc && facePhoto ? facePhoto.length : 0}`
  const heading = (
    <>
      <p className="crr-done"><i aria-hidden="true"><Check size={16} strokeWidth={3} /></i>{t.done}</p>
      <h1 className="kx-title crr-result-title">{t.resultTitle}</h1>
      <p className="kx-desc">{t.resultSub}</p>
      <p className="crr-tags">
        {result.axes.slice(0, 2).map((axis) => <span key={axis}>#{t.axes[axis]}</span>)}
        {clueTags.map((clue) => <span key={clue} data-clue>{clue}</span>)}
      </p>
    </>
  )
  // 펀그라운드 — 풀이 칸은 늘 보인다: AI 풀이가 없으면(실패 · 금지 표현 · 기다리지 않음) 규칙표 풀이(career-combos.ts, 인쇄 카드와 같은 글)로. 머리는 「재미로 보는 풀이」
  const fgCombo = fgTheme ? pickCareerCombo(result.axes) : null
  const shown = analysis ?? (fgCombo ? { headline: fgCombo.title, insight: fgCombo.body.join(' '), photo: [], tips: [] } : null)
  const aiPart = (
    <>
      {shown && (
        <section className="crr-ai" aria-label={fgTheme ? FG_READING_LABEL : t.aiTitle}>
          <em><Sparkles size={16} strokeWidth={2} aria-hidden="true" />{fgTheme ? FG_READING_LABEL : t.aiTitle}</em>
          <b>{shown.headline}</b>
          <p>{shown.insight}</p>
          {shown.photo.length + shown.tips.length > 0 && <ul>{[...shown.photo, ...shown.tips].map((line, i) => <li key={i}>{line}</li>)}</ul>}
        </section>
      )}
    </>
  )
  const careerList = (
    <ol className="crr-careers" data-tight={hasClues || Boolean(analysis) || undefined}>
      {result.careers.map((id) => {
        const career = CAREERS[id]
        return (
          <li key={id} className="crr-career">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={axisArt(career.primary)} alt="" draggable={false} />
            <div>
              <b>{t.careers[id].name}</b>
              <span>{t.careers[id].desc}</span>
              <p className="crr-tags">{[career.primary, career.secondary].filter((axis): axis is CareerAxis => Boolean(axis)).map((axis) => <span key={axis}>#{t.axes[axis]}</span>)}</p>
            </div>
          </li>
        )
      })}
    </ol>
  )
  const cluesPart = (
    <>
      {/* 펀그라운드 노트북판은 「나를 읽은 단서」 상자를 뺀다(2026-12-08 사용자 지시) — AI 풀이가 그 자리까지 쓴다 */}
      {hasClues && !fgTheme && (
        <button type="button" className="crr-clues" onClick={() => setCluesOpen(true)}>
          <ScanFace size={30} strokeWidth={1.7} aria-hidden="true" />
          <span><em>{t.clues}</em><b>{[mbti, ...traits.slice(0, 2).map((trait) => t.traits[trait][0])].filter(Boolean).join(' · ')}</b></span>
          <i>{t.cluesOpen}<ArrowRight size={15} strokeWidth={2.4} aria-hidden="true" /></i>
        </button>
      )}
    </>
  )
  const firstPart = (
    <section className="crr-first">
      <Lightbulb size={38} strokeWidth={1.6} aria-hidden="true" />
      <div>
        <em>{t.firstLabel}</em>
        <b>{t.careers[topCareer].first}</b>
        <span>{t.firstNote}</span>
      </div>
      <button type="button" onClick={() => setGuideOpen(true)}>{t.guide}<ArrowRight size={16} strokeWidth={2.4} aria-hidden="true" /></button>
    </section>
  )
  const takePart = (
    <div className="crr-take">
      {/* 노트북(pc)에는 영수증 프린터가 없다 — 휴대폰으로 받기 하나를 크게. 영업용 데모(…?demo=)는 [인쇄하기] → 인쇄 미리보기 + QR */}
      <FgAutoPrintBar left={fgNextAuto.left} onNow={fgNextAuto.now} onStop={fgNextAuto.stop} />
      <button type="button" className={pc ? 'kx-btn kx-btn--primary crr-next' : 'kx-btn crr-next'} onClick={() => (fgTheme && printPreview ? (fgNextAuto.stop(), setFgPrinting('print')) : setSaving(true))}>
        {printPreview ? <Printer size={24} strokeWidth={2.2} aria-hidden="true" /> : <Download size={24} strokeWidth={2.2} aria-hidden="true" />}{printPreview ? t.print : t.save}
      </button>
      {/* 펀그라운드 데모 — 목업대로 [인쇄하기] 옆에 흰 [QR로 받기](같은 미리보기 창: 카드 + QR) */}
      {fgTheme && printPreview && (
        <button type="button" className="kx-btn crr-next crr-qr" onClick={() => setFgPrinting('qr')}>QR로 받기</button>
      )}
      {!pc && (
        <button type="button" className="kx-btn kx-btn--primary crr-next" onClick={() => setPrinting(true)}>
          <Printer size={24} strokeWidth={2.2} aria-hidden="true" />{t.print}
        </button>
      )}
    </div>
  )
  return (
    <KxPage name="career-result">
      {top}
      {pc ? (
        // 노트북 가로 화면 — 왼쪽은 나에 대한 풀이, 오른쪽은 탐색해 볼 직업과 받기
        <div className="crr-pc-cols">
          {fgTheme && (
            <figure className="crr-fg-photo" data-grid={facePhoto ? '' : undefined}>
              {facePhoto ? (
                <FgCareerGrid photo={facePhoto} careers={result.careers} looks={fgLooks} nameOf={(id) => t.careers[id].name} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element
                <img src="/assets/booth-programs/funground-editorial/next-hero.webp" alt="" draggable={false} />
              )}
              <figcaption>{result.axes.slice(0, 2).map((axis) => t.axes[axis]).join(' × ')}</figcaption>
            </figure>
          )}
          <div className="crr-pc-side">{heading}{aiPart}{cluesPart}</div>
          <div className="crr-pc-main">{careerList}{firstPart}{takePart}</div>
        </div>
      ) : (
        <>
          {heading}{aiPart}{careerList}{cluesPart}{firstPart}
          <div className="kx-spacer" />
          {takePart}
        </>
      )}
      <KxFoot>{t.resultFoot}</KxFoot>
      {guideOpen && (
        <div className="kx-sheet" role="dialog" aria-modal="true" aria-label={t.guideTitle} onPointerDown={(event) => { if (event.target === event.currentTarget) setGuideOpen(false) }}>
          <div className="kx-sheet-card crr-guide">
            <button type="button" className="kx-sheet-x" aria-label={k.close} onClick={() => setGuideOpen(false)}><X size={24} strokeWidth={2} aria-hidden="true" /></button>
            <h2>{t.guideTitle}</h2>
            <p className="kx-sheet-desc">{t.careers[topCareer].first}</p>
            <ol>{t.guides[CAREERS[topCareer].primary].map((line, i) => <li key={i}><b>{i + 1}</b><span>{line}</span></li>)}</ol>
            <button type="button" className="kx-btn kx-btn--primary" onClick={() => setGuideOpen(false)}>{fgTheme ? '닫기' : 'OK'}</button>
          </div>
        </div>
      )}
      {cluesOpen && (
        <div className="kx-sheet" role="dialog" aria-modal="true" aria-label={t.clues} onPointerDown={(event) => { if (event.target === event.currentTarget) setCluesOpen(false) }}>
          <div className="kx-sheet-card crr-guide crr-clue-sheet">
            <button type="button" className="kx-sheet-x" aria-label={k.close} onClick={() => setCluesOpen(false)}><X size={24} strokeWidth={2} aria-hidden="true" /></button>
            <h2>{t.clues}</h2>
            {mbti && (
              <>
                <h3>MBTI · {mbti}</h3>
                <ul>{mbtiLetters(mbti).map((letter) => <li key={letter}><b>{letter}</b><span>{t.mbtiLetters[letter]}</span></li>)}</ul>
              </>
            )}
            {traits.length > 0 && (
              <>
                <h3>{t.faceSheetTitle}</h3>
                <ul>{traits.map((trait) => <li key={trait}><b><ScanFace size={18} strokeWidth={2} aria-hidden="true" /></b><span><strong>{t.traits[trait][0]}</strong>{t.traits[trait][1]}</span></li>)}</ul>
              </>
            )}
            <p className="kx-sheet-keep">{t.faceDisclaimer}</p>
            <button type="button" className="kx-btn kx-btn--primary" onClick={() => setCluesOpen(false)}>{fgTheme ? '닫기' : 'OK'}</button>
          </div>
        </div>
      )}
      {/* 펀그라운드 — 6종 같은 인쇄 미리보기 · QR 창(FgResultSheet, 2026-12-08 UX 점검 #5) */}
      {fgPrinting && result && (
        <FgPrintOverlayLazy
          program="next" mode={fgPrinting} cacheKey={`next|${shareKey}|${result.careers.map((id) => fgLooks[id]?.status ?? '').join()}`}
          make={async () => {
            const image = await drawFgCareer()
            return { image, label: '미래 직업 카드', fileName: 'funground-career', printer: 'photo', withQr: (url) => fgWithPrintQr(url, drawFgCareer) }
          }}
          onClose={() => setFgPrinting(null)}
        />
      )}
      <KxSaveSheet open={saving} cacheKey={shareKey} build={build} onClose={() => setSaving(false)} title={t.saveTitle} preview={printPreview} />
      <KxReceiptSheet open={printing} cacheKey={shareKey} build={build} receipt={receipt} onClose={() => setPrinting(false)} />
    </KxPage>
  )
}
