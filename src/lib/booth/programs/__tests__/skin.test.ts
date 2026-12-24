// SKIN! AI 스킨케어 분석 — 답 규칙(점수 · 루틴), 실패 대비 결과, AI 응답 읽기(얼굴 없음 · 루틴 검사 · 점수 섞기). npm run test:skin
import { eventKey } from '@/lib/booth/event-key'
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { fallbackReport, inStepOrder, ruleRoutine, ruleScores, ruleTip, scoreWord, SKIN_CONCERNS, SKIN_HEADLINE, SKIN_METRICS, SKIN_TYPE, titleItem, type SkinConcern, type SkinFeel } from '../skin'
import { parseSkinResponse } from '../skin-analysis'
import { frameHead, headFit, visibleBox } from '../face-fit'
import { findProgram, PROGRAM_IDS } from '../catalog'
import { BOOTH_MODE_IDS, BOOTH_VIDEO_MODE_IDS, PICK_MODE, PICK_PROGRAMS } from '../../modes'
import { printerTroubleText } from '../../../photobooth/printer-check'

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

test('실패 대비 결과 — 막대 옆 말이 결과지와 같은 기준', () => {
  for (const feel of FEELS) for (const c of SKIN_CONCERNS) {
    const r = fallbackReport(feel, [c.id])
    for (const m of SKIN_METRICS) assert.equal(r.metrics[m.id].note, scoreWord(r.metrics[m.id].score))
  }
})

test('결과지 제목 — 한 항목으로 쏠리지 않고, 손님이 신경 쓰인다고 한 항목은 제목이 되지 않는다', () => {
  const pairs: SkinConcern[][] = [[], ...SKIN_CONCERNS.map((c) => [c.id]), ...SKIN_CONCERNS.flatMap((a, i) => SKIN_CONCERNS.slice(i + 1).map((b) => [a.id, b.id]))]
  const worry = { dry: 'moisture', oil: 'oil', pore: 'texture', red: 'calm', dull: 'tone', line: '' } as const
  const count = new Map<string | null, number>()
  for (const feel of FEELS) for (const concerns of pairs) {
    const item = titleItem(fallbackReport(feel, concerns))
    count.set(item, (count.get(item) ?? 0) + 1)
    for (const c of concerns) assert.notEqual(item, worry[c], `${feel} ${concerns}`)
    if (feel === 'tight') assert.notEqual(item, 'moisture')
    if (feel === 'oily') assert.notEqual(item, 'oil')
  }
  assert.ok(Math.max(...count.values()) <= FEELS.length * pairs.length * 0.4, JSON.stringify([...count]))
  const low = fallbackReport('calm', [])
  for (const m of SKIN_METRICS) low.metrics[m.id].score = 60
  assert.equal(titleItem({ ...low, score: 60 }), null)
  // 피부 타입과 반대되는 이름은 건너뛰고 다음 항목으로 — 촉촉(Dewy) · 건성, 편안(Calm) · 민감, 균형(Balanced) · 지성
  const of = (skinType: string, first: (typeof SKIN_METRICS)[number]['id']) => titleItem({ score: 70, skinType, metrics: { ...low.metrics, tone: { score: 74, note: '' }, [first]: { score: 90, note: '' } } })
  assert.equal(of('중성', 'moisture'), 'moisture')
  assert.equal(of('민감성 건성', 'moisture'), 'tone')
  assert.equal(of('민감성 건성', 'calm'), 'tone')
  assert.equal(of('유분 많은 지성', 'oil'), 'tone')
})

test('루틴 차례 — 답으로 만든 루틴은 이미 바르는 차례', () => {
  for (const feel of FEELS) for (const a of SKIN_CONCERNS) for (const b of SKIN_CONCERNS) {
    const r = ruleRoutine(feel, [a.id, b.id])
    for (const steps of [r.am, r.pm]) assert.deepEqual(inStepOrder(steps.map((id) => ({ id }))).map((s) => s.id), steps)
  }
})

test('AI 응답 — 뒤섞어 답해도 바르는 차례로(글은 제 단계를 따라간다)', () => {
  const raw = JSON.stringify({
    headline: '맑은 피부', summary: '전체적으로 고르게 보여요.',
    am: ['cleanse', 'moisturize', 'essence', 'toner', 'sunscreen'].map((id) => ({ id, tip: `${id} 바르기` })),
    pm: ['cleanse', 'moisturize', 'eye', 'soothe'].map((id) => ({ id })),
  })
  const r = parseSkinResponse(raw, 'calm', [])!
  assert.deepEqual(r.am.map((s) => s.id), ['cleanse', 'toner', 'essence', 'moisturize', 'sunscreen'])
  assert.equal(r.am[2].tip, 'essence 바르기')
  assert.deepEqual(r.pm.map((s) => s.id), ['cleanse', 'soothe', 'eye', 'moisturize'])
})

test('AI 응답 — 결과지 말은 한 줄에 다 들어가는 것만, 길면 가운데서 자르지 않고 미리 쓴 말로', () => {
  const answer = (long: boolean) => JSON.stringify({
    headline: long ? '이마와 코는 반짝이고 볼은 섬세한 보습이 필요한 상태' : '볼은 목마르고 T존은 반짝', skinType: long ? '수분이 많이 부족한 민감 복합성' : '수분 부족 복합성',
    summary: '전체 톤이 맑고 고르게 보여요. ' + (long ? '볼과 입가가 건조해 보여서 자극이 적은 수분 케어를 여러 번 얇게 겹쳐 발라 주면 훨씬 편안해질 거예요. 저녁에는 진정 케어까지 챙기고, 아침에는 자외선 차단을 꼼꼼히 발라 주면 맑은 톤이 오래 이어질 거예요.' : ''),
    line: long ? '전체 톤이 맑고 고르게 보이니 볼과 입가에 수분을 여러 번 얇게 겹쳐 발라 보세요.' : '톤이 맑으니 볼에 수분만 더해 보세요.',
    metrics: { moisture: { score: 40, note: long ? '볼과 입가가 많이 건조해 보여요' : '볼이 건조해요' }, tone: { score: 90, note: '맑아요' } },
    tip: long ? '세안하고 물기가 남아 있을 때 토너와 에센스를 두 번 얇게 겹쳐 발라 보세요.' : '세안 뒤 바로 보습해요.',
  })
  const kept = parseSkinResponse(answer(false), 'both', [])!
  assert.deepEqual([kept.headline, kept.skinType, kept.line, kept.tip, kept.metrics.moisture.note], ['볼은 목마르고 T존은 반짝', '수분 부족 복합성', '톤이 맑으니 볼에 수분만 더해 보세요.', '세안 뒤 바로 보습해요.', '볼이 건조해요'])
  const r = parseSkinResponse(answer(true), 'both', [])!
  assert.deepEqual([r.headline, r.skinType, r.line, r.tip, r.metrics.moisture.note], [SKIN_HEADLINE.both, SKIN_TYPE.both, '톤이 고르니 수분부터 챙겨 보세요.', ruleTip('both', []), ''])
  assert.ok(r.summary.length <= 140 && r.summary.endsWith('.'))
  // AI 가 line 을 빠뜨려도 · AI 없이 답으로만 만들어도 한 줄이 있다
  assert.equal(parseSkinResponse(JSON.stringify({ headline: '맑은 피부', summary: '고르게 보여요.' }), 'tight', ['dry'])!.line, '붉은기가 적으니 수분부터 챙겨 보세요.')
  for (const feel of FEELS) for (const c of SKIN_CONCERNS) assert.match(fallbackReport(feel, [c.id]).line, /^답을 보니 .{2,8}부터 챙기면 좋아요\.$/)
  assert.equal(fallbackReport('calm', []).line, '답을 보니 지금처럼 순하게 챙기면 좋아요.')
})

test('AI 응답 — 어린이에게는 답과 상관없이 순한 단계만', () => {
  const answer = (calm: number) => JSON.stringify({ child: true, headline: '맑은 피부', summary: '고르게 보여요.', metrics: { calm: { score: calm } }, am: ['cleanse', 'toner', 'eye', 'sunscreen'].map((id) => ({ id })), pm: ['cleanse', 'exfoliate', 'eye', 'mask'].map((id) => ({ id })) })
  const steps = (r: ReturnType<typeof parseSkinResponse>) => [r!.am, r!.pm].map((s) => s.map((x) => x.id))
  assert.deepEqual(steps(parseSkinResponse(answer(85), 'both', ['pore', 'line'])), [['cleanse', 'moisturize', 'sunscreen'], ['cleanse', 'moisturize', 'lip']])
  assert.deepEqual(steps(parseSkinResponse(answer(40), 'tight', ['red'])), [['cleanse', 'moisturize', 'sunscreen'], ['cleanse', 'soothe', 'moisturize']])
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

test('AI 응답 — 각질 케어는 저녁에만, 붉은기가 있으면 진정 케어로', () => {
  const ids = (list: string[]) => list.map((id) => ({ id, tip: '부드럽게 해요' }))
  const answer = (calm: number, pm = ['cleanse', 'toner', 'exfoliate', 'moisturize']) => JSON.stringify({
    headline: '결을 다듬을 피부', summary: '전체적으로 고르게 보여요.', metrics: { calm: { score: calm } },
    am: ids(['cleanse', 'exfoliate', 'toner', 'moisturize', 'sunscreen']), pm: ids(pm),
  })
  const steps = (r: ReturnType<typeof parseSkinResponse>) => ({ am: r!.am.map((s) => s.id), pm: r!.pm.map((s) => s.id) })
  assert.deepEqual(steps(parseSkinResponse(answer(84), 'calm', ['pore'])), { am: ['cleanse', 'toner', 'moisturize', 'sunscreen'], pm: ['cleanse', 'toner', 'exfoliate', 'moisturize'] })
  // 고민으로 골랐거나, 고르지 않았어도 사진에서 붉으면
  for (const r of [parseSkinResponse(answer(84), 'calm', ['red']), parseSkinResponse(answer(40), 'oily', ['pore'])]) {
    assert.deepEqual(steps(r).pm, ['cleanse', 'toner', 'soothe', 'moisturize'])
    assert.doesNotMatch(r!.pm[2].tip, /부드럽게 해요/)
  }
  // 진정 케어가 이미 있으면 한 번만 · 저녁 루틴이 깨져 규칙 루틴으로 갈 때도 마찬가지
  assert.deepEqual(steps(parseSkinResponse(answer(84, ['cleanse', 'exfoliate', 'soothe', 'moisturize']), 'calm', ['red'])).pm, ['cleanse', 'soothe', 'moisturize'])
  assert.ok(!steps(parseSkinResponse(answer(40, ['toner']), 'oily', ['pore'])).pm.includes('exfoliate'))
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

/** 얼굴 점 — 이마 위(top) · 턱(chin) · 가운데(cx) · 광대 너비(w), 칸 기준 비율 */
const face = (top: number, chin: number, cx = 0.5, w = 0.3) => {
  const m = Array.from({ length: 478 }, () => ({ x: cx, y: (top + chin) / 2 }))
  m[10] = { x: cx, y: top }; m[152] = { x: cx, y: chin }; m[234] = { x: cx - w / 2, y: m[0].y }; m[454] = { x: cx + w / 2, y: m[0].y }
  return m
}

test('자동 촬영 — 키가 달라 위아래로 치우쳐도 다 들어오면 찍고, 머리나 턱이 잘리면 뒤로', () => {
  assert.equal(headFit(face(0.06, 0.28)), 'ok') // 키 큰 손님
  assert.equal(headFit(face(0.7, 0.92)), 'ok') // 키 작은 손님
  assert.equal(headFit(face(0.01, 0.23)), 'back')
  assert.equal(headFit(face(0.8, 1.02)), 'back')
  assert.equal(headFit(face(0.3, 0.6, 0.08)), 'side')
  assert.equal(headFit(face(0.1, 0.95, 0.5, 1)), 'back')
})

test('자동 촬영 — 보이는 칸: 캐논(3:2) · 웹캠(16:9)을 3:4 로 자른 가운데', () => {
  assert.deepEqual(visibleBox(960, 640, 3 / 4), { x: 240, y: 0, w: 480, h: 640 })
  assert.deepEqual(visibleBox(1920, 1080, 3 / 4), { x: 555, y: 0, w: 810, h: 1080 })
  assert.deepEqual(visibleBox(300, 800, 3 / 4), { x: 0, y: 200, w: 300, h: 400 })
  assert.deepEqual(visibleBox(960, 640, NaN), { x: 0, y: 0, w: 960, h: 640 })
})

test('자동 촬영 — 멀리 선 얼굴은 당겨 자르고, 이미 큰 얼굴은 그대로', () => {
  const m = face(0.4, 0.62), f = frameHead(m, 0.5, 2) // 1m 앞
  const head = (0.62 - (0.4 - 0.22 * 0.32)) / f.s
  assert.ok(Math.abs(head - 0.5) < 0.01)
  assert.ok(f.x >= 0 && f.x + f.s <= 1 && f.y >= 0 && f.y + f.s <= 1)
  assert.equal(frameHead(face(0.2, 0.7), 0.5, 2).s, 1)
  assert.equal(frameHead(face(0.5, 0.55), 0.5, 2).s, 0.5) // 2배까지만
  const tall = frameHead(face(0.03, 0.25), 0.5, 2)
  assert.equal(tall.y, 0) // 카메라 끝에서 멈춘다
  assert.ok(0.25 < tall.y + tall.s)
})

test('셋 중 고르기 — 운영 모드에 있고, 고를 프로그램이 모두 있다', () => {
  assert.ok(BOOTH_MODE_IDS.includes(PICK_MODE))
  assert.deepEqual(PICK_PROGRAMS.map((id) => findProgram(id)?.wordmark), ['TONE!', 'SKIN!', 'IDOL!'])
})

test('프린터 확인 — 인화지 없음 · 꺼짐은 알리고, 모르는 상태는 막지 않는다', () => {
  const at = (state: string, detail: string | null = null) => printerTroubleText({ state, detail })
  assert.equal(at('ok', 'DS-RX1'), null)
  assert.equal(at('error', 'DS-RX1 · 용지 없음'), '인화지가 떨어졌어요')
  assert.equal(at('error', 'DS-RX1 · 용지 걸림'), '인화지가 걸렸어요')
  assert.equal(at('offline', 'DS-RX1'), '프린터가 꺼져 있어요')
  assert.equal(at('error', '상태를 읽지 못함: timeout'), null)
  assert.equal(printerTroubleText(null), null)
})

test('행사 전용 키 — 고르기 행사는 제 키만 쓰고, 없으면 다른 키를 빌리지 않는다', () => {
  const saved = process.env.OPENROUTER_JEIU_API_KEY
  try {
    delete process.env.OPENROUTER_JEIU_API_KEY
    assert.equal(eventKey(PICK_MODE), '')
    process.env.OPENROUTER_JEIU_API_KEY = 'test-key-never-sent'
    assert.equal(eventKey(PICK_MODE), 'test-key-never-sent')
    assert.equal(eventKey(undefined), null)
    assert.equal(eventKey('robot'), null)
  } finally {
    if (saved === undefined) delete process.env.OPENROUTER_JEIU_API_KEY
    else process.env.OPENROUTER_JEIU_API_KEY = saved
  }
})
