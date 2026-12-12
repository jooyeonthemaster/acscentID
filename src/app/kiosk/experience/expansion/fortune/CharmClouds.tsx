'use client'

// 흉 액막이 — 흉이 나오면 운세지 위에 먹구름이 낀다. 걷어 내면 「액땜 완료」 도장.
//   문지르기: 손가락이 지나간 구름이 그 방향으로 날아간다 · 톡: 가장 가까운 구름 하나 · Enter · 레버: 바람 한 줄기(구름 둘)
//   다 걷히면 해가 나고 「액땜 완료!」 → 결과 운세지에 도장. 20초 손이 없으면 저절로 걷힌다(막히지 않게).
// 등급은 바꾸지 않는다(fortune.ts needsCharm · CHARM_STAMP). 움직임은 fortune.css(.ft-charm).

import { useCallback, useEffect, useRef, useState, type CSSProperties, type MutableRefObject } from 'react'
import { CHARM_STAMP, type FortuneSkin } from '@/lib/kiosk/expansion/fortune'
import { fortuneSfx } from './fortune-sound'

/** 구름 자리(겹 안의 % 위치 · 크기) — 운세지의 등급 · 총평 · 분야를 고루 덮는다 */
const CLOUDS = [
  { x: 24, y: 16, s: 1.15 }, { x: 70, y: 13, s: 1 }, { x: 48, y: 30, s: 1.3 }, { x: 18, y: 44, s: 1 },
  { x: 76, y: 42, s: 1.15 }, { x: 44, y: 57, s: 1.05 }, { x: 22, y: 72, s: 1.1 }, { x: 72, y: 70, s: 1 },
] as const
/** 문지르기가 구름을 걷는 거리(px, 구름 크기 배수) */
const RUB_RADIUS = 100
/** 다 걷힌 뒤 해가 나는 연출 */
const SUN_MS = 1500
/** 손이 없으면 저절로 */
const AUTO_MS = 20000

interface Gone { fx: number; fy: number }

export function CharmClouds({ skin, gustRef, onDone }: {
  skin: FortuneSkin
  /** 바깥(Enter · 레버)에서 「바람」을 부를 자리 */
  gustRef: MutableRefObject<(() => void) | null>
  onDone: () => void
}) {
  const [gone, setGone] = useState<Record<number, Gone>>({})
  const [sun, setSun] = useState(false)
  const goneRef = useRef<Record<number, Gone>>({})
  const boxRef = useRef<HTMLDivElement>(null)
  const last = useRef<{ x: number; y: number } | null>(null)
  const done = useRef(false)
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach((t) => window.clearTimeout(t)), [])

  // 먹구름이 끼는 소리 · 진동
  useEffect(() => {
    fortuneSfx.rumble()
    try { navigator.vibrate?.([60, 60, 120]) } catch { /* 진동 없는 기기 */ }
  }, [])

  const left = CLOUDS.length - Object.keys(gone).length

  const finish = useCallback(() => {
    if (done.current) return
    done.current = true
    setSun(true)
    fortuneSfx.glow()
    timers.current.push(window.setTimeout(() => fortuneSfx.fanfare(), 380))
    timers.current.push(window.setTimeout(onDone, SUN_MS))
  }, [onDone])

  /** 구름 몇 개를 날린다 — 날아갈 방향(fx, fy px) */
  const blow = useCallback((ids: number[], dir: (id: number) => Gone) => {
    const fresh = ids.filter((id) => !goneRef.current[id])
    if (!fresh.length || done.current) return
    const next = { ...goneRef.current }
    for (const id of fresh) next[id] = dir(id)
    goneRef.current = next
    setGone(next)
    fortuneSfx.gust()
    if (Object.keys(next).length >= CLOUDS.length) finish()
  }, [finish])

  const center = (id: number) => {
    const r = boxRef.current?.getBoundingClientRect()
    return r ? { x: r.left + (CLOUDS[id].x / 100) * r.width, y: r.top + (CLOUDS[id].y / 100) * r.height } : { x: 0, y: 0 }
  }
  const remaining = () => CLOUDS.map((_, i) => i).filter((i) => !goneRef.current[i])

  // Enter · 레버 — 바람 한 줄기, 남은 구름 중 둘을 오른쪽 위로
  const gust = useCallback(() => {
    blow(remaining().slice(0, 2), () => ({ fx: 520, fy: -140 }))
  }, [blow])
  useEffect(() => { gustRef.current = gust; return () => { gustRef.current = null } }, [gust, gustRef])

  // 손이 없으면 저절로(다음 손님이 먹구름 화면을 받지 않게)
  useEffect(() => {
    const t = window.setTimeout(() => blow(remaining(), (id) => ({ fx: CLOUDS[id].x < 50 ? -480 : 480, fy: -120 })), AUTO_MS)
    return () => window.clearTimeout(t)
  }, [gone, blow])

  const onDown = (e: React.PointerEvent) => {
    e.preventDefault()
    last.current = { x: e.clientX, y: e.clientY }
    ;(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId)
    // 톡 — 가장 가까운 구름 하나를 손가락 반대쪽으로
    const ids = remaining()
    if (!ids.length) return
    const near = ids.map((id) => ({ id, c: center(id) })).sort((a, b) => Math.hypot(a.c.x - e.clientX, a.c.y - e.clientY) - Math.hypot(b.c.x - e.clientX, b.c.y - e.clientY))[0]
    const dx = near.c.x - e.clientX, dy = near.c.y - e.clientY, d = Math.hypot(dx, dy) || 1
    blow([near.id], () => ({ fx: (dx / d) * 460, fy: (dy / d) * 300 - 80 }))
  }
  const onMove = (e: React.PointerEvent) => {
    const p = last.current
    if (!p) return
    const dx = e.clientX - p.x, dy = e.clientY - p.y, d = Math.hypot(dx, dy)
    if (d < 8) return
    last.current = { x: e.clientX, y: e.clientY }
    // 문지르기 — 손가락이 지나간 구름이 그 방향으로 날아간다
    const hit = remaining().filter((id) => { const c = center(id); return Math.hypot(c.x - e.clientX, c.y - e.clientY) < RUB_RADIUS * CLOUDS[id].s })
    blow(hit, () => ({ fx: (dx / d) * 520, fy: (dy / d) * 360 - 60 }))
  }
  const onUp = () => { last.current = null }

  return <div ref={boxRef} className="ft-charm" data-sun={sun || undefined} data-skin={skin}
    onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp} role="button" aria-label="먹구름 걷어 내기">
    <div className="ft-charm-dark" aria-hidden="true" />
    {CLOUDS.map((c, i) => <i key={i} className="ft-cloud" data-gone={gone[i] ? true : undefined} aria-hidden="true"
      style={{ left: `${c.x}%`, top: `${c.y}%`, '--s': c.s, '--fx': `${gone[i]?.fx ?? 0}px`, '--fy': `${gone[i]?.fy ?? 0}px`, '--d': `${i * 0.37}s` } as CSSProperties}>
      <svg viewBox="0 0 200 110"><path d="M36 92c-19 0-32-12-32-28 0-15 12-27 28-28 4-19 21-32 41-32 17 0 31 9 38 23 5-3 11-4 17-4 21 0 37 15 38 34 15 3 26 15 26 29 0 3 0 4-1 6z" /></svg>
    </i>)}
    {!sun && <div className="ft-charm-call" role="status">
      <h2>먹구름이 끼었어요!</h2>
      <p>문지르거나 톡톡 — 먹구름을 걷어 내면 <b>액땜</b>이에요</p>
      <span>남은 먹구름 {left}</span>
    </div>}
    {sun && <div className="ft-charm-sun" role="status">
      <div className="ft-charm-rays" aria-hidden="true" />
      <b>{CHARM_STAMP.title}!</b>
      <small>{CHARM_STAMP.line}</small>
    </div>}
  </div>
}
