'use client'

// 한복 로봇 대기화면 — 사주 · 관상 · 손금 영상판(로봇 부스, 2026-12-08 사용자 지시).
// 로봇 머리의 가로 모니터가 곧 얼굴이라, 검은 바탕에 큰 눈 두 개만 둔다. 눈동자가 이리저리 둘러보고(왔다 갔다) 가끔 깜빡인다.
// 화면 어디든 누르면 깨어나 첫 화면으로 — 깨우는 터치가 시작 단추를 누르지 않게, 사라지는 동안에도 이 막이 터치를 받는다.
// 말 걸기(2026-12-09): 카메라에 로봇 쪽을 본 얼굴이 잡히면 눈이 그 사람을 따라가고, 「거기 지나가시는 손님! … 한번 보고 가세요」라고 부른다
//   (robot-passerby.ts — 카메라는 ProgramApp 이 늘 켜 두고 보이는 사람을 넘겨준다). 새로 나타난 사람에게 한 번, 계속 서 있으면 45초마다 한 번, 화면 앞까지 오면 「화면을 한 번 눌러 주세요」.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { LINES, Mouth, ROBOT_BASE, type RobotKind } from './robot-stage'
import { gazeAt, useCallOut, useGreetArrival, type Passerby } from './robot-passerby'
import './robot-standby.css'

/** 눈 중심(viewBox 1600×900) · 흰자 크기 · 눈동자가 움직일 수 있는 폭 */
const EYES = [560, 1040] as const
const EYE_Y = 420
const RX = 150
const RY = 170
const REACH_X = 62
const REACH_Y = 34

type Gaze = { x: number; y: number }

/** 둘러보기 — 가운데 · 왼쪽 · 오른쪽을 오가고, 가끔 위아래 · 손님 쪽(가운데)으로. 머무는 시간은 조금씩 다르게 */
const LOOKS: Gaze[] = [
  { x: 0, y: 0 }, { x: -1, y: 0 }, { x: 1, y: 0 }, { x: -1, y: 0.2 }, { x: 1, y: 0.2 },
  { x: -0.7, y: -0.6 }, { x: 0.7, y: -0.6 }, { x: 0, y: 0.5 }, { x: 0.4, y: 0 }, { x: -0.4, y: 0 },
]

const rand = (min: number, max: number) => min + Math.random() * (max - min)

function useLookAround() {
  const [gaze, setGaze] = useState<Gaze>({ x: 0, y: 0 })
  const [blink, setBlink] = useState(0)
  useEffect(() => {
    let alive = true
    const timers: number[] = []
    const later = (fn: () => void, ms: number) => { timers.push(window.setTimeout(() => { if (alive) fn() }, ms)) }
    // 눈동자 — 왼쪽 ↔ 오른쪽 왕복을 기본으로, 세 번에 한 번쯤 다른 곳
    let side = 1
    const look = () => {
      const roll = Math.random()
      const next = roll < 0.62 ? { x: (side = -side) * rand(0.75, 1), y: rand(-0.1, 0.25) } : LOOKS[Math.floor(Math.random() * LOOKS.length)]
      setGaze(next)
      // 크게 옮길 때는 가끔 같이 깜빡인다(사람처럼)
      if (Math.random() < 0.25) later(() => setBlink((n) => n + 1), 60)
      later(look, rand(1100, 2600))
    }
    // 깜빡임 — 2.5~5.5초마다, 다섯 번에 한 번은 두 번 연달아
    const wink = () => {
      setBlink((n) => n + 1)
      if (Math.random() < 0.2) later(() => setBlink((n) => n + 1), 320)
      later(wink, rand(2500, 5500))
    }
    later(look, 900)
    later(wink, 1600)
    return () => { alive = false; timers.forEach((t) => window.clearTimeout(t)) }
  }, [])
  return { gaze, blink }
}

function Eye({ cx, gaze, blink }: { cx: number; gaze: Gaze; blink: number }) {
  const ix = gaze.x * REACH_X
  const iy = gaze.y * REACH_Y
  const id = `rs-eye-${cx}`
  const ref = useRef<SVGGElement>(null)
  // 깜빡임은 눈 전체를 위아래로 접는다(눈 중심 기준) — 요소는 그대로 두고 애니메이션만 다시 튼다(눈동자가 옮겨 가는 중이어도 끊기지 않게)
  useEffect(() => {
    if (!blink || !ref.current?.animate) return
    ref.current.animate(
      [{ transform: 'scaleY(1)' }, { transform: 'scaleY(0.05)', offset: 0.45 }, { transform: 'scaleY(0.05)', offset: 0.55 }, { transform: 'scaleY(1)' }],
      { duration: 220, easing: 'ease-in-out' },
    )
  }, [blink])
  return (
    <g ref={ref} className="rs-eye" style={{ transformOrigin: `${cx}px ${EYE_Y}px` }}>
      <clipPath id={id}><ellipse cx={cx} cy={EYE_Y} rx={RX} ry={RY} /></clipPath>
      <ellipse cx={cx} cy={EYE_Y} rx={RX + 14} ry={RY + 14} className="rs-glow" />
      <ellipse cx={cx} cy={EYE_Y} rx={RX} ry={RY} className="rs-white" />
      <g clipPath={`url(#${id})`}>
        <g className="rs-iris" style={{ transform: `translate(${ix}px, ${iy}px)` }}>
          <circle cx={cx} cy={EYE_Y + 10} r={92} className="rs-iris-ring" />
          <circle cx={cx} cy={EYE_Y + 10} r={78} className="rs-iris-fill" />
          <circle cx={cx} cy={EYE_Y + 10} r={46} className="rs-pupil" />
          <circle cx={cx - 30} cy={EYE_Y - 26} r={24} className="rs-shine" />
          <circle cx={cx + 28} cy={EYE_Y + 36} r={9} className="rs-shine" />
        </g>
        {/* 위 눈꺼풀 그늘 — 눈이 둥근 공처럼 보이게 */}
        <ellipse cx={cx} cy={EYE_Y - RY - 40} rx={RX * 1.3} ry={90} className="rs-lid-shade" />
      </g>
    </g>
  )
}

/** 대기화면 목소리 — 로봇판 말과 같은 파일. 소리를 못 내면(자동재생 막힘 등) 자막만 말하는 만큼 */
function useStandbyVoice(volume: number) {
  const [line, setLine] = useState<{ key: string; text: string } | null>(null)
  const voice = useMemo(() => {
    const audio = typeof Audio === 'undefined' ? null : new Audio()
    const st = { talking: false, done: 0 }
    const end = () => { if (!st.talking) return; st.talking = false; window.clearTimeout(st.done); setLine(null) }
    return {
      busy: () => st.talking,
      /** own — 로봇판 말(LINES) 대신 이 글 · 소리(SBS 로봇 쇼의 대기화면 말) */
      speak(key: string, own?: { text: string; src: string }) {
        const text = own?.text ?? LINES[key]
        if (!text || !audio) return
        st.talking = true
        setLine({ key, text })
        const silent = () => { window.clearTimeout(st.done); st.done = window.setTimeout(end, Math.max(1800, text.length * 110)) }
        audio.src = own?.src ?? `${ROBOT_BASE}/voice/${key}.mp3`
        audio.onended = end
        audio.onerror = silent
        audio.play().catch(silent)
      },
      stop() { st.talking = false; window.clearTimeout(st.done); audio?.pause() },
      setLevel(v: number) { if (audio) audio.volume = v },
    }
  }, [])
  useEffect(() => { voice.setLevel(volume) }, [voice, volume])
  useEffect(() => () => voice.stop(), [voice])
  return { line, ...voice }
}

export function RobotStandby({ program, kind, seen = null, watching = false, onWake, onLeave, ambient, hello, onHello, autoWake, volume = 1 }: {
  /** hello 를 말하기 시작하고 이만큼(ms) 뒤 대기화면이 천천히 풀린다(SBS 로봇 쇼, 2026-12-16) — 인사는 끝까지 들리고 끝나면 깨운다 */
  autoWake?: number
  /** 목소리 크기(SBS 로봇 쇼 원격 조종) — 기본 그대로 */
  volume?: number
  program: ProgramDef
  /** 새로 온 사람에게 하는 인사 하나(SBS 로봇 쇼 — 「안녕하세요. 저는 로봇 관상가입니다.」, 2026-12-12 밤). 주면 kind 의 말 걸기 대신 이것만(useGreetArrival) */
  hello?: { key: string; text: string; src: string }
  /** hello 를 말한 때 — 깨운 뒤 로비에서 같은 인사를 되풀이하지 않게 */
  onHello?: () => void
  /** 사람이 안 보여도 가끔 혼잣말(SBS 로봇 쇼, 2026-12-12) — 이 목록을 차례로 every 초(기본 22~34초)마다. 첫마디는 4초 뒤 */
  ambient?: { key: string; text: string; src: string }[]
  /** 사주 · 관상 · 손금 — 주면 보이는 사람에게 말을 건다 */
  kind?: RobotKind
  /** 카메라에 보이는 사람(ProgramApp 의 usePasserby) */
  seen?: Passerby | null
  /** 카메라가 실제로 보고 있나(usePasserby) — hello 에만 쓴다 */
  watching?: boolean
  /** same — 대기화면이 켜질 때부터 앞에 있던 손님이 깨웠다(hello 일 때만 안다) */
  onWake: (same: boolean) => void
  /** 누른 그 순간(사라지기 시작할 때) — 토정비결처럼 누르면 바로 체험을 시작하는 프로그램이 첫 화면을 비치지 않고 흐름으로 넘어가게 */
  onLeave?: () => void
}) {
  const look = useLookAround()
  const { line, speak, busy } = useStandbyVoice(volume)
  const [leaving, setLeaving] = useState(false)
  const [fading, setFading] = useState(false)
  useCallOut({ on: Boolean(kind) && !hello, kind, seen, speak, busy, near: true })
  const greeted = useRef(false)
  const greet = useCallback(() => { if (hello) { speak(hello.key, hello); onHello?.(); greeted.current = true } }, [hello, speak, onHello])
  // 깨우는 0.4초 사이에는 새로 인사하지 않는다
  const same = useGreetArrival({ on: Boolean(hello) && !leaving && !fading, seen, watching, speak: greet, busy })
  useEffect(() => {
    if (!ambient?.length) return
    let n = 0, timer = 0
    const next = (ms: number) => { timer = window.setTimeout(() => { if (!busy()) { const a = ambient[n++ % ambient.length]; speak(a.key, a) } next(22_000 + Math.random() * 12_000) }, ms) }
    next(4000)
    return () => window.clearTimeout(timer)
  }, [ambient, busy, speak])
  // 사람이 보이면 그 사람을 본다
  const gaze = gazeAt(seen) ?? look.gaze
  const blink = look.blink
  const done = useRef(false)
  const wake = () => {
    if (done.current) return
    done.current = true
    // 천천히 풀리는 중에 누르면 바로 깨운다(이미 거의 안 보인다)
    if (fading) { onLeave?.(); onWake(same()); return }
    setLeaving(true)
    onLeave?.()
    const stayed = same()
    window.setTimeout(() => onWake(stayed), 380)
  }
  // 카메라 인사(hello) 뒤 저절로 깨우기 — autoWake 뒤 디졸브(1.2초) 시작, 인사가 끝나고 디졸브도 끝나면 로비로
  const fadeStarted = useRef(0)
  useEffect(() => {
    if (!autoWake || !line || line.key !== hello?.key || !greeted.current || fadeStarted.current) return
    const t = window.setTimeout(() => { fadeStarted.current = Date.now(); setFading(true) }, autoWake)
    return () => window.clearTimeout(t)
  }, [autoWake, line, hello?.key])
  const live = useRef({ onLeave, onWake, same })
  useEffect(() => { live.current = { onLeave, onWake, same } })
  useEffect(() => {
    if (!fading || line) return
    const t = window.setTimeout(() => {
      if (done.current) return
      done.current = true
      live.current.onLeave?.()
      live.current.onWake(live.current.same())
    }, Math.max(0, 1200 - (Date.now() - fadeStarted.current)))
    return () => window.clearTimeout(t)
  }, [fading, line])
  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      className="rs-root"
      data-leaving={leaving ? '' : undefined}
      data-fading={fading && !leaving ? '' : undefined}
      role="button"
      tabIndex={0}
      aria-label={`${program.wordmark} ${program.name} — 화면을 누르면 시작해요`}
      // 누른 손가락을 뗄 때(click) 깨운다 — 누르자마자 막을 치우면 같은 터치가 아래 시작 단추를 누른다
      onClick={wake}
      onKeyDown={wake}
    >
      <svg className="rs-face" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid meet" aria-hidden="true">
        <defs>
          <radialGradient id="rs-cheek">
            <stop offset="0%" stopColor="#ff7f9c" stopOpacity="0.55" />
            <stop offset="100%" stopColor="#ff7f9c" stopOpacity="0" />
          </radialGradient>
        </defs>
        {/* 연지 — 한복 차림에 맞춘 발그레한 볼 */}
        <ellipse cx={EYES[0] - 40} cy={EYE_Y + 230} rx={120} ry={60} fill="url(#rs-cheek)" />
        <ellipse cx={EYES[1] + 40} cy={EYE_Y + 230} rx={120} ry={60} fill="url(#rs-cheek)" />
        {EYES.map((cx) => <Eye key={cx} cx={cx} gaze={gaze} blink={blink} />)}
        {line && <Mouth talking cx={800} />}
      </svg>
      {line ? <p key={line.key + line.text} className="rs-say">{line.text}</p> : <p className="rs-hint"><span>화면을 눌러 시작하세요</span></p>}
    </div>,
    document.body,
  )
}
