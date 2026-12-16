'use client'

// SBS 예능 「시대침착」 시연용 로봇 쇼(2026-12-12 사용자 지시) — 한복 로봇 머리의 가로 모니터 = 얼굴.
//   대기화면(눈이 둘러보는 RobotStandby 그대로) → 로비(패 넷: 관상 · 손금 · 아이돌 · 시대여행) → 촬영(자동) → 만드는 중 → 결과 한 장(약 2분 읽기) → 로비.
//   말은 모두 미리 녹음한 mp3(Gemini TTS, src/lib/booth/robot-show/lines.ts 와 1:1), 배경음악은 로비 · 프로그램마다 다른 곡(ElevenLabs Music).
//   결과는 한 장: 왼쪽 사진(관상 · 손금은 찍은 사진에 잰 자리 번호, 아이돌 · 시대여행은 AI 사진) + 오른쪽 첫인상 · 부위 일곱 줄 · 종합 · 새해 바람.
//   로봇이 그 글을 그대로 읽고, 읽는 줄을 금빛으로 칠한다.
// 열기: /booth?mode=robot-show&demo=1 (기기는 관리자 운영 모드 「SBS 로봇 쇼」). 시험용 &bgm=0 · &standby=<초>
// 원본 · 도구(그림 · 음악 · 목소리): design-review/robot-show-sbs/README.md
import { ArrowLeft, Camera, ChevronDown, ChevronUp, Home, Loader2, Pause, Play, Printer, RefreshCw, RotateCcw, Volume2 } from 'lucide-react'
import { Fragment, useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react'
import { createPortal } from 'react-dom'
import { findProgram } from '@/lib/booth/programs/catalog'
import type { FaceScan } from '@/app/booth/programs/face-scan'
import { preloadFaceScan, scanFace } from '@/app/booth/programs/face-scan'
import { scanPalm, type PalmScan } from '@/app/booth/programs/palm-scan'
import { useCamera } from '@/app/booth/programs/use-camera'
import { FACE_STATE_TEXT, FaceTrack, type FaceState } from '@/app/booth/programs/face-track'
import { HAND_STATE_TEXT, HandTrack, PalmGuide, type HandState } from '@/app/booth/programs/hand-track'
import { toRequestJpeg } from '@/app/booth/programs/flow'
import { friendlyError } from '@/app/booth/programs/save'
import { setStageBgmLevel, useStageBgm } from '@/app/booth/programs/stage-bgm'
import { RobotStandby } from '@/app/booth/programs/RobotStandby'
import { passerbyParam, usePasserby } from '@/app/booth/programs/robot-passerby'
import { Eye, Mouth, ROBOT_BASE, type Gaze, type Look } from '@/app/booth/programs/robot-stage'
import { FONT_VARS } from '@/app/booth/programs/fonts'
import { requestFreeIdolTicket } from '@/lib/booth/pass-policy'
import { requestDemoTicket } from '@/lib/booth/demo'
import { useBoothAdminRequest } from '@/lib/booth/admin-bus'
import { useHoldAutoUpdate } from '@/lib/photobooth/use-auto-update'
import { useScreenBackgrounds } from '@/lib/screen-backgrounds/use-screen-backgrounds'
import { readDevicePrefs } from '@/lib/booth/device-prefs'
import { BoothAdminDialog } from '../BoothAdminDialog'
import { BoothWatermark } from '@/components/photobooth/BoothWatermark'
import { ROBOT_SHOW_MODE } from '@/lib/booth/modes'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { countBoothStat } from '@/lib/booth/stats'
import { getCtl, readReport, thumbs, useShowActions, useShowCtl, useShowReport, type ShowState } from '@/lib/booth/remote/show-bus'
import { RemoteAdminPanel, RemoteBooth, useRemoteSummary } from './RemoteBooth'
import { archiveEvent, archiveOn, archivePrint, archiveResult, archiveShot, setArchiveOn } from '@/lib/booth/robot-show/archive'
import { renderShowPrint, splitSentences, type MarkFeat, type MarkLayout, type MarkSpot } from './show-print'
import { FLOW_LINES, HELLO_KEY, LATER_YEAR_OF } from '@/lib/booth/robot-show/lines'
import { allShowLines, MENT_ROUNDS } from '@/lib/booth/robot-show/ments'
import { faceShow, idolShow, laterShow, palmShow, rowKeys, type ShowKind, type ShowResult, type Told } from '@/lib/booth/robot-show/reading'
import { NARRATION_LINES } from '@/app/booth/programs/robot-narration'
import '@/app/booth/programs/programs.css'
import './show.css'

const BASE_W = 1280
const BASE_H = 720
const ART = '/assets/booth-programs/robot-show'
const VOICE = `${ART}/voice`
// 관상 부위 문장은 원래 로봇판 결과 책 녹음(r-<열쇠>)을 이 쇼 빠르기로 다듬어 같은 폴더에 둔다
const TEXT: Record<string, string> = { ...NARRATION_LINES, ...allShowLines() }

/** 프로그램 넷 — 로비 패 · 배경 · 고리 */
const KINDS: Record<ShowKind, { name: string; sub: string; title: string; bg: string; ring: string; iris: string }> = {
  face: { name: '관상', sub: '얼굴로 보는 내 운명', title: '로봇 관상 풀이', bg: `${ART}/bg-face.jpg`, ring: `${ROBOT_BASE}/ring-brush.webp`, iris: '#4a3222' },
  palm: { name: '손금', sub: '손바닥 인생 지도', title: '로봇 손금 풀이', bg: `${ART}/bg-palm.jpg`, ring: `${ROBOT_BASE}/ring-thread.webp`, iris: '#6a2f3a' },
  idol: { name: '아이돌', sub: '내 얼굴로 데뷔하면?', title: '로봇 아이돌 풀이', bg: `${ART}/bg-idol.jpg`, ring: `${ROBOT_BASE}/ring-star.webp`, iris: '#5b2f6e' },
  // 시대여행 = LATER! — 10 · 20 · 30년 뒤 내 얼굴(AI 세 장)
  later: { name: '시대여행', sub: '10 · 20 · 30년 뒤 내 얼굴', title: '로봇 시대여행 풀이', bg: `${ART}/bg-later.jpg`, ring: `${ROBOT_BASE}/ring-star.webp`, iris: '#1f4f4a' },
}
const LOBBY_ORDER: ShowKind[] = ['face', 'palm', 'idol', 'later']
/** 배경음악 — 원래 로봇판의 고요한 궁중 곡(2026-12-12 사용자: 「예능스럽다, 원래의 몽환적인 게 낫다」).
 *  로비 = 사주(별 보는 관상감) · 관상 · 손금은 원래 곡, 아이돌 · 시대여행은 같은 결로 새로 만든 곡 */
const BGM: Record<ShowKind | 'lobby', string> = {
  lobby: '/assets/booth-programs/nh-saju-video/bgm.m4a',
  face: '/assets/booth-programs/nh-face-video/bgm.m4a',
  palm: '/assets/booth-programs/nh-palm-video/bgm.m4a',
  idol: `${ART}/bgm-idol.m4a`,
  later: `${ART}/bgm-later.m4a`,
}
/** 시대여행 — AI 사진 세 장의 햇수(images 차례) */
const LATER_YEARS = [10, 20, 30]

/** 지난 결과 목록에 붙일 작은 사진(원격 조종) — 가운데 네모 96px */
function thumb(src: HTMLCanvasElement): string {
  const c = document.createElement('canvas'), side = Math.min(src.width, src.height)
  c.width = c.height = 96
  c.getContext('2d')!.drawImage(src, (src.width - side) / 2, (src.height - side) / 2, side, side, 0, 0, 96, 96)
  return c.toDataURL('image/jpeg', 0.7)
}

/** 긴 변을 max 이하로 */
function fitCanvas(src: HTMLCanvasElement, max: number): HTMLCanvasElement {
  const k = Math.min(1, max / Math.max(src.width, src.height))
  if (k === 1) return src
  const c = document.createElement('canvas')
  c.width = Math.round(src.width * k); c.height = Math.round(src.height * k)
  c.getContext('2d')!.drawImage(src, 0, 0, c.width, c.height)
  return c
}

/** 관상 — 원래 로봇판 · 영상판과 같은 조선풍 AI 초상(/api/photobooth/portrait nh-face). 받은 초상에서 얼굴 점을 다시 찾아 번호를 그 위에 찍는다. 실패하면 null(찍은 사진으로) */
async function facePortrait(shot: Shot, ticket: () => Promise<string>, outer?: AbortSignal): Promise<Shot | null> {
  try {
    const ctl = new AbortController()
    const timer = window.setTimeout(() => ctl.abort(), 50_000)
    outer?.addEventListener('abort', () => ctl.abort())
    const res = await fetch('/api/photobooth/portrait', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, signal: ctl.signal,
      body: JSON.stringify({ ticket: await ticket(), program: 'nh-face', photo: toRequestJpeg(shot.canvas, 1024), people: shot.face?.people ?? 1, show: 'robot' }),
    }).finally(() => window.clearTimeout(timer))
    const data = await res.json().catch(() => ({}))
    if (!res.ok || typeof data.image !== 'string') { console.warn('[robot-show] 초상', res.status, data.error); return null }
    const img = new Image(); img.src = data.image; await img.decode()
    const canvas = document.createElement('canvas')
    const k = Math.min(1, 1280 / Math.max(img.naturalWidth, img.naturalHeight))
    canvas.width = Math.round(img.naturalWidth * k); canvas.height = Math.round(img.naturalHeight * k)
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height)
    const face = await scanFace(canvas)
    return { canvas, url: data.image, face: face ?? undefined }
  } catch (error) {
    console.warn('[robot-show] 초상', error instanceof Error ? error.message : error)
    return null
  }
}

/** 가운데를 가로 3:2 로 — 타임캡슐 생성은 가로 3:2 사진을 받는다 */
function crop32(src: HTMLCanvasElement): HTMLCanvasElement {
  const w = src.width, h = src.height
  const cw = Math.min(w, h * 1.5), ch = cw / 1.5
  const c = document.createElement('canvas')
  c.width = Math.round(cw); c.height = Math.round(ch)
  c.getContext('2d')!.drawImage(src, (w - cw) / 2, (h - ch) / 2, cw, ch, 0, 0, c.width, c.height)
  return c
}

/** 아이돌 · 시대여행 결과를 이 기기에서 몇 번 보여 줬나 — 멘트 열 벌을 판마다 돌려 써서 열 번 이어서 해도 같은 말이 안 나오게(2026-12-13 발주처 「적어도 세 번」 → 사용자 「확 늘려버려」).
 *  처음 켠 기기는 아무 데서나 시작한다(기기마다 첫 손님이 다른 멘트를 듣게).
 *  새로고침해도 이어지게 저장하고, 저장을 못 하는 브라우저면 이 화면에서만 센다. 결과를 보여 줄 때 센다(만들다 실패한 것은 안 센다) */
const TOLD_KEY = 'robot-show-rounds'
const toldMemory: Partial<Record<ShowKind, number>> = {}
const START = Math.floor(Math.random() * MENT_ROUNDS)
function turnOf(kind: ShowKind): number {
  try { const n = Number(JSON.parse(window.localStorage.getItem(TOLD_KEY) ?? '{}')[kind]); if (n > (toldMemory[kind] ?? 0)) toldMemory[kind] = n } catch { /* 저장 못 하는 브라우저 */ }
  return (toldMemory[kind] ??= START)
}
/** 관상 · 손금 — 유형마다 이 기기에서 몇 번 말했나(reading.ts Told). 처음 쓰는 유형은 아무 벌에서나 시작한다 — 기기 여러 대에서 봐도 첫 손님 글이 서로 다르게 */
const TYPES_KEY = 'robot-show-told'
let typesTold: Record<string, number> | null = null
/** 유형마다 최근에 실제로 고른 벌 차례 아홉(ShowResult.toldAt — 가장 많은 유형이 열 벌) — 한 장 안에서 같은 뜻을 피하느라 건너뛰어도 최근 벌은 다시 안 고르게(reading.ts solvePicks) */
const PICKS_KEY = 'robot-show-picked'
let typesPicked: Record<string, number[]> | null = null
function pickedOf(): Record<string, number[]> {
  if (!typesPicked) { try { typesPicked = JSON.parse(window.localStorage.getItem(PICKS_KEY) ?? '{}') as Record<string, number[]> } catch { /* 저장 못 하는 브라우저 */ } }
  return (typesPicked ??= {})
}
const toldOf: Told = Object.assign((id: string): number => {
  if (!typesTold) { try { typesTold = JSON.parse(window.localStorage.getItem(TYPES_KEY) ?? '{}') as Record<string, number> } catch { /* 저장 못 하는 브라우저 */ } }
  typesTold ??= {}
  const n = typesTold[id]
  return Number.isInteger(n) && n >= 0 ? n : (typesTold[id] = Math.floor(Math.random() * 840))
}, { recent: (id: string) => { const l = pickedOf()[id]; return Array.isArray(l) ? l.filter((x) => Number.isInteger(x)) : [] } })
function markTold(result: ShowResult) {
  try {
    if (result.told) {
      for (const id of result.told) { const n = toldOf(id); typesTold![id] = n + 1 }
      // 실제로 고른 벌(같은 뜻을 피해 건너뛴 자리)은 최근 아홉까지 — 그 유형의 벌을 한 바퀴 다 쓰기 전엔 다시 안 고르게
      const picked = pickedOf()
      for (const [id, at] of Object.entries(result.toldAt ?? {})) picked[id] = [...toldOf.recent!(id), at].slice(-9)
      window.localStorage.setItem(TYPES_KEY, JSON.stringify(typesTold))
      window.localStorage.setItem(PICKS_KEY, JSON.stringify(picked))
      return
    }
    toldMemory[result.kind] = turnOf(result.kind) + 1
    window.localStorage.setItem(TOLD_KEY, JSON.stringify({ idol: turnOf('idol'), later: turnOf('later') }))
  } catch { /* 저장 못 하는 브라우저 */ }
}

type Step = 'lobby' | 'born' | 'capture' | 'making' | 'result'
interface Past { id: number; at: number; kind: ShowKind; result: ShowResult; shot: Shot; images: string[] | null; art: Shot | null; born: number | null }

/** 대기화면까지(로비에서 손이 없으면). 주소 &standby=<초> 또는 「이 기기 설정」 대기화면 시간 */
function standbyMs() {
  const s = Number(new URLSearchParams(window.location.search).get('standby')) || readDevicePrefs().standbySec
  return s > 0 ? s * 1000 : 60_000
}
/** 촬영 · 결과에서 손님이 떠났다고 볼 때까지 — 결과는 읽는 데 2분이라 넉넉히. 만드는 중은 오류 판이 떠 있을 때만 센다(S1-02) */
const LEAVE_MS: Record<Step, number> = { lobby: 0, born: 90_000, capture: 90_000, making: 150_000, result: 200_000 }

/** 촬영 현장(&stay=1)에서는 태어난 해 · 촬영 화면도 오래 기다린다 — 진행자가 설명하는 사이 대기화면으로 넘어가지 않게(2026-12-14) */
const STAY_LEAVE_MS = 300_000
/** 대기화면에서 새로고침되면 대기화면으로 — 로비부터 열면 아무도 없는데 인사한다 */
const ASLEEP_KEY = 'robot-show-asleep'
function wasAsleep() { try { return window.sessionStorage.getItem(ASLEEP_KEY) === '1' } catch { return false } }

/** 촬영 현장용 주소 옵션(2026-12-12 검토 S1-01 · 결정 3) — &wm=0 데모 글씨 없음 · &stay=1 결과를 대기화면으로 넘기지 않음 · &ambient=0 대기화면 인사 끔(촬영 땐 켠다 — 제작진 요청 인사).
 *  윈도우 포토부스 앱은 주소를 못 고치므로 늘 stay — 전용 주소와 똑같이 움직인다(2026-12-14) */
function showOptions() {
  const q = typeof window === 'undefined' ? new URLSearchParams() : new URLSearchParams(window.location.search)
  return { watermark: q.get('wm') !== '0', stay: q.has('stay') ? q.get('stay') === '1' : Boolean(getBoothShell()), ambient: q.get('ambient') !== '0' }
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

/** 목소리 — 열쇠를 차례로(녹음 mp3). 지금 말하는 열쇠를 알려 준다(결과 줄 칠하기). 소리를 못 내면 글 길이만큼 쉬고 넘어간다 */
function useShowVoice(mute: boolean) {
  const [current, setCurrent] = useState<string | null>(null)
  const [talking, setTalking] = useState(false)
  // 브라우저가 소리를 막았나(자동재생 거절) — 진행 요원이 화면으로 알 수 있게(검토 S1-25)
  const [blocked, setBlocked] = useState(false)
  // 일시정지 중인가(결과 장 단추) — 멈춘 자리에서 이어서 말한다
  const [paused, setPaused] = useState(false)
  const api = useMemo(() => {
    let audio: HTMLAudioElement | null = null
    let queue: string[] = []
    let turn = 0
    let plays = 0
    let busy = false
    let gap = 250
    let gapAfter: ((key: string) => number | undefined) | null = null
    let done: (() => void) | null = null
    /** 관리자 창 · 대기화면 동안은 말하지 않는다 — 그 사이 하려던 말은 마지막 것만 걷힌 뒤에 */
    let muted = false
    /** 화면을 가린 동안(원격 조종) — 하던 말은 그 자리에서 멈추고, 새로 할 말은 걷힌 뒤에(검토 S5-08) */
    let covered = false
    let coverPaused = false
    let waiting: (() => void) | null = null
    /** 멈춤 — held 는 줄 사이 쉼에서 멈췄을 때 넘어갈 다음 줄, resumeLine 은 지금 줄을 이어 튼다 */
    let hold = false
    let held: (() => void) | null = null
    let resumeLine: (() => void) | null = null
    /** 소리 크기 — 원격 조종에서 고른 값(기본 1) */
    let level = 1
    const release = () => { hold = false; held = null; resumeLine = null; setPaused(false) }
    // 화면 숫자와 맞춰야 하는 말(카운트다운)은 미리 받아 둔다 — 누를 때 받으면 첫 「셋」이 늦는다
    const ready = new Map<string, string>()
    const next = (mine: number) => {
      if (mine !== turn) return
      if (hold) { held = () => next(mine); return }
      const key = queue.shift()
      if (!key) { busy = false; setTalking(false); setCurrent(null); const d = done; done = null; d?.(); return }
      busy = true; setTalking(true); setCurrent(key)
      audio ??= new Audio()
      audio.volume = level
      audio.src = ready.get(key) ?? `${VOICE}/${key}.mp3`
      let moved = false
      const go = (ms: number) => { if (moved) return; moved = true; resumeLine = null; window.setTimeout(() => next(mine), ms) }
      audio.onended = () => go(gapAfter?.(key) ?? gap)
      // 녹음이 아직 없거나 자동재생이 막히면 — 글 길이만큼 입만 움직이고 다음 줄
      const silent = () => go(Math.max(1500, (TEXT[key]?.length ?? 20) * 150))
      audio.onerror = silent
      const play = () => {
        const n = ++plays
        audio!.play().then(() => setBlocked(false), (e: unknown) => {
          // 멈춤 · 다른 줄로 넘어가며 끊긴 것은 소리가 막힌 것이 아니다(멈췄다 바로 다시 튼 것도 — 앞 재생의 실패가 늦게 온다)
          if (hold || mine !== turn || n !== plays) return
          if ((e as { name?: string })?.name === 'NotAllowedError') setBlocked(true)
          silent()
        })
      }
      resumeLine = play
      play()
    }
    const api = {
      /** gapAfter — 그 열쇠 뒤만 다른 쉼(관상 한 줄 안의 문장 사이는 짧게) */
      say(keys: string[], opts: { gap?: number; gapAfter?: (key: string) => number | undefined; done?: () => void } = {}) {
        if (muted || covered) { waiting = () => api.say(keys, opts); return }
        release(); audio?.pause(); queue = keys.filter((k) => TEXT[k]); gap = opts.gap ?? 250; gapAfter = opts.gapAfter ?? null; done = opts.done ?? null; next(++turn)
      },
      preload(key: string) {
        if (ready.has(key)) return
        fetch(`${VOICE}/${key}.mp3`).then((res) => (res.ok ? res.blob() : null)).then((blob) => { if (blob && !ready.has(key)) ready.set(key, URL.createObjectURL(blob)) }).catch(() => {})
      },
      /** 말하는 중이면 그 자리에서 멈춘다 */
      pause() { if (!busy || hold) return; hold = true; busy = false; audio?.pause(); setTalking(false); setPaused(true) },
      /** 멈춘 자리부터 이어서 */
      resume() {
        if (!hold) return
        hold = false; busy = true; setTalking(true); setPaused(false)
        if (held) { const h = held; held = null; h() } else resumeLine?.()
      },
      mute(on: boolean) {
        muted = on
        if (on) { api.stop(); return }
        if (covered) return
        const w = waiting; waiting = null; w?.()
      },
      cover(on: boolean) {
        if (on === covered) return
        covered = on
        if (on) { coverPaused = busy && !hold; if (coverPaused) api.pause(); return }
        const back = coverPaused, w = muted ? null : waiting
        coverPaused = false
        if (w) { waiting = null; w() } else if (back) api.resume()
      },
      stop() { waiting = null; coverPaused = false; release(); audio?.pause(); queue = []; busy = false; done = null; turn++; setTalking(false); setCurrent(null) },
      busy: () => busy,
      setLevel(v: number) { level = v; if (audio) audio.volume = v },
    }
    return api
  }, [])
  useEffect(() => { api.mute(mute) }, [mute, api])
  useEffect(() => () => api.stop(), [api])
  return { ...api, current, talking, blocked, paused }
}

/** 로봇 얼굴 — 눈 자리 · 크기는 대기화면과 같다(viewBox 1600×900, 눈 560 · 1040). 누른 곳을 1.6초 본다 */
const EYES = [560, 1040] as const
const EYE_Y = 420
const rand = (a: number, b: number) => a + Math.random() * (b - a)
const clamp = (v: number) => Math.max(-1, Math.min(1, v))
function RobotFace({ look, gaze, talking, ring, iris, mouthAt = 800, follow = true }: { look: Look; gaze: Gaze; talking: boolean; ring?: string; iris: string; mouthAt?: number; follow?: boolean }) {
  const [blink, setBlink] = useState(0)
  const [touch, setTouch] = useState<Gaze | null>(null)
  const svg = useRef<SVGSVGElement>(null)
  useEffect(() => {
    let t = 0
    const wink = () => { setBlink((n) => n + 1); t = window.setTimeout(wink, rand(2600, 5600)) }
    t = window.setTimeout(wink, 1600)
    return () => window.clearTimeout(t)
  }, [])
  useEffect(() => {
    let t = 0
    const down = (e: PointerEvent) => {
      const box = svg.current?.getBoundingClientRect()
      if (!box) return
      const x = ((e.clientX - box.left) / box.width) * 1600, y = ((e.clientY - box.top) / box.height) * 900
      setTouch({ x: clamp((x - 800) / 520), y: clamp((y - EYE_Y) / 260) })
      window.clearTimeout(t); t = window.setTimeout(() => setTouch(null), 1600)
    }
    window.addEventListener('pointerdown', down)
    return () => { window.removeEventListener('pointerdown', down); window.clearTimeout(t) }
  }, [])
  // 촬영 중에는 누른 곳을 따라보지 않는다 — 눈은 늘 위(카메라 쪽). 손님 시선이 아래로 끌리지 않게(검토 S1-10)
  const g = touch && look !== 'closed' && follow ? touch : gaze
  return (
    <svg ref={svg} className="sh-face" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      <defs><radialGradient id="sh-cheek"><stop offset="0%" stopColor="#ff7f9c" stopOpacity="0.5" /><stop offset="100%" stopColor="#ff7f9c" stopOpacity="0" /></radialGradient></defs>
      {/* 촬영 · 만드는 중에는 거울이 가운데를 채워, 눈 · 볼이 양옆으로 비켜난다(show.css .sh-side) */}
      {EYES.map((cx, i) => (
        <g key={cx} className="sh-side" data-side={i ? 'right' : 'left'}>
          <ellipse cx={cx + (i ? 40 : -40)} cy={EYE_Y + 230} rx={120} ry={60} fill="url(#sh-cheek)" />
          {ring && <image key={ring} className="sh-ring" href={ring} x={cx - 215} y={EYE_Y - 221} width={430} height={430} style={{ transformOrigin: `${cx}px ${EYE_Y - 6}px` }} />}
          <Eye cx={cx} look={look} gaze={g} blink={blink} iris={iris} />
        </g>
      ))}
      <Mouth talking={talking} cx={mouthAt} />
    </svg>
  )
}

/** 둘러보기 — 로비에서 손님 · 패 쪽을 오가는 눈길 */
function useWander(on: boolean) {
  const [gaze, setGaze] = useState<Gaze>({ x: 0, y: 0 })
  useEffect(() => {
    if (!on) return
    let t = 0, side = 1
    const look = () => { setGaze(Math.random() < 0.6 ? { x: (side = -side) * rand(0.6, 1), y: rand(0, 0.5) } : { x: rand(-0.2, 0.2), y: rand(-0.1, 0.2) }); t = window.setTimeout(look, rand(1300, 2800)) }
    t = window.setTimeout(look, 700)
    return () => window.clearTimeout(t)
  }, [on])
  return gaze
}

export function RobotShowApp({ demo }: { demo: boolean }) {
  const scale = useStageScale()
  const [step, setStep] = useState<Step>('lobby')
  /** 시대여행 — 손님이 고른 태어난 해(건너뛰면 null — AI 나이 어림) */
  const [born, setBorn] = useState<number | null>(null)
  const [kind, setKind] = useState<ShowKind | null>(null)
  const [standby, setStandby] = useState(wasAsleep)
  const [admin, setAdmin] = useState(false)
  const [visits, setVisits] = useState(0)
  const [shot, setShot] = useState<{ canvas: HTMLCanvasElement; url: string; face?: FaceScan; palm?: PalmScan } | null>(null)
  const [result, setResult] = useState<ShowResult | null>(null)
  // AI 사진 — 아이돌은 한 장, 시대여행은 [10년 · 20년 · 30년 뒤](못 만든 칸은 '')
  const [aiImages, setAiImages] = useState<string[] | null>(null)
  // 관상 — 조선풍 AI 초상(얼굴 점을 다시 잰 것). 없으면 찍은 사진
  const [art, setArt] = useState<Shot | null>(null)
  // 원격 조종(노트북, RemoteBooth.tsx) — 켜지 않으면 ctl 은 늘 기본값이라 아래 갈래는 모두 예전 그대로다
  const ctl = useShowCtl()
  /** 지난 결과(이 화면을 연 뒤 여덟 개, 저장하지 않는다) — 다시 찍어야 할 때 같은 결과를 또 보여 준다. again = 지금 그 결과를 다시 보는 중 */
  const [past, setPast] = useState<Past[]>([])
  const [again, setAgain] = useState<number | null>(null)
  const [round, setRound] = useState(0)
  const voice = useShowVoice(standby || admin)
  // say · stop · busy 는 useMemo 안의 같은 함수라 바뀌지 않는다 — voice 객체(그릴 때마다 새것)를 효과 의존에 두면 타이머가 늘 다시 센다(검토 S2-01)
  const { say, stop: stopVoice, busy: voiceBusy, blocked: voiceBlocked, setLevel, cover: coverVoice } = voice
  const [opts] = useState(showOptions)
  // 만드는 중 오류 판이 떠 있나 — 그때만 손님이 떠났는지 센다
  const [makingError, setMakingError] = useState(false)
  // 422 다시 찍기가 몇 번 이어졌나 · 촬영으로 돌아갔을 때 띄울 이유(검토 S2-03 — 같은 무리면 끝없이 돌지 않게)
  const [retakes, setRetakes] = useState(0)
  const [retakeHint, setRetakeHint] = useState<string | null>(null)
  const lastInput = useRef(0)
  const screenSettings = useScreenBackgrounds('booth')
  const { baseSettings, synced } = screenSettings
  // 로봇 쇼는 데모 주소(촬영 주소 · shichimppong-gwansang)에서도 연다 — 원격 조종 코드를 관리자 창에서 보므로(2026-12-15). 비밀번호를 거친다
  useBoothAdminRequest(() => { setStandby(false); setAdmin(true) })
  useEffect(() => { document.title = 'ROBOT SHOW · 관상 · 손금 · 아이돌 · 시대여행' }, [])
  useEffect(() => preloadFaceScan(), [])
  // 관리자가 운영 모드를 바꾸면(손님이 없을 때) 새로고침 — BoothScreen 이 다시 고른다
  useEffect(() => {
    if (demo || !synced || step !== 'lobby' || admin) return
    if ((baseSettings.mode ?? null) !== ROBOT_SHOW_MODE) window.location.reload()
  }, [demo, synced, step, admin, baseSettings.mode])

  const bgmParam = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('bgm') === '0'
  useStageBgm(standby || admin || bgmParam ? null : BGM[step === 'lobby' || !kind ? 'lobby' : kind], voice.talking)
  const voiceLevel = ctl.mute ? 0 : ctl.voice
  useEffect(() => { setLevel(voiceLevel); setStageBgmLevel(ctl.mute ? 0 : ctl.bgm) }, [setLevel, voiceLevel, ctl.mute, ctl.bgm])

  const toLobby = useCallback((again = true) => {
    stopVoice()
    setMakingError(false); setRetakes(0); setRetakeHint(null)
    setStep('lobby'); setKind(null); setShot(null); setResult(null); setAiImages(null); setArt(null); setAgain(null)
    if (again) setVisits((n) => n + 1)
  }, [stopVoice])

  // 새 배포 새로고침은 대기화면에서만 — 결과를 읽는 동안 손을 안 대면 3분이 지나 읽다 말고 새로고침되며 「안녕하세요…」가 나왔다(2026-12-14)
  useHoldAutoUpdate(!standby)
  useEffect(() => { try { if (standby) window.sessionStorage.setItem(ASLEEP_KEY, '1'); else window.sessionStorage.removeItem(ASLEEP_KEY) } catch { /* 저장 못 하는 브라우저 */ } }, [standby])

  // 로비 인사 — 들어올 때 · 대기화면에서 깰 때 · 돌아올 때.
  // 손님이 듣는 첫마디는 늘 「안녕하세요. 저는 로봇 관상가입니다.」(2026-12-12 밤 사용자 지시) — 대기화면에서 카메라로 보고 방금(30초 안) 인사했으면 되풀이하지 않는다
  const helloAt = useRef(0)
  // 첫 인사는 이 한마디만(「그 뒤 ~ 골라 주세요까지는 필요 없어」, 같은 날 사용자) — lobby-greet 는 쓰지 않는다
  const greeting = useCallback((): string[] => (visits ? ['lobby-again'] : Date.now() - helloAt.current < 30_000 ? [] : [HELLO_KEY]), [visits])
  useEffect(() => {
    if (step !== 'lobby' || standby || admin) return
    // helloAt 은 대기화면 카메라 인사만 적는다 — 여기서 적으면 효과가 다시 돌 때(개발 모드 두 번 실행 등) 두 번째 실행이 인사를 건너뛴다
    const keys = greeting()
    if (keys.length) say(keys)
  }, [step, standby, admin, greeting, say])

  // 손이 멈춘 시간 — 로비는 대기화면으로, 촬영 · 결과는 손님이 떠났으면 로비 + 대기화면
  useEffect(() => {
    const touch = () => { lastInput.current = Date.now() }
    const kinds = ['pointerdown', 'keydown', 'wheel'] as const
    kinds.forEach((k) => window.addEventListener(k, touch))
    return () => kinds.forEach((k) => window.removeEventListener(k, touch))
  }, [])
  /** 촬영 화면에 얼굴 · 손이 보이는 동안은 손을 안 대도 손님이 있는 것이다 */
  const onPresent = useCallback(() => { lastInput.current = Date.now() }, [])
  useEffect(() => {
    if (standby || admin || !ctl.autoStandby || ctl.cover) return
    lastInput.current = Date.now()
    const wait = step === 'lobby' ? standbyMs() : step === 'result' && opts.stay ? 0 : step === 'making' && !makingError ? 0 : opts.stay ? Math.max(STAY_LEAVE_MS, LEAVE_MS[step]) : LEAVE_MS[step]
    if (!wait) return
    const id = window.setInterval(() => {
      if (Date.now() - lastInput.current < wait || (step === 'result' && voiceBusy())) return
      if (step !== 'lobby') toLobby(false)
      setStandby(true)
    }, 1000)
    return () => window.clearInterval(id)
  }, [step, standby, admin, toLobby, voiceBusy, opts.stay, makingError, ctl.autoStandby, ctl.cover])

  // 소리가 막힌 채 로비를 누르면 — 안내대로 눌렀는데 아무 소리도 없지 않게 인사를 다시(검토 S2-08). 누름 자체가 소리를 허락한다
  useEffect(() => {
    if (!voiceBlocked || step !== 'lobby' || standby || admin) return
    // 패(단추)를 누른 것은 건너뛴다 — 인사가 0.1초 토막 나고 체험 인사로 바뀌면 「어—어서 오세요」처럼 더듬는다(검토 S3-03)
    // 소리가 막혀 첫 인사가 안 들렸으니 「안녕하세요…」부터 다시
    const again = (e: PointerEvent) => { if ((e.target as Element | null)?.closest('button')) return; say(visits ? ['lobby-again'] : [HELLO_KEY]) }
    window.addEventListener('pointerdown', again)
    return () => window.removeEventListener('pointerdown', again)
  }, [voiceBlocked, step, standby, admin, visits, say])

  const pick = (k: ShowKind) => {
    setKind(k); setShot(null); setResult(null); setAiImages(null); setArt(null); setRetakes(0); setRetakeHint(null); setBorn(null); setAgain(null)
    // 시대여행은 태어난 해부터(2026-12-13 사용자: 「나이 갈피를 잘 못 잡는다」)
    if (k === 'later') { setStep('born'); say(['later-born']); return }
    setStep('capture')
    // 체험 인사(「어서 오세요. 오늘 얼굴로 …」)는 빼고 촬영 안내 한 문장만(2026-12-13)
    say([`${k}-capture`])
  }

  // 대기화면 인사 — 카메라로 로봇 쪽을 본 사람이 보이면(2026-12-12 밤 사용자: 「카메라로 감지하게 해」). 카메라는 대기화면 동안만 켠다(촬영 카메라와 겹치지 않게)
  const hello = useMemo(() => (opts.ambient ? { key: HELLO_KEY, text: FLOW_LINES[HELLO_KEY], src: `${VOICE}/${HELLO_KEY}.mp3` } : undefined), [opts.ambient])
  const passer = usePasserby({ on: standby && !admin && !ctl.cover && Boolean(hello), look: standby, demo: false })
  const k = kind ? KINDS[kind] : null
  const wander = useWander((step === 'lobby' || ctl.cover) && !voice.talking && !standby)

  // ── 원격 조종 — 노트북 단추가 부르는 일(없는 동안은 걸어 두기만 한다)
  const leave = () => { stopVoice(); setStandby(false); setMakingError(false); setRound((n) => n + 1) }
  useShowActions({
    start: (arg) => {
      const a = arg as { kind: ShowKind; born?: number | null }
      if (admin) return '부스에 관리자 창이 열려 있어요'
      if (!KINDS[a.kind]) return '모르는 체험이에요'
      leave(); pick(a.kind)
      if (a.kind === 'later' && a.born !== undefined) { setBorn(a.born); setStep('capture'); say(['later-capture']) }
    },
    born: (arg) => { if (step !== 'born') return '태어난 해를 고르는 화면이 아니에요'; setBorn(arg as number | null); setStep('capture'); say(['later-capture']) },
    lobby: () => { if (admin) return '부스에 관리자 창이 열려 있어요'; setStandby(false); toLobby() },
    standby: () => { if (admin) return '부스에 관리자 창이 열려 있어요'; toLobby(false); setStandby(true) },
    wake: () => { if (!standby) return '이미 깨어 있어요'; setStandby(false) },
    retake: () => {
      if (!kind || again !== null || (step !== 'making' && step !== 'result' && step !== 'capture')) return '다시 찍을 체험이 없어요'
      leave(); setShot(null); setResult(null); setAiImages(null); setArt(null); setRetakeHint(null); setRetakes(0); setStep('capture'); say([`${kind}-capture`])
    },
    say: (arg) => { if (standby || admin || ctl.cover) return '대기화면 · 관리자 창 · 가림 화면에서는 말하지 않아요'; const c = readReport().capture; if (c && (c.count !== null || c.checking)) return '찍는 중에는 말하지 않아요. 찍고 나서 눌러 주세요'; if (!TEXT[arg as string]) return '없는 말이에요'; say([arg as string]) },
    hush: () => stopVoice(),
    past: (arg) => {
      const p = past.find((x) => x.id === arg)
      if (!p) return '그 결과가 남아 있지 않아요'
      if (admin) return '부스에 관리자 창이 열려 있어요'
      leave(); setKind(p.kind); setBorn(p.born); setShot(p.shot); setArt(p.art); setAiImages(p.images); setResult(p.result); setAgain(p.id); setStep('result')
    },
  })
  useShowReport('step', step)
  useShowReport('kind', kind)
  useShowReport('standby', standby)
  useShowReport('admin', admin)
  // 관리자 창 홈의 「원격 조종」 칸 — 코드 · 연결 상태(2026-12-15 사용자: 왼쪽 위 길게 누르기 대신 관리자 창에서)
  const remoteSummary = useRemoteSummary()
  // 체험 기록(사진 · 입력 · 결과 · 시간 줄) — 원격을 켠 부스(촬영 기기)에서만(2026-12-16 사용자: 화면 녹화가 날아가도 똑같이 다시 만들 수 있게)
  useEffect(() => { setArchiveOn(remoteSummary.on) }, [remoteSummary.on])
  useEffect(() => { archiveEvent('kind', kind) }, [kind])
  useEffect(() => { archiveEvent('step', step) }, [step])
  const voiceNow = voice.current
  useEffect(() => { if (voiceNow) archiveEvent('voice', voiceNow) }, [voiceNow])
  useEffect(() => { archiveEvent('ctl', ctl) }, [ctl])
  useEffect(() => { archiveEvent('standby', standby) }, [standby])
  useShowReport('voice', { key: voice.current, text: voice.current ? TEXT[voice.current] ?? null : null, talking: voice.talking, paused: voice.paused, blocked: voice.blocked })
  useShowReport('history', past.map((p) => ({ id: p.id, kind: p.kind, title: p.result.title ?? KINDS[p.kind].name, at: p.at })))
  // 화면 가리기 = 멈춤 — 하던 말은 그 자리에서 멈췄다가 걷으면 이어서, 그사이 할 말도 걷은 뒤에
  useEffect(() => { coverVoice(ctl.cover) }, [ctl.cover, coverVoice])
  const bg = step === 'result' ? `${ART}/sheet.jpg` : k ? k.bg : `${ART}/bg-lobby.jpg`

  return (
    <div className={`pg sh ${FONT_VARS}`} data-step={step} data-kind={kind ?? undefined}>
      <div className="pg-stage sh-stage" style={{ '--pg-scale': scale, '--sh-bg': `url(${bg})` } as CSSProperties}>
        {step !== 'result' && (
          <RobotFace
            look={step === 'making' && !makingError ? 'closed' : step === 'lobby' && voice.talking ? 'smile' : 'open'}
            gaze={step === 'capture' ? { x: 0, y: -1 } : step === 'lobby' ? wander : { x: 0, y: 0 }}
            talking={voice.talking} ring={step === 'making' && !makingError && k ? k.ring : undefined} iris={k?.iris ?? '#4a3222'} follow={step !== 'capture'}
          />
        )}
        {step === 'lobby' && <Lobby onPick={pick} talking={voice.talking} />}
        {step === 'born' && (
          <BornPicker onDone={(y) => { setBorn(y); setStep('capture'); say(['later-capture']) }} onHome={() => toLobby()} />
        )}
        {step === 'capture' && kind && (
          <Capture
            key={`cap-${kind}-${round}`} kind={kind} voice={voice} retakes={retakes} hint={retakeHint} onPresent={onPresent}
            onShot={(s) => { setShot(s); setRetakeHint(null); setStep('making') }}
            onHome={() => toLobby()}
          />
        )}
        {step === 'making' && kind && shot && (
          <Making
            kind={kind} shot={shot} demo={demo} voice={voice} onError={setMakingError} born={born}
            onDone={(r, imgs, a) => {
              setMakingError(false); setRetakes(0); markTold(r); setResult(r); setAiImages(imgs); setArt(a ?? null); setStep('result')
              const id = Date.now()
              thumbs.set(id, thumb((a ?? shot).canvas))
              for (const old of [...thumbs.keys()].slice(0, -8)) thumbs.delete(old)
              setPast((list) => [{ id, at: id, kind, result: r, shot, images: imgs, art: a ?? null, born }, ...list].slice(0, 8))
              void archiveResult({ id, kind, born, ctl: getCtl(), result: r, shot, art: a ?? null, images: imgs })
            }}
            onRetake={(hint) => {
              setMakingError(false); setShot(null); setStep('capture')
              // 422 뒤 저절로 — 로봇은 이미 이유를 말했으니 촬영 안내를 되풀이하지 않고 이유 글만 8초(검토 S2-03). 손으로 누른 「다시 찍기」는 처음처럼
              if (hint) { setRetakes((n) => n + 1); setRetakeHint(hint) } else { setRetakeHint(null); say([`${kind}-capture`]) }
            }}
            onHome={() => { setMakingError(false); toLobby() }}
          />
        )}
        {step === 'result' && kind && result && shot && (
          <ResultSheet key={`res-${again ?? 'new'}-${round}`} again={again !== null} kind={kind} result={result} shot={art ?? shot} portrait={!!art} images={aiImages} voice={voice} born={born} onHome={() => toLobby()} />
        )}
        {step !== 'result' && step !== 'lobby' && voice.current && !voice.current.includes('-result') && voice.current !== 'common-count' && <Subtitle text={TEXT[voice.current]} at="top" />}
        {step === 'lobby' && voice.current && <Subtitle text={TEXT[voice.current]} at="bottom" />}
        {ctl.cover && <div className="sh-cover"><RobotFace look="open" gaze={wander} talking={false} iris="#4a3222" /></div>}
      </div>
      {standby && <RobotStandby program={findProgram('nh-face')!} hello={hello} onHello={() => { helloAt.current = Date.now() }} seen={passer.seen} watching={passer.watching} volume={voiceLevel} autoWake={1000}
        // 앞에 그대로 있던 손님이 깨우면 처음 온 손님처럼 「안녕하세요…」부터 하지 않는다(체험을 했으면 「또 무엇을 봐 드릴까요?」)
        onWake={(same) => { setStandby(false); lastInput.current = Date.now(); if (!same) setVisits(0) }} />}
      {admin && <BoothAdminDialog screen={screenSettings} design={screenSettings.settings.ui === 'retro' ? 'retro' : 'mac'} onClose={() => setAdmin(false)} standalone extra={{ title: '원격 조종', ...remoteSummary, node: <RemoteAdminPanel /> }} />}
      {passerbyParam() === 'debug' && createPortal(<p className="rb-passer-debug">{passer.status}</p>, document.body)}
      {voice.blocked && !standby && <p className="sh-muted">소리 꺼짐 · 화면을 한 번 눌러 주세요</p>}
      {demo && opts.watermark && <BoothWatermark />}
      {ctl.note && createPortal(<p key={ctl.note} className={`sh-remote-note ${FONT_VARS}`} data-at={step === 'result' && !standby ? 'top' : undefined}>{ctl.note}</p>, document.body)}
      <RemoteBooth onInput={onPresent} />
    </div>
  )
}

function Subtitle({ text, at }: { text?: string; at: 'top' | 'bottom' }) {
  if (!text) return null
  return <p key={text} className="sh-say" data-at={at}>{text}</p>
}

// ───────── 로비 — 왼쪽 관상 · 손금, 오른쪽 아이돌 · 시대여행. 가운데는 로봇 얼굴 ─────────
function Lobby({ onPick }: { onPick: (k: ShowKind) => void; talking: boolean }) {
  // 결과의 「다른 체험 고르기」를 두 번 누르면 두 번째가 호패에 떨어진다(검토 S1-14) — 처음 0.6초는 막는다
  const [armed, setArmed] = useState(false)
  useEffect(() => { const t = window.setTimeout(() => setArmed(true), 600); return () => window.clearTimeout(t) }, [])
  return (
    <div className="sh-lobby">
      <h1 className="sh-lobby-title"><span>무엇을 봐 드릴까요?</span></h1>
      {LOBBY_ORDER.map((id, i) => (
        <button key={id} type="button" className="sh-card" data-kind={id} data-side={i < 2 ? 'left' : 'right'} data-row={i % 2} onClick={() => { if (armed) onPick(id) }}>
          {/* 그림은 나무에 인두로 지져 그린 선처럼(금선 그림을 마스크로 — 짙은 먹빛만 남긴다) */}
          <span className="sh-card-em" aria-hidden="true"><i style={{ WebkitMaskImage: `url(${ART}/em-${id}-line.webp)`, maskImage: `url(${ART}/em-${id}-line.webp)` }} /></span>
          <b>{KINDS[id].name}</b>
          <small>{KINDS[id].sub}</small>
        </button>
      ))}
    </div>
  )
}

type Voice = ReturnType<typeof useShowVoice>
type Shot = { canvas: HTMLCanvasElement; url: string; face?: FaceScan; palm?: PalmScan }

// ───────── 촬영 — 구리거울(손금은 수틀) 안에 카메라. 얼굴 · 손이 좋으면 1초 뒤 「좋아요, 그대로 계세요」 → 「셋 · 둘 · 하나」 ─────────
/** 이 쇼에는 타원 안내선이 없다 — 거울로 말한다(검토 S1-08). 공용 FACE_STATE_TEXT 는 그대로 */
const SHOW_FACE_TEXT: Record<FaceState, string> = { ...FACE_STATE_TEXT, none: '거울 안에 얼굴이 보이게 서 주세요', off: '얼굴을 거울 가운데로 옮겨 주세요' }
/** 촬영 안내가 끝나고 8초가 지나도 찍히지 않을 때 — 자막 자리에 띄우는 글(녹음 없음, 검토 S1-03) */
const STUCK_TEXT = { smile: '입을 다물면 바로 찍어요 · 또는 「지금 찍기」를 눌러 주세요', hand: '손을 얼굴에서 내리면 바로 찍어요 · 또는 「지금 찍기」', face: '거울 안에 얼굴이 보이게 서 주세요 · 또는 「지금 찍기」', palm: '손바닥을 펴서 카메라 쪽으로 들어 주세요 · 또는 「지금 찍기」' }

/** 422 다시 찍기 뒤 — 자동 촬영은 좋은 상태로 6초를 더 기다리고, 두 번 이어지면 끈다(「지금 찍기」만, 검토 S2-03) */
const RETAKE_AUTO_MS = 6000
const HINT_MS = 8000

function Capture({ kind, voice, retakes = 0, hint, onShot, onHome, onPresent }: { onPresent: () => void; kind: ShowKind; voice: Voice; retakes?: number; hint?: string | null; onShot: (s: Shot) => void; onHome: () => void }) {
  const camera = useCamera({ enabled: true })
  const palm = kind === 'palm'
  const [faceState, setFaceState] = useState<FaceState | null>(null)
  const [handState, setHandState] = useState<HandState | null>(null)
  const [count, setCount] = useState<number | null>(null)
  const [checking, setChecking] = useState(false)
  const [flash, setFlash] = useState(false)
  // 로비 패를 두 번 누르면 두 번째 누름이 이 화면 단추에 떨어진다(검토 S1-14) — 처음 0.8초는 단추를 막는다
  const [armed, setArmed] = useState(false)
  useEffect(() => { const t = window.setTimeout(() => setArmed(true), 800); return () => window.clearTimeout(t) }, [])
  const timers = useRef<number[]>([])
  // 찍고 확인하는 사이(0.1~2초) 「다른 체험」을 누르면 — 늦게 온 결과로 화면을 넘기거나 말하지 않는다
  const alive = useRef(true)
  useEffect(() => { const list = timers.current; alive.current = true; return () => { alive.current = false; list.forEach((t) => window.clearTimeout(t)) } }, [])
  const { source, liveRef, videoRef } = camera
  const src = useCallback(() => (source === 'dslr' ? liveRef.current : videoRef.current), [source, liveRef, videoRef])
  const { say, busy, preload, stop: stopVoice } = voice
  useEffect(() => preload('common-count'), [preload])
  // 다시 찍기 이유 — 처음 8초만
  const noAuto = retakes >= 2
  const [hintOn, setHintOn] = useState(!!hint)
  useEffect(() => {
    setHintOn(!!hint)
    if (!hint || noAuto) return
    const t = window.setTimeout(() => setHintOn(false), HINT_MS)
    return () => window.clearTimeout(t)
  }, [hint, noAuto])
  // 자동 촬영을 끈 뒤에는 — 로봇은 「다시 찍어 볼게요」라고 했지만 손님이 눌러야 한다. 위 글을 사라지지 않게 두고 할 일을 붙인다(검토 S3-06)
  const capHint = hint && noAuto ? `${hint.replace(/\.$/, '')} · 준비되면 「지금 찍기」를 눌러 주세요` : hint

  const { autoShoot, cover } = useShowCtl()
  /** 원격 조종에서 세기를 멈췄다 — 저절로 다시 세지 않고 「지금 찍기」를 기다린다 */
  const [halted, setHalted] = useState(false)
  const counting = useRef(false)
  const haltCount = useCallback(() => {
    if (!counting.current) return false
    counting.current = false
    timers.current.splice(0).forEach((t) => window.clearTimeout(t))
    setCount(null)
    return true
  }, [])
  const shoot = useCallback(() => {
    if (count !== null || checking || camera.state !== 'ready') return
    counting.current = true; setHalted(false)
    // 숫자 3 · 2 · 1 과 함께 「셋 · 둘 · 하나」(2026-12-13 사용자) — 자동 · 「지금 찍기」 모두. 녹음 하나 안에 1초 간격으로 맞춰 놓았다
    say(['common-count'])
    setCount(3)
    for (let i = 1; i <= 3; i++) timers.current.push(window.setTimeout(() => setCount(3 - i > 0 ? 3 - i : 0), i * 1000))
    timers.current.push(window.setTimeout(async () => {
      counting.current = false
      setFlash(true); timers.current.push(window.setTimeout(() => setFlash(false), 260))
      setChecking(true)
      try {
        // 얼굴 · 손 점(scanFace 는 긴 변 1280 으로 줄여 잰다)과 사진 좌표가 같게 — 큰 웹캠 · DSLR 사진도 1280 으로
        const raw = await camera.still()
        const canvas = fitCanvas(raw, 1280)
        const url = canvas.toDataURL('image/jpeg', 0.9)
        // 촬영 기기 기록 — 셔터마다 원본 · 쓴 판(못 쓴 사진도)
        if (palm) {
          const scan = await scanPalm(canvas)
          const bad = !scan || scan.measure.problems.some((p) => p === 'no-hand' || p === 'closed' || p === 'back')
          void archiveShot(raw, canvas, bad ? 'no-hand' : 'used')
          if (!alive.current) return
          if (bad) { say(['palm-warn']); return }
          onShot({ canvas, url, palm: scan })
        } else {
          const scan = await scanFace(canvas)
          void archiveShot(raw, canvas, !scan || !scan.people ? 'no-face' : 'used')
          if (!alive.current) return
          if (!scan || !scan.people) { say([`${kind}-warn`]); return }
          onShot({ canvas, url, face: scan })
        }
      } catch (cause) {
        if (!alive.current) return
        console.warn('[robot-show] 촬영 실패', cause)
        say([palm ? 'palm-warn' : `${kind}-warn`])
      } finally {
        setCount(null); setChecking(false)
      }
    }, 3050))
  }, [count, checking, camera, palm, kind, say, onShot])
  // 자동 촬영 효과는 최신 shoot 을 ref 로 — shoot 은 부모가 그릴 때마다 새 onShot · camera 로 바뀌어,
  // 의존 목록에 두면 기다림(422 뒤 6초)이 이유 글이 사라질 때 · 화면 설정 확인 때마다 처음부터 센다(검토 S3-05)
  const shootRef = useRef(shoot)
  useEffect(() => { shootRef.current = shoot })

  // 자동 촬영 — 상태가 「좋아요」로 1초, 로봇이 말을 마친 뒤. 아이돌 · 시대여행은 웃어도 된다
  const state = palm ? handState : faceState
  const present = count !== null || checking || (state !== null && state !== 'none')
  useEffect(() => {
    if (!present) return
    onPresent()
    const id = window.setInterval(onPresent, 1000)
    return () => window.clearInterval(id)
  }, [present, onPresent])
  const good = palm ? state === 'ok' : state === 'ok' || ((kind === 'idol' || kind === 'later') && state === 'smile')
  const ready = good && count === null && !checking && camera.state === 'ready'
  useEffect(() => {
    if (!ready || noAuto || halted || !autoShoot || cover) return
    const wait = retakes ? RETAKE_AUTO_MS : 1000
    let since = 0
    const id = window.setInterval(() => {
      if (busy()) { since = 0; return }
      since ||= Date.now()
      if (Date.now() - since < wait) return
      // 「좋아요, 그대로 계세요.」를 마친 뒤에 센다 — 말하는 동안 「지금 찍기」를 누르면 이 말은 끊기고 바로 센다
      since = 0
      say([palm ? 'common-auto-palm' : 'common-auto'], { done: () => shootRef.current() })
    }, 150)
    return () => window.clearInterval(id)
  }, [ready, noAuto, halted, autoShoot, cover, retakes, busy, say, palm])
  // 세는 중에 화면을 가리면 — 손님이 숫자를 못 보니 세기를 멈추고, 걷으면 처음부터(검토 S5-08)
  useEffect(() => { if (cover && haltCount()) stopVoice() }, [cover, haltCount, stopVoice])

  // 안 찍히는 채로 조용하면(검토 S1-03) — 로봇이 말을 마치고 8초 동안 좋은 상태가 아니면 자막 자리에 안내 + 「지금 찍기」 깜빡임.
  // 관상이 웃음 때문이면 한 번만 말로도(face-smile)
  const [stuck, setStuck] = useState(false)
  const smileSaid = useRef(false)
  const stateRef = useRef(state)
  useEffect(() => { stateRef.current = state })
  useEffect(() => {
    if (good || count !== null || checking) { setStuck(false); return }
    let since = 0
    const id = window.setInterval(() => {
      if (busy()) { since = 0; return }
      since ||= Date.now()
      if (Date.now() - since < 8000) return
      setStuck(true)
      if (kind === 'face' && stateRef.current === 'smile' && !smileSaid.current) { smileSaid.current = true; say(['face-smile']) }
    }, 500)
    return () => window.clearInterval(id)
  }, [good, count, checking, busy, kind, say])
  // 손이 얼굴에 있으면 — 8초를 기다리지 않고 로봇 말이 끝난 뒤 1.5초면 한 번 말로(face-hand). 손을 댄 채 찍히면 결과 사진에 손이 남는다(2026-12-15 사용자)
  const handSaid = useRef(false)
  useEffect(() => {
    if (kind !== 'face' || state !== 'hand' || count !== null || checking || handSaid.current) return
    let since = 0
    const id = window.setInterval(() => {
      if (busy()) { since = 0; return }
      since ||= Date.now()
      if (Date.now() - since < 1500) return
      handSaid.current = true; window.clearInterval(id); say(['face-hand'])
    }, 250)
    return () => window.clearInterval(id)
  }, [kind, state, count, checking, busy, say])
  const stuckText = palm ? STUCK_TEXT.palm : state === 'smile' ? STUCK_TEXT.smile : state === 'hand' ? STUCK_TEXT.hand : STUCK_TEXT.face

  useShowActions({
    shoot: () => {
      if (cover) return '가림을 걷은 뒤에 찍어 주세요'
      if (count !== null || checking) return '이미 찍는 중이에요'
      if (camera.state !== 'ready') return camera.error ?? '카메라를 켜는 중이에요'
      shoot()
    },
    halt: () => { if (!haltCount()) return '세는 중이 아니에요'; stopVoice(); setHalted(true) },
  })
  useShowReport('capture', {
    camera: camera.state, error: camera.error, source: camera.source, good, count, checking, halted,
    face: palm ? (handState ? HAND_STATE_TEXT[handState] : null) : faceState ? SHOW_FACE_TEXT[faceState] : null,
  })
  const status = palm ? (handState ? HAND_STATE_TEXT[handState] : null) : faceState ? SHOW_FACE_TEXT[faceState] : null
  // 좋은 상태인데 로봇이 아직 말하는 중이면 — 「고장인가?」 하지 않게(검토 S1-07)
  // 422 뒤 6초 기다리는 동안은 「이대로 찍어요」가 아니라 「곧 다시 찍어요」(검토 S3-05)
  // 자동 촬영을 끈 뒤 위 글이 이미 「지금 찍기」를 부탁하면 아래 알약은 비운다(검토 S3-06 · S3-10)
  const shown = checking ? '확인하는 중…' : good && !autoShoot ? '좋아요 · 신호에 맞춰 찍어요' : good && (noAuto || halted) ? (hint && hintOn ? null : '준비되면 「지금 찍기」를 눌러 주세요') : good && voice.talking ? '좋아요! 로봇 말이 끝나면 바로 찍어요'
    : good && retakes ? '좋아요 · 곧 다시 찍어요' : status
  return (
    <div className="sh-capture" data-palm={palm || undefined}>
      {/* 카메라 자리 — 모니터 위(로봇 이마 위). 시선을 위로(검토 S1-10) */}
      <p className="sh-camhint" data-count={count !== null || undefined} aria-hidden="true">▲ 카메라</p>
      {hint && hintOn && !voice.talking ? <p className="sh-say sh-say--hint" data-at="top">{capHint}</p>
        : stuck && !voice.talking && <p className="sh-say sh-say--hint" data-at="top">{stuckText}</p>}
      <div className="sh-round" data-good={good || undefined}>
        <div className="sh-cam">
          <video ref={camera.videoRef} muted playsInline autoPlay className="pg-cam-video" hidden={camera.source === 'dslr'} />
          <canvas ref={camera.liveRef} className="pg-cam-video" hidden={camera.source !== 'dslr'} />
          {camera.state === 'ready' && (palm ? <HandTrack source={src} mirrored={camera.source !== 'dslr'} onState={setHandState} goodColor="#4ade80" /> : <FaceTrack source={src} mirrored={camera.source !== 'dslr'} onState={setFaceState} hands={kind === 'face'} />)}
          {palm && <PalmGuide />}
          {camera.state === 'starting' && <p className="sh-cam-note">카메라를 켜는 중…</p>}
          {camera.state === 'error' && <p className="sh-cam-note">{camera.error}</p>}
          {count !== null && count > 0 && <b className="sh-count">{count}</b>}
          {flash && <i className="sh-flash" />}
        </div>
      </div>
      {/* 위에 「안 찍힘」 안내가 떠 있으면 같은 부탁을 아래에 또 쓰지 않는다(검토 S3-10) */}
      {shown && count === null && !(stuck && !voice.talking && !(hint && hintOn)) && <p className="sh-status" data-good={good || undefined}>{shown}</p>}
      <div className="sh-actions" data-arming={!armed || undefined}>
        <button type="button" className="sh-btn" onClick={onHome} disabled={!armed}><ArrowLeft size={22} />다른 체험</button>
        <button type="button" className="sh-btn sh-btn--go" data-pulse={((stuck || (noAuto && good)) && count === null) || undefined} onClick={shoot} disabled={!armed || camera.state !== 'ready' || count !== null || checking}><Camera size={22} />지금 찍기</button>
      </div>
    </div>
  )
}

// ───────── 만드는 중 — 관상 · 손금은 기기 안에서 바로(잰 점을 보여 주며 최소 7초), 아이돌 · 시대여행은 AI 사진(보통 20~40초) ─────────
/** 채움 말 — 로봇이 5초 조용하면 다음 것(검토 S1-05). 목록은 한 바퀴만, 끝나고 30초 뒤 「생각보다 오래 걸리네요」 한 번(검토 S2-05) */
// 채움 말(「조선 화원이 …」 등)은 쓰지 않는다(2026-12-13 사용자: 굳이 필요 없는 말) — 첫 말 하나 뒤로는 30초(관상 12초) 조용하면 「생각보다 오래 걸리네요」만
const FILLERS: Record<ShowKind, string[]> = { face: [], palm: [], idol: [], later: [] }
/** AI 사진 기다림 상한(검토 S1-02) — 아이돌 75초, 시대여행은 첫 요청 75초 · 빠진 해 다시 부르기까지 100초 */
const AI_LIMIT = { idol: 75_000, later: 75_000, laterAll: 100_000 }
// 부탁(「다시 만들기」를 눌러 주세요)은 로봇 말 · 단추가 한다 — 판에는 이유만(검토 S2-13)
const TOO_LONG = '시간이 너무 오래 걸렸어요.'
/** 422 다시 찍기 이유 — 이 쇼 말로(공용 타임캡슐 문구는 가족 사진용 「4명까지 · 아기는 어깨 옆으로 · 모서리 표시」라 맞지 않는다, 검토 S2-03) */
const SHOW_RETAKE_TEXT: Record<string, string> = {
  'too-many': '뒤에 다른 분이 함께 찍혔어요. 손님만 거울 안에 서 주세요.',
  overlap: '얼굴이 겹쳐 있어요. 한 분만 거울 앞에 서 주세요.',
  'no-people': '얼굴을 찾지 못했어요. 거울 가운데에 얼굴이 보이게 서 주세요.',
  'too-small': '얼굴이 너무 작게 찍혔어요. 한 걸음 가까이 와 주세요.',
  unclear: '얼굴을 알아보기 어려웠어요. 정면을 보고 다시 찍어요.',
}

function Making({ kind, shot, demo, voice, onDone, onRetake, onHome, onError, born }: {
  /** 시대여행 — 태어난 해(없으면 AI 나이 어림) */
  born?: number | null
  kind: ShowKind; shot: Shot; demo: boolean; voice: Voice
  onDone: (r: ShowResult, images: string[] | null, art?: Shot | null) => void; onRetake: (hint?: string) => void; onHome: () => void
  onError: (on: boolean) => void
}) {
  const [error, setError] = useState<string | null>(null)
  // 다시 찍어야 하는 오류(422) — 「다시 만들기」는 같은 사진이라 또 실패한다. 로봇 말이 끝나면 저절로 촬영으로(검토 S1-04)
  const [retake, setRetake] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [sec, setSec] = useState(0)
  // 원격 조종 — 「결과 바로 공개」를 끄면 풀이가 다 된 뒤 노트북에서 「결과 공개」를 누를 때까지 기다린다
  const [waiting, setWaiting] = useState(false)
  const reveal = useRef(false)
  const skip = useRef<(() => void) | null>(null)
  const done = useRef(onDone)
  const retakeRef = useRef(onRetake)
  const errorRef = useRef(onError)
  useEffect(() => { done.current = onDone; retakeRef.current = onRetake; errorRef.current = onError })
  const { say } = voice
  useEffect(() => {
    const t0 = Date.now()
    const id = window.setInterval(() => setSec(Math.floor((Date.now() - t0) / 1000)), 500)
    return () => window.clearInterval(id)
  }, [attempt])
  useEffect(() => {
    let alive = true
    // 처음으로 · 다시 만들기 · 시간 초과 — 돌고 있는 생성 요청을 끊는다(검토 S1-23: 버린 요청이 키 비용 · 데모 상한을 쓰지 않게)
    const ctl = new AbortController()
    setError(null); setRetake(false); errorRef.current(false)
    let held = false
    reveal.current = false; setWaiting(false)
    // 첫 말은 앞 말(「셋, 둘, 하나」)이 끝나기를 최대 1.5초 기다린다 — 끝이 잘리지 않게(검토 S2-07)
    const t0 = Date.now()
    let firstAt = 0
    const first = window.setInterval(() => {
      if (voice.busy() && Date.now() - t0 < 1500) return
      window.clearInterval(first)
      if (alive) { firstAt = Date.now(); say([`${kind}-making`]) }
    }, 100)
    const values = shot.face?.measure.values ?? {}
    const result = kind === 'face' ? faceShow(values, shot.face?.measure.problems ?? [], shot.face?.hair, toldOf)
      : kind === 'palm' ? palmShow(shot.palm!.measure, Boolean(shot.palm!.lines.find((l) => l.id === 'fate')?.present), toldOf)
        : kind === 'idol' ? idolShow(values, turnOf('idol')) : laterShow(values, turnOf('later'))
    const started = Date.now()
    const hold = (ms: number) => new Promise((r) => window.setTimeout(r, Math.max(0, ms - (Date.now() - started))))
    // 결과로 넘어가기 전에 하던 말을 마저(최대 5초) — 채움 말이 중간에 잘리지 않게(검토 S1-06)
    const quiet = async (max = 5000) => { const t = Date.now(); while (voice.busy() && Date.now() - t < max) await new Promise((r) => setTimeout(r, 150)) }
    const gate = async () => {
      while (alive && (getCtl().cover || (!getCtl().autoReveal && !reveal.current))) { if (!held) { held = true; setWaiting(true) } await new Promise((r) => setTimeout(r, 120)) }
    }
    // 채움 말 — 로봇이 5초 조용하면 다음 것
    const list = FILLERS[kind]
    let n = 0, silentSince = 0
    // 손금은 기기 안에서 7초면 끝나 「오래 걸리네요」가 필요 없다
    const filler = kind !== 'palm' ? window.setInterval(() => {
      if (!alive) return
      if (voice.busy() || held || getCtl().cover) { silentSince = 0; return }
      silentSince ||= Date.now()
      // 채움 말이 없으니 첫 말 뒤 조용한 시간으로 — 관상 초상은 보통 15초 · 50초에 끊기므로 25초, AI 사진은 30초(검토 S3-11)
      if (Date.now() - silentSince < (n < list.length ? 5000 : kind === 'face' ? 25_000 : 30_000)) return
      if (n > list.length) return
      const key = n < list.length ? list[n] : 'common-slow'
      n++; silentSince = 0
      say([key])
    }, 500) : 0
    /** 시간 상한 — 넘으면 요청을 끊고 TOO_LONG 오류로 */
    const limited = async <T,>(ms: number, run: (signal: AbortSignal) => Promise<T>): Promise<T> => {
      const one = new AbortController()
      const stop = () => one.abort()
      ctl.signal.addEventListener('abort', stop)
      const timer = window.setTimeout(() => one.abort(new Error(TOO_LONG)), ms)
      try { return await run(one.signal) } catch (cause) {
        if (one.signal.aborted && !ctl.signal.aborted) throw new Error(TOO_LONG)
        throw cause
      } finally { window.clearTimeout(timer); ctl.signal.removeEventListener('abort', stop) }
    }
    // AI 사진이 안 나올 때 — 찍은 사진으로 바로 결과(원격 조종 「AI 사진 없이 결과」)
    skip.current = () => {
      alive = false; ctl.abort(); window.clearInterval(filler); window.clearInterval(first)
      done.current(result, kind === 'later' ? ['', '', ''] : null)
    }
    ;(async () => {
      // AI 사진 — 표는 무료 표(이용권 없는 모드), 못 받으면 데모 표. 생성 키는 이 쇼 키(show: 'robot' → OPENROUTER_ROBOT_SHOW_API_KEY)
      const ticket = async () => {
        const t = (await requestFreeIdolTicket()) ?? (demo ? await requestDemoTicket() : null)
        if (!t) throw new Error('잠시 후 다시 해 주세요.')
        return t
      }
      try {
        if (kind === 'palm') {
          await hold(7000); await gate()
          if (alive) done.current(result, null)
          return
        }
        if (kind === 'face') {
          // 조선풍 초상(보통 15~25초) — 못 받으면 찍은 사진으로
          const art = await facePortrait(shot, ticket, ctl.signal)
          await hold(7000); await quiet(); await gate()
          if (alive) done.current(result, null, art)
          return
        }
        let images: string[]
        if (kind === 'idol') {
          // 아이돌 — idol-makeup, 콘셉트는 얼굴로 고른 것
          images = await limited(AI_LIMIT.idol, async (signal) => {
            const res = await fetch('/api/photobooth/program', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
              body: JSON.stringify({ ticket: await ticket(), program: 'idol-makeup', choices: result.choices, photos: [toRequestJpeg(shot.canvas)], show: 'robot' }),
            })
            const data = await res.json().catch(() => ({}))
            if (!res.ok || typeof data.image !== 'string') throw new Error(data.error || `AI 사진을 만들지 못했어요 (${res.status}).`)
            return [data.image as string]
          })
        } else {
          // 시대여행 — LATER! 와 같은 타임캡슐 생성(가로 3:2 사진 → 10 · 20 · 30년 뒤 세 장). 못 만든 칸만 한 번 더(전체 100초 안에서)
          const photo = toRequestJpeg(crop32(shot.canvas), 2048)
          const ask = (years: number[], ms: number) => limited(ms, async (signal) => {
            const res = await fetch('/api/photobooth/timecapsule', {
              method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
              body: JSON.stringify({ ticket: await ticket(), photo, years, program: 'later', show: 'robot', ...(born ? { birthYear: born } : {}) }),
            })
            const data = await res.json().catch(() => ({}))
            if (res.status === 422) {
              const retake = { reason: 'unclear', ...data.retake } as { reason: string }
              throw Object.assign(new Error(SHOW_RETAKE_TEXT[retake.reason] ?? SHOW_RETAKE_TEXT.unclear), { retake })
            }
            if (!res.ok || !Array.isArray(data.images)) throw new Error(data.error || `AI 사진을 만들지 못했어요 (${res.status}).`)
            return data.images as { years: number; image: string | null }[]
          })
          const got = new Map<number, string>()
          for (const i of await ask(LATER_YEARS, AI_LIMIT.later)) if (i.image) got.set(i.years, i.image)
          const missing = LATER_YEARS.filter((y) => !got.has(y))
          const left = AI_LIMIT.laterAll - (Date.now() - started)
          if (missing.length && left > 5000) for (const i of await ask(missing, left).catch(() => [])) if (i.image) got.set(i.years, i.image)
          // 세 해가 모두 비면 결과로 가지 않는다(검토 S1-13)
          if (!got.size) throw new Error('AI 사진을 만들지 못했어요.')
          images = LATER_YEARS.map((y) => got.get(y) ?? '')
        }
        await hold(6000); await quiet(); await gate()
        if (alive) done.current(result, images)
      } catch (cause) {
        if (!alive) return
        window.clearInterval(first)
        const again = (cause as { retake?: { reason?: string } })?.retake
        setError(friendlyError(cause, 'AI 사진을 만들지 못했어요.'))
        errorRef.current(true)
        // 첫 말을 막 시작했는데(1초 안) 실패하면 — 「메—」 하고 잘린 채 바로 오류 말이 붙지 않게 멈추고 0.4초 숨을 쉰 뒤(검토 S3-04)
        const fresh = firstAt > 0 && Date.now() - firstAt < 1000
        if (fresh) voice.stop()
        const speak = (run: () => void) => { if (fresh) window.setTimeout(() => { if (alive) run() }, 400); else run() }
        if (again) {
          // 여러 명 · 겹침이면 「한 분씩」, 그 밖은 「정면을 보고」 — 말이 끝나고 판 글을 2초 더 읽게 둔 뒤 저절로 다시 찍기(검토 S2-03)
          setRetake(true)
          const many = again.reason === 'too-many' || again.reason === 'overlap'
          const hint = SHOW_RETAKE_TEXT[again.reason ?? 'unclear'] ?? SHOW_RETAKE_TEXT.unclear
          speak(() => say([many ? 'common-retake' : `${kind}-warn`], { done: () => { window.setTimeout(() => { if (alive) retakeRef.current(hint) }, 2000) } }))
        } else speak(() => say(['common-error']))
      } finally {
        window.clearInterval(filler)
      }
    })()
    return () => { alive = false; ctl.abort(); window.clearInterval(filler); window.clearInterval(first) }
    // 다시 만들기(attempt)마다 새로
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [attempt])

  useShowActions({
    reveal: () => { if (!waiting) return '아직 풀이가 다 되지 않았어요'; reveal.current = true; if (getCtl().cover) return '가림을 걷으면 바로 공개돼요' },
    retry: () => { if (waiting) return '이미 풀이가 다 됐어요'; setAttempt((n) => n + 1) },
    skipAi: () => { if (waiting) return '이미 풀이가 다 됐어요'; skip.current?.() },
  })
  useShowReport('making', { sec, error, waiting })
  const ai = kind === 'idol' || kind === 'later'
  // 알약 글 — 실측(아이돌 27초 · 시대여행 21초 · 관상 초상 14초)에 맞춰, 「보통」을 넘긴 초는 보이지 않게(검토 S1-05 · S1-19)
  // 「거의 다」가 1분 넘게 이어지면 거짓말처럼 들린다 — 길어지면 「조금 오래 걸리고 있어요」(검토 S2-05)
  const late = ai ? sec > 40 : kind === 'face' && sec > 25
  const pill = waiting ? '풀이가 다 됐어요 · 곧 보여 드릴게요' : late ? `조금 오래 걸리고 있어요 · ${sec}초`
    : ai ? sec > 20 ? `거의 다 됐어요 · ${sec}초` : `${kind === 'idol' ? '데뷔 무대를 만드는 중' : '10 · 20 · 30년 뒤로 가는 중'} · ${sec}초 · 보통 20~40초`
      // 「조선 화원이 초상을 그리는 중」은 글로도 쓰지 않는다(2026-12-13 사용자)
      : kind === 'face' && sec >= 7 ? `관상 풀이를 준비하는 중 · ${sec}초 · 보통 15~25초`
        : `${kind === 'palm' ? '손금을 재는 중' : '얼굴을 재는 중'} · ${sec}초`
  return (
    <div className="sh-making" data-palm={kind === 'palm' || undefined} data-error={error ? '' : undefined}>
      <div className="sh-round sh-round--still">
        <div className="sh-cam">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={shot.url} alt="찍은 사진" />
          <ScanMarks shot={shot} />
          <i className="sh-scanline" />
        </div>
      </div>
      {error ? (
        <div className="sh-error">
          <p>{error}{retake && <small>곧 다시 찍어요…</small>}</p>
          <div className="sh-actions sh-actions--inline">
            <button type="button" className="sh-btn" data-solo={retake || undefined} onClick={() => onRetake()}><RotateCcw size={20} />다시 찍기</button>
            {!retake && <button type="button" className="sh-btn sh-btn--go" onClick={() => setAttempt((n) => n + 1)}><RefreshCw size={20} />다시 만들기</button>}
          </div>
        </div>
      ) : (
        <p className="sh-status">{pill}</p>
      )}
      <div className="sh-actions"><button type="button" className="sh-btn" onClick={onHome}><ArrowLeft size={22} />다른 체험</button></div>
    </div>
  )
}

/** 만드는 중 — 찍은 사진 위에 잰 점(얼굴 점 일부 · 손금 선)이 하나씩 떠오른다. 둥근 칸은 사진 가운데를 채운다(object-fit cover) */
function ScanMarks({ shot }: { shot: Shot }) {
  const w = shot.canvas.width, h = shot.canvas.height
  const side = Math.min(w, h)
  const vb = `${(w - side) / 2} ${(h - side) / 2} ${side} ${side}`
  if (shot.palm) {
    return (
      <svg className="sh-marks" viewBox={vb} preserveAspectRatio="xMidYMid slice">
        {shot.palm.lines.filter((l) => l.present || l.id !== 'fate').map((l, i) => (
          <polyline key={l.id} className="sh-line" data-line={l.id} points={l.pts.slice(0, l.end + 1).map((p) => `${p.x},${p.y}`).join(' ')} pathLength={1} style={{ animationDelay: `${0.6 + i * 1.1}s`, strokeWidth: side / 80 }} />
        ))}
      </svg>
    )
  }
  const marks = shot.face?.marks ?? []
  return (
    <svg className="sh-marks" viewBox={vb} preserveAspectRatio="xMidYMid slice">
      {marks.filter((_, i) => i % 5 === 0).map((p, i) => <circle key={i} cx={p.x} cy={p.y} r={side / 260} style={{ animationDelay: `${(i % 60) * 0.08}s` }} />)}
    </svg>
  )
}

// ───────── 결과 한 장 ─────────
/** 얼굴 부위 번호 자리 — MediaPipe 얼굴 점(이마 151 · 눈썹 105 · 눈 473 · 코끝 1 · 광대 50 · 입 291 · 턱 152). 사진은 거울이라 좌우를 나눠 겹치지 않게 */
/** 관상 부위 선(MediaPipe 얼굴 478점) — 번호만 찍지 말고 이목구비에 선을 그어 그 부위를 보여 준다(2026-12-13 사용자).
 *  paths: [점 차례, 닫힌 선인가]. at · out · up — 번호 자리: 부위 점 at 에서 얼굴 바깥쪽으로 out r · 위로 up r(음수면 아래) */
const FACE_FEAT: Record<string, { paths: [number[], boolean][]; at: number; out: number; up: number }> = {
  shape: { paths: [[[10, 338, 297, 332, 284, 251, 389, 356, 454, 323, 361, 288, 397, 365, 379, 378, 400, 377, 152, 148, 176, 149, 150, 136, 172, 58, 132, 93, 234, 127, 162, 21, 54, 103, 67, 109], true]], at: 234, out: 1.8, up: 0 },
  brow: { paths: [[[70, 63, 105, 66, 107, 55, 65, 52, 53, 46], true], [[300, 293, 334, 296, 336, 285, 295, 282, 283, 276], true]], at: 105, out: 0, up: 2 },
  eye: { paths: [[[33, 246, 161, 160, 159, 158, 157, 173, 133, 155, 154, 153, 145, 144, 163, 7], true], [[263, 466, 388, 387, 386, 385, 384, 398, 362, 382, 381, 380, 374, 373, 390, 249], true]], at: 263, out: 2.2, up: 0.4 },
  nose: { paths: [[[168, 6, 197, 195, 5, 4], false], [[129, 64, 98, 97, 2, 326, 327, 294, 358], false]], at: 129, out: 2.1, up: 0 },
  mouth: { paths: [[[61, 185, 40, 39, 37, 0, 267, 269, 270, 409, 291, 375, 321, 405, 314, 17, 84, 181, 91, 146], true], [[78, 191, 80, 81, 82, 13, 312, 311, 310, 415, 308], false]], at: 291, out: 2, up: 0 },
  chin: { paths: [[[172, 136, 150, 149, 176, 148, 152, 377, 400, 378, 379, 365, 397], false]], at: 152, out: 0, up: -1.7 },
}
/** 손금 부위 선(손 21점) — 손 모양은 손바닥 둘레, 엄지 · 새끼손가락은 마디를 잇는 선. 손금 네 줄은 잰 선 그대로 */
const PALM_FEAT: Record<string, [number[], boolean]> = { shape: [[0, 1, 2, 5, 9, 13, 17], true], thumb: [[1, 2, 3, 4], false], pinky: [[17, 18, 19, 20], false] }
const FACE_SPOTS: Record<string, number> = { forehead: 151, shape: 50, brow: 105, yintang: 168, eye: 473, nose: 1, cheek: 50, mouth: 291, jaw: 152, chin: 152 }

/** 차례 칩에서만 짧게 — 아이돌 아홉 칸이 한 줄에 들어가게 */
const CHIP_LABEL: Record<string, string> = { '엔딩 요정': '엔딩', '직캠 포인트': '직캠', '공항 패션': '공항', '연습생 시절': '연습생', '라이브 방송': '라방', '숙소 생활': '숙소' }
function ResultSheet({ kind, result, shot, portrait, images, voice, born, again, onHome }: { /** 지난 결과를 다시 보는 중 — 저절로 인쇄하지 않는다 */ again?: boolean; kind: ShowKind; result: ShowResult; shot: Shot; portrait?: boolean; images: string[] | null; voice: Voice; born?: number | null; onHome: () => void }) {
  const { say } = voice
  const [played, setPlayed] = useState(false)
  // 맺는 말(common-outro)은 읽지 않는다(2026-12-13 — 2분 안쪽). 한 줄 안의 문장 사이(생김새 → 그래서 → 아쉬운 점)는 0.3초, 줄 사이는 0.7초(2분 안쪽 — 12/13)
  const inner = useMemo(() => new Set(result.rows.flatMap((r) => rowKeys(r).slice(0, -1))), [result])
  const now = voice.current
  const on = (key: string) => (now === key ? '' : undefined)
  // 2026-12-13 사용자: 「한 번에 전문이 다 나오지 말고 얼굴형 > 눈썹 > 눈 … 순으로 디졸브되어 장표가 넘어가게. 글씨가 작아 한눈에 안 들어온다」
  //   → 오른쪽은 읽는 특징 한 장만 큰 글씨로(첫인상 → 부위 → 종합). 다 읽은 뒤에는 위 차례 칩을 눌러 다시 본다
  const slides = useMemo(() => [
    ...(result.first ? [{ id: 'first', keys: [result.first.key], label: '첫인상', num: 0 }] : []),
    ...result.rows.map((r, i) => ({ id: r.key, keys: rowKeys(r), label: CHIP_LABEL[r.name] ?? r.name.split(' · ')[0], num: kind === 'later' ? 0 : i + 1 })),
    ...(result.sum ? [{ id: 'sum', keys: [result.sum, result.wish, result.fix].flatMap((x) => (x ? [x.key] : [])), label: '종합', num: 0 }] : []),
  ], [kind, result])
  /** i 번째 장부터 끝까지 읽는다(처음이면 들어가는 말부터). only 면 그 장만 — 끝까지 읽어야 「다 들음」(자동 인쇄)이 된다 */
  const read = useCallback((i: number, o: { intro?: boolean; only?: boolean } = {}) => {
    const keys = [...(o.intro ? [`${kind}-intro`] : []), ...(o.only ? slides.slice(i, i + 1) : slides.slice(i)).flatMap((x) => x.keys)]
    say(keys, { gap: 700, gapAfter: (k) => (inner.has(k) ? 300 : undefined), done: o.only ? undefined : () => setPlayed(true) })
  }, [say, kind, slides, inner])
  useEffect(() => { read(0, { intro: true }) }, [read])
  // 이 결과의 말을 한꺼번에 미리 받아 둔다 — 문장마다 그때 받으면 인터넷이 느릴 때 문장 사이가 끊긴다(2026-12-16 촬영장)
  const { preload } = voice
  useEffect(() => { for (const x of slides) for (const k of x.keys) preload(k) }, [slides, preload])
  const [shown, setShown] = useState(0)
  const reading = slides.findIndex((x) => x.keys.includes(now ?? ''))
  // 읽는 장이 바뀌면 그 장으로(그리는 중에 맞춘다 — 읽기가 끝나면 마지막 장에 머문다)
  const [seen, setSeen] = useState(-1)
  const [begun, setBegun] = useState(false)
  if (reading !== seen) { setSeen(reading); if (reading >= 0) { setShown(reading); setBegun(true) } }
  // 일시정지 · 재생과 차례 칩(2026-12-13 발주처: 「일시정지/재생 버튼 · 설명 위 카테고리를 눌러 다시 보게」)
  //   읽는 중이든 멈춘 채든 칩을 누르면 하던 말을 바로 끊고 그 장부터 이어서 읽는다(2026-12-13 발주처 답 — 멈춘 채 조용히 보여 주던 것을 바꿈).
  //   끝까지 들은 뒤에는 누른 장만 다시 읽는다
  const [quiet, setQuiet] = useState(false)
  const openSlide = (i: number) => {
    setShown(i); setBegun(true); setQuiet(false)
    read(i, { only: played })
  }
  const toggle = () => {
    if (voice.talking) { voice.pause(); setQuiet(true); return }
    setQuiet(false)
    if (voice.paused) voice.resume(); else { setBegun(true); read(shown, { only: played }) }
  }
  const replay = () => { setShown(0); setBegun(false); setQuiet(false); setPlayed(false); read(0, { intro: true }) }
  // 인쇄 — 부스 앱이면 프린터로 바로(4×6), 브라우저면 인쇄 창. 원판은 누를 때 만든다(2026-12-13 사용자: 「출력하기 버튼이 안 보여」)
  const [printing, setPrinting] = useState<'idle' | 'making' | 'sending' | 'sent' | 'failed'>('idle')
  const [printErr, setPrintErr] = useState<string | null>(null)
  const [printSheet, setPrintSheet] = useState<string | null>(null)
  /** 이 판에서 나간 장 수 */
  const [prints, setPrints] = useState(0)
  // 겹친 인쇄 막기 — 화면 상태(printing)만 보면 원격 명령 둘이 다시 그리기 전에 잇달아 와 두 장이 나갔다(검토 S5-01)
  const job = useRef({ busy: false, at: 0, sent: 0, told: false })
  const printHold = () => job.current.busy ? '이미 인쇄하는 중이에요' : Date.now() - job.current.at < 4000 ? '방금 인쇄를 보냈어요. 한 장 더 뽑으려면 잠시 뒤에 눌러 주세요' : null
  const tell = () => { job.current.told = true; say(['common-print']) }
  const doPrint = async () => {
    if (printHold()) return
    job.current.busy = true
    const sent = () => { job.current.at = Date.now(); setPrinting('sent'); setPrints(++job.current.sent); countBoothStat('print') }
    setPrinting('making'); setPrintErr(null)
    try {
      const sheet = printSheet ?? await renderShowPrint({
        kind, title: KINDS[kind].title, result, canvas: shot.canvas, url: shot.url, images,
        marks: images?.[0] ? undefined : markLayout(shot, result, portrait),
      })
      if (!printSheet) void archivePrint(sheet, result)
      setPrintSheet(sheet)
      const shell = getBoothShell()
      if (!shell) {
        // 브라우저 — 원판 한 장만 보이게 해 두고 인쇄 창(.sh-print-area · @media print)
        sent()
        window.setTimeout(() => window.print(), 120)
        return
      }
      setPrinting('sending')
      const res = await shell.print(sheet)
      if (res.ok) sent(); else { setPrinting('failed'); setPrintErr(res.error || '프린터가 응답하지 않아요.') }
    } catch (cause) {
      setPrinting('failed'); setPrintErr(friendlyError(cause, '인쇄하지 못했어요.'))
    } finally { job.current.busy = false }
  }
  // 설명을 다 읽으면 저절로 한 장 인쇄 — 단추는 그 뒤에만 눌린다(한 장 더). 다시 듣기 뒤에는 저절로 다시 뽑지 않는다(2026-12-13 사용자)
  const printNow = useRef(doPrint)
  useEffect(() => { printNow.current = doPrint })
  const autoPrinted = useRef(false)
  useEffect(() => {
    if (!played || autoPrinted.current) return
    autoPrinted.current = true
    if (again || !getCtl().autoPrint) return
    // 「결과를 출력해서 드릴게요 …」(2026-12-13 사용자) — 말하는 동안 인쇄도 함께 시작한다.
    // 읽는 중에 노트북에서 이미 뽑았으면 말만 한다
    job.current.told = true
    say(['common-print'])
    if (!job.current.sent && !job.current.busy) void printNow.current()
  }, [played, say, again])
  // 「인쇄 보냄」은 4초 뒤 다시 누를 수 있게(한 장 더)
  useEffect(() => {
    if (printing !== 'sent' && printing !== 'failed') return
    const t = window.setTimeout(() => setPrinting('idle'), printing === 'sent' ? 4000 : 8000)
    return () => window.clearTimeout(t)
  }, [printing])
  const { cover } = useShowCtl()
  useShowActions({
    toggle: () => { if (cover) return '가림을 걷으면 이어서 읽어요'; toggle() },
    replay,
    pause: () => { if (voice.talking) toggle() },
    play: () => { if (cover) return '가림을 걷으면 이어서 읽어요'; if (!voice.talking) toggle() },
    slide: (i) => { if (typeof i !== 'number' || !slides[i]) return '없는 장이에요'; openSlide(i) },
    next: () => { if (shown >= slides.length - 1) return '마지막 장이에요'; openSlide(shown + 1) },
    prev: () => { if (shown <= 0) return '첫 장이에요'; openSlide(shown - 1) },
    print: () => {
      const no = printHold()
      if (no) return no
      // 다 읽은 뒤면 「결과를 출력해서 드릴게요」도 한 번(검토 S5-10). 읽는 중이면 읽기를 끊지 않는다
      if (played && !voice.talking && !job.current.told) tell()
      void doPrint()
    },
  })
  useShowReport('result', { title: result.title ?? '', slides: slides.map((x) => x.label), shown, played, printing, printErr, again: !!again, prints } satisfies ShowState['result'])
  const cur = slides[shown]
  // 시대여행 — 들어가는 말 동안은 오늘 사진, 그 뒤는 읽는 장의 해
  const laterAt = kind === 'later' && (begun || played) ? LATER_YEAR_OF[result.rows[shown]?.part] ?? 30 : 0
  const activeRow = cur ? result.rows.findIndex((r) => r.key === cur.id) + 1 : 0
  // 장마다 글이 넘치면 그 장만 글씨를 줄인다(30px → 아래로 0.5px 씩, 20px 까지)
  const stage = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const el = stage.current
    if (!el) return
    const fit = () => el.querySelectorAll<HTMLElement>('.sh-slide').forEach((sl) => {
      let fs = 30
      sl.style.setProperty('--fs', `${fs}px`)
      while (sl.scrollHeight > sl.clientHeight + 1 && fs > 20) { fs -= 0.5; sl.style.setProperty('--fs', `${fs}px`) }
    })
    fit()
    void document.fonts?.ready.then(fit)
  }, [result])
  const note = printing === 'failed' ? `인쇄하지 못했어요${printErr ? ` (${printErr})` : ''}`
    : quiet ? '잠시 멈췄어요 · 아래 항목을 누르면 그 장을 읽어 드려요'
      : now === 'common-print' ? TEXT['common-print']
        : printing === 'sent' ? (getBoothShell() ? '프린터로 보냈어요 · 1분쯤 뒤 나와요' : '인쇄 창을 열었어요')
          : played && !voice.talking ? '아래 항목을 누르면 그 장을 다시 들을 수 있어요' : ''
  return (
    <div className="sh-sheet" data-kind={kind}>
      <header className="sh-sheet-head">
        <h1>{KINDS[kind].title}</h1>
        {/* 알림 한 줄 — 머리 줄 가운데(결과 칸 테두리 · 차례 칩과 겹치지 않게, 2026-12-13 사용자). 인쇄 실패 → 멈춤 → 인쇄 안내 말 → 인쇄 보냄 → 다 들은 뒤 다시 듣기 안내 차례로 */}
        {note && <p key={note} className="sh-print-say" role="status">{note}</p>}
        <MiniRobot talking={voice.talking} />
      </header>
      <section className="sh-left">
        {kind === 'later' && images ? (
          <LaterPhotos shot={shot} images={images} year={laterAt} born={born} />
        ) : (
          <figure className="sh-photo">
            {images?.[0]
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={images[0]} alt="AI 사진" />
              : <PhotoMarks shot={shot} result={result} loose={portrait} active={activeRow} />}
            {images?.[0] && <figcaption>AI가 상상해 만든 사진이에요</figcaption>}
          </figure>
        )}
        {result.title && <p className="sh-nick"><small>종합</small><b style={{ '--n': Math.max(11.8, result.title.length) } as CSSProperties}>「{result.title}」</b></p>}
        {/* 체험 기록을 남기는 촬영 기기에서는 「사진은 저장하지 않아요」가 사실이 아니다 */}
        <small className="sh-fine">{archiveOn() ? '재미로 보는 풀이예요' : '재미로 보는 풀이예요 · 사진은 저장하지 않아요'}</small>
      </section>
      <section className="sh-right">
        {/* 차례 — 지금 장은 금빛, 지난 장은 흐리게. 언제든 눌러서 그 장으로 간다 */}
        <ol className="sh-steps">
          {slides.map((x, i) => (
            <li key={x.id} style={{ '--i': i } as CSSProperties}>
              <button type="button" data-cur={i === shown || undefined} data-done={i < shown || undefined} aria-current={i === shown || undefined} onClick={() => openSlide(i)}>
                {x.num ? <i>{x.num}</i> : null}{x.label}
              </button>
            </li>
          ))}
        </ol>
        <div className="sh-stage" ref={stage}>
          {slides.map((x, i) => {
            const r = result.rows.find((row) => row.key === x.id)
            return (
              <article key={x.id} className="sh-slide" data-cur={i === shown || undefined} aria-hidden={i !== shown}>
                {x.id === 'first' && result.first ? (
                  <>
                    <header className="sh-slide-head"><b>첫인상</b></header>
                    <p className="sh-slide-main"><Sents items={[result.first]} on={on} /></p>
                  </>
                ) : x.id === 'sum' && result.sum ? (
                  <>
                    <header className="sh-slide-head"><b>종합</b><em className="sh-tag">「{result.title}」</em></header>
                    <p className="sh-slide-main sh-slide-sum"><Sents items={[result.sum]} on={on} /></p>
                    {/* 관상은 새해 바람 다음에 풀이에 맞춘 보완법까지(2026-12-13 발주처) */}
                    {result.fix && <p className="sh-wish-head">2027년 개운법</p>}
                    {result.wish && <p className="sh-slide-main sh-slide-sum"><Sents items={[result.wish, ...(result.fix ? [result.fix] : [])]} on={on} /></p>}
                  </>
                ) : r ? (
                  <>
                    <header className="sh-slide-head">{x.num ? <i>{x.num}</i> : null}<b>{r.name}</b><em className="sh-tag">{r.tag}</em></header>
                    {r.say ? (
                      // 관상 · 손금 — 생김새 → 「그래서 …」(문장마다 칠한다) · 아쉬운 점 한 문장
                      <>
                        <p className="sh-slide-main"><Sents items={r.say.map((k, j) => ({ key: k, text: r.sayText?.[j] ?? '' }))} on={on} /></p>
                        {r.minus && <p className="sh-slide-minus"><Sents items={[r.minus]} on={on} /></p>}
                        {/* 근거 — 그 자리를 보는 법칙 · 잰 값 · 옛 책(말로는 읽지 않는다, 12/13 사용자: 「보는 원리가 반영된 게 맞나」) */}
                        {(r.law || r.why?.length || r.classic) && (
                          <div className="sh-basis">
                            {r.law && <p><b>{kind === 'palm' ? '손금 법칙' : '관상 법칙'}</b><span>{r.law}</span></p>}
                            {r.why?.length ? <p><b>잰 값</b><span>{r.why.join(' · ')}</span></p> : null}
                            {r.classic && <p><b>옛 책</b><span><em lang="zh-Hant">{r.classic.text}</em>{r.classic.ko ? ` — ${r.classic.ko}` : ''} <small>{r.classic.src}</small></span></p>}
                          </div>
                        )}
                      </>
                    ) : <p className="sh-slide-main"><Sents items={[{ key: r.key, text: r.text }]} on={on} /></p>}
                  </>
                ) : null}
              </article>
            )
          })}
        </div>
        <div className="sh-sheet-actions">
          <button type="button" className="sh-btn sh-btn--paper" data-pulse={quiet || undefined} onClick={toggle}>{voice.talking ? <Pause size={20} /> : <Play size={20} />}{voice.talking ? '일시정지' : '재생'}</button>
          <button type="button" className="sh-btn sh-btn--paper" onClick={replay}><Volume2 size={20} />처음부터 듣기</button>
          <button type="button" className="sh-btn sh-btn--paper" disabled={!played || printing === 'making' || printing === 'sending'} onClick={() => void doPrint()}>
            {printing === 'making' || printing === 'sending' ? <Loader2 size={20} className="sh-spin" /> : <Printer size={20} />}{printing === 'making' || printing === 'sending' ? '인쇄 중…' : '인쇄하기'}
          </button>
          <button type="button" className="sh-btn sh-btn--go" data-pulse={played || undefined} onClick={onHome}><Home size={20} />다른 체험</button>
        </div>
      </section>
      {/* 브라우저 인쇄 때만 보이는 원판(4×6) — 화면은 무대 크기에 묶여 있어 그대로 찍으면 잘린다 */}
      {printSheet && createPortal(
        // eslint-disable-next-line @next/next/no-img-element
        <div className="sh-print-area" aria-hidden="true"><img src={printSheet} alt="" /></div>,
        document.body,
      )}
    </div>
  )
}

/** 문장마다 한 덩이(inline-block) — 줄 끝에 남은 자리에 다음 문장이 다 안 들어가면 그 문장은 다음 줄에서 시작한다.
 *  문장 안은 낱말 단위로 줄을 바꾸고, 칠하기는 줄마다(안쪽 span). 2026-12-13 사용자: 「온점 뒤 공간이 모자라면 다음 줄로」 */
function Sents({ items, on }: { items: { key: string; text: string }[]; on: (key: string) => '' | undefined }) {
  return (
    <>
      {items.flatMap((it) => splitSentences(it.text).map((t, j) => (
        <Fragment key={`${it.key}-${j}`}>
          <span className="sh-sent-box"><span className="sh-sent" data-say={on(it.key)}>{t}</span></span>{' '}
        </Fragment>
      )))}
    </>
  )
}

const THIS_YEAR = new Date().getFullYear()
/** 고를 수 있는 해 — 1940년 ~ 올해 */
const BORN_YEARS = Array.from({ length: THIS_YEAR - 1940 + 1 }, (_, i) => 1940 + i)

/** 롤 한 칸의 높이(px) — 위아래 한 칸씩 보인다 */
const REEL_H = 86

/** 위아래로 돌리는 숫자 롤(2026-12-13 사용자: 「롤 형식으로 위아래로 돌리면서 맞출 수 있게」).
 *  끌기(던지면 관성으로 더 감) · 마우스 휠 · 위아래 화살표 · 위아래 칸 누르기 · 키보드 ↑↓. 위로 밀면 큰 수, 아래로 밀면 작은 수.
 *  max 보다 큰 칸은 흐리게 보이고 거기서 멈추면 max 로 돌아온다(올해보다 늦은 해) */
function Reel({ items, index, onChange, max, label }: { items: string[]; index: number; onChange: (i: number) => void; max?: number; label: string }) {
  const hi = Math.min(max ?? items.length - 1, items.length - 1)
  const clamp = (i: number) => Math.max(0, Math.min(hi, i))
  const [drag, setDrag] = useState<number | null>(null)
  const st = useRef<{ y0: number; last: number; t: number; v: number; d: number } | null>(null)
  const wheel = useRef(0)
  const pos = index - (drag ?? 0) / REEL_H
  const win = useRef<HTMLDivElement>(null)
  const down = (e: ReactPointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId)
    st.current = { y0: e.clientY, last: e.clientY, t: performance.now(), v: 0, d: 0 }
    setDrag(0)
  }
  const move = (e: ReactPointerEvent) => {
    const s = st.current
    if (!s) return
    const now = performance.now()
    s.v = (e.clientY - s.last) / Math.max(1, now - s.t); s.last = e.clientY; s.t = now
    // 끝에서는 0.4칸까지만 늘어난다
    const p = Math.max(-0.4, Math.min(hi + 0.4, index - (e.clientY - s.y0) / REEL_H))
    s.d = (index - p) * REEL_H
    setDrag(s.d)
  }
  const up = (e: ReactPointerEvent) => {
    const s = st.current
    st.current = null
    setDrag(null)
    if (!s) return
    // 거의 안 움직였으면 누른 칸으로(가운데 위 · 아래 칸)
    if (Math.abs(e.clientY - s.y0) < 6) {
      const r = win.current?.getBoundingClientRect()
      if (r) { const off = Math.round((e.clientY - (r.top + r.height / 2)) / (r.height / 3)); if (off) onChange(clamp(index + off)) }
      return
    }
    const fling = Math.max(-12, Math.min(12, (-s.v * 260) / REEL_H))
    const next = clamp(Math.round(index - s.d / REEL_H + fling))
    if (next !== index) onChange(next)
  }
  const onWheel = (e: ReactWheelEvent) => {
    wheel.current += e.deltaY
    if (Math.abs(wheel.current) < 40) return
    const step = wheel.current > 0 ? 1 : -1
    wheel.current = 0
    onChange(clamp(index + step))
  }
  return (
    <div className="sh-reel" role="spinbutton" aria-label={label} aria-valuenow={index} aria-valuetext={items[index]} tabIndex={0}
      onKeyDown={(e) => { if (e.key === 'ArrowUp') { e.preventDefault(); onChange(clamp(index - 1)) } else if (e.key === 'ArrowDown') { e.preventDefault(); onChange(clamp(index + 1)) } }}>
      <button type="button" className="sh-reel-arrow" aria-label={`${label} 작게`} disabled={index <= 0} onClick={() => onChange(clamp(index - 1))}><ChevronUp size={30} /></button>
      <div ref={win} className="sh-reel-win" data-drag={drag != null || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onWheel={onWheel}>
        {items.map((t, i) => {
          const d = i - pos
          if (Math.abs(d) > 2.2) return null
          return (
            <span key={t} data-off={i > hi || undefined} data-on={i === index || undefined}
              style={{ transform: `translateY(${d * REEL_H}px) rotateX(${-d * 26}deg)`, opacity: Math.max(0, 1 - Math.abs(d) * 0.45) }}>{t}</span>
          )
        })}
      </div>
      <button type="button" className="sh-reel-arrow" aria-label={`${label} 크게`} disabled={index >= hi} onClick={() => onChange(clamp(index + 1))}><ChevronDown size={30} /></button>
    </div>
  )
}

/** 처음 보이는 해 — 1980년(2026-12-13 사용자) */
const BORN_DEFAULT = 1980

/** 시대여행 첫 단계 — 태어난 해 고르기(2026-12-13 사용자: 「나이 갈피를 잘 못 잡는다, 태어난 연도를 입력하는 단계」).
 *  2026-12-13 사용자: 「롤 형식으로 위아래로 돌리면서 맞출 수 있게 · 시작은 1980년」 → 같은 날 「하나짜리로, 1980 1981 이런 식으로」 — 네 자리 해 롤 하나.
 *  건너뛰면 예전처럼 AI 가 사진으로 나이를 어림한다 */
function BornPicker({ onDone, onHome }: { onDone: (year: number | null) => void; onHome: () => void }) {
  const [yi, setYi] = useState(Math.max(0, BORN_YEARS.indexOf(BORN_DEFAULT)))
  const year = BORN_YEARS[yi]
  return (
    <div className="sh-born">
      <div className="sh-born-panel">
        <div className="sh-born-reels">
          <Reel label="태어난 해" items={BORN_YEARS.map(String)} index={yi} onChange={setYi} />
          <span className="sh-born-unit">년생</span>
        </div>
        <p className="sh-born-age">올해 {THIS_YEAR - year}살 · 2056년에 {2056 - year}살</p>
      </div>
      <div className="sh-actions">
        <button type="button" className="sh-btn" onClick={onHome}><ArrowLeft size={22} />다른 체험</button>
        <span className="sh-born-go">
          <button type="button" className="sh-btn" onClick={() => onDone(null)}>건너뛰기</button>
          <button type="button" className="sh-btn sh-btn--go" data-pulse onClick={() => onDone(year)}><Camera size={22} />이대로 찍기</button>
        </span>
      </div>
    </div>
  )
}

/** 시대여행 사진 — 큰 사진 한 장이 읽는 장의 해로 디졸브된다(오늘 → 10 → 20 → 30년 뒤).
 *  2026-12-13 사용자: 「한 번에 모든 결과 사진을 썸네일로 보여주지 말고, 넘어가면서 보이게」 — 아래 작은 칸 넷은 없앴다.
 *  다 읽은 뒤에는 오른쪽 위 차례 칩을 누르면 그 장의 해로 바뀐다 */
function LaterPhotos({ shot, images, year, born }: { shot: Shot; images: string[]; year: number; born?: number | null }) {
  const cells = [{ y: 0, src: shot.url, label: '오늘', sub: `${THIS_YEAR}` }, ...LATER_YEARS.map((y, i) => ({ y, src: images[i], label: `${y}년 뒤`, sub: `${THIS_YEAR + y}` }))]
  const want = cells.find((c) => c.y === year) ?? cells[cells.length - 1]
  // 못 만든 해 — 검은 칸 대신 가장 가까운 해의 사진(20 → 30 → 10 → 오늘 차례, 검토 S1-13)
  const near = [...cells].sort((a, b) => Math.abs(a.y - want.y) - Math.abs(b.y - want.y) || b.y - a.y).find((c) => c.src)
  const cur = want.src || !near ? want : near
  return (
    <div className="sh-later">
      <figure className="sh-later-main" data-year={cur.y}>
        {/* 네 장을 겹쳐 두고 지금 해만 보이게 — 바뀔 때 0.9초 디졸브 */}
        {cells.map((c) => c.src && (
          // eslint-disable-next-line @next/next/no-img-element
          <img key={c.y} src={c.src} alt={c.label} data-on={c.y === cur.y || undefined} />
        ))}
        <figcaption key={want.y}><b>{want.sub}</b>{cur === want ? want.label : `${want.label} 대신 ${cur.label} 사진`}{born ? ` · ${THIS_YEAR - born + want.y}살` : ''}</figcaption>
      </figure>
      <p className="sh-later-note">{cur.y ? 'AI가 상상해 만든 미래 사진이에요' : '방금 찍은 오늘 사진이에요'}</p>
    </div>
  )
}

/** 찍은 사진(관상 · 손금) — 얼굴 · 손 둘레만 잘라 3:4 로, 부위 자리에 번호 */
/** 사진 칸(3:4) 자르기 · 번호 자리 — 화면(PhotoMarks)과 인화 원판(show-print.ts)이 같은 자리를 쓴다 */
function markLayout(shot: Shot, result: ShowResult, loose?: boolean): MarkLayout {
  const W = shot.canvas.width, H = shot.canvas.height
  const pts = shot.face?.marks ?? shot.palm?.marks ?? []
  let box = { x: 0, y: 0, w: W, h: H }
  if (pts.length) {
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y)
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys)
    const cx = (x0 + x1) / 2, cy = shot.face ? (y0 + y1) / 2 - (y1 - y0) * 0.08 : (y0 + y1) / 2
    // 3:4 칸 — 얼굴은 위아래로, 손은 엄지까지 들어오게 가로도 넉넉히
    // 초상(loose)은 한복 · 그림 바탕까지 보이게 넉넉히
    let h = (y1 - y0) * (shot.face ? (loose ? 2.1 : 1.55) : 1.22), w = h * 0.75
    if (!shot.face && w < (x1 - x0) * 1.3) { w = (x1 - x0) * 1.3; h = w / 0.75 }
    h = Math.min(H, h); w = Math.min(W, w)
    box = { x: Math.max(0, Math.min(W - w, cx - w / 2)), y: Math.max(0, Math.min(H - h, cy - h / 2)), w, h }
  }
  // 손이 3:4 보다 넓으면 양옆(엄지 · 새끼손가락)이 잘린다 — 손은 통째로 넣고 위아래를 비운다(검토 S1-16)
  const meet = !!shot.palm && box.w > box.h * 0.75 + 1
  // meet 면 보이는 칸이 box 보다 넓어 화면에서 번호가 작아진다 — 보이는 높이 기준(검토 S2-10)
  const r = (meet ? box.w / 0.75 : box.h) / 30
  /** ax · ay — 번호를 부위 밖으로 비켰을 때 부위 자리(짧은 선으로 잇는다). ghost — 「숨은 운명선」처럼 선이 없는 자리 */
  const spots: MarkSpot[] = []
  /** 부위 선 — 번호 n 의 줄(들). color 는 손금 네 줄(잰 선의 색) */
  const feats: MarkFeat[] = []
  if (shot.face) {
    // 번호는 부위 바깥에 두고 짧은 선으로 잇는다 — 부위는 그어 놓은 선이 보여 준다(눈동자 · 입꼬리 · 눈썹을 가리지 않게, 검토 S1-17 · S2-09)
    const fx = (Math.min(...pts.map((p) => p.x)) + Math.max(...pts.map((p) => p.x))) / 2
    const mk = shot.face.marks
    result.rows.forEach((row, i) => {
      const f = FACE_FEAT[row.part]
      const p = f ? mk[f.at] : mk[FACE_SPOTS[row.part]]
      if (!p) return
      if (f) feats.push({ n: i + 1, paths: f.paths.map(([ids, closed]) => ({ pts: ids.map((k) => mk[k]).filter(Boolean), closed })) })
      const out = f?.out ?? 0, up = f?.up ?? 0
      if (!out && !up) { spots.push({ n: i + 1, x: p.x, y: p.y }); return }
      spots.push({ n: i + 1, x: p.x + Math.sign(p.x - fx || 1) * r * out, y: p.y - r * up, ax: p.x, ay: p.y })
    })
  } else if (shot.palm) {
    const hm = shot.palm.marks
    result.rows.forEach((row, i) => {
      const pf = PALM_FEAT[row.part]
      if (pf) { feats.push({ n: i + 1, paths: [{ pts: pf[0].map((k) => hm[k]).filter(Boolean), closed: pf[1] }] }); return }
      const l = shot.palm!.lines.find((x) => x.id === row.part)
      if (l && (l.present || l.id !== 'fate')) feats.push({ n: i + 1, paths: [{ pts: l.pts.slice(0, l.end + 1), closed: false }], color: row.part })
    })
    // 생명선 · 두뇌선은 시작점이 같아 가운데를 찍으면 겹친다 — 그어 놓은 줄 위에서 줄마다 다른 자리(앞에서 몇 할)를 찍는다
    const m = shot.palm.marks, line = (id: string, at: number) => { const l = shot.palm!.lines.find((x) => x.id === id); return l?.present ? l.pts[Math.floor(l.end * at)] : null }
    const at: Record<string, { x: number; y: number } | null> = {
      shape: { x: (m[0].x * 2 + m[9].x) / 3, y: (m[0].y * 2 + m[9].y) / 3 }, thumb: m[3], life: line('life', 0.6), head: line('head', 0.62), heart: line('heart', 0.4), fate: line('fate', 0.5), pinky: m[18],
    }
    result.rows.forEach((row, i) => { const p = at[row.part]; if (p) spots.push({ n: i + 1, x: p.x, y: p.y }) })
  }
  // 번호가 사진 밖으로 잘리거나 서로 겹치지 않게 — 안쪽으로 당기고, 겹치면 부딪힌 번호에서 멀어지는 쪽부터 위 · 아래 · 옆 빈 곳으로.
  // 아래로만 밀면 감정선(5)이 두뇌선(4)을 건너 생명선 쪽으로 가고, 큰 손은 사진 아래 끝에서 1 · 3 · 5가 겹친다(검토 S3-01)
  // 틀은 3:4 라 칸이 그보다 넓거나 길면 가장자리가 잘린다(slice) — 보이는 자리 안으로
  const vw = meet ? box.w : Math.min(box.w, box.h * 0.75), vh = meet ? box.h : Math.min(box.h, box.w / 0.75)
  const vx = box.x + (box.w - vw) / 2, vy = box.y + (box.h - vh) / 2, pad = r * 1.3
  const clampIn = (p: { x: number; y: number }) => ({ x: Math.min(vx + vw - pad, Math.max(vx + pad, p.x)), y: Math.min(vy + vh - pad, Math.max(vy + pad, p.y)) })
  const gap = (c: { x: number; y: number }, others: typeof spots) => Math.min(Infinity, ...others.map((o) => Math.hypot(o.x - c.x, o.y - c.y)))
  for (const s of spots) Object.assign(s, clampIn(s))
  spots.forEach((s, i) => {
    const before = spots.slice(0, i)
    const hit = before.find((o) => Math.hypot(o.x - s.x, o.y - s.y) < r * 2.1)
    if (!hit) return
    const up = s.y <= hit.y ? -1 : 1
    const steps = [1, 1.6, 2.2].flatMap((k) => [{ x: 0, y: up * k }, { x: 0, y: -up * k }, { x: k, y: 0 }, { x: -k, y: 0 }])
    const cands = steps.map((d) => clampIn({ x: s.x + d.x * r * 1.2, y: s.y + d.y * r * 1.2 }))
    // 빈 곳이 없으면 가장 덜 겹치는 곳
    const best = cands.find((c) => gap(c, before) >= r * 2.1) ?? cands.reduce((a, c) => (gap(c, before) > gap(a, before) ? c : a))
    s.ax ??= s.x; s.ay ??= s.y; s.x = best.x; s.y = best.y
  })
  if (shot.palm && !shot.palm.lines.find((l) => l.id === 'fate')?.present) {
    // 운명선이 없으면(숨은 운명선) 번호가 빠져 오류처럼 보인다(검토 S1-12) — 점선 원으로.
    // 운명선은 손목에서 가운뎃손가락으로 오르는 세로줄 — 그 줄기(손목 쪽 25~65%)와 새끼손가락 쪽 곁에서, 겹침을 푼 번호 · 그어 놓은 선과
    // 떨어진 첫 자리(엄지 쪽으로 비키면 두뇌선 · 생명선 시작점처럼 보인다, 검토 S2-10 · S3-08)
    const m = shot.palm.marks
    const n = result.rows.findIndex((row) => row.part === 'fate') + 1
    const lines = shot.palm.lines.filter((l) => l.present)
    const lineGap = (c: { x: number; y: number }) => Math.min(Infinity, ...lines.flatMap((l) => l.pts.map((p) => Math.hypot(p.x - c.x, p.y - c.y))))
    // 줄기 위(손목 쪽부터) → 새끼손가락 쪽으로 비킨 자리. 엄지 쪽은 두뇌선 · 생명선 시작점이라 뺀다
    const sx = m[17].x - m[5].x, sy = m[17].y - m[5].y, sl = Math.hypot(sx, sy) || 1
    const cands = [0, 1.6, 3, 4.4].flatMap((o) => [0.35, 0.45, 0.3, 0.55, 0.25, 0.65].map((f) => clampIn({
      x: m[0].x + (m[9].x - m[0].x) * f + (sx / sl) * r * o, y: m[0].y + (m[9].y - m[0].y) * f + (sy / sl) * r * o,
    })))
    // 번호와 2.2r · 선과 r 떨어진 첫 자리 → 붐비는 손은 번호와 맞닿기 직전(2.05r)까지 → 없으면 번호와 겹치지 않는 자리 가운데
    // 선에서 가장 먼 곳 → 그도 없으면 번호에서 가장 먼 곳
    const apart = cands.filter((c) => gap(c, spots) >= r * 2.05)
    const far = <T,>(xs: T[], f: (x: T) => number) => xs.reduce((a, c) => (f(c) > f(a) + 0.5 ? c : a))
    const free = cands.find((c) => gap(c, spots) >= r * 2.2 && lineGap(c) >= r) ?? apart.find((c) => lineGap(c) >= r)
      ?? (apart.length ? far(apart, lineGap) : far(cands, (c) => gap(c, spots)))
    if (n > 0) { const at = spots.findIndex((o) => o.n > n); spots.splice(at < 0 ? spots.length : at, 0, { n, ...free, ghost: true }) }
  }
  return { W, H, box, meet, r, spots, feats }
}

/** 점들을 부드러운 곡선으로(중점 사이를 2차 곡선으로) */
function smoothPath(pts: { x: number; y: number }[], closed: boolean): string {
  if (pts.length < 2) return ''
  const mid = (a: { x: number; y: number }, b: { x: number; y: number }) => `${(a.x + b.x) / 2},${(a.y + b.y) / 2}`
  if (closed) {
    let d = `M${mid(pts[pts.length - 1], pts[0])}`
    pts.forEach((p, i) => { d += ` Q${p.x},${p.y} ${mid(p, pts[(i + 1) % pts.length])}` })
    return d + 'Z'
  }
  let d = `M${pts[0].x},${pts[0].y}`
  for (let i = 1; i < pts.length - 1; i++) d += ` Q${pts[i].x},${pts[i].y} ${mid(pts[i], pts[i + 1])}`
  return d + ` L${pts[pts.length - 1].x},${pts[pts.length - 1].y}`
}

function PhotoMarks({ shot, result, active, loose }: { shot: Shot; result: ShowResult; active: number; loose?: boolean }) {
  const { W, H, box, meet, r, spots, feats } = useMemo(() => markLayout(shot, result, loose), [shot, result, loose])
  // 손금 선은 사진 칸 안으로만 — 손목 쪽으로 늘려 그은 끝이 사진 밖 검은 띠에 떠 보이지 않게(검토 S3-07)
  const clip = `sh-clip-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  return (
    <svg className="sh-photo-svg" data-meet={meet || undefined} viewBox={`${box.x} ${box.y} ${box.w} ${box.h}`} preserveAspectRatio={meet ? 'xMidYMid meet' : 'xMidYMid slice'}>
      <image href={shot.url} x={0} y={0} width={W} height={H} />
      {/* 부위 선 — 이목구비 · 손바닥 둘레 · 손금 네 줄. 읽는 부위는 금빛으로 다시 그어지고 나머지는 옅게(2026-12-13 사용자) */}
      <defs><clipPath id={clip}><rect x={0} y={0} width={W} height={H} /></clipPath></defs>
      <g clipPath={`url(#${clip})`} className="sh-feats" data-some={active ? '' : undefined}>
        {feats.map((f) => (
          <g key={f.n} className="sh-feat" data-line={f.color} data-on={f.n === active ? '' : undefined} style={{ '--w': `${r / 4.5}px`, '--w-on': `${r / 2.6}px` } as CSSProperties}>
            {f.paths.map((p, j) => <path key={`${f.n}-${j}-${f.n === active ? 'on' : 'off'}`} d={smoothPath(p.pts, p.closed)} pathLength={1} />)}
          </g>
        ))}
      </g>
      {/* 비켜 찍은 번호 → 부위 자리(번호가 부풀 때 같이 커지지 않게 무리 밖에) */}
      {spots.map((s) => s.ax != null && <line key={`l${s.n}`} className="sh-spot-lead" x1={s.ax} y1={s.ay} x2={s.x} y2={s.y} />)}
      {spots.map((s) => (
        <g key={s.n} className="sh-spot" data-on={s.n === active ? '' : undefined} data-ghost={s.ghost || undefined}>
          <circle cx={s.x} cy={s.y} r={r * 0.8} style={s.ghost ? { strokeDasharray: `${r / 3} ${r / 4.2}` } : undefined} />
          <text x={s.x} y={s.y} fontSize={r * 1.05} dy="0.36em">{s.n}</text>
        </g>
      ))}
    </svg>
  )
}

/** 결과 장 머리의 작은 로봇 얼굴 — 말하는 동안 입이 움직인다(얼굴은 결과 장에 가려 안 보여서) */
function MiniRobot({ talking }: { talking: boolean }) {
  return (
    <span className="sh-mini" data-talking={talking || undefined} aria-hidden="true">
      <i /><i />
      <svg viewBox="680 560 240 100"><Mouth talking={talking} cx={800} /></svg>
    </span>
  )
}
