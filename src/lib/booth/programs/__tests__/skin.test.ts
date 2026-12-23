// SKIN! AI 스킨케어 분석 — 답 규칙(점수 · 루틴), 실패 대비 결과, AI 응답 읽기(얼굴 없음 · 루틴 검사 · 점수 섞기). npm run test:skin
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fallbackReport, ruleRoutine, ruleScores, SKIN_METRICS, type SkinFeel } from '../skin'
import { parseSkinResponse } from '../skin-analysis'
import { findProgram, PROGRAM_IDS } from '../catalog'
import { BOOTH_VIDEO_MODE_IDS } from '../../modes'

const FEELS: SkinFeel[] = ['tight', 'oily', 'both', 'calm']

test('SKIN! 은 포토부스 프로그램 · 늘 영상판', () => {
  assert.ok(PROGRAM_IDS.includes('skin'))
  assert.equal(findProgram('skin')?.kind, 'skin')
  assert.ok(BOOTH_VIDEO_MODE_IDS.includes('skin'))
  assert.ok(BOOTH_VIDEO_MODE_IDS.includes('idol-makeup'))
})

test('규칙 루틴 — 아침은 세안으로 시작해 자외선 차단으로 끝, 저녁엔 자외선 차단 없음, 다섯 단계까지', () => {
  for (const feel of FEELS) for (const concerns of [[], ['red'], ['line', 'dull'], ['pore', 'dry']] as const) {
    const { am, pm } = ruleRoutine(feel, [...concerns])
    assert.equal(am[0], 'cleanse'); assert.equal(am.at(-1), 'sunscreen'); assert.ok(am.length >= 3 && am.length <= 5)
    assert.equal(pm[0], 'cleanse'); assert.ok(!pm.includes('sunscreen')); assert.ok(pm.length >= 3 && pm.length <= 5)
  }
  assert.ok(ruleRoutine('calm', ['red']).pm.includes('soothe'))
})

test('규칙 점수 — 다섯 항목 모두 30~96', () => {
  for (const feel of FEELS) {
    const s = ruleScores(feel, ['dry', 'pore'])
    for (const m of SKIN_METRICS) assert.ok(s[m.id] >= 30 && s[m.id] <= 96, `${feel} ${m.id} ${s[m.id]}`)
  }
  assert.ok(ruleScores('tight', ['dry']).moisture < ruleScores('calm', []).moisture)
})

test('실패 대비 결과 — 조사(을/를)가 맞고 사진 분석이 아님을 표시', () => {
  for (const feel of FEELS) {
    const r = fallbackReport(feel, ['dull'])
    assert.equal(r.photo, false)
    assert.ok(r.headline && r.skinType && r.tip)
  }
  assert.match(fallbackReport('tight', ['dry']).summary, /수분감을 먼저/)
  // 가장 낮은 항목이 무엇이든 조사가 맞다 — 「유분 밸런스」만 받침이 없다
  for (const feel of FEELS) for (const c of [[], ['red', 'dull'], ['oil', 'pore']] as const) assert.match(fallbackReport(feel, [...c]).summary, /(수분감을|유분 밸런스를|피부결 · 모공을|톤 균일을|진정을) 먼저/)
})

test('AI 응답 — 얼굴이 없으면 null', () => {
  assert.equal(parseSkinResponse('{"faceFound": false}', 'calm', []), null)
})

test('AI 응답 — 점수는 답 규칙과 반씩 섞고, 잘못된 루틴은 규칙 루틴으로', () => {
  const raw = JSON.stringify({
    faceFound: true, headline: '촉촉함을 채울 피부', summary: '볼 쪽이 조금 건조해 보여요.', skinType: '수분 부족 복합성', tip: '세안 뒤 바로 보습해요.',
    metrics: { moisture: { score: 100, note: '조금 부족' }, oil: { score: 70 }, texture: { score: 'x' }, tone: { score: 60 }, calm: { score: 10 } },
    am: [{ id: 'toner' }, { id: 'moisturize' }, { id: 'sunscreen' }],
    pm: [{ id: 'cleanse' }, { id: 'sunscreen' }, { id: 'toner', tip: '닦지 말고 두드려요' }, { id: 'moisturize' }],
  })
  const r = parseSkinResponse(raw, 'both', ['dry'])!
  const rule = ruleScores('both', ['dry'])
  assert.equal(r.metrics.moisture.score, Math.round((96 + rule.moisture) / 2))
  assert.equal(r.metrics.calm.score, Math.round((30 + rule.calm) / 2))
  assert.equal(r.metrics.texture.score, rule.texture)
  assert.deepEqual(r.am.map((s) => s.id), ruleRoutine('both', ['dry']).am)
  assert.deepEqual(r.pm.map((s) => s.id), ['cleanse', 'toner', 'moisturize'])
  assert.equal(r.pm[1].tip, '닦지 말고 두드려요')
  assert.equal(r.photo, true)
})

test('AI 응답 — 아침 여섯 단계면 자외선 차단을 남기고 다섯으로', () => {
  const raw = JSON.stringify({
    headline: '맑은 피부', summary: '전체적으로 고르게 보여요.',
    am: ['cleanse', 'toner', 'essence', 'eye', 'moisturize', 'sunscreen'].map((id) => ({ id })),
    pm: ['cleanse', 'toner', 'moisturize'].map((id) => ({ id })),
  })
  const r = parseSkinResponse(raw, 'calm', [])!
  assert.deepEqual(r.am.map((s) => s.id), ['cleanse', 'toner', 'essence', 'eye', 'sunscreen'])
})
