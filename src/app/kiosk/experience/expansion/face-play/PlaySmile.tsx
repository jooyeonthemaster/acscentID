'use client'

// 「웃으면 짐」 — 링 위의 내 얼굴이 5초마다 이상해진다. 웃으면 체력이 깎이고, 40초를 버티면 챔피언.

import { useEffect, useRef, useState } from 'react'
import { mean, SMILE_CALM } from '@/lib/kiosk/expansion/face-play/common'
import { drain, HIDE_DRAIN, HIDE_SEC, MOVE_SEC, SMILE_MAX_SEC, SMILE_MOVES, smileResult, type SmileMove, type SmileResult } from '@/lib/kiosk/expansion/face-play/smile'
import type { Fit } from '../face-value/fv-fit'
import { keepCut, type FaceCut } from './fp-faces'
import { PlayFrame, usePlay, useSampleFace, type Script } from './fp-kit'
import type { Stage } from './fp-stage'
import { sfx } from './fp-sound'
import { BODY, FONTS, INNER, L, Paper, R, today, type Qr } from './fp-strip'

const KEY = 'fp-smile-record', POP = ['#ffe11a', '#ff3b1f', '#1ec8e8', '#ffffff']
const day = () => new Date().toDateString()
/** 오늘 기록 — 가장 오래 버틴 초와, 끝까지 버틴 사람 수 */
interface Best { sec: number; champs: number }
const readRecord = (): Best | null => { try { const v = JSON.parse(localStorage.getItem(KEY) ?? 'null'); return v?.day === day() ? { sec: v.sec, champs: v.champs ?? (v.sec >= SMILE_MAX_SEC ? 1 : 0) } : null } catch { return null } }
const dress = (s: Stage) => { s.board('smile-ring', 'comic', 1); s.warm(['smile-win', 'smile-lose']) }
interface Shot { t: number; cut: FaceCut; smile: number }

export default function PlaySmile({ fit }: { fit: Fit }) {
  const play = usePlay('smile', { people: 1, bg: '#1a0d08', fit, volume: 0.55, dress })
  const { stage, faces, page, setPage, hooks, home } = play
  useSampleFace(play)
  const [move, setMove] = useState<(typeof SMILE_MOVES)[number] | null>(null)
  const [record, setRecord] = useState<Best | null>(readRecord)
  const [hurt, setHurt] = useState(false)
  const [hide, setHide] = useState(false)
  const [result, setResult] = useState<SmileResult | null>(null)
  const bar = useRef<HTMLElement>(null), clock = useRef<HTMLElement>(null)

  useEffect(() => {
    hooks.frame = (_dt, t) => {
      const b = stage.current?.boards[0]; if (!b || page !== 'start') return
      // 첫 화면에서도 얼굴이 계속 바뀐다
      const k = (t % 2.6) / 2.6, m = SMILE_MOVES[Math.floor(t / 2.6) % 6].id; b.warp = { [m]: Math.min(1, Math.sin(k * Math.PI) * 1.6) }; b.zoom = 1.06 + 0.03 * Math.sin(t * 2)
    }
  }, [hooks, stage, page])

  const start = () => play.run(async (s: Script) => {
    const st = stage.current!, ring = st.boards[0], old = readRecord(); ring.warp = {}; setHurt(false); setHide(false); setMove(null)
    setPage('hello'); void st.to(ring, { zoom: 1.5 }, 900); sfx.boom(); await s.say('hello', 100)
    setPage('calm'); const base: number[] = []; hooks.seen = (f) => { if (f[0]) base.push(f[0].mood.smile) }; await s.say('calm', 900); hooks.seen = null
    const calm = Math.min(SMILE_CALM, mean(base.slice(-12))), shots: Shot[] = [], now = { k: 0 }; let hp = 1, last = performance.now(), keepAt = 0, gone = 0, foul = false, shaky: number | null = null, id: SmileMove = 'eyes', t0 = last
    await s.say('fight', 0); sfx.ring(1); setPage('fight'); t0 = last = performance.now(); void st.to(ring, { zoom: 1.3 }, 600)
    hooks.seen = (f) => {
      const t = performance.now(), dt = Math.min(0.2, (t - last) / 1000), a = f[0]; last = t; if (hp <= 0) return
      const show = () => { if (bar.current) { bar.current.style.transform = `scaleX(${hp})`; bar.current.dataset.low = hp < 0.35 ? '1' : '' } }
      // 얼굴을 가리면 웃음을 못 잰다 — 가리는 동안에도 깎는다
      if (!a) { gone += dt; if (gone > HIDE_SEC) { if (gone - dt <= HIDE_SEC) s.shout('hide'); hp = Math.max(0, hp - HIDE_DRAIN * dt); foul = hp <= 0; setHide(true); setHurt(true); show() } return } gone = 0; setHide(false)
      const d = drain(a.mood.smile, calm); hp = Math.max(0, hp - d * dt); if (d) { st.jolt(Math.min(0.8, d * 0.5)); if (shaky === null) { shaky = (t - t0) / 1000; s.shout('shaky') } } setHurt(d > 0)
      show()
      if (t - keepAt > 300 || hp <= 0) { keepAt = t; shots.push({ t: (t - t0) / 1000, cut: keepCut(a), smile: a.mood.smile }); if (shots.length > 14) shots.shift() }
    }
    const tick = window.setInterval(() => { if (clock.current) clock.current.textContent = ((performance.now() - t0) / 1000).toFixed(1); ring.warp = { [id]: now.k } }, 33)
    try {
      for (const m of SMILE_MOVES) {
        if (hp <= 0) break
        id = m.id; now.k = 0; setMove(m); sfx.hit(); st.jolt(0.8); if (m.id === 'eyes' || shaky === null || performance.now() - t0 - shaky * 1000 > 1500) s.shout(m.id); void st.to(now, { k: 1 }, 700, 'back')
        const end = t0 + (SMILE_MOVES.indexOf(m) + 1) * MOVE_SEC * 1000; await s.until(() => hp <= 0 || performance.now() >= end - 250); if (hp > 0) { void st.to(now, { k: 0 }, 220); await s.wait(Math.max(0, end - performance.now())) }
      }
    } finally { window.clearInterval(tick) }
    hooks.seen = null; setHide(false); const sec = Math.min(SMILE_MAX_SEC, (performance.now() - t0) / 1000), warpAt = { [id]: Math.max(0.6, now.k) }, r = smileResult(hp > 0 ? SMILE_MAX_SEC : sec, shaky, old?.sec ?? null, foul), lastShot = shots.at(-1)?.cut ?? (faces.current[0] ? keepCut(faces.current[0]) : ring.cut!)
    if (!r.clear) ring.warp = warpAt; ring.live = false; ring.put(lastShot); setResult(r); setPage('hit'); sfx.boom(); sfx.shutter(); st.jolt(2); st.burst(0, 60, POP, { spread: 1.2, size: 0.05 }); void st.to(ring, { zoom: 2 }, 260); await s.say(r.clear ? 'clear' : foul ? 'foul' : 'ko', 200)
    // 가린 게 아니라 가 버린 손님이면 빈자리에 종이를 뽑지 않는다
    if (foul && !(await s.until(() => faces.current.length > 0, 4000))) { home(); return }
    const art = r.clear ? 'smile-win' : 'smile-lose', end = st.board(art, 'comic', 5).set({ live: false, x: 1.2, zoom: 1.3, fy: 0.1 }); end.put(lastShot); setPage('end'); sfx.whoosh(); void st.to(end, { x: 0 }, 350, 'in'); await s.wait(360); sfx.slap(); st.jolt(1.4); void st.to(end, { zoom: 1.06 }, 2600, 'inOut'); st.burst(0, 110, POP, { y: 0.6, spread: 1.3, size: 0.045 })
    const champs = (old?.champs ?? 0) + (r.clear ? 1 : 0); if (r.best || r.clear) { const mine = { sec: Math.max(r.sec, old?.sec ?? 0), champs }; try { localStorage.setItem(KEY, JSON.stringify({ day: day(), ...mine })) } catch { /* 저장이 막힌 기기 */ } setRecord(mine) }
    if (r.best) await s.say('record', 1600); else await s.wait(2800)
    // 무너지기까지 두 컷 — 2초 전과 마지막
    const tail = shots.slice(-7), two = tail.length < 2 ? [] : [tail[0], tail.at(-1)!], pic = await s.of(st.compose(art, 'comic', lastShot, INNER, [0.02, 0.1, 0.96, 0.62])), blow = r.clear ? null : await s.of(st.compose('smile-ring', 'comic', lastShot, INNER, [0.1, 0.2, 0.8, 0.42], { warp: warpAt }))
    await play.finish(s, '경기 기록지', (qr) => sheet(r, r.best ? r.sec : old?.sec ?? null, champs, pic, blow, two, qr))
  })

  return (
    <PlayFrame play={play} id="smile" fit={fit}>
      {page === 'start' && <section className="fps-start"><h1>웃으면 짐</h1><p>{record === null ? '40초 버티면 챔피언' : record.champs ? `오늘 챔피언 ${record.champs}명` : `오늘 최고 기록 ${record.sec.toFixed(1)}초`}</p><button type="button" className="fp-btn" onClick={start}>도전하기</button></section>}
      {page === 'hello' && <p className="fps-shout">도전자 입장!</p>}
      {page === 'calm' && <p className="fps-shout">무표정 준비</p>}
      {page === 'fight' && <><header className="fps-hud" data-hurt={hurt || undefined}><div><b>체력</b><span><i ref={bar} /></span></div><em><b ref={clock}>0.0</b>초</em></header>{hide ? <p className="fps-move" data-foul key="foul">가리면 반칙!</p> : move && <p className="fps-move" key={move.id}>{move.name}</p>}</>}
      {page === 'hit' && <p className="fps-ko">{result?.clear ? '성공!' : result?.foul ? '반칙!' : '웃었다!'}</p>}
      {page === 'end' && result && <section className="fps-end"><b>{result.sec.toFixed(1)}<i>초</i></b><h2>{result.rank}</h2><p>{result.say}</p></section>}
    </PlayFrame>
  )
}

async function sheet(r: SmileResult, record: number | null, champs: number, pic: HTMLCanvasElement, blow: HTMLCanvasElement | null, two: Shot[], qr: Qr | null) {
  const p = new Paper(), H = FONTS.han, g = p.g
  p.mark('웃으면 짐', 120, H, { gap: 12 }); p.box('공식 경기 기록지', 32, { font: H, weight: 400, align: 'center', gap: 12 }); p.row('경기', today(), 22, { gap: 10 })
  p.pic(pic, { tone: 170, frame: 6, gap: 14 }); p.text('버틴 시간', 26, { weight: 800, gap: -4 }); p.text(`${r.sec.toFixed(1)}초`, 128, { font: H, weight: 400, lh: 1.08, gap: 0 }); p.bar(r.sec / SMILE_MAX_SEC, { h: 26, gap: 14 })
  p.text(r.rank, 56, { font: H, weight: 400, lh: 1.2, gap: 4 }); p.text(r.say, 28, { weight: 700, lh: 1.42, gap: 16 })
  if (two.length > 1) {
    p.rule(6, 12); p.text(r.clear ? '마지막 2초' : '무너지기까지', 40, { font: H, weight: 400, gap: 10 }); const w = (INNER - 10) / 2, end = two.at(-1)!.t, top = p.y; let y = top
    two.forEach((s, i) => { p.y = top; p.pic(s.cut.canvas, { x: L + (i % 2) * (w + 10), width: w, tone: 170, frame: 4, gap: 4 }); g.font = `800 23px ${BODY}`; const left = end - s.t; g.fillText(left < 0.05 ? (r.clear ? '끝' : r.foul ? '가리기 직전' : '웃음') : `${left.toFixed(1)}초 전`, L + (i % 2) * (w + 10) + 4, p.y); y = Math.max(y, p.y + 42) }); p.y = y
  }
  if (blow) { p.rule(6, 12); p.text(r.foul ? '가린 순간' : '결정타', 26, { weight: 800, gap: -2 }); p.text(r.move, 52, { font: H, weight: 400, lh: 1.2, gap: 10 }); p.pic(blow, { tone: 170, frame: 6, gap: 14 }) }
  p.rule(4, 10); if (r.shaky !== null) p.row('첫 위기', `${r.shaky.toFixed(1)}초`, 26, { weight: 800 }); if (record !== null) p.row('오늘 최고 기록', `${record.toFixed(1)}초`, 26, { weight: 800 })
  if (r.clear) p.row('오늘 챔피언', `${champs}번째`, 26, { weight: 800 })
  if (r.best) p.stamp('신기록', R - 110, 620, { size: 46, tilt: 0.16, fill: true })
  await p.qr(qr, '웃음은 입꼬리로 쟀어요'); return p.done()
}
