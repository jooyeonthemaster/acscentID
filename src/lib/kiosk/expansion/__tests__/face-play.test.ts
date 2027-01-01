// 얼굴 놀이(studio-face-play) 다섯 — 규칙이 끝까지 말로 채워지는지 · 목소리 줄과 파일이 있는지 · 고갯짓 판별
// 돌리는 법: docs/kiosk-face-play.md
import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { test } from 'node:test'
import { nodOrShake, type Head } from '@/app/kiosk/experience/expansion/face-play/fp-nod'
import { ACT_SCENES, actNow, actResult, cutOf, takeOf } from '../face-play/act'
import { CALM, FACE_PLAYS, type Mood } from '../face-play/common'
import { DUO_ROUNDS, DUO_TIES, duoResult } from '../face-play/duo'
import { LIE_CASES, lieResult, shaken, shakeOf, type LieSample } from '../face-play/lie'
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
  assert.ok(cutOf(takeOf(wed, log(mood({ smile: 0.8, browUp: 0.3 })), CALM)).ok); assert.ok(!cutOf(takeOf(wed, log(mood({ smile: 0.8 })), CALM)).ok, '웃기만 하면 반쪽')
  assert.ok(cutOf(takeOf(atm, log(mood({ jaw: 0.6, browUp: 0.45, wide: 0.15 })), CALM)).ok)
  assert.ok(actNow(lotto, mood({ smile: 0.6 }), CALM) < 0.1); assert.ok(actNow(lotto, CALM, CALM) >= 0.62)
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
  assert.equal(nodOrShake(wave('nod', 0.07)), true); assert.equal(nodOrShake(wave('turn', 0.3)), false); assert.equal(nodOrShake(wave('nod', 0.008)), null); assert.equal(nodOrShake(wave('turn', 0.03)), null)
  assert.equal(nodOrShake(Array.from({ length: 30 }, (_, i) => ({ t: i * 40, nod: 0.38, turn: Math.min(0.5, i * 0.03) }))), null, '한쪽으로 돌아보기만 한 것은 대답이 아니다')
})

test('웃으면 짐 — 평소 입매로는 안 깎이고, 활짝 웃으면 1초 안에 끝난다', () => {
  assert.equal(drain(0.1, 0.05), 0); assert.ok(drain(0.85, 0) > 1)
  assert.ok(smileResult(SMILE_MAX_SEC, null, null).clear); assert.ok(!smileResult(12, 3, 20).best); assert.ok(smileResult(21, 3, 20).best)
  for (let s = 0; s <= SMILE_MAX_SEC; s += 0.5) { const r = smileResult(s, null, null); assert.ok(r.rank && r.say && SMILE_MOVES.some((m) => m.name === r.move)) }
})

test('취조실 — 가만히 있으면 무혐의, 많이 흔들리면 수상함', () => {
  const log = (f: (i: number) => Partial<LieSample> & { m?: Partial<Mood> }): LieSample[] => Array.from({ length: 140 }, (_, i) => { const { m, ...x } = f(i); return { t: i / 30, turn: 0, tilt: 0, ...x, mood: mood(m ?? {}) } })
  const base = shakeOf(log(() => ({}))), still = shaken(shakeOf(log(() => ({}))), base), wild = shaken(shakeOf(log((i) => ({ turn: Math.sin(i / 3) * 0.4, m: { blink: i % 20 < 5 ? 0.8 : 0, press: i % 14 < 7 ? 0.5 : 0, gaze: i % 10 < 5 ? 0.4 : 0 } }))), base)
  assert.ok(still < 30, String(still)); assert.ok(wild >= 55, String(wild))
  const row = (shake: number) => ({ ask: '-', shake, blinks: 0, what: '-' }); assert.equal(lieResult([row(still)]).stamp, '무혐의'); assert.equal(lieResult([row(5), row(wild)]).stamp, '수상함')
  for (const c of LIE_CASES) { assert.equal(c.asks.length, 4); for (const q of c.asks) assert.ok(PLAY_VOICE.lie.lines[q.id]) }
})
