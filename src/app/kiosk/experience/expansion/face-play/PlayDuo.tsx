'use client'

// 「둘이 얼마」 — 둘이 화투 두 장이 된다. 같이 웃기 · 마주 보기 · 눈싸움을 하고, 두 장을 맞부딪혀 족보를 받는다.

import { useEffect, useRef, useState } from 'react'
import { alike, DUO_ROUNDS, DUO_TIES, duoResult, duoScore, type DuoResult, type DuoRound, type DuoRoundId, type DuoTie } from '@/lib/kiosk/expansion/face-play/duo'
import { smileRoom, SMILE_CALM } from '@/lib/kiosk/expansion/face-play/common'
import type { Fit } from '../face-value/fv-fit'
import { keepCut, type FaceCut, type Seen } from './fp-faces'
import { loadActing, loadSamples, PlayFrame, usePlay, useSampleFace, type Script } from './fp-kit'
import type { Board, Stage } from './fp-stage'
import { sfx } from './fp-sound'
import { BODY, FONTS, L, Paper, today, W, type Qr } from './fp-strip'

const LIMIT: Record<DuoRoundId, number> = { smile: 4, look: 5, stare: 7 }
const DO: Record<DuoRoundId, string> = { smile: '시작하면 같이 웃어요', look: '고개 돌려 서로 봐요', stare: '먼저 눈 감으면 져요' }
const NOW: Record<DuoRoundId, string> = { smile: '지금 웃어요!', look: '지금 마주 봐요!', stare: '눈 감지 마요!' }
const SEAT = [{ x: -0.232, y: 0.03, w: 0.435, rot: 0.03 }, { x: 0.232, y: 0.03, w: 0.435, rot: -0.03 }] as const
const PETAL = ['#f6efe0', '#e8432a', '#f0a822']
/** 화투 두 벌 — 선비와 아씨는 성별이 보여서, 해와 달을 따로 둔다. 첫 화면에서 바꾼다 */
const DECKS = [['duo-c', 'duo-d'], ['duo-a', 'duo-b']] as const
/** 놀이하는 동안 카드 속 얼굴을 당겨 보는 배율 — 해와 달은 얼굴이 이미 커서 조금만 */
const NEAR = [[1.25, 1.45], [2, 2]] as const
const deal = (s: Stage, deck: number) => DECKS[deck].map((id, i) => s.board(id, 'hwatu', 1 + i).set({ cover: false, slot: i, ...SEAT[i] }))
const dress = (s: Stage) => { s.board('duo-mat', 'hwatu', 0); deal(s, 0); s.warm([...DECKS[1]]) }

export default function PlayDuo({ fit }: { fit: Fit }) {
  const play = usePlay('duo', { people: 2, bg: '#5d0a12', fit, volume: 0.5, dress })
  const { stage, faces, page, setPage, hooks, count, home } = play
  useSampleFace(play, [0, 1])
  const [deck, setDeck] = useState(0)
  const [no, setNo] = useState(0)
  const [go, setGo] = useState(false)
  const [marks, setMarks] = useState<[string, string]>(['', ''])
  const [note, setNote] = useState('')
  const [offer, setOffer] = useState(false)
  const [result, setResult] = useState<DuoResult | null>(null)
  const alone = useRef(false)

  useEffect(() => {
    hooks.frame = (dt, t) => {
      const s = stage.current; if (!s) return
      if (page === 'start' || page === 'pair') { s.drift(dt, 1, 3, PETAL); const [, a, b] = s.boards; if (a && b) { a.set({ rot: SEAT[0].rot + Math.sin(t * 1.1) * 0.02, y: SEAT[0].y + Math.sin(t * 1.5) * 0.008 }); b.set({ rot: SEAT[1].rot + Math.sin(t * 1.1 + 1.4) * 0.02, y: SEAT[1].y + Math.sin(t * 1.5 + 2) * 0.008 }) } }
    }
  }, [hooks, stage, page])

  /** 첫 화면에서 다른 벌로 — 끼워 둔 얼굴은 그대로 옮긴다 */
  const swap = () => {
    const st = stage.current; if (!st) return
    const old = st.boards.slice(1, 3), next = 1 - deck; sfx.slap(); const cards = deal(st, next)
    cards.forEach((c, i) => { c.put(old[i].cut); c.flip = 1; void st.to(c, { flip: 0 }, 260, 'out') }); old.forEach((b) => st.drop(b)); setDeck(next)
  }

  const start = (tie: DuoTie) => play.run(async (s: Script) => {
    const st = stage.current!, cards = [st.boards[1], st.boards[2]] as [Board, Board]
    alone.current = false; setOffer(true); setPage('pair'); cards.forEach((c, i) => void st.to(c, { near: NEAR[deck][i] }, 900, 'inOut')); await s.say('hello')
    if (faces.current.length < 2) { s.shout('one'); const at = performance.now(); while (faces.current.length < 2 && !alone.current) { await s.wait(80); if (performance.now() - at > 45000) { home(); return } } }
    // 짝이 없으면 가상 얼굴이 짝이 된다
    const sample = alone.current ? (await s.of(loadSamples())) : null, me = alone.current ? (faces.current[0]?.slot ?? 0) : -1, acting = alone.current ? await s.of(loadActing((1 - me) as 0 | 1)) : null
    if (sample) cards[1 - me].set({ live: false }).put(sample[1 - me] ?? sample[0])
    const who = (f: Seen[], i: number) => (sample ? (i === me ? f[0] : undefined) : f.find((x) => x.slot === i))
    const own = (f: Seen[]) => { if (sample && f[0]) cards[me].slot = f[0].slot }
    await s.wait(300)
    const calmA = [0, 0], first: (FaceCut | null)[] = [null, null]; for (const i of [0, 1]) { const f = who(faces.current, i); calmA[i] = Math.min(SMILE_CALM, f?.mood.smile ?? 0); first[i] = f ? keepCut(f) : sample ? keepCut(cards[i].cut!) : null }
    const best: (FaceCut | null)[] = [...first], rounds: DuoRound[] = []
    for (let r = 0; r < DUO_ROUNDS.length; r++) {
      const { id } = DUO_ROUNDS[r]; setNo(r); setGo(false); setMarks(['', '']); setNote(''); setPage('round'); sfx.slap(); st.jolt(0.35)
      await s.say(id, 60); await s.say('go', 0); sfx.drum(); setGo(true)
      const t0 = performance.now(), hit: [number | null, number | null] = [null, null], fake = id === 'stare' ? 3 + Math.random() * 4.5 : 0.5 + Math.random() * 1.6, open = [0, 0]
      const mark = (i: 0 | 1, t: number) => { hit[i] = t; sfx.ring(i ? 1.25 : 1); setMarks((m) => { const n = [...m] as [string, string]; n[i] = `${t.toFixed(1)}초`; return n }); const c = cards[i]; if (acting && i !== me) { c.put(acting[r]); if (id === 'smile') best[i] = acting[r] ?? best[i] } c.w = 0.47; void st.to(c, { w: SEAT[i].w }, 420, 'back') }
      hooks.seen = (f) => {
        own(f); const t = (performance.now() - t0) / 1000
        for (const i of [0, 1] as const) {
          if (hit[i] !== null) continue
          const x = who(f, i); if (!x) continue
          if (id === 'smile') { if (x.mood.smile > calmA[i] + smileRoom(calmA[i], 0.5) * 0.56) { mark(i, t); best[i] = keepCut(x) } }
          else if (id === 'look') { if ((i === 0 ? x.turn : -x.turn) > 0.26) mark(i, t) }
          // 이미 감고 있던 눈은 세지 않는다 — 한 번 뜬 뒤부터
          else if (x.mood.blink < 0.35) open[i] = 1; else if (open[i] && x.mood.blink > 0.52) mark(i, t)
        }
      }
      await s.until(() => { const t = (performance.now() - t0) / 1000; if (sample && hit[1 - me] === null && t > fake && fake < LIMIT[id]) mark((1 - me) as 0 | 1, t); return hit[0] !== null && hit[1] !== null }, LIMIT[id] * 1000)
      hooks.seen = own; const round: DuoRound = { id, a: hit[0], b: hit[1] }; rounds.push(round); const sc = duoScore(round)
      setGo(false); setMarks([hit[0] === null ? (id === 'stare' ? '버팀' : '못 함') : `${hit[0].toFixed(1)}초`, hit[1] === null ? (id === 'stare' ? '버팀' : '못 함') : `${hit[1].toFixed(1)}초`]); setNote(sc.note)
      if (sc.score > 70) { sfx.good(); await s.say('ok', 500) } else { sfx.bad(); await s.wait(1500) }
      if (sample) cards[1 - me].put(sample[1 - me] ?? sample[0])
    }
    // 패 까기 — 가운데서 섞다가, 벌리고, 맞부딪힌다
    const [fa, fb] = [0, 1].map((i) => best[i] ?? cards[i].cut!) as [FaceCut, FaceCut], res = duoResult(tie, rounds, alike((first[0] ?? fa).marks, (first[1] ?? fb).marks)); setResult(res)
    hooks.seen = null; setPage('open'); cards.forEach((c) => { c.live = false; void st.to(c, { near: 1 }, 240, 'inOut') }); sfx.whoosh()
    await Promise.all(cards.map((c, i) => st.to(c, { x: i ? 0.03 : -0.03, y: 0.05, rot: i ? 0.05 : -0.05, w: 0.5 }, 260, 'inOut'))); s.shout('open')
    for (let k = 0; k < 5; k++) { const far = k % 2 ? 1 : -1; await Promise.all(cards.map((c, i) => st.to(c, { x: (i ? far : -far) * 0.17, rot: (i ? far : -far) * 0.12 }, 130, 'out'))); sfx.tick(); await Promise.all(cards.map((c, i) => st.to(c, { x: (i ? 1 : -1) * 0.02, rot: (i ? 1 : -1) * 0.03 }, 130, 'in'))); await s.wait(10) }
    await s.of(Promise.all(cards.map((c, i) => st.to(c, { x: i ? 0.8 : -0.8, rot: i ? -0.4 : 0.4 }, 260, 'out')))); cards[0].put(fa); cards[1].put(fb); sfx.whoosh()
    await Promise.all(cards.map((c, i) => st.to(c, { x: i ? 0.235 : -0.235, rot: i ? 0.07 : -0.07, y: 0.2, w: 0.46 }, 300, 'in')));
    sfx.slap(); sfx.boom(); st.jolt(2); st.burst(1, 110, PETAL, { y: 0.2, spread: 1.3, fall: 0.35, size: 0.045, life: 5 }); setPage('hand')
    await s.say(res.total >= 70 ? 'high' : res.total >= 50 ? 'mid' : 'low', 2600)
    const a = await s.of(st.compose(DECKS[deck][0], 'hwatu', fa, 232)), b = await s.of(st.compose(DECKS[deck][1], 'hwatu', fb, 232))
    await play.finish(s, '궁합 결과지', (qr) => ticket(res, rounds, a, b, qr))
  })

  const round = DUO_ROUNDS[no]
  return (
    <PlayFrame play={play} id="duo" fit={fit}>
      {page === 'start' && <section className="fpd-start"><h1>둘이 얼마</h1><button type="button" className="fpd-swap" onClick={swap}>그림 바꾸기</button><p>둘이 무슨 사이예요?</p><nav>{DUO_TIES.map((t) => <button type="button" key={t.id} className="fp-btn" onClick={() => start(t.id)}>{t.name}</button>)}</nav></section>}
      {page === 'pair' && <><header className="fpd-head"><h2>{count < 2 ? '둘이 나란히 서세요' : '좋아요, 둘이네요'}</h2></header>{offer && count < 2 && <button type="button" className="fp-btn fpd-alone" onClick={() => { sfx.tap(); alone.current = true; setOffer(false) }}>가상 짝과 해 보기</button>}</>}
      {page === 'round' && <><header className="fpd-head" key={no}><small>{no + 1} / 3</small><h2>{round.title}</h2></header>
        {marks.map((m, i) => m && <b className="fpd-mark" data-side={i} key={`${i}${m}`}>{m}</b>)}
        <p className="fpd-note" data-on={go || undefined}>{note || (go ? NOW : DO)[round.id]}{go && <i style={{ animationDuration: `${LIMIT[round.id]}s` }} />}</p></>}
      {page === 'hand' && result && <section className="fpd-hand"><h2>{result.hand.hand}</h2><small>{result.hand.rank} · {result.total}점</small><p>{result.hand.title}</p></section>}
    </PlayFrame>
  )
}

async function ticket(r: DuoResult, rounds: DuoRound[], a: HTMLCanvasElement, b: HTMLCanvasElement, qr: Qr | null) {
  const p = new Paper(), g = p.g, S = FONTS.song
  p.mark('둘이 얼마', 120, S, { gap: 14 }); p.rule(8, 12); p.row(DUO_TIES.find((t) => t.id === r.tie)!.name, today(), 22, { gap: 10 })
  p.box(r.hand.hand, 92, { font: S, weight: 400, align: 'center', pad: 20, gap: 12 }); p.text(r.hand.rank, 25, { align: 'center', gap: 12 })
  p.text(r.hand.title, 42, { font: S, weight: 400, lh: 1.24, gap: 10 }); p.text(r.hand.read, 26, { lh: 1.5, gap: 18 })
  p.rule(4, 14); for (const s of r.scores) { p.row(s.name, `${s.score}점`, 26, { weight: 800, gap: 0 }); p.bar(s.score / 100, { gap: 6 }); p.text(s.note, 21, { gap: 12 }) }
  p.row('합계', `${r.total}점`, 38, { weight: 900, gap: 12 }); await p.qr(qr, '놀이로 매긴 점수예요. 싸우지 마세요')
  p.snip('여기를 잘라 내고, 반으로 찢어서 나눠 가져요', 16)
  const top = p.y, half = W / 2, w = half - L - 14, tall = Math.max(...[a, b].map((c) => Math.round((c.height * w) / c.width))), sec = (v: number | null, no_: string) => (v === null ? no_ : `${v.toFixed(1)}초`); let end = top
  ;[a, b].forEach((c, i) => {
    const x = i ? half + 14 : L; p.y = top; p.pic(c, { x, width: w, tone: 165, frame: 5, gap: 10 }); p.y = top + tall + 10
    p.text(i ? '오른쪽 사람' : '왼쪽 사람', 30, { font: S, weight: 400, x, width: w, gap: 6 })
    for (const q of rounds) { const v = sec(i ? q.b : q.a, q.id === 'stare' ? '버팀' : '못 함'); g.font = `500 21px ${BODY}`; g.fillText({ smile: '웃기', look: '마주 보기', stare: '눈 뜨고' }[q.id], x, p.y); g.font = `800 23px ${BODY}`; g.textAlign = 'right'; g.fillText(v, x + w, p.y - 1); g.textAlign = 'left'; p.y += 33 }
    p.y += 8; g.fillRect(x, p.y, w, 3); p.y += 12; p.text('지킬 것', 21, { x, width: w, gap: 2 }); p.text(r.tips[i], 26, { weight: 800, x, width: w, lh: 1.36, gap: 14 }); p.text(r.hand.hand, 40, { font: S, weight: 400, x, width: w }); end = Math.max(end, p.y)
  })
  for (let y = top - 6; y < end + 10; y += 15) g.fillRect(half - 1.5, y, 3, 8)
  p.y = end + 24; return p.done()
}
