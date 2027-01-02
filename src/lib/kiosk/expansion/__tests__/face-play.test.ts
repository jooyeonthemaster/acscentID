// 얼굴 놀이(studio-face-play) 다섯 — 규칙이 끝까지 말로 채워지는지 · 목소리 줄과 파일이 있는지 · 고갯짓 판별
// 돌리는 법: docs/kiosk-face-play.md
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { nodOrShake, type Head } from '@/app/kiosk/experience/expansion/face-play/fp-nod'
import { ACT_COUNT, ACT_SCENES, actDeal, actNow, actResult, cutOf, takeOf } from '../face-play/act'
import { CALM, FACE_PLAYS, type Mood } from '../face-play/common'
import { DUO_ROUNDS, DUO_TIES, duoResult } from '../face-play/duo'
import { LIE_CASES, LIE_COUNT, lieDeal, lieResult, shaken, shakeOf, type LieRow, type LieSample } from '../face-play/lie'
import { drain, SMILE_MAX_SEC, SMILE_MOVES, smileResult } from '../face-play/smile'
import { PLAY_VOICE } from '../face-play/voice-lines'
import { YEOM_ASKS, YEOM_COUNT, yeomDeal, yeomResult } from '../face-play/yeom'
import { EXPANSION_IDS, EXPANSION_META } from '../types'

const mood = (v: Partial<Mood>): Mood => ({ ...CALM, ...v })
const wave = (key: 'nod' | 'turn', amp: number, n = 30): Head[] => Array.from({ length: n }, (_, i) => ({ t: i * 40, turn: 0, nod: 0.38, [key]: (key === 'nod' ? 0.38 : 0) + Math.sin(i / 3) * amp }))

test('등록 · 그림 · 목소리 파일', () => {
  assert.ok(EXPANSION_IDS.includes('face-play')); assert.ok(existsSync(`public${EXPANSION_META['face-play'].hero}`))
  for (const { id } of FACE_PLAYS) for (const line of Object.keys(PLAY_VOICE[id].lines)) assert.ok(existsSync(`public/assets/kiosk-expansion/face-play/voice/${id}-${line}.mp3`), `${id}-${line}`)
})

test('발연기 — 무표정은 떨어지고, 시킨 표정은 붙는다. 로또는 웃으면 들킨다', () => {
  const [wed, atm, lotto] = ACT_SCENES, log = (m: Mood) => Array.from({ length: 90 }, (_, i) => ({ t: i / 30, mood: i < 15 ? CALM : m }))
  assert.equal(cutOf(takeOf(wed, log(CALM), CALM)).line, 'cut-none')
  assert.ok(cutOf(takeOf(wed, log(mood({ smile: 0.8, browUp: 0.3 })), CALM)).ok); assert.ok(!cutOf(takeOf(wed, log(mood({ smile: 0.8, browUp: 0 })), mood({ browUp: 0.1 }))).ok, '웃기만 하면 반쪽')
  // 활짝 웃으면 눈썹 값이 저절로 내려간다 — 그만큼 돌려주고, 조금만 올려도 붙는다
  assert.ok(cutOf(takeOf(wed, log(mood({ smile: 0.79, browUp: 0.1 })), mood({ browUp: 0.14 }))).ok)
  // 평소에도 웃는 얼굴(0.6)도 더 웃으면 붙는다
  assert.ok(cutOf(takeOf(wed, log(mood({ smile: 0.88, browUp: 0.1 })), mood({ smile: 0.6 }))).ok)
  assert.equal(takeOf(wed, log(mood({ smile: 0.8 })), mood({ browUp: 0.1 })).why, '눈썹이 안 올라갔어'); assert.equal(takeOf(lotto, log(mood({ smile: 0.6 })).slice(20), CALM).why, '웃다가 들켰어')
  assert.ok(cutOf(takeOf(atm, log(mood({ jaw: 0.6, browUp: 0.45, wide: 0.15 })), CALM)).ok)
  assert.ok(actNow(lotto, mood({ smile: 0.6 }), CALM) < 0.1); assert.ok(actNow(lotto, CALM, CALM) >= 0.62)
  // 새 장면 셋 — 시킨 표정이면 붙고, 무표정이면 떨어지고, 까닭이 나온다
  for (const [id, hit, why] of [['spicy', { pucker: 0.95 }, '입술을 더 내밀어야 해'], ['pudding', { knit: CALM.knit + 0.35 }, '눈썹이 덜 모였어'], ['train', { droop: 0.4 }, '입꼬리가 덜 내려갔어']] as const) { const sc = ACT_SCENES.find((s) => s.id === id)!; assert.ok(cutOf(takeOf(sc, log(mood(hit)), mood({ pucker: id === 'spicy' ? 0.3 : 0 }))).ok, id); const flat = takeOf(sc, log(CALM), CALM); assert.equal(cutOf(flat).line, 'cut-none'); assert.equal(flat.why, why) }
  // 이어서 하면 앞 판에 없던 셋이 나온다
  for (let i = 0; i < 20; i++) { const a = actDeal().map((s) => s.id), b = actDeal(a).map((s) => s.id); assert.equal(new Set([...a, ...b]).size, ACT_COUNT * 2) }
  for (const m of [CALM, mood({ smile: 1, jaw: 1, browUp: 1, wide: 1 })]) { const r = actResult(ACT_SCENES.map((s) => takeOf(s, log(m), CALM))); assert.equal(r.judges.length, 3); assert.ok(r.cast.role && r.judges.every((j) => j.say && j.score >= 1 && j.score <= 10)); for (const t of r.takes) assert.ok(PLAY_VOICE.act.lines[cutOf(t).line]) }
})

test('둘이 얼마 — 딱 맞으면 가장 높은 패, 아무도 안 하면 낮은 패', () => {
  const like = (score: number) => ({ id: 'alike' as const, name: '얼굴 닮음', score, note: '-' })
  for (const { id } of DUO_TIES) {
    const best = duoResult(id, DUO_ROUNDS.map((r) => ({ id: r.id, a: r.id === 'stare' ? null : 1, b: r.id === 'stare' ? null : 1 })), like(100)), worst = duoResult(id, DUO_ROUNDS.map((r) => ({ id: r.id, a: r.id === 'stare' ? 0.2 : null, b: r.id === 'stare' ? 6.9 : null })), like(30))
    assert.equal(best.hand.hand, '삼팔광땡'); assert.equal(worst.hand.hand, '망통'); assert.equal(best.tips.length >= 2, true)
  }
})

test('염라 — 다섯 질문이 겹치지 않고, 세 곳이 모두 나온다', () => {
  for (let i = 0; i < 200; i++) assert.equal(new Set(yeomDeal().map((q) => q.id)).size, YEOM_COUNT)
  const all = (yes: boolean, sec = 1) => yeomResult(YEOM_ASKS.slice(0, 5).map((q) => ({ id: q.id, yes, sec })))
  assert.equal(all(true).fate, 'hell'); assert.equal(all(false).fate, 'heaven'); assert.equal(all(false, 5).fate, 'wait'); assert.ok(all(false, 5).rows.every((r) => r.slow && r.weight === 4))
})

test('고갯짓 — 끄덕임 · 젓기 · 가만히 · 한 번 돌아보기', () => {
  const once = (key: 'nod' | 'turn', amp: number, hold: number): Head[] => Array.from({ length: 50 }, (_, i) => { const t = i * 40, k = Math.max(0, Math.min(1, t / 250, (500 + hold - t) / 250)); return { t, turn: 0, nod: 0.38, [key]: (key === 'nod' ? 0.38 : 0) + k * amp } })
  for (const hold of [0, 300, 900]) { assert.equal(nodOrShake(once('nod', 0.12, hold)), null, '단추를 한 번 내려다본 것은 대답이 아니다'); assert.equal(nodOrShake(once('turn', 0.45, hold)), null, '친구를 한 번 본 것은 대답이 아니다') }
  assert.equal(nodOrShake(wave('nod', 0.03)), true, '작게 끄덕여도 읽는다'); assert.equal(nodOrShake(wave('turn', 0.13)), false)
  assert.equal(nodOrShake(wave('nod', 0.07)), true); assert.equal(nodOrShake(wave('turn', 0.3)), false); assert.equal(nodOrShake(wave('nod', 0.008)), null); assert.equal(nodOrShake(wave('turn', 0.03)), null)
  assert.equal(nodOrShake(Array.from({ length: 30 }, (_, i) => ({ t: i * 40, nod: 0.38, turn: Math.min(0.5, i * 0.03) }))), null, '한쪽으로 돌아보기만 한 것은 대답이 아니다')
})

test('웃으면 짐 — 평소 입매로는 안 깎이고, 활짝 웃으면 1초 남짓에 끝난다. 웃상도 가만히 있으면 안 깎인다', () => {
  assert.equal(drain(0.1, 0.05), 0); assert.ok(drain(0.85, 0) > 0.7 && drain(0.85, 0) < 1)
  for (const calm of [0.3, 0.45, 0.63, 0.7]) { assert.equal(drain(calm, calm), 0); assert.equal(drain(calm + 0.05, calm), 0); assert.ok(drain(0.9, calm) > 0.3, String(calm)) }
  const foul = smileResult(12, null, null, true); assert.ok(foul.foul && !foul.best && !foul.clear)
  assert.ok(smileResult(SMILE_MAX_SEC, null, null).clear); assert.ok(!smileResult(12, 3, 20).best); assert.ok(smileResult(21, 3, 20).best)
  for (let s = 0; s <= SMILE_MAX_SEC; s += 0.5) { const r = smileResult(s, null, null); assert.ok(r.rank && r.say && SMILE_MOVES.some((m) => m.name === r.move)) }
})

test('취조실 — 네 질문끼리 견준다: 고르면 무혐의, 하나만 튀면 수상함. 말을 길게 하는 것만으로는 안 튄다', () => {
  const log = (f: (i: number) => Partial<LieSample> & { m?: Partial<Mood> }): LieSample[] => Array.from({ length: 140 }, (_, i) => { const { m, ...x } = f(i); return { t: i / 30, turn: 0, tilt: 0, ...x, mood: mood(m ?? {}) } })
  const base = shakeOf(log(() => ({}))), still = shaken(shakeOf(log(() => ({}))), base), wild = shaken(shakeOf(log((i) => ({ turn: Math.sin(i / 3) * 0.4, m: { blink: i % 20 < 5 ? 0.8 : 0, press: i % 14 < 7 ? 0.5 : 0, gaze: i % 10 < 5 ? 0.4 : 0 } }))), base)
  assert.ok(still < 30, String(still)); assert.ok(wild >= 55, String(wild))
  const row = (shake: number): LieRow => ({ ask: '-', shake, blinks: 0, part: null, what: '-' }), end = (...v: number[]) => lieResult(v.map(row))
  assert.equal(end(still, still, still, still).stamp, '무혐의'); assert.equal(end(40, 41, 39, 42).stamp, '무혐의', '늘 많이 움직이는 사람도 고르면 무혐의'); assert.equal(end(8, 16, 7, 9).stamp, '재조사'); assert.equal(end(6, 59, 7, 53).stamp, '재조사', '둘이 바빴으면 「이 질문에서만」이라고 하지 않는다'); assert.equal(end(7, 46, 6, 60).stamp, '재조사', '둘째도 바빴으면 다른 질문을 조용히 넘겼다고 하지 않는다'); const r = end(6, 8, wild, 7); assert.equal(r.stamp, '수상함'); assert.equal(r.top, 2)
  const talk = shakeOf(log((i) => ({ m: { press: i % 14 < 7 ? 0.25 : 0 } }))); assert.ok(shaken(talk, talk) < 10, '평소에도 말하는 얼굴로 잰다')
  for (const c of LIE_CASES) { assert.equal(c.asks.length, 8); assert.equal(new Set(lieDeal(c).map((q) => q.id)).size, LIE_COUNT); for (const q of c.asks) assert.ok(PLAY_VOICE.lie.lines[q.id]) }
})
