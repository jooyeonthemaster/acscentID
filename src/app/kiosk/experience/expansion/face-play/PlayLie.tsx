'use client'

// 「취조실」 — 흔들리는 전등 아래에서 네 질문. 먼저 아무 말이나 시켜 「말하는 평소 얼굴」을 재고, 네 질문끼리 견줘 가장 바빴던 질문을 고른다. 진짜 거짓말 탐지가 아니다(화면 · 종이에 적는다).

import { useEffect, useRef, useState } from 'react'
import { LIE_CASES, LIE_COUNT, lieDeal, lieResult, partOf, shaken, shakeOf, type LieAsk, type LieCase, type LieResult, type LieRow, type LieSample } from '@/lib/kiosk/expansion/face-play/lie'
import type { Fit } from '../face-value/fv-fit'
import { keepCut, type FaceCut, type Seen } from './fp-faces'
import { loadSitter, PlayFrame, usePlay, useSampleFace, type Script } from './fp-kit'
import type { Stage } from './fp-stage'
import { sfx } from './fp-sound'
import { FONTS, INNER, L, Paper, R, today, type Qr } from './fp-strip'

/** 대답 시간(길어야) · 입을 연 뒤 이만큼 조용하면 다 말한 것으로 보고 넘어간다 */
const ANSWER = 4600, QUIET = 1200, TRACE = ['눈', '입', '고개']
const dress = (s: Stage) => { s.board('lie-room', 'noir', 1).set({ zoom: 1, swing: 0 }) }
type Trace = [number, number, number]
/** 질문마다 조금씩 다가간다 — 턱과 목이 아래 글판에 잘리지 않게 얼굴도 같이 올린다 */
const near = (step: number) => { const zoom = 1.3 + step * 0.1; return { zoom, fy: 0.265 * zoom - 0.124 } }
const traceOf = (f: Seen): Trace => [f.mood.blink * 0.8 + f.mood.gaze * 0.6, f.mood.press + f.mood.frown + f.mood.pucker * 0.6 + f.mood.smile * 0.7 + f.mood.jaw * 0.5, f.turn * 1.2 + (f.nod - 0.5) * 2.4 + f.roll]

export default function PlayLie({ fit }: { fit: Fit }) {
  const play = usePlay('lie', { people: 1, bg: '#050505', fit, volume: 0.55, dress, whole: true })
  const { stage, faces, page, setPage, hooks } = play
  useSampleFace(play, [0], loadSitter)
  const [no, setNo] = useState(0)
  const [ask, setAsk] = useState<LieAsk | null>(null)
  const [answer, setAnswer] = useState(false)
  const [row, setRow] = useState<LieRow | null>(null)
  const [result, setResult] = useState<LieResult | null>(null)
  const graph = useRef<HTMLCanvasElement>(null)
  const [pen] = useState(() => ({ rows: [] as Trace[], now: [0, 0, 0] as Trace, mid: [0, 0, 0] as Trace, smooth: [0, 0, 0] as Trace, wild: 0.16, ready: false }))

  useEffect(() => {
    hooks.frame = (dt, t) => {
      const b = stage.current?.boards[0]; if (b) { const a = Math.sin(t * 1.5) * pen.wild + Math.sin(t * 2.3) * pen.wild * 0.25; b.swing = a; b.lamp.set(Math.sin(a) * 1.7, 0.75, 0.62); if (page === 'start') b.zoom = 1.02 + 0.02 * Math.sin(t * 0.4) }
      const c = graph.current, g = c?.getContext('2d'); if (!c || !g) return
      // 바늘이 그리는 세 줄 — 실제로 잰 값이다
      for (let i = 0; i < 3; i++) { pen.mid[i] += (pen.now[i] - pen.mid[i]) * Math.min(1, dt * 0.7); pen.smooth[i] += (pen.now[i] - pen.mid[i] - pen.smooth[i]) * Math.min(1, dt * 22) }
      pen.rows.push([...pen.smooth] as Trace); const n = Math.round(c.width / 3); if (pen.rows.length > n) pen.rows.splice(0, pen.rows.length - n)
      g.fillStyle = '#efe9d8'; g.fillRect(0, 0, c.width, c.height); g.strokeStyle = '#c9bfa4'; g.lineWidth = 1; const off = (t * 180) % 28; g.beginPath(); for (let x = -off; x < c.width; x += 28) { g.moveTo(x, 0); g.lineTo(x, c.height) } for (let y = 0; y < c.height; y += 28) { g.moveTo(0, y); g.lineTo(c.width, y) } g.stroke()
      const h = c.height / 3; g.lineWidth = 3.4; g.lineJoin = 'round'
      for (let i = 0; i < 3; i++) { g.strokeStyle = i === 1 ? '#b3140f' : '#151515'; g.beginPath(); pen.rows.forEach((r, k) => { const x = c.width - 40 - (pen.rows.length - 1 - k) * 3, y = h * (i + 0.5) - Math.max(-0.46, Math.min(0.46, r[i] * 1.15)) * h; if (k) g.lineTo(x, y); else g.moveTo(x, y) }); g.stroke(); const y = h * (i + 0.5) - Math.max(-0.46, Math.min(0.46, pen.smooth[i] * 1.15)) * h; g.fillStyle = '#151515'; g.beginPath(); g.moveTo(c.width - 40, y); g.lineTo(c.width, y - 9); g.lineTo(c.width, y + 9); g.fill() }
    }
  }, [hooks, stage, page, pen])

  const start = (c: LieCase) => play.run(async (s: Script) => {
    const st = stage.current!, room = st.boards[0]; const asks = lieDeal(c), hot: (FaceCut | null)[] = []; let log: LieSample[] = [], t0 = performance.now(), on = false, mug: FaceCut | null = null, calm = 9, jaw = 0, spoke = 0
    setRow(null); setAnswer(false); pen.rows = []; pen.ready = false
    hooks.seen = (f) => { const a = f[0]; if (!a) return; pen.now = traceOf(a); if (!pen.ready) { pen.ready = true; pen.mid = [...pen.now]; pen.smooth = [0, 0, 0] } if (!on) return; if (a.mood.jaw > jaw + 0.07) spoke = performance.now(); log.push({ t: (performance.now() - t0) / 1000, mood: a.mood, turn: a.turn, tilt: a.nod * 2 + a.roll }) }
    // 다 말했으면 기다리지 않고 넘어간다. 말이 없으면 끝까지 기다린다
    const record = async (early: boolean) => { log = []; spoke = 0; t0 = performance.now(); on = true; setAnswer(true); await s.until(() => early && spoke > 0 && performance.now() - spoke > QUIET && performance.now() - t0 > 2200, ANSWER); on = false; setAnswer(false); return log }
    setPage('hello'); sfx.boom(); pen.wild = 0.5; void st.to(pen, { wild: 0.14 }, 2600); void st.to(room, near(0), 2600, 'inOut'); await s.say('hello')
    setPage('base'); const voice = s.say('base', 0); jaw = 1; for (let i = 0; i < 20; i++) { const a = faces.current[0]; if (a) { jaw = Math.min(jaw, a.mood.jaw); const off = Math.abs(a.turn) + a.mood.blink * 2; if (off < calm) { calm = off; mug = keepCut(a) } } await s.wait(50) } await voice; const base = shakeOf(await record(false))
    const rows: LieRow[] = [], lines: Trace[][] = []
    for (let i = 0; i < asks.length; i++) {
      const q = asks[i]; setNo(i); setAsk(q); setRow(null); setPage('ask'); void st.to(room, near(i + 1), 1600, 'inOut'); if (i === asks.length - 1) await s.say('last', 80)
      await s.say(q.id, 0); sfx.needle(); const trace: Trace[] = []
      let peak = -1; const seen: ((f: Seen[]) => void) | null = hooks.seen; hooks.seen = (f) => { seen?.(f); const a = f[0]; if (!a) return; trace.push([...pen.smooth] as Trace); const v = Math.abs(pen.smooth[0]) + Math.abs(pen.smooth[1]) + Math.abs(pen.smooth[2]); if (v > peak && a.mood.blink < 0.4) { peak = v; hot[i] = keepCut(a) } }
      const now = shakeOf(await record(true)); hooks.seen = seen; lines.push(trace)
      const r: LieRow = { ask: q.ask, shake: shaken(now, base), blinks: now.blinks, ...partOf(now, base) }, before = Math.max(20, ...rows.map((x) => x.shake)); rows.push(r); setRow(r)
      // 지금까지보다 눈에 띄게 더 움직였을 때만, 움직인 그곳을 짚는다
      if (r.part && r.shake >= before + 5) { sfx.hit(); st.jolt(0.8); pen.wild = 0.55; void st.to(pen, { wild: 0.16 }, 2600); await s.say(r.part === 'mouth' ? 'shake-mouth' : r.part === 'head' ? 'shake-head' : 'shake', 500) } else { sfx.stamp(); await s.say(i % 2 ? 'noted' : 'hm', 800) }
    }
    hooks.seen = null; const r = lieResult(rows), face = mug ?? (faces.current[0] ? keepCut(faces.current[0]) : room.cut!); setResult(r); setRow(null); room.live = false; const peakCut = hot[r.top] ?? null; room.put(peakCut ?? face)
    setPage('verdict'); /* 도장이 얼굴을 덮지 않게 위로 올린다 */ void st.to(room, { zoom: 1.25, fy: 0.37 }, 500); await s.wait(500); sfx.stamp(); sfx.boom(); st.jolt(1.6); await s.say(r.stamp === '무혐의' ? 'low' : r.stamp === '수상함' && ['blink', 'gaze'].includes(rows[r.top].part ?? '') ? 'high' : 'mid', 2200)
    const lamp: [number, number, number] = [0.15, 0.45, 1], pic = await s.of(st.compose('lie-room', 'noir', face, 300, [0.265, 0.385, 0.48, 0.314], { lamp })), peakPic = peakCut ? await s.of(st.compose('lie-room', 'noir', peakCut, INNER, [0.145, 0.385, 0.72, 0.32], { lamp })) : null
    await play.finish(s, '진술 조서', (qr) => paper(c, r, lines, pic, peakPic, qr))
  })

  return (
    <PlayFrame play={play} id="lie" fit={fit}>
      {page === 'start' && <section className="fpl-start"><h1>취조실</h1><p>무슨 일로 오셨습니까?</p><nav>{LIE_CASES.map((c) => <button type="button" key={c.id} className="fp-btn" onClick={() => start(c)}>{c.name}</button>)}</nav><small>놀이예요. 진짜 거짓말 탐지가 아니에요</small></section>}
      {(page === 'hello' || page === 'base' || page === 'ask') && <section className="fpl-desk">
        {page === 'hello' && <h2>앉으시죠.<br />몇 가지만 묻겠습니다.</h2>}
        {page === 'base' && <h2>오늘 먹은 것을<br />말해 보세요.</h2>}
        {page === 'ask' && ask && <h2 key={no}><small>{no + 1} / {LIE_COUNT}</small>{ask.ask}</h2>}
        <div className="fpl-graph"><canvas ref={graph} width={1040} height={340} /><ul>{TRACE.map((t) => <li key={t}>{t}</li>)}</ul></div>
        <p data-on={answer || undefined}>{answer ? (page === 'base' ? '아무 말이나 소리 내어 하세요' : '소리 내어 대답하세요') : row ? `${row.what} · 흔들림 ${row.shake}` : page === 'base' ? '말할 때의 평소 얼굴을 재요' : '놀이예요. 진짜 거짓말 탐지가 아니에요'}{answer && <i style={{ animationDuration: `${ANSWER}ms` }} />}</p>
      </section>}
      {page === 'verdict' && result && <section className="fpl-end"><b>{result.stamp}</b><h2>{result.title}</h2>{result.stamp !== '무혐의' && <em>“{result.rows[result.top].ask}”</em>}<p>{result.say}</p></section>}
    </PlayFrame>
  )
}

async function paper(c: LieCase, r: LieResult, lines: Trace[][], mug: HTMLCanvasElement, peak: HTMLCanvasElement | null, qr: Qr | null) {
  const p = new Paper(), g = p.g, S = FONTS.song
  p.mark('진술 조서', 110, S, { gap: 14 }); p.rule(3, 4); p.rule(3, 14); const top = p.y; p.pic(mug, { width: 236, tone: 150, frame: 5, gap: 0 }); const end = p.y; p.y = top; const x = L + 254, width = INNER - 254
  for (const [a, b] of [['사건', c.name], ['일시', today()], ['장소', '취조실 1번 의자'], ['진술인', '위 사진의 사람']] as const) { p.text(a, 20, { x, width, gap: -2 }); p.text(b, 26, { weight: 800, x, width, lh: 1.3, gap: 10 }) } p.y = Math.max(end, p.y) + 16
  p.box(r.title, 42, { font: S, weight: 400, pad: 18 }); p.text(r.say, 27, { lh: 1.5, gap: 16 })
  r.rows.forEach((q, i) => {
    p.rule(3, 12); p.text(`문 ${i + 1}. ${q.ask}`, 29, { weight: 800, lh: 1.36, gap: 8 })
    const h = 74, y = p.y, t = lines[i] ?? []; g.lineWidth = 2; g.strokeRect(L + 1, y, INNER - 2, h); g.beginPath(); g.lineWidth = 3; t.forEach((v, k) => { const s = Math.max(-0.47, Math.min(0.47, (v[0] + v[1] + v[2]) * 0.6)), px = L + 4 + (k / Math.max(1, t.length - 1)) * (INNER - 8), py = y + h / 2 - s * h; if (k) g.lineTo(px, py); else g.moveTo(px, py) }); g.stroke(); p.y += h + 10
    p.row(q.what, `흔들림 ${q.shake}`, 26, { weight: 800, gap: 0 }); p.text(`눈 깜빡임 ${q.blinks}번`, 22, { gap: 10 })
  })
  if (peak) { p.rule(6, 12); p.text(r.stamp === '무혐의' ? '그래도 하나 고르자면' : '얼굴이 가장 바빴던 순간', 38, { font: S, weight: 400, gap: 8 }); p.pic(peak, { tone: 150, frame: 5, gap: 12 }); p.text(`“${r.rows[r.top].ask}”`, 25, { lh: 1.4, gap: 0 }); p.text(r.rows[r.top].what, 27, { weight: 800, gap: 14 }) }
  p.y += 50; p.text('위와 같이 보고합니다', 25, { gap: 4 }); p.stamp(r.stamp, R - 116, p.y - 30, { size: 50, font: S }); p.y += 52
  p.box('놀이예요. 진짜 거짓말 탐지가 아니에요. 얼굴이 평소보다 얼마나 움직였는지만 쟀어요', 23, { weight: 700, gap: 14 }); await p.qr(qr, '이 종이로 사람을 의심하지 마세요'); return p.done()
}
