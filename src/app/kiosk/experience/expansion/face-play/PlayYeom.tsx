'use client'

// 「염라」 — 업경대(거울)에 내 얼굴이 비치고, 고개를 끄덕이거나 저어 대답한다. 업보를 달아 극락 · 재심 · 불가마로 간다.

import { useEffect, useRef, useState } from 'react'
import { YEOM_COUNT, yeomDeal, yeomResult, type YeomAnswer, type YeomAsk, type YeomResult } from '@/lib/kiosk/expansion/face-play/yeom'
import type { Fit } from '../face-value/fv-fit'
import { keepCut, type FaceCut } from './fp-faces'
import { PlayFrame, usePlay, useSampleFace, type Script } from './fp-kit'
import { NOD_MS, nodOrShake, type Head } from './fp-nod'
import type { Stage } from './fp-stage'
import { sfx } from './fp-sound'
import { FONTS, INNER, L, Paper, R, today, type Qr } from './fp-strip'

const FIRE = ['#ffb13b', '#ff5a1f', '#ffe08a']
const dress = (s: Stage) => { s.board('yeom-court', 'hell', 1, true).set({ heat: 0.5 }); s.warm(['yeom-heaven', 'yeom-wait', 'yeom-hell']) }

export default function PlayYeom({ fit }: { fit: Fit }) {
  const play = usePlay('yeom', { people: 1, bg: '#12060f', fit, volume: 0.5, dress, span: 2.7 })
  const { stage, faces, page, setPage, hooks, home } = play
  useSampleFace(play)
  const [ask, setAsk] = useState<YeomAsk | null>(null)
  const [no, setNo] = useState(0)
  const [open, setOpen] = useState(false)
  const [urge, setUrge] = useState(false)
  const [seal, setSeal] = useState<'yes' | 'no' | null>(null)
  const [weight, setWeight] = useState(0)
  const [result, setResult] = useState<YeomResult | null>(null)
  const tap = useRef<boolean | null>(null)

  useEffect(() => {
    hooks.frame = (dt, t) => { const s = stage.current; if (!s) return; s.drift(dt, 2, page === 'fate' ? 5 : 14, FIRE); if (page === 'start' && s.boards[0]) s.boards[0].zoom = 1.015 + 0.015 * Math.sin(t * 0.7) }
  }, [hooks, stage, page])

  const start = () => play.run(async (s: Script) => {
    const st = stage.current!, court = st.boards[0], deal = yeomDeal(), answers: YeomAnswer[] = [], said = new Set<string>(); let best: FaceCut | null = null, calm = 9
    setPage('hello'); sfx.gong(); await s.say('hello', 60); setPage('how'); await s.say('how', 60)
    for (let i = 0; i < deal.length; i++) {
      const q = deal[i]; tap.current = null; setNo(i); setAsk(q); setSeal(null); setUrge(false); setOpen(true); setPage('ask'); sfx.drum(); void st.to(court, { zoom: 1 + i * 0.03 }, 700)
      const log: Head[] = []; let said_: boolean | null = null, t0 = Infinity
      hooks.seen = (f) => { const a = f[0]; if (!a) return; const now = performance.now(); log.push({ t: now, turn: a.turn, nod: a.nod }); while (log.length && now - log[0].t > NOD_MS) log.shift(); const off = Math.abs(a.turn) + a.mood.blink; if (off < calm) { calm = off; best = keepCut(a) } if (now > t0 && said_ === null) said_ = nodOrShake(log) }
      // 단추는 질문이 뜨자마자 받는다. 고갯짓은 질문을 다 읽은 뒤부터
      let read = false; s.say(q.id, 0).then(() => { read = true }, () => {}); await s.until(() => read || tap.current !== null); log.length = 0; t0 = performance.now(); const done = () => said_ !== null || tap.current !== null
      // 못 읽었으면 아무 쪽으로도 치지 않는다 — 단추를 크게 알리고 기다리고, 끝내 없으면 처음으로
      if (!(await s.until(done, 6000))) { setUrge(true); s.shout('press'); if (!(await s.until(done, 40000))) { home(); return } setUrge(false) } hooks.seen = null
      const yes = (tap.current ?? said_) === true, sec = read ? (performance.now() - t0) / 1000 : 0, a = { id: q.id, yes, sec }; answers.push(a); setOpen(false); setSeal(yes ? 'yes' : 'no'); sfx.stamp(); st.jolt(0.8)
      const row = yeomResult([a]).rows[0], line = yes ? 'yes' : row.slow ? 'slow' : 'no'; if (row.weight) { st.burst(2, 40, FIRE, { y: -0.35, spread: 0.9, up: 0.5, fall: 0.2, size: 0.05, life: 2 }); sfx.hit() }
      void st.to(court, { heat: Math.min(2.4, court.heat + row.weight * 0.05) }, 500)
      if (said.has(line)) await s.wait(1100); else { said.add(line); await s.say(line, 200) }
    }
    const r = yeomResult(answers), face = best ?? (faces.current[0] ? keepCut(faces.current[0]) : court.cut!); setResult(r); setSeal(null); setWeight(0); setPage('weigh'); s.shout('weigh'); await s.wait(500)
    const box = { v: 0 }; let was = 0; const go = st.to(box, { v: r.total }, 1900, 'out'); const tick = window.setInterval(() => { const v = Math.round(box.v); setWeight(v); if (v !== was) { was = v; sfx.tick() } }, 60)
    try { await s.of(go) } finally { window.clearInterval(tick) } setWeight(r.total); sfx.gong(); await s.wait(900)
    const id = `yeom-${r.fate}` as const, fate = st.board(id, 'hell', 5).set({ live: false, alpha: 0, zoom: 2.4, heat: r.fate === 'hell' ? 1 : 0 }); fate.put(face)
    setPage('fate'); sfx.boom(); st.jolt(1.5); void st.to(fate, { alpha: 1 }, 350); void st.to(fate, { zoom: 1 }, 2400, 'inOut'); if (r.fate === 'heaven') st.burst(1, 90, ['#ffd1e0', '#ffffff', '#ffe08a'], { y: 0.5, spread: 1.2, fall: 0.3, size: 0.04 })
    await s.say(r.fate, 900)
    const pic = await s.of(st.compose(id, 'hell', face, INNER, r.fate === 'hell' ? [0.16, 0.26, 0.68, 0.42] : [0.1, 0.27, 0.8, 0.44]))
    await play.finish(s, '업보 명세서', (qr) => bill(r, pic, qr))
  })

  const say = (yes: boolean) => { if (open) { sfx.tap(); tap.current = yes } }
  return (
    <PlayFrame play={play} id="yeom" fit={fit}>
      {page === 'start' && <section className="fpy-start"><h1>염라</h1><p>업보 심사</p><button type="button" className="fp-btn" onClick={start}>심사 받기</button></section>}
      {page === 'hello' && <p className="fpy-ask">고개를 들라.</p>}
      {page === 'how' && <p className="fpy-ask">그런 적 있으면 끄덕이고<br />없으면 저어라.</p>}
      {page === 'ask' && ask && <><p className="fpy-ask" key={ask.id}><small>{no + 1} / {YEOM_COUNT}</small>{urge ? '단추를 눌러라' : ask.ask}</p>
        {seal && <b className="fpy-seal" data-yes={seal === 'yes' || undefined}>{seal === 'yes' ? '있다' : '없다'}</b>}
        <nav className="fpy-two" data-on={open || undefined} data-urge={urge || undefined}><button type="button" onClick={() => say(true)}>있다<small>끄덕끄덕</small></button><button type="button" onClick={() => say(false)}>없다<small>절레절레</small></button></nav></>}
      {page === 'weigh' && <section className="fpy-weigh"><small>네가 지은 죄의 무게</small><b>{weight}<i>근</i></b></section>}
      {page === 'fate' && result && <section className="fpy-fate"><h2>{result.title}</h2><p>{result.line}</p></section>}
    </PlayFrame>
  )
}

async function bill(r: YeomResult, pic: HTMLCanvasElement, qr: Qr | null) {
  const p = new Paper(), M = FONTS.myung
  p.mark('업보 명세서', 100, M, { gap: 14 }); p.rule(8, 12); p.row('심사일', today(), 22); p.row('심사관', '염라', 22, { gap: 12 })
  p.pic(pic, { tone: 160, frame: 6, gap: 16 }); p.box(r.title, 66, { font: M, weight: 400, align: 'center', gap: 14 }); p.text(r.read, 27, { lh: 1.5, gap: 18 })
  p.rule(4, 12); for (const x of r.rows) { p.row(x.weight ? x.sin : '죄 없음', `${x.weight}근`, 30, { font: M, weight: 400, gap: 0 }); p.text(x.ask, 21, { gap: 0 }); p.text(`${x.yes ? '있다' : '없다'} · ${x.sec < 0.05 ? '다 듣기도 전에 대답' : `${x.sec.toFixed(1)}초 만에 대답`}`, 21, { gap: 12 }) }
  p.rule(4, 10); p.row('합계', `${r.total}근`, 48, { font: M, weight: 400, gap: 14 })
  const pen = r.rows.filter((x) => x.penalty); if (pen.length) { p.text('벌', 36, { font: M, weight: 400, gap: 6 }); for (const x of pen) { const y = p.y; p.g.lineWidth = 3; p.g.strokeRect(L + 2, y + 6, 24, 24); p.text(x.penalty!, 27, { weight: 800, x: L + 42, width: INNER - 42, gap: 6 }) } p.y += 8 }
  await p.qr(qr, '재미로 하는 놀이예요'); p.snip('오려서 지갑에 넣기', 22)
  const top = p.y; p.y += 26; p.text('면죄부', 84, { font: M, weight: 400, align: 'center', lh: 1.2, gap: 6 }); p.text('이 표를 보여 주면', 26, { align: 'center' }); p.text('답장 늦은 것 한 번 봐준다', 32, { weight: 800, align: 'center', gap: 6 }); p.text('한 사람에게 한 번만. 복사하면 불가마', 21, { align: 'center', gap: 26 })
  const g = p.g; g.lineWidth = 6; g.strokeRect(L + 3, top, INNER - 6, p.y - top); g.lineWidth = 2; g.strokeRect(L + 12, top + 9, INNER - 24, p.y - top - 18); p.stamp('염라', R - 66, top + 66, { size: 32, font: M, tilt: 0.16, round: true }); p.y += 24
  return p.done()
}
