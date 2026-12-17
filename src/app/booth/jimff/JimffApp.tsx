'use client'

// 제천국제음악영화제(JIMFF) 겨울 홍보부스 「JIMFFLEX」 포토부스(2026-12-12 초안, 행사 2026-12-23 ~ 2027-01-30 · 제천 빈 상가).
// 빨간 벨벳 백월 앞 30cm 무대에 손님이 서고, 3m 앞 빈티지 나무 카메라 외관 안의 Canon 200D(세로)가 찍는다.
// 이 화면은 무대 쪽 43″ 가로 모니터(1920×1080)에 뜬다 — 손님은 화면을 만지지 않고, 무선 리모컨 버튼 하나로 움직인다.
//   1 대기 — 세로 라이브뷰 · 「리모컨을 누르면 촬영이 시작됩니다」
//   2 촬영 — 카운트다운 · n / 컷 수 · 점 · 다음 포즈 · 남은 시간 빨간 줄 · 셔터 순간 하얀 번쩍임. 누르면 일시정지 / 계속
//   3 결과 — 4×6 인화본 미리보기 · 「TICKET BOX에서 받아 가세요」 · 폰 저장 QR. 인화는 저절로 보내고 정한 시간 뒤(또는 누르면) 대기로
//   4 운영자 — F2 또는 오른쪽 아래 길게 누르기(BoothAdminLayer). 상태 · 오늘 촬영 · 인화 남음 · 다시 찍기 · 인화 · 대기 화면 · 설정
// 디자인: B2B 화면초안(PJ-2612-16 …/포토부스_프로그램_화면초안_1212). 거의 검정 바탕 · 흰 글씨 · 깊은 빨강 하나 · 1px 선 · Pretendard 한 가지.
// 리모컨 입력은 src/lib/booth/jimff/remote.ts 한 곳, 설정은 src/lib/booth/jimff/settings.ts(이 기기), 인화본은 ./jimff-print.ts.

import { useCallback, useEffect, useRef, useState, type CSSProperties } from 'react'
import { useBoothAdminRequest } from '@/lib/booth/admin-bus'
import { requestDemoTicket } from '@/lib/booth/demo'
import { requestFreeIdolTicket } from '@/lib/booth/pass-policy'
import { fallbackAward, seasonOn, SEASONS, type JimffAiModel, type JimffAward, type JimffSeason } from '@/lib/booth/jimff/awards'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { countBoothStat, setStatsMode } from '@/lib/booth/stats'
import { uploadResultPhoto } from '@/lib/booth/print-qr'
import { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { addTodayShot, effectiveFrame, JIMFF_MODE, poseAt, readJimffSettings, useJimffSettings, writeJimffSettings, type JimffSettings } from '@/lib/booth/jimff/settings'
import { primaryKeyLabel, useRemoteInput } from '@/lib/booth/jimff/remote'
import { logProgramShot, makeScreenQr, markProgramShot, savePhoto } from '../programs/save'
import { makeStripQr } from '../programs/strip-print'
import { BoothAdminDialog } from '../BoothAdminDialog'
import { loadJimffFonts, renderJimffPrint } from './jimff-print'
import { useStageCamera, type StageCamera } from './use-stage-camera'
import { FlapBoard, FlapTile, LOGO_ROWS } from './Flap'
import { keepFaces, preloadFaceKeep, readShotFaces } from './jimff-face'
import { JimffOperator, type JimffJob } from './JimffOperator'
import './jimff.css'

const BASE_W = 1920
const BASE_H = 1080
/** 큰 전광판 한 칸 높이(4칸 × 2줄이 오른쪽 칸 1064px 에 꽉 찬다) */
const BOARD_TILE = 331
/** 폰 저장 주소를 이만큼 못 받으면 QR 없이 인화한다 */
const UPLOAD_WAIT_MS = 12_000
/** 결과 연출 — 다 만든 컷들이 오른쪽에서 왼쪽으로 갤러리처럼 지나간 뒤(jimff.css jc-pan 과 같은 길이) 인화본 · QR 이 떠오른다 */
const REVEAL_MS = 11_000
/** 갤러리에 띄울 컷 크기(화면 높이 820px 칸) */
const REVEAL_W = 720

type Phase = 'idle' | 'shoot' | 'review' | 'result'

/**
 * 찍은 사진 확인(2026-12-13 사용자 지시) — 가만히 있으면 넘어가고, 리모컨을 누르면 다시 찍는다.
 * 「넘어가려고」 누른 손님이 사진을 잃지 않게 두 번에 나눈다: 첫 번째 누름은 묻기만 하고(asking), 한 번 더 눌러야 다시 찍는다.
 */
interface Review { src: string; span: number; endsAt: number; opensAt: number; asking: boolean }
/** 확인 화면이 뜬 직후의 누름은 받지 않는다 — 마지막 셔터에 맞춰 누른 손이 다시 찍기로 이어지지 않게 */
const REVIEW_GUARD_MS = 1500
/** 「다시 찍을까요?」를 묻는 시간 — 지나면 이 사진으로 넘어간다 */
const RETAKE_ASK_MS = 6000

interface Shoot {
  /** 지금 세는 컷(0부터) */
  index: number
  /** 이 카운트다운의 전체 길이(ms) */
  span: number
  /** 셔터 시각(performance.now) — 멈춰 있으면 의미 없음 */
  endsAt: number
  /** 멈춘 동안 남은 시간(ms) — null 이면 도는 중 */
  paused: number | null
  /** 셔터를 누르고 사진을 받는 중 */
  capturing: boolean
}

function useStageScale() {
  const [scale, setScale] = useState(1)
  useEffect(() => {
    const fit = () => setScale(Math.min(window.innerWidth / BASE_W, window.innerHeight / BASE_H))
    fit()
    window.addEventListener('resize', fit)
    return () => window.removeEventListener('resize', fit)
  }, [])
  return scale
}

/** 화면을 다시 그리게 하는 시계(100ms) — on 일 때만 */
function useTicker(on: boolean) {
  const [now, setNow] = useState(() => (typeof performance === 'undefined' ? 0 : performance.now()))
  useEffect(() => {
    if (!on) return
    let raf = 0
    let last = 0
    const loop = (t: number) => {
      if (t - last >= 100) { last = t; setNow(t) }
      raf = window.requestAnimationFrame(loop)
    }
    raf = window.requestAnimationFrame(loop)
    return () => window.cancelAnimationFrame(raf)
  }, [on])
  return now
}

const withTimeout = <T,>(p: Promise<T>, ms: number) => Promise.race([p, new Promise<never>((_, reject) => window.setTimeout(() => reject(new Error('시간 초과')), ms))])

/** AI 레드카펫 사진 — 서버가 네 컷을 동시에. best(GPT) 보통 75초 · mid(FLUX.3) 45초 · fast(Seedream) 15초. 이보다 늦으면 평상복 원본으로(서버 maxDuration 180초) */
const AI_WAIT_MS = 175_000
/** 만드는 화면의 막대가 이만큼에 가득 찬다(그 뒤로는 끝에서 기다린다) */
const AI_EXPECT_MS: Record<JimffAiModel, number> = { best: 80_000, mid: 55_000, fast: 20_000 }
const AI_WAIT_NOTE: Record<JimffAiModel, string> = { best: '1분쯤 걸려요', mid: '1분 안에 끝나요', fast: '잠깐이면 돼요' }
/** 서버로 보내는 컷 크기 — 세로 2:3, 한 장 1.5MB 안 */
const AI_SEND_W = 1024

type Award = { title: string; review: string; band: string; ai: boolean }

function shrink(shot: HTMLCanvasElement, width: number): string {
  if (shot.width <= width) return shot.toDataURL('image/jpeg', 0.88)
  const c = document.createElement('canvas')
  c.width = width; c.height = Math.round(shot.height * (width / shot.width))
  const ctx = c.getContext('2d')!
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(shot, 0, 0, c.width, c.height)
  return c.toDataURL('image/jpeg', 0.88)
}

function toCanvas(src: string): Promise<HTMLCanvasElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => {
      const c = document.createElement('canvas')
      c.width = img.naturalWidth; c.height = img.naturalHeight
      c.getContext('2d')!.drawImage(img, 0, 0)
      resolve(c)
    }
    img.onerror = () => reject(new Error('AI 사진을 열지 못했어요.'))
    img.src = src
  })
}

const wait = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms))

type Dressed = { images?: (string | null)[]; award?: JimffAward; awardAi?: boolean; error?: string }

/** AI 사진 요청 한 번(표 하나) — 안 되면 이유를 던진다 */
async function requestDress(shots: HTMLCanvasElement[], season: JimffSeason, model: JimffAiModel, demo: boolean): Promise<Dressed> {
  const ticket = demo ? await requestDemoTicket() : await requestFreeIdolTicket()
  if (!ticket) throw new Error('AI 표를 받지 못했어요(데모 상한 · 이용권 모드).')
  const ctrl = new AbortController()
  const timer = window.setTimeout(() => ctrl.abort(), AI_WAIT_MS)
  try {
    const res = await fetch('/api/photobooth/jimff', {
      method: 'POST', cache: 'no-store', signal: ctrl.signal, headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket, season, model, photos: shots.map((s) => shrink(s, AI_SEND_W)) }),
    })
    const data = (await res.json().catch(() => null)) as Dressed | null
    if (!res.ok || !data) throw new Error(data?.error ?? `AI 서버 응답 ${res.status}`)
    return data
  } catch (cause) {
    throw ctrl.signal.aborted ? new Error('AI 가 3분 안에 끝나지 않았어요.') : cause
  } finally {
    window.clearTimeout(timer)
  }
}

/**
 * AI 시상식(운영계획(안) 07) — 컷마다 시즌 시상식 의상을 입히고 수상 부문 · 심사평을 받는다.
 * 컷마다 원본 얼굴을 다시 덮고 같은 사람인지 확인한다(jimff-face.ts). 얼굴이 다르면 그 컷만 한 번 더 만들고, 그래도 다르면 찍은 사진 그대로 —
 * 원본과 다른 얼굴은 인화하지 않는다(2026-12-13 사용자 지시).
 * 못 만든 컷은 평상복 원본, 수상은 미리 쓴 문장 — 손님은 어떤 경우에도 인화본을 받는다.
 */
async function dressShots(shots: HTMLCanvasElement[], season: JimffSeason, model: JimffAiModel, demo: boolean): Promise<{ pics: HTMLCanvasElement[]; award: Award; made: number; error: string | null }> {
  const band = SEASONS[season].band
  try {
    // 찍은 얼굴은 AI 를 기다리는 동안 읽어 둔다
    //   한 컷 읽을 때마다 화면에 차례를 넘긴다(한꺼번에 읽으면 그동안 화면이 멈춘다). 요청을 먼저 보낸다
    let turn: Promise<unknown> = wait(400)
    const reads = shots.map((shot) => {
      const read = turn.then(() => wait(60)).then(() => readShotFaces(shot)).catch(() => null)
      turn = read
      return read
    })
    const data = await requestDress(shots, season, model, demo)
    const pics = [...shots]
    const notes: string[] = []
    /** 받은 그림을 확인해 채우고, 다시 만들 컷 번호를 돌려준다 */
    const take = async (images: (string | null)[] | undefined, order: number[]): Promise<number[]> => {
      const again: number[] = []
      for (const [k, i] of order.entries()) {
        const src = images?.[k]
        const pic = src ? await toCanvas(src).catch(() => null) : null
        if (!pic) continue
        await wait(30)
        const kept = await keepFaces(shots[i], pic, reads[i])
        console.log(`[jimff-face] ${i + 1}컷`, kept.ok ? '통과' : kept.why, kept.faces.map((f) => `${f.before.toFixed(2)}→${f.after.toFixed(2)}`).join(' '))
        if (kept.ok) pics[i] = kept.image
        else { notes.push(`${i + 1}컷 ${kept.why}`); if (kept.again) again.push(i) }
      }
      return again
    }
    const again = await take(data.images, shots.map((_, i) => i))
    if (again.length) {
      try { await take((await requestDress(again.map((i) => shots[i]), season, 'mid', demo)).images, again) } catch (cause) { console.warn('[jimff] 다시 만들기 실패:', cause) }
    }
    const made = pics.filter((p, i) => p !== shots[i]).length
    const award = data.award?.title ? { title: data.award.title, review: data.award.review, band, ai: data.awardAi === true } : { ...fallbackAward(), band, ai: false }
    return { pics, award, made, error: made < shots.length ? `${shots.length - made}컷은 원본 사진으로 넣었어요${notes.length ? ` (${notes.join(', ')})` : ''}.` : null }
  } catch (cause) {
    return { pics: shots, award: { ...fallbackAward(), band, ai: false }, made: 0, error: cause instanceof Error ? cause.message : 'AI 요청 실패' }
  }
}

/** 폰 저장본을 올려 주소 · 화면 QR 을 받는다 — 데모는 데모 표, 행사 기기는 촬영 기록(통계에도 남는다) */
async function uploadPhone(jpeg: string, demo: boolean): Promise<{ url: string; qr: string; shotId: string | null }> {
  if (demo) {
    const ticket = await requestDemoTicket()
    if (!ticket) throw new Error('데모 표를 받지 못했어요.')
    const link = await savePhoto(ticket, jpeg)
    return { url: link.url, qr: link.qr, shotId: null }
  }
  const shotId = await logProgramShot(JIMFF_MODE)
  if (!shotId) throw new Error('촬영 기록을 남기지 못했어요.')
  const path = await uploadResultPhoto({ shotId }, jpeg)
  const url = `${window.location.origin}${path}?plain=1`
  return { url, qr: await makeScreenQr(url), shotId }
}

/**
 * 인화 — 부스 앱(윈도우 tools/booth-app)이면 프린터로 바로. 브라우저면 미리보기만(인쇄 창을 띄우면 손님 화면이 멈춘다) —
 * 그때 「인화 남음」은 시험 삼아 줄이지만 통계 · 촬영 기록의 인화 표시는 남기지 않는다
 */
async function printSheet(sheet: string, copies: number): Promise<'sent' | 'preview'> {
  const shell = getBoothShell()
  if (shell) {
    const result = await shell.print(sheet, copies > 1 ? { copies } : undefined)
    if (!result.ok) throw new Error(result.error || '프린터가 응답하지 않아요.')
    countBoothStat('print', copies)
  }
  writeJimffSettings((s) => ({ ...s, paperLeft: Math.max(0, s.paperLeft - copies) }))
  return shell ? 'sent' : 'preview'
}

export function JimffApp({ demo }: { demo: boolean }) {
  const settings = useJimffSettings()
  const scale = useStageScale()
  const camera = useStageCamera({ rotation: settings.rotation, mirror: settings.mirror })
  const [phase, setPhase] = useState<Phase>('idle')
  const [shoot, setShoot] = useState<Shoot | null>(null)
  const [review, setReview] = useState<Review | null>(null)
  const [flash, setFlash] = useState(0)
  const [resultAt, setResultAt] = useState(0)
  const [job, setJob] = useState<JimffJob | null>(null)
  const [operator, setOperator] = useState(false)
  const [admin, setAdmin] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  /** AI 시상식 사진을 만드는 중 — 시작 시각(performance.now), 아니면 0. 이동안 리모컨 · 결과 타이머는 기다린다 */
  const [making, setMaking] = useState(0)
  /** 만드는 동안 흐리게 보여 줄 평상복 인화본 · 이번 시즌 */
  const [draft, setDraft] = useState<{ src: string; season: JimffSeason } | null>(null)
  /** 결과 연출 중인 컷들(data URL) — 끝나면 null 이 되고 인화본 · QR 화면, 결과 시간은 그때부터 센다 */
  const [reveal, setReveal] = useState<string[] | null>(null)
  const shotsRef = useRef<HTMLCanvasElement[]>([])
  /** 이번 촬영의 설정(촬영 중 설정을 바꿔도 이번 손님은 그대로) — 콜백은 ref, 화면은 state */
  const runRef = useRef<JimffSettings>(settings)
  const [runShown, setRunShown] = useState<JimffSettings>(settings)
  const sessionRef = useRef(0)
  const reviewHoldRef = useRef(0)
  const now = useTicker(phase !== 'idle')

  const screenSettings = useScreenBackgrounds('booth')
  const { baseSettings, synced } = screenSettings

  useEffect(() => { document.title = 'JIMFFLEX' }, [])
  // 얼굴 지키기 모델을 대기 화면에서 미리 받아 둔다
  useEffect(() => { if (settings.ai) preloadFaceKeep() }, [settings.ai])
  // 이 부스 통계(관리자 창 「통계」) — 데모는 세지 않는다
  useEffect(() => { setStatsMode(demo ? null : JIMFF_MODE); return () => setStatsMode(null) }, [demo])
  // 관리자 창에서 운영 모드를 바꾸면 손님이 없을 때 새로고침 — BoothScreen 이 다시 고른다
  useEffect(() => {
    if (demo || !synced || phase !== 'idle' || operator || admin) return
    if ((baseSettings.mode ?? null) !== JIMFF_MODE) window.location.reload()
  }, [demo, synced, phase, operator, admin, baseSettings.mode])
  // 오른쪽 아래 길게 누르기(BoothAdminLayer) → 운영자 화면
  // 오른쪽 아래 길게 누르기는 어느 프로그램이든 같은 관리자 창(2026-12-17). 운영자 화면은 F2 나 관리자 홈의 칸으로 연다
  useBoothAdminRequest(() => { if (!demo) { setOperator(false); setAdmin(true) } })

  const goIdle = useCallback(() => {
    sessionRef.current += 1
    setPhase('idle'); setShoot(null); setReview(null); setMaking(0); setDraft(null); setReveal(null); shotsRef.current = []
  }, [])

  /** retake: 같은 손님이 다시 찍는다 — 시작 통계를 또 세지 않는다 */
  const startShoot = useCallback((retake = false) => {
    if (camera.state !== 'ready') { setNotice(camera.error ?? '카메라를 준비하는 중이에요.'); if (retake) goIdle(); return }
    const run = readJimffSettings()
    runRef.current = run
    setRunShown(run)
    sessionRef.current += 1
    shotsRef.current = []
    setNotice(null); setReview(null)
    const span = run.firstSec * 1000
    setShoot({ index: 0, span, endsAt: performance.now() + span, paused: null, capturing: false })
    setPhase('shoot')
    if (!demo && !retake) countBoothStat('start')
  }, [camera.state, camera.error, demo, goIdle])

  /** 다 찍었다 — 결과 화면, 인화본 만들기 · 올리기 · 인화(화면이 대기로 돌아가도 끝까지 간다) */
  const finish = useCallback(async (shots: HTMLCanvasElement[], run: JimffSettings) => {
    const id = Date.now()
    const at = Date.now()
    const session = sessionRef.current
    // 앞 손님의 사진 · QR 이 결과 화면에 비치지 않게 바로 비운다(운영자 [인화]는 그 전까지 앞 손님 것을 다시 뽑는다)
    setJob(null)
    setPhase('result'); setResultAt(performance.now()); setShoot(null); setReview(null)
    setMaking(run.ai ? performance.now() : 0)
    setDraft(null)
    setReveal(null)
    addTodayShot()
    if (!demo) countBoothStat('done')
    const frame = effectiveFrame(run)
    let pics = shots
    let award: Award | null = null
    let aiNote: string | null = null
    if (run.ai) {
      const season = seasonOn(at, run.season)
      await loadJimffFonts()
      if (session === sessionRef.current) setDraft({ src: renderJimffPrint({ frame, shots, at }).toDataURL('image/jpeg', 0.8), season })
      const dressed = await dressShots(shots, season, run.aiModel, demo)
      pics = dressed.pics; award = dressed.award; aiNote = dressed.error
      if (aiNote) console.warn('[jimff] AI 시상식:', aiNote)
    }
    // 결과 연출 — 만든 컷들이 갤러리처럼 지나간다(AI 를 껐어도 찍은 컷으로). 결과 화면의 남은 시간은 연출이 끝난 뒤부터
    if (session === sessionRef.current) { setMaking(0); setDraft(null); setReveal(pics.map((p) => shrink(p, REVEAL_W))) }
    await loadJimffFonts()
    const plain = renderJimffPrint({ frame, shots: pics, at, award }).toDataURL('image/jpeg', 0.92)
    const base: JimffJob = { id, frame, copies: run.copies, preview: plain, sheet: null, qr: null, url: null, print: 'preparing', error: aiNote, shotId: null }
    setJob(base)
    let link: Awaited<ReturnType<typeof uploadPhone>> | null = null
    try { link = await withTimeout(uploadPhone(plain, demo), UPLOAD_WAIT_MS) } catch (cause) { console.error('[jimff] 폰 저장 주소 실패 — QR 없이 인화:', cause) }
    const sheet = link ? renderJimffPrint({ frame, shots: pics, at, award }, makeStripQr(link.url)).toDataURL('image/jpeg', 0.93) : plain
    setJob((j) => (j?.id === id ? { ...j, sheet, preview: sheet, qr: link?.qr ?? null, url: link?.url ?? null, shotId: link?.shotId ?? null, print: 'sending', error: link ? aiNote : '폰 저장 주소를 받지 못해 QR 없이 인화해요.' } : j))
    try {
      const done = await printSheet(sheet, run.copies)
      if (link?.shotId && done === 'sent') markProgramShot(link.shotId, { printed: true })
      setJob((j) => (j?.id === id ? { ...j, print: done } : j))
    } catch (cause) {
      setJob((j) => (j?.id === id ? { ...j, print: 'failed', error: cause instanceof Error ? cause.message : '인화하지 못했어요.' } : j))
    }
  }, [demo])

  /** 셔터 — 하얗게 번쩍이고 한 컷을 받는다 */
  const fire = useCallback(async (index: number) => {
    const session = sessionRef.current
    const run = runRef.current
    setShoot((s) => (s ? { ...s, capturing: true } : s))
    setFlash((n) => n + 1)
    let shot: HTMLCanvasElement
    try {
      shot = await camera.still()
    } catch (cause) {
      if (session !== sessionRef.current) return
      console.error('[jimff] 촬영 실패:', cause)
      setNotice(cause instanceof Error ? cause.message : '촬영하지 못했어요.')
      goIdle()
      return
    }
    if (session !== sessionRef.current) return
    shotsRef.current = [...shotsRef.current, shot]
    if (index + 1 < run.cuts) {
      const span = run.gapSec * 1000
      setShoot({ index: index + 1, span, endsAt: performance.now() + span, paused: null, capturing: false })
    } else if (run.reviewSec > 0) {
      // 찍은 그대로 인화 틀에 넣어 보여 준다
      const shots = shotsRef.current
      await loadJimffFonts()
      const src = renderJimffPrint({ frame: effectiveFrame(run), shots, at: Date.now() }).toDataURL('image/jpeg', 0.85)
      if (session !== sessionRef.current) return
      const at = performance.now(), span = run.reviewSec * 1000
      setShoot(null)
      setReview({ src, span, endsAt: at + span, opensAt: at + REVIEW_GUARD_MS, asking: false })
      setPhase('review')
    } else {
      void finish(shotsRef.current, run)
    }
  }, [camera, finish, goIdle])

  /** 확인 화면에서 누름 — 첫 번째는 묻고, 두 번째에 다시 찍는다 */
  const pressReview = useCallback(() => {
    const at = performance.now()
    if (!review || at < review.opensAt) return
    if (review.asking) startShoot(true)
    else setReview({ ...review, asking: true, span: RETAKE_ASK_MS, endsAt: at + RETAKE_ASK_MS })
  }, [review, startShoot])

  // 확인 시간이 지나면 이 사진으로(운영자 · 관리자 창이 떠 있으면 기다린다)
  useEffect(() => {
    if (phase !== 'review' || !review || operator || admin || performance.now() < reviewHoldRef.current) return
    if (now >= review.endsAt) void finish(shotsRef.current, runRef.current)
  }, [phase, review, now, operator, admin, finish])
  // 창을 닫으면 확인 시간을 처음부터 다시 센다
  const covered = operator || admin
  useEffect(() => {
    if (!covered) return
    return () => {
      const at = performance.now(), span = runRef.current.reviewSec * 1000
      reviewHoldRef.current = at + 500 // 새 시간이 화면에 반영되기 전에 옛 시간으로 넘어가지 않게
      setReview((r) => (r ? { ...r, asking: false, span, endsAt: at + span } : r))
    }
  }, [covered])

  // 카운트다운 끝 → 셔터
  useEffect(() => {
    if (phase !== 'shoot' || !shoot || shoot.capturing || shoot.paused !== null) return
    if (now >= shoot.endsAt) void fire(shoot.index)
  }, [phase, shoot, now, fire])

  // 결과 화면 — 정한 시간이 지나면 대기로(운영자 화면이 떠 있으면 기다린다)
  useEffect(() => {
    if (phase !== 'result' || operator || making || reveal) return
    if (now - resultAt >= runShown.resultSec * 1000) goIdle()
  }, [phase, now, resultAt, operator, making, reveal, goIdle, runShown])

  const togglePause = useCallback((force?: boolean) => {
    setShoot((s) => {
      if (!s || s.capturing) return s
      const pause = force ?? s.paused === null
      if (pause && s.paused === null) return { ...s, paused: Math.max(0, s.endsAt - performance.now()) }
      if (!pause && s.paused !== null) return { ...s, endsAt: performance.now() + s.paused, paused: null }
      return s
    })
  }, [])

  /** 연출 끝 — 인화본 · QR 화면으로, 결과 시간은 지금부터 */
  const endReveal = useCallback(() => { setReveal(null); setResultAt(performance.now()) }, [])
  useEffect(() => {
    if (!reveal) return
    const t = window.setTimeout(endReveal, REVEAL_MS)
    return () => window.clearTimeout(t)
  }, [reveal, endReveal])

  const onPress = useCallback(() => {
    if (phase === 'idle') startShoot()
    else if (phase === 'shoot') togglePause()
    else if (phase === 'review') pressReview()
    else if (reveal) endReveal() // 연출 중에 누르면 바로 결과로
    else if (!making) goIdle()
  }, [phase, making, reveal, startShoot, togglePause, pressReview, goIdle, endReveal])
  useRemoteInput({ remote: settings.remote, enabled: !operator && !admin, onPress })

  // 운영자 화면 — F2(배운 리모컨 키가 아니면) · Esc 로 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'F2' && !readJimffSettings().remote.learned.includes(e.code || e.key)) { e.preventDefault(); setOperator((v) => !v) }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
  // 운영자 화면을 열면 촬영은 멈춘다
  useEffect(() => { if (operator) togglePause(true) }, [operator, togglePause])

  // 대기 화면의 안내(카메라 오류 등)는 잠깐 보이고 사라진다
  useEffect(() => {
    if (!notice) return
    const t = window.setTimeout(() => setNotice(null), 6000)
    return () => window.clearTimeout(t)
  }, [notice])

  const reprint = useCallback(async () => {
    const last = job
    if (!last?.sheet) return
    setJob((j) => (j?.id === last.id ? { ...j, print: 'sending', error: null } : j))
    try {
      const done = await printSheet(last.sheet, 1)
      setJob((j) => (j?.id === last.id ? { ...j, print: done } : j))
    } catch (cause) {
      setJob((j) => (j?.id === last.id ? { ...j, print: 'failed', error: cause instanceof Error ? cause.message : '인화하지 못했어요.' } : j))
    }
  }, [job])

  const keyLabel = primaryKeyLabel(settings.remote)
  const run = phase === 'idle' ? settings : runShown
  const remaining = shoot ? (shoot.paused ?? Math.max(0, shoot.endsAt - now)) : 0
  const reviewLeft = review ? Math.min(review.span, Math.max(0, review.endsAt - now)) : 0
  const resultLeft = phase === 'result' ? Math.max(0, run.resultSec * 1000 - (now - resultAt)) : 0
  const makingRatio = making ? Math.min(1, Math.max(0, now - making) / AI_EXPECT_MS[run.aiModel]) : 0

  return (
    <div className="jc" data-phase={phase}>
      <div className="jc-stage" style={{ '--jc-scale': scale } as CSSProperties}>
        {/* 플랩 전광판(2026-12-13 사용자 지시 — 로고 시안 05 상영시간표). 왼쪽 사진 · 오른쪽 전광판 두 칸. 왼쪽 세로 크레딧은 디자인 C 그대로 */}
        <p className="jc-credit" aria-hidden="true">JECHEON INTERNATIONAL MUSIC &amp; FILM FESTIVAL — 2026 WINTER</p>
        {phase !== 'idle' && <BrandFlap />}

        {(phase === 'idle' || phase === 'shoot') && <LiveFrame liveRef={camera.liveRef} state={camera.state} error={camera.error} phase={phase} />}

        {phase === 'idle' && (
          <div className="jc-idle-cap">
            <IdleBoard season={seasonOn(Date.now(), settings.season)} />
            <div className="jc-idle-go">
              <p>{notice ?? '리모컨을 누르면 촬영이 시작됩니다'}</p>
              {!notice && <kbd className="jc-key">{keyLabel}</kbd>}
            </div>
          </div>
        )}
        {/* 동의 화면 없이 촬영을 시작하면 동의한 것으로 본다 — 작은 안내만(2026-12-13 사용자 지시) */}
        {phase === 'idle' && (
          <p className="jc-consent">
            촬영을 시작하면 {settings.ai && 'AI 사진 제작과 '}사진 7일 보관에 동의한 것으로 봅니다
          </p>
        )}

        {phase === 'shoot' && shoot && (
          <>
            <section className="jc-count" aria-live="polite">
              {shoot.paused !== null
                ? <p className="jc-paused">일시정지</p>
                : <FlapBoard className="jc-num" rows={[(shoot.capturing ? '' : String(Math.max(1, Math.ceil(remaining / 1000)))).padStart(Math.max(run.firstSec, run.gapSec) > 9 ? 2 : 1)]} tile={372} spin={0} red={[]} />}
              <p className="jc-cut">{shoot.index + 1} / {run.cuts}</p>
              <ol className="jc-dots" aria-hidden="true">
                {Array.from({ length: run.cuts }, (_, i) => <li key={i} data-state={i < shoot.index ? 'done' : i === shoot.index ? 'now' : 'todo'} />)}
              </ol>
              <p className="jc-pose-label">next pose —</p>
              <PoseName pose={poseAt(run.poses, shoot.index)} />
            </section>
            <Bar ratio={shoot.capturing ? 0 : remaining / shoot.span} />
            <p className="jc-hint"><kbd className="jc-key">{keyLabel}</kbd><span>{shoot.paused !== null ? '계속' : '일시정지'}</span></p>
          </>
        )}

        {phase === 'review' && review && (
          <>
            <figure className="jc-print">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={review.src} alt="방금 찍은 사진" />
            </figure>
            {/* 버튼 안내는 「다시 찍기」 하나뿐 — 넘어가는 데는 아무것도 누르지 않는다는 말을 먼저, 크게 */}
            <section className="jc-take jc-review" data-asking={review.asking || undefined} aria-live="polite">
              <h1>{review.asking ? '다시 찍을까요?' : <>이 사진으로<br />{run.ai ? '만들어요' : '인화해요'}</>}</h1>
              <p className="jc-review-auto">
                {review.asking ? '누르지 않으면 ' : '누르지 않아도 '}<FlapTile className="jc-flap-inline" value={String(Math.max(1, Math.ceil(reviewLeft / 1000)))} tone="red" /><b>초</b>{review.asking ? ' 뒤 이대로 넘어가요' : ' 뒤 넘어가요'}
              </p>
              <p className="jc-review-retake"><kbd className="jc-key">{keyLabel}</kbd><span>{review.asking ? '한 번 더 누르면 처음부터 다시 찍어요' : '다시 찍고 싶을 때만 누르세요'}</span></p>
            </section>
            <Bar ratio={reviewLeft / review.span} />
          </>
        )}

        {phase === 'result' && making > 0 && (
          <>
            <figure className="jc-print" data-making="">
              {draft
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={draft.src} alt="" />
                : <span className="jc-print-wait">사진을 모으는 중</span>}
              {/* 합성 중 — 사진 위를 훑는 빛 한 줄. 진행 % 는 오른쪽 전광판(예상 시간 기준, 끝나기 전엔 99 에서 멈춤) */}
              <i className="jc-scan" aria-hidden="true" />
            </figure>
            <section className="jc-take jc-making" role="status">
              <MakingBoard percent={Math.min(99, Math.floor(makingRatio * 100))} />
              <p className="jc-making-tag">레드카펫 사진을 만들고 있어요</p>
              <p className="jc-making-sub">{AI_WAIT_NOTE[run.aiModel]}. 끝나면 TICKET BOX에서 인화돼요.</p>
            </section>
            <Bar ratio={makingRatio} />
            <p className="jc-hint"><span>잠시만 기다려 주세요</span></p>
          </>
        )}

        {phase === 'result' && !making && reveal && (
          <>
            {/* 결과 연출 — 컷들이 오른쪽에서 들어와 왼쪽으로 천천히 지나간다 */}
            <div className="jc-gallery" aria-hidden="true">
              {reveal.map((src, i) => (
                <figure key={i}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" />
                  <figcaption>scene {String(i + 1).padStart(2, '0')}</figcaption>
                </figure>
              ))}
            </div>
            <p className="jc-hint"><kbd className="jc-key">{keyLabel}</kbd><span>바로 보기</span></p>
          </>
        )}

        {phase === 'result' && !making && !reveal && (
          <>
            <figure className="jc-print jc-rise">
              {job?.preview
                // eslint-disable-next-line @next/next/no-img-element
                ? <img src={job.preview} alt="완성될 4×6 사진" />
                : <span className="jc-print-wait">사진을 만드는 중</span>}
            </figure>
            <section className="jc-take jc-rise jc-rise-late">
              <div className="jc-ticket">
                <FlapBoard rows={['TICKET']} tile={144} red={[]} />
                <FlapBoard rows={['BOX']} tile={144} red={[0, 1, 2]} />
              </div>
              <h1>에서 받아 가세요</h1>
              <div className="jc-qr" data-state={job?.qr ? 'ready' : job && job.print !== 'preparing' ? 'none' : 'wait'}>
                {job?.qr
                  // eslint-disable-next-line @next/next/no-img-element
                  ? <img src={job.qr} alt="사진 내려받기 QR" />
                  : <span>{job && job.print !== 'preparing' ? '' : 'QR 준비 중'}</span>}
              </div>
              {(job?.qr || !job || job.print === 'preparing') && <p className="jc-qr-label">사진 내려받기</p>}
            </section>
            <Bar ratio={resultLeft / (run.resultSec * 1000)} />
            <p className="jc-hint"><kbd className="jc-key">{keyLabel}</kbd><span>처음으로</span></p>
          </>
        )}


        {operator && (
          <JimffOperator
            settings={settings}
            camera={camera}
            job={job}
            demo={demo}
            onClose={() => setOperator(false)}
            onRetake={() => { setOperator(false); startShoot() }}
            onReprint={() => void reprint()}
            onIdle={() => { setOperator(false); goIdle() }}
            onAdmin={demo ? undefined : () => { setOperator(false); setAdmin(true) }}
          />
        )}
      </div>
      {/* 셔터 번쩍임은 무대(확대) 밖 — 모니터 전체가 하얘지게 */}
      {flash > 0 && <div className="jc-flash" key={flash} aria-hidden="true" />}
      {/* 브라우저 인쇄용 원판(@media print 에서만) */}
      {job?.sheet && (
        // eslint-disable-next-line @next/next/no-img-element
        <img className="jc-print-area" src={job.sheet} alt="" />
      )}
      {admin && (
        <BoothAdminDialog
          screen={screenSettings} onClose={() => setAdmin(false)}
          extra={{ title: 'JIMFFLEX 운영자 화면', sub: '다시 찍기 · 인화 · 대기 화면 · 컷 수 · 인화 남음 · 리모컨 — 키보드 F2 로도 열려요', open: () => { setAdmin(false); setOperator(true) } }}
        />
      )}
    </div>
  )
}

/** 가운데 세로 라이브뷰(얇은 흰 선) — 대기 · 촬영 화면에서 자리만 다르다 */
function LiveFrame({ liveRef, state, error, phase }: { liveRef: StageCamera['liveRef']; state: StageCamera['state']; error: string | null; phase: Phase }) {
  return (
    <div className="jc-live" data-phase={phase}>
      <canvas ref={liveRef} width={720} height={1080} aria-label="라이브뷰" />
      {state !== 'ready' && (
        <p className="jc-live-msg">{state === 'starting' ? '카메라 준비 중' : (error ?? '카메라를 켜지 못했어요')}</p>
      )}
    </div>
  )
}

/** 포즈 이름 — 넓은 글자판 한 장이 통째로 넘어간다. 길면 글자를 줄여 한 줄에 */
function PoseName({ pose }: { pose: string }) {
  const size = Math.min(184, Math.floor(1000 / Math.max(1, [...pose].length)))
  return <div className="jc-pose" aria-label={pose}><FlapTile value={pose} wide glyph={size / 266} settle={480} /></div>
}

/** 왼쪽 위 작은 로고 — 10초마다 촤라락 한 번 돌고 다시 JIMFFLEX 로 선다(2026-12-13 사용자 지시) */
function BrandFlap() {
  const [turn, setTurn] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setTurn((n) => n + 1), 10_000)
    return () => window.clearInterval(t)
  }, [])
  return <FlapBoard className="jc-brand-flap" rows={[LOGO_ROWS.join('')]} tile={60} spin={9} turn={turn} />
}

/** 대기 화면 전광판 — 로고가 오래 서 있고, 사이사이 다른 말로 넘어갔다 돌아온다 */
function IdleBoard({ season }: { season: JimffSeason }) {
  const [step, setStep] = useState(0)
  const words = [['FILM', 'FEST'], [season === 'xmas' ? 'XMAS' : '2027', 'SHOW'], ['LETS', 'PLAY']]
  const logo = step % 2 === 0
  useEffect(() => {
    const t = window.setTimeout(() => setStep((n) => (n + 1) % 6), logo ? 9000 : 4200)
    return () => window.clearTimeout(t)
  }, [step, logo])
  return <FlapBoard rows={logo ? LOGO_ROWS : words[(step - 1) / 2]} tile={BOARD_TILE} label="JIMFFLEX" />
}

/** 합성 중 전광판 — 윗줄 진행 %, 아랫줄은 영화 낱말이 바뀐다 */
const MAKING_WORDS = ['FILM', 'STAR', 'SHOW', 'GOLD']
function MakingBoard({ percent }: { percent: number }) {
  const [word, setWord] = useState(0)
  useEffect(() => {
    const t = window.setInterval(() => setWord((n) => (n + 1) % MAKING_WORDS.length), 6000)
    return () => window.clearInterval(t)
  }, [])
  return (
    <div className="jc-making-board">
      <FlapBoard rows={[`${String(percent).padStart(3)}%`]} tile={BOARD_TILE} spin={0} red={[]} label={`합성 중 ${percent}%`} />
      <FlapBoard rows={[MAKING_WORDS[word]]} tile={BOARD_TILE} label="" />
    </div>
  )
}

/** 맨 아래 빨간 줄 — 남은 시간 */
function Bar({ ratio }: { ratio: number }) {
  return <div className="jc-bar" aria-hidden="true"><i style={{ transform: `scaleX(${Math.max(0, Math.min(1, ratio))})` }} /></div>
}
