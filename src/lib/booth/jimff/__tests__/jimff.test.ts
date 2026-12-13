import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPressGate, keyIdOf, keyLabel, matchesRemote, primaryKeyLabel } from '../remote'
import { AWARD_REVIEW_MAX, FALLBACK_AWARDS, fallbackAward, parseAward, seasonOn } from '../awards'
import { AI_REV, DEFAULT_JIMFF_SETTINGS, effectiveFrame, frameNotice, normalizeJimffSettings, poseAt, withCuts, withFrame } from '../settings'

const remote = DEFAULT_JIMFF_SETTINGS.remote

test('기본 리모컨 키 — 스페이스 · 클리커 · 셔터 리모컨', () => {
  for (const code of ['Space', 'PageDown', 'PageUp', 'ArrowRight', 'ArrowLeft', 'KeyB', 'Period', 'Enter']) {
    assert.equal(matchesRemote({ code, key: '' }, remote), true, code)
  }
  // 볼륨 키는 code 가 비어 key 로만 오는 브라우저가 있다
  assert.equal(matchesRemote({ code: '', key: 'AudioVolumeUp' }, remote), true)
  assert.equal(matchesRemote({ code: 'KeyA', key: 'a' }, remote), false)
})

test('묶음을 끄면 그 키는 받지 않는다', () => {
  const off = { ...remote, clicker: false }
  assert.equal(matchesRemote({ code: 'PageDown' }, off), false)
  assert.equal(matchesRemote({ code: 'Space' }, off), true)
})

test('배운 키는 묶음이 다 꺼져도 받는다', () => {
  const learned = { space: false, clicker: false, shutter: false, learned: ['F8'] }
  assert.equal(matchesRemote({ code: 'F8', key: 'F8' }, learned), true)
  assert.equal(matchesRemote({ code: 'Space' }, learned), false)
  assert.equal(primaryKeyLabel(learned), 'F8')
})

test('0.8초 안의 두 번째 누름은 무시', () => {
  const gate = createPressGate(800)
  assert.equal(gate(1000), true)
  assert.equal(gate(1500), false)
  assert.equal(gate(1799), false)
  assert.equal(gate(1800), true)
})

test('키 이름', () => {
  assert.equal(keyIdOf({ code: 'KeyB', key: 'b' }), 'KeyB')
  assert.equal(keyIdOf({ code: '', key: 'AudioVolumeUp' }), 'AudioVolumeUp')
  assert.equal(keyLabel('KeyB'), 'B')
  assert.equal(keyLabel('Space'), 'SPACE')
  assert.equal(keyLabel('AudioVolumeUp'), '볼륨 업')
})

test('설정 정리 — 범위 밖 · 이상한 값은 기본으로', () => {
  const s = normalizeJimffSettings({ cuts: 9, firstSec: -3, poses: ['  브이 ', '', '브이', 7], rotation: 45, frame: 'Z', paperLeft: 372.4 })
  assert.equal(s.cuts, 4)
  assert.equal(s.firstSec, 1)
  assert.deepEqual(s.poses, ['브이'])
  assert.equal(s.rotation, DEFAULT_JIMFF_SETTINGS.rotation)
  assert.equal(s.frame, 'B')
  assert.equal(s.paperLeft, 372)
  assert.deepEqual(normalizeJimffSettings(null), DEFAULT_JIMFF_SETTINGS)
})

test('컷 수 ↔ 인화 틀 맞추기', () => {
  const s = DEFAULT_JIMFF_SETTINGS
  assert.equal(withCuts(s, 1).frame, 'A')
  assert.equal(withCuts({ ...s, frame: 'C', cuts: 1 }, 1).frame, 'C')
  assert.equal(withCuts({ ...s, frame: 'A', cuts: 1 }, 4).frame, 'B')
  assert.equal(withFrame(s, 'C').cuts, 1)
  assert.equal(withFrame({ ...s, cuts: 1, frame: 'A' }, 'B').cuts, 4)
  // 어긋난 값(저장소를 직접 고친 경우)은 실제 인화 틀을 바꾸고 알린다
  assert.equal(effectiveFrame({ cuts: 4, frame: 'A' }), 'B')
  assert.equal(effectiveFrame({ cuts: 1, frame: 'B' }), 'A')
  assert.ok(frameNotice({ cuts: 4, frame: 'A' }))
  assert.ok(frameNotice({ cuts: 2, frame: 'B' }))
  assert.equal(frameNotice({ cuts: 4, frame: 'B' }), null)
})

test('포즈는 차례로, 모자라면 처음부터', () => {
  assert.equal(poseAt(['브이', '손하트'], 0), '브이')
  assert.equal(poseAt(['브이', '손하트'], 3), '손하트')
  assert.equal(poseAt([], 0), '')
})

test('AI 시상식 시즌 — 한국 시간 2027-01-01 부터 신년, 설정으로 고정', () => {
  assert.equal(seasonOn(Date.parse('2026-12-23T10:00:00+09:00')), 'xmas')
  assert.equal(seasonOn(Date.parse('2026-12-31T23:59:00+09:00')), 'xmas')
  // UTC 로는 아직 12/31 이지만 한국은 1/1
  assert.equal(seasonOn(Date.parse('2026-12-31T15:30:00Z')), 'newyear')
  assert.equal(seasonOn(Date.parse('2027-01-30T12:00:00+09:00')), 'newyear')
  assert.equal(seasonOn(Date.parse('2026-12-23T10:00:00+09:00'), 'newyear'), 'newyear')
  assert.equal(seasonOn(Date.parse('2027-01-10T10:00:00+09:00'), 'xmas'), 'xmas')
})

test('수상 답 검사 — 「상」으로 끝나야, 따옴표 빼고, 길이 제한', () => {
  assert.deepEqual(parseAward({ title: '「올해의 미소상」', review: '"객석까지 환한 미소"' }), { title: '올해의 미소상', review: '객석까지 환한 미소' })
  assert.equal(parseAward({ title: '올해의 미소', review: '객석까지 환한 미소' }), null)
  assert.equal(parseAward({ title: '상', review: '객석까지' }), null)
  assert.equal(parseAward(null), null)
  assert.equal(parseAward({ title: '가나다라마바사아자차카타파하거너상', review: '짧은 심사평이에요' }), null) // 부문이 너무 길면 기본 수상
  const long = parseAward({ title: '겨울밤 주연상', review: '가'.repeat(40) })
  assert.equal(long?.review.length, AWARD_REVIEW_MAX)
  // 실제로 받은 긴 심사평 — 낱말 중간이 아니라 띄어쓰기에서 자른다
  const real = parseAward({ title: '겨울 감성 멜로디 앙상블상', review: '따뜻한 미소와 완벽한 호흡으로 무대를 채운 두 사람의 하모니가 돋보였습니다' })
  assert.ok(real && real.review.length <= AWARD_REVIEW_MAX && !real.review.endsWith(' '), real?.review)
  assert.ok(real!.review.endsWith('사람의') || real!.review.endsWith('하모니가'), real!.review)
  for (const a of FALLBACK_AWARDS) assert.ok(parseAward(a), a.title)
  assert.ok(FALLBACK_AWARDS.includes(fallbackAward(0.999)))
})

test('AI 설정 — 기본 켬 · 자동 시즌, 틀린 값은 기본으로', () => {
  assert.equal(DEFAULT_JIMFF_SETTINGS.ai, true)
  assert.equal(DEFAULT_JIMFF_SETTINGS.season, 'auto')
  const odd = normalizeJimffSettings({ ai: 'yes', season: 'summer' })
  assert.equal(odd.ai, true)
  assert.equal(odd.season, 'auto')
  assert.equal(normalizeJimffSettings({ ai: false, season: 'newyear' }).ai, false)
  assert.equal(normalizeJimffSettings({ ai: false, season: 'newyear' }).season, 'newyear')
  assert.equal(DEFAULT_JIMFF_SETTINGS.aiModel, 'mid')
  for (const m of ['best', 'mid', 'fast'] as const) assert.equal(normalizeJimffSettings({ aiModel: m, aiRev: AI_REV }).aiModel, m)
  assert.equal(normalizeJimffSettings({ aiModel: 'gpt', aiRev: AI_REV }).aiModel, 'mid')
  // 기본을 바꾸기 전에 저장된 기기(고급)는 새 기본(중간)으로 한 번 바뀐다
  assert.equal(normalizeJimffSettings({ aiModel: 'best' }).aiModel, 'mid')
  assert.equal(normalizeJimffSettings(normalizeJimffSettings({ aiModel: 'best' })).aiRev, AI_REV)
})

test('찍은 사진 확인 시간 — 기본 8초, 0 은 끔, 범위를 넘으면 자른다', () => {
  assert.equal(normalizeJimffSettings({}).reviewSec, 8)
  assert.equal(normalizeJimffSettings({ reviewSec: 0 }).reviewSec, 0)
  assert.equal(normalizeJimffSettings({ reviewSec: 99 }).reviewSec, 20)
})
