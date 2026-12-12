'use client'

// 막대 잡기 — 흔든 뒤 통 아가리에서 막대가 하나씩 두더지처럼 올라왔다 내려간다. 화면을 톡(또는 Enter · 레버) 하면 지금 올라온 막대를 잡는다.
//   금빛 막대를 다 올라온 순간에 → PERFECT ★★★ · 금빛 막대 → GREAT ★★ · 보통 막대 → GOOD ★ · 아무것도 없을 때 → 헛손질(다시)
//   시간(GAME_MS)이 다 되면 막대 하나를 저절로 꺼낸다(GOOD). 솜씨는 운세 등급을 바꾸지 않는다 — 별 도장과 (금빛이면) 덤 행운 한 줄만.
// 판정 규칙은 fortune.ts(catchPlan · judgeCatch), 움직임은 fortune.css(.ft-catch · ft-mole).

import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type MutableRefObject } from 'react'
import { FORTUNE_CATCH, type FortuneCatch } from '@/lib/kiosk/expansion/fortune-data'
import { CATCH_SLOTS, catchPlan, judgeCatch, type FortuneSkin } from '@/lib/kiosk/expansion/fortune'
import { FortuneTong } from './FortuneTong'
import { fortuneSfx } from './fortune-sound'

/** 「준비 — 시작!」 */
const INTRO_MS = 1100
/** 잡을 수 있는 시간 — 넘으면 저절로 하나 꺼낸다 */
const GAME_MS = 8000
/** 잡은 막대가 쑥 뽑히는 연출 */
const CAUGHT_MS = 900

type Phase = 'ready' | 'play' | 'caught'

export function CatchGame({ skin, grabRef, onDone }: {
  skin: FortuneSkin
  /** 바깥(Enter · 레버)에서 「잡기」를 부를 자리 */
  grabRef: MutableRefObject<(() => void) | null>
  onDone: (rank: FortuneCatch) => void
}) {
  const plan = useMemo(() => catchPlan(), [])
  const [phase, setPhase] = useState<Phase>('ready')
  const [rise, setRise] = useState<{ i: number } | null>(null)
  const [caught, setCaught] = useState<{ slot: number; golden: boolean; rank: FortuneCatch; auto: boolean } | null>(null)
  const [misses, setMisses] = useState(0)
  const [flash, setFlash] = useState<{ id: number; text: string } | null>(null)

  const cur = useRef<{ i: number; start: number } | null>(null)
  const timers = useRef<number[]>([])
  const phaseRef = useRef<Phase>('ready')
  const stageRef = useRef<HTMLDivElement>(null)
  const later = (fn: () => void, ms: number) => { timers.current.push(window.setTimeout(fn, ms)) }
  const stopAll = () => { timers.current.forEach((t) => window.clearTimeout(t)); timers.current = [] }
  useEffect(() => () => stopAll(), [])

  const end = useCallback((rank: FortuneCatch, slot: number, golden: boolean, auto: boolean) => {
    if (phaseRef.current === 'caught') return
    phaseRef.current = 'caught'
    stopAll()
    cur.current = null
    setPhase('caught')
    setCaught({ slot, golden, rank, auto })
    fortuneSfx.catch(FORTUNE_CATCH[rank].stars)
    try { navigator.vibrate?.(rank === 'perfect' ? [20, 30, 20, 30, 60] : [30]) } catch { /* 진동 없는 기기 */ }
    later(() => onDone(rank), CAUGHT_MS)
  }, [onDone])

  // 막대 하나씩 — 올라옴(up ms) → 빈 시간(gap ms) → 다음
  const next = useCallback((i: number) => {
    const r = plan[i % plan.length]
    cur.current = { i, start: performance.now() }
    setRise({ i })
    if (r.golden) fortuneSfx.cue(); else fortuneSfx.rise()
    later(() => {
      if (phaseRef.current !== 'play') return
      cur.current = null
      setRise(null)
      later(() => { if (phaseRef.current === 'play') next(i + 1) }, r.gap)
    }, r.up)
  }, [plan])

  // 준비 → 시작 → 시간이 다 되면 저절로 하나
  useEffect(() => {
    later(() => {
      phaseRef.current = 'play'
      setPhase('play')
      next(0)
      later(() => { const c = cur.current; const r = plan[(c?.i ?? 0) % plan.length]; end('good', c ? r.slot : 2, false, true) }, GAME_MS)
    }, INTRO_MS)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 처음 한 번만 시작한다
  }, [])

  const grab = useCallback(() => {
    if (phaseRef.current !== 'play') return
    const c = cur.current
    const r = c ? plan[c.i % plan.length] : null
    const rank = c && r ? judgeCatch(r, performance.now() - c.start) : null
    if (!c || !r || !rank) {
      fortuneSfx.miss()
      setMisses((n) => n + 1)
      setFlash({ id: Date.now(), text: '헛손질!' })
      const el = stageRef.current
      if (el) { el.classList.remove('is-miss'); void el.offsetWidth; el.classList.add('is-miss') }
      return
    }
    end(rank, r.slot, r.golden, false)
  }, [plan, end])
  useEffect(() => { grabRef.current = grab; return () => { grabRef.current = null } }, [grab, grabRef])

  const shown = rise ? plan[rise.i % plan.length] : null
  const info = caught ? FORTUNE_CATCH[caught.rank] : null

  return <section className="ft-catch" data-phase={phase} onPointerDown={(e) => { e.preventDefault(); grab() }}>
    <header className="ft-bar"><span>{skin === 'retro' ? 'LUCKY! · 막대 잡기' : '산통 운세 · 산가지 잡기'}</span></header>
    <div className="ft-catch-head">
      <h2>{phase === 'ready' ? '준비…' : skin === 'retro' ? '막대 잡기!' : '산가지 잡기!'}</h2>
      <p>금빛 막대가 쏙 올라오면 <b>화면을 톡!</b></p>
    </div>
    <div className="ft-catch-time" aria-hidden="true"><i style={{ animationDuration: `${GAME_MS}ms` } as CSSProperties} /></div>
    <div ref={stageRef} className="ft-catch-stage">
      <div className="ft-catch-holes" aria-hidden="true">
        {shown && rise && phase === 'play' && <i key={rise.i} className="ft-mole" data-golden={shown.golden || undefined}
          style={{ '--slot': shown.slot - (CATCH_SLOTS - 1) / 2, animationDuration: `${shown.up}ms` } as CSSProperties} />}
        {caught && <i className="ft-mole is-caught" data-golden={caught.golden || undefined} style={{ '--slot': caught.slot - (CATCH_SLOTS - 1) / 2 } as CSSProperties} />}
      </div>
      <div className="ft-catch-tong" aria-hidden="true"><FortuneTong skin={skin} /></div>
      {flash && phase === 'play' && <span key={flash.id} className="ft-catch-flash">{flash.text}</span>}
      {info && <div className="ft-catch-rank" data-rank={caught!.rank} role="status">
        <b>{caught!.auto ? '시간 끝!' : `${info.label}!`}</b>
        <span className="ft-stars" aria-label={`별 ${info.stars}개`}>{'★'.repeat(info.stars)}<em>{'★'.repeat(3 - info.stars)}</em></span>
        <small>{caught!.auto ? '막대 하나를 꺼냈어요' : info.title}</small>
      </div>}
    </div>
    <footer className="ft-catch-foot">
      <p>{phase === 'ready' ? '통에서 막대가 하나씩 올라와요' : misses > 0 ? `헛손질 ${misses}번 — 막대가 올라왔을 때 눌러요` : '보통 막대도 잡을 수 있어요 · 금빛이면 덤 행운!'}</p>
    </footer>
  </section>
}
