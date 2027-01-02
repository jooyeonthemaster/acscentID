'use client'

// 「발연기」 — 80년대 극장 간판 속 주인공이 되어 3초씩 세 장면. 둘레 전구가 연기한 만큼 켜진다.

import { useEffect, useRef, useState } from 'react'
import { ACT_COUNT, ACT_SCENES, actDeal, actNow, actResult, cutOf, takeOf, type ActResult, type ActScene, type ActSceneId, type Take } from '@/lib/kiosk/expansion/face-play/act'
import { CALM, SMILE_CALM, type Mood } from '@/lib/kiosk/expansion/face-play/common'
import { PLAY_VOICE } from '@/lib/kiosk/expansion/face-play/voice-lines'
import type { Fit } from '../face-value/fv-fit'
import { keepCut, type FaceCut } from './fp-faces'
import { PlayFrame, usePlay, useSampleFace, type Script } from './fp-kit'
import type { Board, Stage } from './fp-stage'
import { sfx } from './fp-sound'
import { FONTS, L, INNER, Paper, R, today, type Qr } from './fp-strip'

const SHOOT = 3000
const BULBS = 46
const dress = (s: Stage) => { s.board('act-hero', 'paint', 1).set({ zoom: 1 }); s.warm([...ACT_SCENES.map((sc) => `act-${sc.id}` as const), 'act-extra']) }
/** 바로 앞 판의 장면 — 이어서 하면 새 장면이 나오게 */
let last: ActSceneId[] = []

export default function PlayAct({ fit }: { fit: Fit }) {
  const play = usePlay('act', { people: 1, bg: '#140a12', fit, volume: 0.5, dress })
  const { stage, faces, page, setPage, hooks } = play
  useSampleFace(play)
  const [no, setNo] = useState(0)
  const [scenes, setScenes] = useState<ActScene[]>(() => ACT_SCENES.slice(0, ACT_COUNT))
  const [cut, setCut] = useState<{ ok: boolean; say: string; why: string | null } | null>(null)
  const [roll, setRoll] = useState(false)
  const [result, setResult] = useState<ActResult | null>(null)
  const [shown, setShown] = useState(0)
  const bulbs = useRef<HTMLDivElement>(null), lit = useRef(0)
  const scene = scenes[no]

  useEffect(() => {
    // eslint-disable-next-line react-hooks/immutability -- 매 프레임 부르는 자리를 갈아 끼우는 것(다섯 놀이가 같다)
    hooks.frame = (dt, t) => {
      const s = stage.current; if (!s) return
      const el = bulbs.current
      if (el) { const idle = page !== 'act', n = idle ? -1 : Math.round(lit.current * BULBS); for (let i = 0; i < BULBS; i++) { const on = idle ? (i + Math.floor(t * 6)) % 3 !== 0 : i < n; const b = el.children[i] as HTMLElement | undefined; if (b && (b.dataset.on === '1') !== on) b.dataset.on = on ? '1' : '0' } }
      if (page === 'start') { const b = s.boards[0]; if (b) { b.zoom = 1.04 + 0.03 * Math.sin(t * 0.5); b.fy = 0.0; b.fx = -0.08 } s.drift(dt, 2, 9, ['#ffb347', '#ff6a2a']) }
      if (page === 'cue' || page === 'act') { if (scene.id === 'atm') s.drift(dt, 3, 40, ['#bcd6ff']); if (scene.id === 'spicy') s.drift(dt, 2, 9, ['#ffb347', '#ff6a2a']) }
    }
  }, [hooks, stage, page, scene])

  const start = () => play.run(async (s: Script) => {
    const st = stage.current!, takes: Take[] = [], best: FaceCut[] = [], deal = actDeal(last); last = deal.map((d) => d.id); setScenes(deal); setNo(0)
    setPage('hello'); void st.to(st.boards[0], { zoom: 1.7 }, 1800, 'inOut')
    // 평소 얼굴은 맨 처음에 한 번만 재서 세 장면에 다 쓴다 — 장면마다 재면 미리 연기한 손님이 손해다
    const plain: Mood[] = []; hooks.seen = (f) => { if (f[0]) plain.push(f[0].mood) }; await s.say('hello', 350); await s.until(() => plain.length > 5, 1500); hooks.seen = null
    const calm: Mood = { ...CALM }; if (plain.length) for (const k in calm) { const v = plain.map((m) => m[k as keyof Mood]).sort((a, b) => a - b); calm[k as keyof Mood] = v[v.length >> 1] } calm.smile = Math.min(calm.smile, SMILE_CALM); calm.jaw = Math.min(calm.jaw, 0.2)
    let now: Board = st.boards[0]
    for (let i = 0; i < deal.length; i++) {
      const sc = deal[i]; setNo(i); setCut(null); setRoll(false)
      const next = st.board(`act-${sc.id}`, 'paint', 2 + i).set({ x: 1.15, rot: -0.12 }); if (faces.current[0]) next.put(faces.current[0])
      sfx.whoosh(); setPage('cue'); void st.to(next, { x: 0, rot: 0 }, 620, 'back'); await s.wait(300); sfx.slap(); st.jolt(0.5)
      const old = now; now = next; await s.say(sc.say, 80); if (old !== now) st.drop(old)
      const log: { t: number; mood: Mood }[] = []; let top = -1, keep: FaceCut | null = null, t0 = Infinity
      await s.say(i ? 'go' : 'action', 0)
      sfx.clap(); t0 = performance.now(); lit.current = 0; setRoll(true); setPage('act'); void st.to(now, { zoom: 1.42 }, SHOOT, 'line')
      hooks.seen = (f) => { const a = f[0]; if (!a) return; const v = actNow(sc, a.mood, calm); log.push({ t: (performance.now() - t0) / 1000, mood: a.mood }); lit.current += (v - lit.current) * 0.35; /* 눈 감은 순간은 사진으로 쓰지 않는다 */ if (!keep || (v > top && a.mood.blink < 0.3)) { top = a.mood.blink < 0.3 ? v : -1; keep = keepCut(a) } }
      await s.wait(SHOOT); hooks.seen = null
      sfx.clap(); st.jolt(1); setRoll(false)
      const take = takeOf(sc, log.length ? log : [{ t: 0, mood: calm }], calm); takes.push(take)
      const shot = keep ?? (faces.current[0] ? keepCut(faces.current[0]) : now.cut!); best.push(shot); now.live = false; now.put(shot); sfx.shutter()
      const c = cutOf(take); setPage('cut'); await s.wait(260); setCut({ ok: c.ok, say: PLAY_VOICE.act.lines[c.line], why: c.ok || c.line === 'cut-late' ? null : take.why }); sfx.stamp(); st.jolt(0.7); await s.say(c.line, c.ok ? 500 : 900)
    }
    // 심사
    const r = actResult(takes), star = best[takes.reduce((b, t, i) => (t.best > takes[b].best ? i : b), 0)]; setCut(null); setResult(r); setShown(0); setPage('judge'); void st.to(now, { dim: 0.32, zoom: 1.1 }, 500)
    await s.say('judge', 100); for (let i = 1; i <= 3; i++) { setShown(i); sfx.slap(); st.jolt(0.35); await s.wait(1150) } await s.wait(700)
    // 배역
    const art = r.cast.lead ? 'act-hero' : 'act-extra', poster = st.board(art, 'paint', 9).set({ live: false, y: -st.H * 1.2, zoom: r.cast.lead ? 1.5 : 2.6, fy: 0.1 }); poster.put(star)
    setPage('cast'); void st.to(poster, { y: 0 }, 500, 'in'); await s.wait(500); sfx.boom(); st.jolt(1.6); st.drop(now); st.burst(0, 90, ['#ffd23c', '#ff3b2f', '#21c4c9', '#ffffff'], { y: 0.5, spread: 1.1, fall: 0.5, size: 0.035 })
    const draw = play.finish
    void st.to(poster, { zoom: r.cast.lead ? 1.12 : 1 }, 2600, 'inOut'); await s.say(r.cast.lead ? 'lead' : 'extra', 1900)
    const shots = await s.of(Promise.all(deal.map((sc, i) => st.compose(`act-${sc.id}`, 'paint', best[i], 300, [0.14, 0.2, 0.72, 0.4])))), big = await s.of(st.compose(art, 'paint', star, INNER, r.cast.lead ? [0, 0.22, 1, 0.56] : [0.06, 0.2, 0.9, 0.52]))
    await draw(s, '출연 계약서', (qr) => contract(r, deal, shots, big, qr))
  })

  return (
    <PlayFrame play={play} id="act" fit={fit}>
      {page !== 'print' && page !== 'done' && <div className="fpa-bulbs" ref={bulbs} data-mode={page} aria-hidden="true">{Array.from({ length: BULBS }, (_, i) => <i key={i} style={spot(i)} />)}</div>}
      {page === 'start' && <section className="fpa-start"><h1>발연기</h1><p>3초 연기하고 배역 받기</p><button type="button" className="fp-btn" onClick={start}>오디션 보기</button></section>}
      {page === 'hello' && <p className="fpa-line">다음 사람. 들어와.</p>}
      {(page === 'cue' || page === 'act' || page === 'cut') && <header className="fpa-cue" key={no} data-small={page !== 'cue' || undefined}><small>장면 {no + 1} / {ACT_COUNT}</small><h2>{scene.title}</h2></header>}
      {(page === 'cue' || page === 'act') && <p className="fpa-do" data-on={roll || undefined}>{scene.cue}</p>}
      {page === 'act' && roll && <div className="fpa-rec"><b>REC</b><i style={{ animationDuration: `${SHOOT}ms` }} /></div>}
      {page === 'cut' && cut && <div className="fpa-cut"><b data-ok={cut.ok || undefined}>{cut.ok ? 'OK' : 'NG'}</b><p>{cut.say}</p>{cut.why && <small>{cut.why}</small>}</div>}
      {page === 'judge' && result && <section className="fpa-judge"><h2>심사</h2>{result.judges.map((j, i) => i < shown && <article key={j.name}><div><b>{j.name}</b><span>{j.about}</span><p>{j.say}</p></div><em>{j.score}</em></article>)}</section>}
      {page === 'cast' && result && <section className="fpa-cast"><small>배역 확정</small><h2>{result.cast.role}</h2><p>{result.cast.line}</p></section>}
    </PlayFrame>
  )
}

/** 전구 자리 — 화면 둘레를 한 바퀴(왼쪽 아래에서 시작해 위로) */
function spot(i: number) {
  const side = 17, top = (BULBS - side * 2) / 2
  if (i < side) return { left: 11, top: `${97.5 - (i * 95) / (side - 1)}%` }
  if (i < side + top * 2) return { left: `${((i - side + 1) * 100) / (top * 2 + 1)}%`, top: '1.4%' }
  return { right: 11, top: `${2.5 + ((i - side - top * 2) * 95) / (side - 1)}%` }
}

async function contract(r: ActResult, scenes: ActScene[], shots: HTMLCanvasElement[], big: HTMLCanvasElement, qr: Qr | null) {
  const p = new Paper(), H = FONTS.hyeon
  p.mark('출연 계약서', 110, FONTS.han, { gap: 12 }); p.rule(8, 10); p.row('날짜', today(), 22); p.row('출연작', '제목 미정', 22)
  p.pic(big, { tone: 150, frame: 6, gap: 18 })
  p.text('배역', 26, { weight: 700, gap: -4 }); p.text(r.cast.role, r.cast.role.length > 7 ? 62 : 84, { font: FONTS.han, weight: 400, lh: 1.15, gap: 6 }); p.text(r.cast.line, 30, { weight: 800, gap: 14 })
  p.box(`연기 점수 ${r.total}점 / 100점`, 34, { font: H, weight: 400, align: 'center' })
  scenes.forEach((sc, i) => {
    const t = r.takes[i], y = p.y; p.pic(shots[i], { width: 196, tone: 160, frame: 4, gap: 0 }); const end = p.y; p.y = y
    p.text(`장면 ${i + 1}`, 21, { x: L + 212, width: INNER - 212, gap: 0 }); p.text(sc.title, 30, { font: H, weight: 400, x: L + 212, width: INNER - 212, lh: 1.2, gap: 8 })
    p.text(t.onset === null ? '표정이 끝까지 안 나옴' : t.onset < 0.15 ? '처음부터 그 표정' : `${t.onset.toFixed(1)}초 만에 표정 나옴`, 22, { x: L + 212, width: INNER - 212, gap: 4 }); p.text(`최고 ${t.best}점 · 평균 ${t.hold}점`, 22, { weight: 800, x: L + 212, width: INNER - 212, gap: 8 }); p.bar(t.best / 100, { x: L + 212, width: INNER - 212, h: 16 })
    p.y = Math.max(end, p.y) + 18
  })
  p.rule(6, 14); p.text('심사평', 40, { font: FONTS.han, weight: 400, gap: 8 })
  for (const j of r.judges) { p.row(`${j.name} · ${j.about}`, `${j.score} / 10`, 25, { gap: 0 }); p.text(`“${j.say}”`, 27, { weight: 800, lh: 1.36, gap: 14 }) }
  p.rule(6, 14); p.text('계약 내용', 40, { font: FONTS.han, weight: 400, gap: 8 })
  const pay = r.cast.fee; [`1. 출연료는 ${pay}로 한다.`, '2. 못 나온 장면은 조명 탓으로 한다.'].forEach((x) => p.text(x, 25, { lh: 1.4, gap: 6 }))
  p.y += 60; p.text('감독', 28, { weight: 800, gap: 0 }); p.stamp(r.cast.lead ? '합격' : '합격?', R - 120, p.y - 34, { size: 52, round: true }); p.y += 62
  await p.qr(qr, '표정을 재서 매긴 점수예요. 재미로 봐 주세요'); return p.done()
}
