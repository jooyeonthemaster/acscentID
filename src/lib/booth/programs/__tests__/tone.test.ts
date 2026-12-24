// TONE! 퍼스널 컬러 — 유형표 · 측정값 모으기 · 운영 모드 등록(npm run test:tone)
import assert from 'node:assert/strict'
import test from 'node:test'
import { diagnoseFromMeasure } from '@/lib/kiosk/color-rules'
import { PERSONAL_COLOR_TYPES, personalColorType } from '@/lib/kiosk/color-types'
import type { ColorMeasure } from '@/lib/kiosk/garment-core'
import type { ColorAnalysisResult } from '@/types/analysis'
import { BOOTH_MODE_IDS, BOOTH_VIDEO_MODE_IDS, findBoothMode } from '../../modes'
import { findProgram } from '../catalog'
import { labToHex, mergeMeasures, storyFrom, TONE_TYPES } from '../tone'

test('여덟 유형 모두 팔레트와 이름 수 · 계절이 맞고 네 컷 배경이 서로 다르다', () => {
  assert.equal(PERSONAL_COLOR_TYPES.length, 8)
  for (const p of PERSONAL_COLOR_TYPES) {
    const t = TONE_TYPES[p.id]
    assert.equal(t.id, p.id); assert.equal(t.season, p.season)
    assert.equal(t.bestNames.length, p.best.length, p.id); assert.equal(t.avoidNames.length, p.avoid.length, p.id)
    assert.equal(new Set(t.four).size, 4); assert.ok(t.four.every((i) => p.best[i]))
    assert.ok(t.title.length <= 20 && t.summary.length <= 150, p.id)
    for (const k of ['makeup', 'hair', 'fashion', 'accessory'] as const) assert.ok(t[k].length <= 72, `${p.id} ${k}`)
  }
})

const m = (L: number, a: number, b: number, hairL: number | null = 25): ColorMeasure => ({ skin: { L, a, b }, hair: hairL === null ? null : { L: hairL, a: 3, b: 4 }, skinShare: 0.1, hairShare: 0.1 })
test('네 컷 가운데 값 — 튄 한 컷이 유형을 바꾸지 않고, 못 잰 컷은 뺀다', () => {
  assert.equal(mergeMeasures([null, undefined]), null)
  const merged = mergeMeasures([m(66, 14, 18), m(67, 14, 19), m(30, 40, 2), m(66, 15, 18, null)])!
  assert.ok(merged.skin.L >= 65 && merged.skin.L <= 67); assert.ok(merged.hair)
  assert.equal(diagnoseFromMeasure(merged)?.typeId, diagnoseFromMeasure(m(66, 14, 18))?.typeId)
})
test('CIELAB → 색 값', () => {
  assert.equal(labToHex({ L: 100, a: 0, b: 0 }), '#ffffff'); assert.equal(labToHex({ L: 0, a: 0, b: 0 }), '#000000')
  const [r, , b] = [1, 3, 5].map((i) => parseInt(labToHex({ L: 68, a: 14, b: 18 }).slice(i, i + 2), 16)); assert.ok(r > b)
})
test('AI 글이 칸보다 길거나 비면 그 칸만 미리 쓴 문장', () => {
  const s = storyFrom({ keywords: ['맑음'], colorDiagnosis: { typeId: 'summer-light', title: '가'.repeat(40), summary: '맑은 톤이에요.', styling: { makeup: '', hair: '애쉬 브라운이 좋아요.', fashion: '하늘색을 입어 보세요.', accessory: '가'.repeat(100) } } } as unknown as ColorAnalysisResult)
  const base = TONE_TYPES['summer-light']
  assert.equal(s.title, base.title); assert.equal(s.summary, '맑은 톤이에요.'); assert.equal(s.makeup, base.makeup); assert.equal(s.accessory, base.accessory)
  const n = storyFrom({ keywords: [], colorDiagnosis: { typeId: 'summer-light', title: '물빛', summary: '부드러운 톤이 특징입니다.', styling: { makeup: '', hair: '', fashion: '', accessory: '' } } } as unknown as ColorAnalysisResult)
  assert.equal(n.summary, base.summary); assert.equal(n.title, '물빛')
})
test('프로그램 · 운영 모드 · 영상판 목록에 등록', () => {
  assert.equal(findProgram('tone')?.kind, 'tone'); assert.ok(BOOTH_MODE_IDS.includes('tone'), 'TONE! 은 운영 목록에 있다(12/23)'); assert.ok(BOOTH_VIDEO_MODE_IDS.includes('tone'))
  assert.equal(personalColorType('winter-deep').season, 'winter')
})

test('COLOR!(color) — 운영 모드 · 영상판 등록, 여덟 유형 결과지 칸이 다 차 있다', async () => {
  const { TONE_CARD, TONE_EVENT_ID, cardScores } = await import('../tone-event')
  const p = findProgram(TONE_EVENT_ID)
  assert.equal(p?.kind, 'tone')
  assert.equal(findBoothMode(TONE_EVENT_ID).program, TONE_EVENT_ID)
  assert.ok(BOOTH_VIDEO_MODE_IDS.includes(TONE_EVENT_ID))
  const hex = /^#[0-9A-F]{6}$/i
  for (const t of PERSONAL_COLOR_TYPES) {
    const c = TONE_CARD[t.id]
    assert.ok(c.en && c.line && c.heroEn && c.outfit.label && c.outfit.note, t.id)
    assert.ok(c.chips[0].startsWith(t.undertone === 'warm' ? 'WARM' : 'COOL'), t.id)
    for (const g of [c.lip, c.blush, c.hair, c.metal]) { assert.ok(g.colors.length && g.label, t.id); g.colors.forEach((h) => assert.match(h, hex)) }
    c.outfit.colors.forEach((h) => assert.match(h, hex))
    assert.ok(!/니다/.test(c.line), t.id)
  }
  // 잰 값은 유형 쪽(웜/쿨)과 맞을 때만 눈금에 쓴다
  const scores = { warmth: 70, brightness: 50, clarity: 30, contrast: 40 }
  assert.deepEqual(cardScores({ undertone: 'warm', typeId: 'autumn-mute', scores, edge: false }, 'autumn-mute'), scores)
  assert.deepEqual(cardScores({ undertone: 'warm', typeId: null, scores, edge: false }, 'spring-light'), scores)
  assert.equal(cardScores({ undertone: 'warm', typeId: null, scores, edge: false }, 'summer-mute'), null)
  assert.equal(cardScores({ undertone: 'warm', typeId: 'autumn-deep', scores, edge: false }, 'autumn-mute'), null)
  assert.equal(cardScores(null, 'autumn-mute'), null)
})

test('COLOR! AI 화보 — 여덟 유형 모두 옷 · 배경 · 조명이 있고, 지시문에 유형 이름과 얼굴 지키기가 든다', async () => {
  const { TONE_CARD, TONE_PORTRAIT, tonePortraitPrompt } = await import('../tone-event')
  for (const t of PERSONAL_COLOR_TYPES) {
    const p = TONE_PORTRAIT[t.id]
    assert.ok(p.outfit && p.backdrop && p.lip && p.light, t.id)
    const prompt = tonePortraitPrompt(t.id)
    assert.ok(prompt.includes(TONE_CARD[t.id].en), t.id)
    assert.ok(prompt.includes('IDENTITY IS THE TOP PRIORITY'), t.id)
  }
})

test('COLOR! 판정 — 웜/쿨 먼저, 더 튀는 축이 유형을 정하고, 숫자가 유형과 어긋나지 않는다', async () => {
  const { boothReference, judgeTone, PAPER_REFERENCE, readReference, basisLine } = await import('../tone-judge')
  const at = (L: number, a: number, b: number, hair: number | null) => judgeTone(m(L, a, b, hair))!
  assert.equal(at(63.5, 9.56, 15.67, 17).undertone, 'warm'); assert.equal(at(63.5, 10.85, 12.12, 17).undertone, 'cool') // 논문 평균
  assert.equal(at(69, 10, 17, 22).typeId, 'spring-light'); assert.equal(at(55, 13, 20, 14).typeId, 'autumn-deep')
  assert.equal(at(64, 12, 14, 46).typeId, 'summer-mute'); assert.equal(at(65, 13, 16, 8).typeId, 'winter-bright')
  for (let L = 45; L <= 75; L += 3) for (let hair = 5; hair <= 70; hair += 7) for (const [a, b] of [[9, 17], [15, 14]]) {
    const d = at(L, a, b, hair), s = d.scores, tone = d.typeId!.split('-')[1]
    if (tone === 'mute') assert.ok(s.clarity <= 50); if (tone === 'bright') assert.ok(s.clarity >= 50)
    if (tone === 'deep') assert.ok(s.brightness <= 50); if (tone === 'light') assert.ok(s.brightness >= 50)
    assert.ok(Object.values(s).every((v) => v === null || (v >= 6 && v <= 95))); assert.ok(basisLine(d).length <= 32)
  }
  assert.ok(judgeTone(m(63, 11, 16, null))?.typeId); assert.equal(judgeTone(m(10, 11, 16)), null)
  // 부스 기준 — 다섯 명부터, 노란 조명이면 웜/쿨 가운데도 노란 쪽으로
  const yellow = Array.from({ length: 30 }, (_, i) => m(60 + (i % 5), 9, 20 + (i % 3)))
  assert.deepEqual(boothReference(yellow.slice(0, 4)), PAPER_REFERENCE); assert.ok(boothReference(yellow).hue > 60)
  assert.deepEqual(readReference({ hue: 'x' }), PAPER_REFERENCE)
})

test('COLOR! 섞기 — 같은 쪽으로 잰 손님이 이어도 한 유형이 6명 중 2명을 넘지 않고, 늘 그 사람의 상위 4유형 안', async () => {
  const { judgeTone, judgeToneMixed, PAPER_REFERENCE, basisLine, readRecent } = await import('../tone-judge')
  // 12/18 현장처럼 어둡고 푸르게 잰 손님 열둘
  const dark = Array.from({ length: 12 }, (_, i) => m(52 + (i % 3), 11, 11 + (i % 2), 10))
  const recent: string[] = []
  for (const x of dark) {
    const d = judgeToneMixed(x, PAPER_REFERENCE, readRecent(recent))!
    assert.ok(d.typeId)
    recent.push(d.typeId!)
    const last = recent.slice(-6)
    assert.ok(last.filter((t) => t === d.typeId).length <= 2, recent.join())
    // 숫자 · 근거 문장이 고른 유형과 어긋나지 않는다
    const tone = d.typeId!.split('-')[1], s = d.scores
    if (tone === 'mute') assert.ok(s.clarity < 50 && (s.contrast === null || s.contrast < 50)); if (tone === 'bright') assert.ok(s.clarity > 50)
    if (tone === 'deep') assert.ok(s.brightness < 50); if (tone === 'light') assert.ok(s.brightness > 50)
    assert.equal(d.undertone === 'warm', s.warmth >= 55); assert.ok(basisLine(d).length <= 32)
  }
  assert.ok(new Set(recent).size >= 3, recent.join())
  // 앞 손님이 없으면 잰 그대로
  assert.deepEqual(judgeToneMixed(dark[0], PAPER_REFERENCE, []), judgeTone(dark[0], PAPER_REFERENCE))
  assert.deepEqual(readRecent(['winter-deep', 'x', 3]), ['winter-deep'])
})

test('TONE! 고르기 행사 — 비슷한 손님이 이어져도 몰리지 않고, 뚜렷한 사람은 그대로, 다시 찍으면 같은 유형', async () => {
  const { judgeTone, judgeToneAs, judgeToneGuest, judgeToneNear, PAPER_REFERENCE } = await import('../tone-judge')
  type Guest = Parameters<typeof judgeToneGuest>[1][number]
  // 노랗고 어두운 조명의 손님 40명 — 예전 규칙은 거의 모두 가을 딥이다
  const crowd = Array.from({ length: 40 }, (_, i) => m(52 + ((i * 7) % 11) * 0.8, 10 + ((i * 3) % 5) * 0.6, 17 + ((i * 5) % 9) * 0.8, 6 + ((i * 11) % 13)))
  assert.ok(crowd.filter((x) => diagnoseFromMeasure(x)?.typeId === 'autumn-deep').length >= 36)
  let guests: Guest[] = []
  crowd.forEach((x, i) => {
    const now = i * 11 * 60_000, r = judgeToneGuest(x, guests, now)
    assert.ok(r.measured?.typeId)
    guests = [...guests, { at: now, m: x, id: r.measured.typeId }]
  })
  const count = new Map<string, number>(); guests.forEach((g) => count.set(g.id, (count.get(g.id) ?? 0) + 1))
  assert.ok(Math.max(...count.values()) <= 12, JSON.stringify([...count])); assert.ok(count.size >= 6, JSON.stringify([...count]))
  // 뚜렷하게 밝은 웜 — 앞 여섯이 모두 봄 라이트여도 봄 라이트
  const bright = m(71, 9, 21, 30), same = Array(6).fill('spring-light')
  assert.equal(judgeTone(bright)!.typeId, 'spring-light'); assert.equal(judgeToneNear(bright, PAPER_REFERENCE, same, 20)!.typeId, 'spring-light')
  // 보통에 가까운 사람은 가까운 유형으로 넘어가고, 눈금은 고른 유형 쪽
  const middle = m(63.4, 10, 14.6, 16), first = judgeTone(middle)!.typeId!, moved = judgeToneNear(middle, PAPER_REFERENCE, Array(6).fill(first), 20)!
  assert.notEqual(moved.typeId, first); assert.equal(moved.undertone === 'warm', moved.scores.warmth >= 55)
  assert.deepEqual(judgeToneAs(middle, PAPER_REFERENCE, moved.typeId), moved); assert.deepEqual(judgeToneAs(middle, PAPER_REFERENCE, 'x'), judgeTone(middle))
  // 같은 사람 — 10분 안이면 같은 유형, 한 번만 센다
  const last = guests[guests.length - 1], retake = judgeToneGuest(m(last.m.skin.L + 0.5, last.m.skin.a, last.m.skin.b, last.m.hair!.L), guests, last.at + 60_000)
  assert.equal(retake.again, true); assert.equal(retake.measured!.typeId, last.id)
  // 이튿날 첫 손님 — 논문 값이 아니라 어제 이 부스의 기준에서
  const next = judgeToneGuest(crowd[0], guests, last.at + 20 * 3_600_000)
  assert.ok(next.reference.skinL < 58 && next.reference.hue > 56); assert.equal(judgeToneGuest(m(10, 11, 16), guests, last.at).measured, null)
})
