'use client'

// 펀그라운드 별내 영상판(2026-12-05) — 길잡이 인물 영상을 화면 왼쪽 칸(45%)에 깐다. 다섯 프로그램(COLOR! · NEXT! · FORTUNE! · FUTURE NEWS! · DREAM!) 공통.
//   CHEESE! 는 부스 영상판(video-stage.tsx CHEESE) 그대로 — 펀그라운드에서는 복도 장면(hall)만 더 붙인다(CHEESE_FG).
// 한 세계: 펀그라운드 별내 건물 — 모든 프로그램이 같은 복도의 스튜디오 문 앞에서 시작하고, 창밖은 늘 파란 밤(기기 랩핑 A안 갤럭시).
// 재생기는 부스 영상판의 VideoStage(조각 hi · idle-1|2 · 이동 move-<떠남>-<도착>, kiosk-video-flow 스킬) 그대로. 그림 · 영상 원본 design-review/funground-video.
// 화면 칸: 에디토리얼 화면은 모두 왼쪽 45% 가 그림 칸(.fge-hero · 노트북판 grid 왼쪽 · 부스 .pgf-split)이다 — 이 층이 그 칸을 덮는다(누르기는 아래로 지나감).
//   카메라 · 사진 · 결과처럼 그 칸이 일을 하는 장면(pip)에서는 길잡이가 도착해 인사한 뒤 왼쪽 아래 작은 창으로 줄어든다.
// 켜고 끄기: 펀그라운드 화면은 늘 영상판(설치 기기는 주소에 &lab 을 못 붙인다 — dcce6fd), 주소에 &lab=basic 이면 예전 에디토리얼 화면.

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react'
import { VideoStage, preloadVideoPlan, useLab, type Move, type VideoPlan } from '@/app/booth/programs/video-stage'
import './fg-video.css'
import '@/lib/funground/device-frame-audio'
import { FG_COMMON_SAY, fgSfx, preloadFgVoice, setFgVoiceProgram, useFgActive, useFgBgmLevel, useFgTapSound, useFgVoice } from './fg-sound'

export type FgVideoProgram = 'color' | 'next' | 'fortune' | 'news' | 'dream'

interface FgGuide {
  name: string
  role: string
  plan: VideoPlan
  /** 그림 칸이 일을 하는 장면(카메라 · 결과) — 도착 인사 뒤 작은 창으로 */
  pip: string[]
  /** 인사한 뒤 작은 창으로 남지 않고 사라지는 장면 — 그림 칸의 사진이 주인공일 때 */
  leave?: string[]
  /** 기다림 단계(AI 가 만드는 동안) — 옮기는 영상을 기다리지 않고 제목 · 진행 막대를 바로 보인다(2026-12-17 사용자: 이 화면만 예외) */
  waits: string[]
  /** 장면마다 한 줄(도착한 뒤 뜬다) */
  lines: Record<string, string>
  /** 단계마다 한 줄 — 같은 장면이라도 이 단계면 장면 대사 대신(분석 오류 등) */
  stepLines?: Record<string, string>
  /** 소리(2026-12-22, fg-sound.ts) — 길잡이 목소리(public …/<프로그램>/voice) · 효과음. 배경음악은 plan.bgm */
  sound?: boolean
}

const base = (p: FgVideoProgram) => `/assets/funground-video/${p}`
/** 이동 영상 — out · in 은 0.5초 간격 밀착 인화로 잰 값(README) */
const mv = (src: string, out: number, inn: number): Move => ({ src, out, in: inn, len: 8 })
/** 장면 차례 → 앞으로 이동 · 처음으로 · 되돌아가기 */
function moves(route: string[], m: Record<string, [number, number]>, back: [string, string][]) {
  const pairs: [string, string][] = [...route.slice(1).map((s, i) => [route[i], s] as [string, string]), [route[route.length - 1], route[0]], ...back]
  return Object.fromEntries(pairs.map(([a, b]) => {
    const [o, i] = m[`${a}>${b}`] ?? [3, 5]
    return [`${a}>${b}`, mv(`move-${a}-${b}`, o, i)]
  }))
}
const pics = (route: string[]) => Object.fromEntries(route.map((s) => [s, s]))

export const FG_GUIDES: Record<FgVideoProgram, FgGuide> = {
  color: {
    name: '서하', role: 'COLORIST',
    plan: {
      base: base('color'), start: 'door', firstFlow: 'window', idles: 2,
      // 산뜻한 일렉 피아노 · 마림바 라운지(design-review/funground-video/sound/bgm color)
      bgm: 'bgm.m4a',
      // KioskClassic data-program-step — 성별을 묻던 책상(desk)은 12/17 지나가기만 하다가 12/22 아예 뺐다(사용자: 「왜 있는 장면이야, 스킵」).
      //   문 → 창가 이동 영상 move-door-window 를 새로 만듦(out 2.5 · in 5.7, 이음매 2.2~3.5). 옛 desk 조각은 public 에서 뺌(원본 design-review/funground-video/color/clips)
      // error — 분석 실패 상자(FgPcFrame 이 알린다): 드레이프 자리에 머물고 대사만 바꾼다
      steps: { attract: 'door', capture: 'window', analyzing: 'drape', error: 'drape', result: 'mirror' },
      pics: pics(['door', 'window', 'drape', 'mirror']),
      moves: moves(['door', 'window', 'drape', 'mirror'], { 'door>window': [2.5, 5.7], 'window>drape': [3, 5], 'drape>mirror': [3, 4.5], 'mirror>door': [3.5, 4.5], 'drape>window': [3, 4.5], 'mirror>window': [2.5, 5] }, [['drape', 'window'], ['mirror', 'window']]),
    },
    // 결과(mirror)는 왼쪽이 AI 화보 — 작은 창이 얼굴 · 옷을 가려서 사라지게(2026-12-17)
    pip: ['window', 'mirror'], leave: ['mirror'],
    waits: ['analyzing'],
    lines: {
      door: '어서 와요. 오늘 나한테 어울리는 색, 같이 찾아봐요.',
      window: '빛이 고른 창가예요. 정면을 보고 서 볼래요?',
      drape: '여러 색을 대 보면서 얼굴빛을 읽는 중이에요.',
      // 결과 장면 — 인쇄 안내를 덧붙인다(2026-12-22 사용자 지시, 6종 같은 말)
      mirror: '찾았어요. 이 색이 제일 잘 어울려요. 인쇄하기를 눌러 사진으로 받아 보세요.',
    },
    stepLines: { error: '잠깐 연결이 끊겼어요. 다시 해 볼까요?' },
    sound: true,
  },
  next: {
    name: '나래', role: 'CAREER EXPLORER',
    plan: {
      base: base('next'), start: 'gate', firstFlow: 'map', idles: 2,
      // 피치카토 · 글로켄슈필 · 어쿠스틱 기타 탐험(design-review/funground-video/sound/bgm next)
      bgm: 'bgm.m4a',
      // CareerMode data-page(없으면 시작)
      steps: { start: 'gate', 'career-ask': 'map', 'career-face': 'badge', 'career-ai': 'scope', 'career-result': 'doors' },
      pics: pics(['gate', 'map', 'badge', 'scope', 'doors']),
      moves: moves(['gate', 'map', 'badge', 'scope', 'doors'], { 'gate>map': [2.5, 4.5], 'map>badge': [2.5, 5], 'badge>scope': [2, 4.5], 'scope>doors': [4, 5.5], 'doors>gate': [2.5, 5], 'badge>map': [3, 5] }, [['badge', 'map']]),
    },
    pip: ['badge', 'doors'],
    waits: ['career-ai'],
    lines: {
      gate: '어서 와요. 오늘은 미래 직업 탐험이에요.',
      map: '질문 여덟 개, 끌리는 쪽으로 골라 봐요.',
      badge: '탐험대 사진 한 장 찍을게요.',
      scope: '답을 모아서 가 볼 만한 길을 찾는 중이에요.',
      // 결과 장면 — 인쇄 안내를 덧붙인다(2026-12-22 사용자 지시, 6종 같은 말)
      doors: '이 문들, 한 번 열어 볼 만해요. 인쇄하기를 눌러 사진으로 받아 보세요.',
    },
    sound: true,
  },
  fortune: {
    name: '이루', role: 'STAR GUIDE',
    plan: {
      base: base('fortune'), start: 'dome', firstFlow: 'lens', idles: 2,
      // 하프 · 첼레스타 · 오르골 별빛(sound/bgm fortune)
      bgm: 'bgm.m4a',
      // FungroundSaju step
      steps: { intro: 'dome', photo: 'lens', date: 'dial', hour: 'dial', loading: 'sky', result: 'card' },
      pics: pics(['dome', 'lens', 'dial', 'sky', 'card']),
      moves: moves(['dome', 'lens', 'dial', 'sky', 'card'], { 'dome>lens': [3, 4.5], 'lens>dial': [3, 5], 'dial>sky': [3.5, 4.5], 'sky>card': [3, 5.5], 'card>dome': [4, 5.5], 'dial>lens': [3, 4.5] }, [['dial', 'lens']]),
    },
    pip: ['lens', 'card'],
    waits: ['loading'],
    lines: {
      dome: '어서 와요. 오늘 밤하늘로 나를 읽어 봐요.',
      lens: '카드에 들어갈 사진 한 장, 렌즈를 봐요.',
      dial: '태어난 날을 별 달력에 맞춰 볼게요.',
      sky: '반짝이는 별자리를 따라 풀이를 쓰는 중이에요.',
      // 결과 장면 — 인쇄 안내를 덧붙인다(2026-12-22 사용자 지시, 6종 같은 말)
      card: '다 됐어요. 재미로 보는 오늘의 풀이예요. 인쇄하기를 눌러 사진으로 받아 보세요.',
    },
    sound: true,
  },
  news: {
    name: '미르', role: 'REPORTER · 2046',
    plan: {
      base: base('news'), start: 'lobby', firstFlow: 'studio', idles: 2,
      // 플럭 신스 · 일렉 피아노 미래 뉴스룸(sound/bgm news)
      bgm: 'bgm.m4a',
      // FungroundNews step
      steps: { intro: 'lobby', camera: 'studio', review: 'studio', dream: 'desk', like: 'desk', wish: 'desk', making: 'press', result: 'front' },
      pics: pics(['lobby', 'studio', 'desk', 'press', 'front']),
      moves: moves(['lobby', 'studio', 'desk', 'press', 'front'], { 'lobby>studio': [3, 5], 'studio>desk': [2.5, 4.5], 'desk>press': [2.5, 5.5], 'press>front': [3, 5], 'front>lobby': [2, 4.5], 'desk>studio': [4, 4.5] }, [['desk', 'studio']]),
    },
    pip: ['studio', 'front'],
    waits: ['making'],
    lines: {
      lobby: '2046 별내 신문, 이번 호 1면 주인공을 찾고 있어요.',
      studio: '1면에 실릴 사진, 정면으로 한 장 갈게요.',
      desk: '인터뷰 시작할게요. 편하게 골라 줘요.',
      press: '기사 쓰는 중이에요. 곧 인쇄 들어가요.',
      // 결과 장면 — 인쇄 안내를 덧붙인다(2026-12-22 사용자 지시, 6종 같은 말)
      front: '나왔어요. 이번 호 1면이에요. 인쇄하기를 눌러 사진으로 받아 보세요.',
    },
    sound: true,
  },
  dream: {
    name: '하람', role: 'STYLIST',
    plan: {
      base: base('dream'), start: 'closet', firstFlow: 'camera', idles: 2,
      // 어쿠스틱 기타 · 글로켄슈필 · 클라리넷 재즈팝(sound/bgm dream)
      bgm: 'bgm.m4a',
      // PhotoFlow step(시작 화면은 start)
      steps: { start: 'closet', capture: 'camera', options: 'rack', generating: 'fitting', error: 'fitting', result: 'wall', save: 'wall' },
      pics: pics(['closet', 'camera', 'rack', 'fitting', 'wall']),
      moves: moves(['closet', 'camera', 'rack', 'fitting', 'wall'], { 'closet>camera': [4, 5], 'camera>rack': [3.5, 4.5], 'rack>fitting': [3.5, 5], 'fitting>wall': [3, 5], 'wall>closet': [3, 5], 'rack>camera': [4, 5], 'wall>rack': [2, 4] }, [['rack', 'camera'], ['wall', 'rack']]),
    },
    pip: ['camera', 'wall'],
    waits: ['generating'],
    lines: {
      closet: '어서 와요. 꿈의 직업 옷, 골라 입어 볼까요?',
      camera: '옷을 맞추려면 사진부터 한 장 찍을게요.',
      rack: '어떤 일을 해 보고 싶어요? 하나 골라요.',
      fitting: '옷 맞추는 중이에요. 조금만 기다려요.',
      // 결과 장면 — 인쇄 안내를 덧붙인다(2026-12-22 사용자 지시, 6종 같은 말)
      wall: '다 됐어요. 꿈의 직업 포스터예요. 인쇄하기를 눌러 사진으로 받아 보세요.',
    },
    stepLines: { error: '이런, 옷이 잘 안 맞았어요. 오른쪽에서 골라 주세요.' },
    sound: true,
  },
}

/** 영상판인가 — 펀그라운드 화면은 기본이 영상판, 주소 &lab=basic 이면 예전 화면 */
export function useFgVideoOn(): boolean {
  return useLab() !== 'basic'
}

/** 도착 인사가 보일 만큼 기다린 뒤 작은 창으로 */
const PIP_AFTER_MS = 1800
/** 대사판 이름 띠 — FgStage FG_ACCENT 와 같은 값(FgStage 가 이 파일을 싣기 때문에 여기서 따로 적는다) */
const ACCENT: Record<FgVideoProgram, [string, string]> = {
  color: ['#C8FF2E', '#111111'], next: ['#2E6BFF', '#FFFFFF'], fortune: ['#FF7A1A', '#111111'], news: ['#FF2E4D', '#FFFFFF'], dream: ['#8B5CF6', '#FFFFFF'],
}

/**
 * 영상 층 — mode 'stage': 1920×1080(또는 1280×720) 무대 안 절대 위치(위 막대 아래 왼쪽 45%) · 'fixed': 창 기준(노트북판, top 은 위 막대 높이 px).
 * step 은 그 프로그램 화면의 단계 이름(plan.steps 의 키) — 모르는 단계면 앞 장면에 머문다.
 */
export function FgVideo({ program, step, mode, top, match }: {
  program: FgVideoProgram; step: string; mode: 'stage' | 'fixed'; top?: number
  /** 그림 칸 요소(CSS 선택자) — 찾으면 영상 층 너비를 그 요소 오른쪽 끝에 맞춘다(단계마다 칸 너비가 달라 오른쪽 글을 덮지 않게). 못 찾으면 45% */
  match?: string
}) {
  const guide = FG_GUIDES[program]
  const plan = guide.plan
  const [scene, setScene] = useState(plan.steps[step] ?? plan.start)
  const mapped = plan.steps[step]
  if (mapped && mapped !== scene) setScene(mapped)
  // 처음 연 장면은 도착한 것으로 — 페이지를 열자마자 화면 글이 숨지 않게(첫 인사 조각이 그려지면 onArrive 가 같은 값을 다시 단다)
  const [arrived, setArrived] = useState<string | null>(() => plan.steps[step] ?? plan.start)
  /** 작은 창으로 줄어든 장면 — 그 장면에 머무는 동안만 작은 창 */
  const [pipFor, setPipFor] = useState<string | null>(null)
  useEffect(() => { preloadVideoPlan(plan) }, [plan])
  // 영상이 도착을 못 알려도(못 받음 등) 갇히지 않게
  useEffect(() => {
    if (arrived === scene) return
    const t = window.setTimeout(() => setArrived(scene), 9000)
    return () => window.clearTimeout(t)
  }, [scene, arrived])
  const here = arrived === scene
  /** 기다림 화면 — 오른쪽 제목 · 진행 막대를 숨기지 않는다. 왼쪽 칸 폭도 도착을 기다리지 않고 바로 맞춘다(글을 덮지 않게) */
  const waiting = guide.waits.includes(step)
  const hereRef = useRef(here || waiting)
  useLayoutEffect(() => { hereRef.current = here || waiting }, [here, waiting])
  // 영상이 늦게 올 때(2026-12-07): 옮기는 동안 화면에 보이는 영상이 1.5초 넘게 한 프레임도 안 나아가면(받는 중 · 멈춤) 도착한 것으로 치고
  // 다음 장면 그림을 덮어 화면 글 · 단추를 띄운다. 영상이 실제로 그 장면에 도착하면(onArrive) 그림을 걷는다
  const [lateFor, setLateFor] = useState<string | null>(null)
  const winRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (here) return
    let lastSrc = '', lastT = -1, still = 0
    const iv = window.setInterval(() => {
      const vids = [...(winRef.current?.querySelectorAll<HTMLVideoElement>('video.vs-film[data-on]') ?? [])]
      const top = vids[vids.length - 1]
      const src = top ? top.currentSrc || top.src : ''
      const t = top ? top.currentTime : -1
      still = top && src === lastSrc && Math.abs(t - lastT) < 0.01 ? still + 250 : top ? 0 : still + 250
      lastSrc = src; lastT = t
      if (still >= 1500) { window.clearInterval(iv); setLateFor(scene); setArrived(scene) }
    }, 250)
    return () => window.clearInterval(iv)
  }, [here, scene])
  const onArrive = useCallback((s: string) => { setArrived(s); setLateFor((v) => (v === s ? null : v)) }, [])

  // 장면을 옮기는 동안(이동 영상) html 에 표시 — 화면 글 · 단추는 영상이 다음 장면에 도착한 뒤에 떠오른다(2026-12-07 사용자 지시, fg-video.css)
  //   그리기 전에(layout) 단다 — 다음 단계 화면이 한 프레임 비치고 숨던 것(2026-12-08)
  //   기다림 화면(waits)만 예외 — 몇 초 동안 글 없는 화면이 멈춘 것처럼 보였다(2026-12-17 UX 점검 2차)
  const hide = !here && !waiting
  useLayoutEffect(() => {
    const root = document.documentElement
    root.toggleAttribute('data-fgv-moving', hide)
    return () => root.removeAttribute('data-fgv-moving')
  }, [hide])
  const wantPip = guide.pip.includes(scene)
  useEffect(() => {
    if (!wantPip || !here) return
    const t = window.setTimeout(() => setPipFor(scene), PIP_AFTER_MS)
    return () => window.clearTimeout(t)
  }, [wantPip, here, scene])
  const pip = wantPip && here && pipFor === scene
  const gone = pip && Boolean(guide.leave?.includes(scene))

  // 그림 칸 맞추기 — 화면이 바뀔 때마다(0.4초 간격) 그 요소의 오른쪽 끝을 무대 좌표로 잰다(무대는 transform · zoom 으로 줄어 있다).
  //   맞는 요소가 여럿이면 가장 오른쪽 끝, 크기 0(display: contents)은 뺀다
  const rootRef = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState<number | null>(null)
  //   단계가 바뀌면 그리기 전에 바로 잰다(장면이 같아 옮기지 않는 단계도 칸 폭이 다를 수 있다 — 0.4초 동안 옆으로 비치던 것, 2026-12-08)
  useLayoutEffect(() => {
    if (!match) return
    const measure = () => {
      const root = rootRef.current, parent = root?.offsetParent as HTMLElement | null
      // 이동 영상이 도는 동안에는 칸 폭을 바꾸지 않는다 — 누르는 순간 폭이 바뀌면 걷는 영상의 잘린 자리가 튄다(2026-12-07). 도착한 뒤에 맞춘다
      if (!root || !hereRef.current) return
      const pr = mode === 'fixed' || !parent ? { left: 0, width: window.innerWidth } : parent.getBoundingClientRect()
      const unit = mode === 'fixed' || !parent ? 1 : pr.width / parent.offsetWidth
      const rs = [...document.querySelectorAll(match)].map((e) => e.getBoundingClientRect()).filter((r) => r.width > 0 && r.height > 0)
      const w = rs.length ? Math.round((Math.max(...rs.map((r) => r.right)) - pr.left) / unit) : null
      const next = w && w >= 40 ? w : null
      setWidth((v) => (v === next ? v : next))
    }
    measure()
    const t = window.setInterval(measure, 400)
    return () => window.clearInterval(t)
  }, [match, mode, here, waiting, step])

  const line = guide.stepLines?.[step] ?? guide.lines[scene]

  // 소리(fg-sound.ts) — 손님이 있을 때만 배경음악 · 목소리. 도착해 대사판이 뜰 때 그 줄을 읽는다(작은 창으로 줄어도 끝까지)
  const soundOn = Boolean(guide.sound)
  const active = useFgActive(step)
  useEffect(() => {
    if (!soundOn) return
    preloadFgVoice(program, [...Object.keys(guide.lines), ...Object.keys(guide.stepLines ?? {}).map((k) => `step-${k}`), ...FG_COMMON_SAY])
    setFgVoiceProgram(program)
    return () => setFgVoiceProgram(null)
  }, [soundOn, program, guide])
  const sayKey = soundOn && here ? (guide.stepLines?.[step] ? `step-${step}` : guide.lines[scene] ? scene : null) : null
  useFgVoice(program, sayKey, active, scene === plan.start)
  useFgTapSound(soundOn)
  useFgBgmLevel(soundOn)
  // 결과 장면에 도착 — 종소리 한 번
  const doneKey = soundOn && here && /result$/.test(step) ? scene : null
  useEffect(() => { if (doneKey) fgSfx('done') }, [doneKey])
  const style = { ...(mode === 'fixed' ? { top } : {}), ...(width ? { width } : {}), '--fg-accent': ACCENT[program][0], '--fg-on-accent': ACCENT[program][1] } as CSSProperties
  return (
    <div className="fgv" ref={rootRef} data-mode={mode} data-program={program} data-scene={scene} data-pip={(pip && !gone) || undefined} data-gone={gone || undefined} data-arrived={here || undefined} style={style} aria-hidden="true">
      <div className="fgv-win" ref={winRef}>
        <VideoStage plan={plan} scene={scene} overlay={null} onArrive={onArrive} mute={soundOn && !active} />
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {lateFor === scene && <img className="fgv-late" src={`${plan.base}/${plan.pics[scene]}.webp`} alt="" draggable={false} />}
      </div>
      {here && !pip && line && (
        <p className="fgv-line" key={`${scene}:${line}`}>
          <span className="fgv-who"><b>{guide.name}</b><i>{guide.role}</i></span>
          {line}
        </p>
      )}
    </div>
  )
}
