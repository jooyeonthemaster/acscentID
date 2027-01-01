'use client'

// 얼굴값 효과판(형광 · 부적 · 탈 · 목판) — 흐름 · 풀이 · 결제 · 결과지는 잉크판과 같고, 화면만 WebGL 무대 한 장으로 바꾼다. 디자인은 looks.ts 의 표와 looks.css, 첫 화면 · 마무리는 LookScreens.
// 거울이 망점으로 켜지고, 찍힌 사진이 조각나 3D 얼굴로 서고, 부위가 하나씩 튀어나온다. 그리는 일은 fx-stage(3D) · fx-hud(선 · 숫자)가 한다.

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { FACE_VOICE_IDS, FACE_VOICES } from '@/lib/kiosk/expansion/face-value-lines'
import type { Pt } from '@/lib/booth/programs/face-measure'
import { Cta, DoneNote, Offer, PayArrow, PrintFail, PrintSlot, Resting, START_LINE, Taste } from '../fv-parts'
import { SLICES } from '../fv-face'
import { useFaceValueFlow, type FlowTiming, type Page } from '../fv-flow'
import { DOTS_PER_CM } from '../fv-strip'
import { fvSound, isSong, playMusic, stopMusic, type Song } from '../fv-sound'
import { FxStage } from './fx-stage'
import { Hud, type HudState } from './fx-hud'
import { LOOKS, type LookId } from './looks'
import type { Fit } from '../fv-fit'
import { LookFinal, LookStart } from './LookScreens'
import '../face-value.css'
import './face-value-fx.css'
import './looks.css'

const TIMING: FlowTiming = { scanIntro: 2600, scanEach: 1250, scanTail: 800, turnHold: 620, finale: LOOKS.neon.finale, every: 55, talk: true, doneIdle: 45 }
/** 마무리에서 유형 이름이 하나씩 박히기 시작하는 때(하나가 머무는 시간은 디자인마다 — looks.ts) */
const SLAM_FROM = 300

/** 장면마다 음악의 크기 · 먹먹함(Hz) · 옮겨 가는 빠르기(초). 셔터 뒤 어두울 때 먹먹해졌다가 첫 부위가 튀어나올 때 열린다 */
const MUSIC: Record<Page | 'near' | 'flash', [number, number, number]> = {
  start: [0, 600, 0.6], near: [0.4, 650, 0.6], aim: [0.55, 1100, 0.5], flash: [0.3, 260, 0.05], scan: [0.9, 18000, 0.25],
  taste: [0.55, 3200, 0.5], pay: [0.45, 1400, 0.5], turn: [0.6, 5000, 0.4], final: [1, 18000, 0.15], print: [0.75, 18000, 0.6], done: [0.5, 9000, 1],
}
/** 주소 bgm=gaya|daegeum|funk 로 바꿔 듣는다. bgm=0 이면 끈다 */
const songOf = (): Song | null => { const v = new URLSearchParams(window.location.search).get('bgm'); return v === '0' ? null : isSong(v) ? v : 'gaya' }

/** 한 글자씩 들어오는 말 */
function Say({ text, className = 'fv-say' }: { text: string; className?: string }) {
  let n = 0
  return (
    <h2 className={className} key={text} aria-label={text}>
      {text.split(' ').map((w, i) => <span key={i} aria-hidden="true">{[...w].map((ch) => <i key={n} style={{ '--n': n++ } as CSSProperties}>{ch}</i>)} </span>)}
    </h2>
  )
}

export default function FaceValueFx({ look: lookId, fit }: { look: LookId; /** 화면을 키우거나 줄인 모양과 비율(FaceValueSwitch) */ fit: Fit }) {
  const look = LOOKS[lookId], SLAM_EACH = look.slam
  const timing = useMemo(() => ({ ...TIMING, finale: LOOKS[lookId].finale }), [lookId])
  const gl = useRef<HTMLCanvasElement>(null), hud = useRef<HTMLCanvasElement>(null)
  const stage = useRef<FxStage | null>(null)
  const sides = useRef<HudState['sides']>({})
  /** 마무리에서 지금 부르는 부위 — 사진(무대)과 글자가 같은 시계로 바뀐다 */
  const [slam, setSlam] = useState(-1)
  const grip = useRef<number | null>(null)
  const flow = useFaceValueFlow(timing, {
    onMarks: (m: Pt[] | null, at) => stage.current?.setLive(m, at),
    onShutter: (kind, raw) => { if (kind === 'front') { sides.current = {}; stage.current?.shoot(raw); fvSound.boom(); fvSound.fall() } else sides.current[kind] = raw },
  })
  const { home, page, fixed, paySide, voice, camera, attach, element, face, live, aim, ready, greet, near, count, retry, shot, value, step, side, turned, strip, printFail, sending, rollMs, canSkip, skip, begin } = flow
  const state = useRef<HudState>({ face: live, readyAt: 0, turnedAt: 0, turnHold: TIMING.turnHold, parts: [...SLICES], sides: {}, each: TIMING.scanEach / 1000 })

  useEffect(() => {
    if (!gl.current || !hud.current) return
    const s = new FxStage(gl.current, LOOKS[lookId]), h = new Hud(hud.current, LOOKS[lookId])
    stage.current = s; s.rollMs = rollMs
    // 무대 위 글자(캔버스)는 화면 글자와 달리 글꼴을 스스로 부르지 않는다
    for (const f of [LOOKS[lookId].hud.font, "'fv-hanja'"]) void document.fonts.load(`700 40px ${f}`, '눈썹 36% 額').catch(() => undefined)
    if (process.env.NODE_ENV !== 'production') (window as unknown as { __fx?: FxStage }).__fx = s
    let raf = 0
    const run = (ms: number) => { raf = requestAnimationFrame(run); s.setVideo(element()); s.frame(ms); state.current.sides = sides.current; h.draw(s, state.current, ms) }
    raf = requestAnimationFrame(run)
    return () => { cancelAnimationFrame(raf); s.dispose(); stage.current = null }
  }, [element, rollMs, lookId])

  useEffect(() => { stage.current?.setScale(fit.scale) }, [fit.scale, lookId])
  // 마지막 화면 — 말린 결과지는 위 글과 아래 글 사이에만 놓는다
  const done = useRef<HTMLElement>(null)
  useLayoutEffect(() => {
    const el = done.current, head = el?.querySelector('header'), foot = el?.querySelector('footer')
    if (!head || !foot) return
    const place = () => stage.current?.setRoom(head.offsetTop + head.offsetHeight + 14, foot.offsetTop - 14)
    const watch = new ResizeObserver(place); watch.observe(head); watch.observe(foot); watch.observe(el!); place()
    return () => watch.disconnect()
  }, [page, printFail])

  useEffect(() => { stage.current?.setPage(page); if (page === 'turn' || page === 'final') fvSound.whoosh(); if (page === 'print') fvSound.boom() }, [page])
  useEffect(() => { stage.current?.setNear(near) }, [near])
  useEffect(() => { stage.current?.setCount(count) }, [count])
  useEffect(() => { stage.current?.setSide(side) }, [side])
  useEffect(() => { stage.current?.setStep(page === 'scan' ? step : 0); if (page === 'scan' && step) fvSound.part(step) }, [step, page])
  useEffect(() => { stage.current?.setShot(shot); if (shot) fvSound.whoosh() }, [shot])
  useEffect(() => { stage.current?.setBroken(printFail) }, [printFail])
  useEffect(() => { if (strip) stage.current?.setStrip(strip.url, strip.w, strip.h) }, [strip])
  useEffect(() => { state.current.readyAt = ready ? performance.now() : 0 }, [ready])
  useEffect(() => { state.current.turnedAt = turned ? performance.now() : 0 }, [turned, side])
  useEffect(() => {
    if (page !== 'final' || !value) return
    const timers = value.items.map((x, i) => window.setTimeout(() => { fvSound.slam(); stage.current?.setSlam(x.band); setSlam(i) }, SLAM_FROM + i * SLAM_EACH))
    return () => { timers.forEach((t) => window.clearTimeout(t)); setSlam(-1) }
  }, [page, value, SLAM_EACH])

  // 음악 — 아무도 없으면 조용하다. 다가오면 벽 너머처럼 작게 들리기 시작한다
  const scene = page === 'start' && near ? 'near' : page === 'scan' && !step ? 'flash' : page
  useEffect(() => {
    const song = songOf(), [volume, cutoff, ease] = MUSIC[scene]
    if (!song) return
    if (volume) playMusic(song, volume, cutoff, ease); else stopMusic(ease)
  }, [scene])
  useEffect(() => () => stopMusic(0.3), [])

  const cm = strip ? Math.round(strip.h / DOTS_PER_CM) : 0
  const say = shot ? voice.scan[Math.min(voice.scan.length - 1, Math.floor((step / (SLICES.length + 1)) * voice.scan.length))] : voice.scan[0]
  const ruler = useMemo(() => Array.from({ length: 13 }, (_, i) => i * 10), [])

  return (
    <div className="fv fx" style={fit.style} data-look={lookId} data-page={page} data-near={near || undefined}>
      <video className="fv-source" ref={attach} playsInline muted aria-hidden="true" />
      <canvas className="fx-gl" ref={gl} aria-hidden="true" />
      <canvas className="fx-hud" ref={hud} aria-hidden="true" />

      {page === 'start' && lookId !== 'neon' && <LookStart look={lookId} flow={flow} />}
      {page === 'start' && lookId === 'neon' && (
        <section className="fv-start">
          <h1 className="fv-mark" aria-label="얼굴값">{[...'얼굴값'].map((c, i) => <span key={c} data-c={c} style={{ '--n': i } as CSSProperties} aria-hidden="true">{c}</span>)}</h1>
          <p className="fv-what">{START_LINE}</p>
          <div className="fv-ask">
            {camera !== 'error' && <Offer flow={flow} />}
            {camera === 'error' ? <Resting /> : fixed ? <><h2>{FACE_VOICES[fixed].name}</h2><p>앞에 서면 봐 드려요</p></> : null}
            {!fixed && camera !== 'error' && <ul>{FACE_VOICE_IDS.map((id, i) => (
              <li key={id} style={{ '--n': i } as CSSProperties}><button type="button" onClick={() => begin(id)}><b>{FACE_VOICES[id].name}</b><i aria-hidden="true" /><span>{FACE_VOICES[id].pitch}</span></button></li>
            ))}</ul>}
          </div>
        </section>
      )}

      {page === 'aim' && (
        <section className="fv-aim" data-aim={greet ? undefined : aim}>
          <Say text={camera === 'error' ? '카메라가 멈췄어요. 직원을 불러 주세요' : greet ? voice.hello : retry && aim === 'none' ? '다시 한번 보자' : voice.aim[aim]} />
          {count !== null && <b className="fv-count" key={count}>{count}</b>}
          <p className="fv-tip">{face?.crowd ? '한 명씩 봐 드려요' : '안경 벗고 이마 보이게'}</p>
        </section>
      )}

      {page === 'scan' && <section className="fx-scan"><Say text={say} key={say} /></section>}

      {(page === 'taste' || page === 'pay') && shot && value && (
        <section className="fv-taste">
          {page === 'taste' ? <Taste shot={shot} value={value} /> : (
            <div className="fx-long" aria-hidden="true">
              <div className="fx-roll">{value.items.map((x) => <span key={x.band}><b>{x.name}</b><i /><i /><i /></span>)}</div>
              <ol>{ruler.map((n) => <li key={n} data-big={n % 50 === 0 || undefined} style={{ '--n': n / 10 } as CSSProperties}>{n % 50 === 0 ? (n === 100 ? '1m' : `${n}cm`) : ''}</li>)}</ol>
              {!flow.payFailed && <PayArrow side={paySide} />}
            </div>
          )}
          <Cta flow={flow} />
        </section>
      )}

      {page === 'turn' && <section className="fv-aim fv-turn" data-side={side}><Say text={side === 'right' ? voice.turnRight : side === 'left' ? voice.turnLeft : voice.turnOk} key={side} />{canSkip && <button type="button" className="fv-skip" onClick={skip}>건너뛰기</button>}</section>}

      {page === 'final' && value?.items[slam] && (lookId === 'bujeok' || lookId === 'mokpan') && <LookFinal look={lookId} item={value.items[slam]} key={slam} />}
      {page === 'final' && value && (lookId === 'neon' || lookId === 'tal') && (
        <section className="fx-final">
          {value.items.map((x, i) => <p key={x.band} style={{ '--at': `${SLAM_FROM + i * SLAM_EACH}ms`, '--hold': i === value.items.length - 1 ? '1000ms' : `${SLAM_EACH}ms` } as CSSProperties}><span>{x.name}</span><b>{x.type}</b></p>)}
        </section>
      )}

      {/* 지나간 이름은 아래에 쌓인다 — 하나씩은 빨라서 못 읽어도 끝에 한눈에 본다 */}
      {page === 'final' && value && <ol className="fx-tags">{value.items.map((x, i) => <li key={x.band} data-on={slam >= i || undefined} data-now={slam === i || undefined}><b>{x.name}</b><span>{x.type}</span></li>)}</ol>}

      {page === 'print' && (
        <section className="fv-print">
          {/* 화면 시험 · 접근성 — 무대가 같은 그림을 휘어진 종이로 그린다 */}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {strip ? <img className="fv-roll" src={strip.url} alt="얼굴값 결과지" /> : <p className="fv-wait">쓰는 중</p>}
          <PrintSlot flow={flow} />
        </section>
      )}

      {page === 'done' && printFail && <PrintFail flow={flow} />}
      {page === 'done' && !printFail && (
        <section className="fv-done" ref={done}>
          {lookId === 'mokpan' && <i className="mk-tiger" aria-hidden="true" />}
          <header>
            {strip && <p className="fv-length"><b>{cm}</b>cm</p>}
            {value && <p className="fv-length-note">{value.title}</p>}
          </header>
          {/* 무대가 말린 결과지를 돌린다. 손가락으로 굴려 볼 수 있다 */}
          {strip && <div className="fx-spin" role="img" aria-label="천천히 도는 결과지"
            onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); grip.current = e.clientY; stage.current?.hold(true) }}
            onPointerMove={(e) => { if (grip.current === null) return; stage.current?.drag((e.clientY - grip.current) / fit.scale); grip.current = e.clientY }}
            onPointerUp={() => { grip.current = null; stage.current?.hold(false) }}
            onPointerCancel={() => { grip.current = null; stage.current?.hold(false) }} />}
          <footer>
            {sending && <p className="fv-fail">종이가 나오고 있어요</p>}
            <DoneNote flow={flow} />
            <button type="button" onClick={home}>끝내기</button>
          </footer>
        </section>
      )}
    </div>
  )
}
