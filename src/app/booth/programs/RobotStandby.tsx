'use client'

// 한복 로봇 대기화면 — 사주 · 관상 · 손금 영상판(로봇 부스, 2026-12-08 사용자 지시).
// 로봇 머리의 가로 모니터가 곧 얼굴이라, 검은 바탕에 큰 눈 두 개만 둔다. 눈동자가 이리저리 둘러보고(왔다 갔다) 가끔 깜빡인다.
// 화면 어디든 누르면 깨어나 첫 화면으로 — 깨우는 터치가 시작 단추를 누르지 않게, 사라지는 동안에도 이 막이 터치를 받는다.
// 말 걸기(2026-12-09): 카메라에 로봇 쪽을 본 얼굴이 잡히면 눈이 그 사람을 따라가고, 「거기 지나가시는 손님! … 한번 보고 가세요」라고 부른다
//   (robot-passerby.ts). 새로 나타난 사람에게 한 번, 계속 서 있으면 45초마다 한 번, 화면 앞까지 오면 「화면을 한 번 눌러 주세요」.
import { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { ProgramDef } from '@/lib/booth/programs/catalog'
import { LINES, Mouth, ROBOT_BASE, type RobotKind } from './robot-stage'
import { usePasserby, type Passerby } from './robot-passerby'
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

/** 말 걸기 간격 — 부른 뒤 쉬는 시간 · 같은 사람이 계속 있을 때 다시 부르는 시간 · 사람이 사라졌다고 보는 시간 · 대기화면이 된 뒤 처음 쉬는 시간 */
const CALL_REST_MS = 20000
const CALL_AGAIN_MS = 45000
const GONE_MS = 3000
const START_REST_MS = 3000
/** 이만큼 크게 보여야 부른다(2~3m 안) · 화면 앞(눌러 주세요) */
const CALL_SIZE = 0.05
const NEAR_SIZE = 0.12

function useCallOut(kind: RobotKind | undefined, seen: Passerby | null) {
  const [line, setLine] = useState<{ key: string; text: string } | null>(null)
  const seenRef = useRef(seen)
  useEffect(() => { seenRef.current = seen })
  useEffect(() => {
    if (!kind) return
    const born = Date.now()
    let lastCall = 0, lastSeen = 0, arrived = 0, nearSaid = false, alt = 0, talking = false, done = 0
    const audio = new Audio()
    const speak = (key: string) => {
      const text = LINES[key]
      if (!text) return
      talking = true
      setLine({ key, text })
      const end = () => { if (!talking) return; talking = false; setLine(null); window.clearTimeout(done) }
      audio.src = `${ROBOT_BASE}/voice/${key}.mp3`
      audio.onended = end
      // 소리를 못 내면(자동재생 막힘 등) 자막만 말하는 만큼 띄운다
      const silent = () => { window.clearTimeout(done); done = window.setTimeout(end, Math.max(1800, text.length * 110)) }
      audio.onerror = silent
      audio.play().catch(silent)
    }
    const tick = () => {
      const now = Date.now(), p = seenRef.current
      if (!p || p.size < CALL_SIZE) {
        if (now - lastSeen > GONE_MS) { arrived = 0; nearSaid = false }
        return
      }
      if (!arrived) arrived = now
      lastSeen = now
      if (talking || now - born < START_REST_MS) return
      const fresh = arrived > lastCall
      if (now - lastCall >= CALL_REST_MS && (fresh || now - lastCall >= CALL_AGAIN_MS)) {
        lastCall = now; nearSaid = false
        speak(`${kind}-call-${(alt++ % 2) + 1}`)
      } else if (p.size >= NEAR_SIZE && !nearSaid && now - lastCall >= 6000) {
        nearSaid = true
        speak('common-call-near')
      }
    }
    const id = window.setInterval(tick, 300)
    return () => { window.clearInterval(id); window.clearTimeout(done); audio.pause(); audio.src = ''; talking = false }
  }, [kind])
  return line
}

export function RobotStandby({ program, kind, onWake }: {
  program: ProgramDef
  /** 사주 · 관상 · 손금 — 주면 카메라로 사람을 찾아 말을 건다 */
  kind?: RobotKind
  onWake: () => void
}) {
  const look = useLookAround()
  const seen = usePasserby(Boolean(kind))
  const line = useCallOut(kind, seen)
  // 사람이 보이면 그 사람을 본다(눈동자 이동 폭 안에서)
  const gaze = seen && seen.size >= CALL_SIZE ? { x: Math.max(-1, Math.min(1, seen.x * 1.4)), y: Math.max(-0.4, Math.min(0.5, seen.y * 0.6 + 0.1)) } : look.gaze
  const blink = look.blink
  const [leaving, setLeaving] = useState(false)
  const done = useRef(false)
  const wake = () => {
    if (done.current) return
    done.current = true
    setLeaving(true)
    window.setTimeout(onWake, 380)
  }
  if (typeof document === 'undefined') return null
  return createPortal(
    <div
      className="rs-root"
      data-leaving={leaving ? '' : undefined}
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
