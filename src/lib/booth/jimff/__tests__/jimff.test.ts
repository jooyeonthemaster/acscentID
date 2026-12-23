import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createPressGate, keyIdOf, keyLabel, matchesRemote, primaryKeyLabel } from '../remote'
import { acceptTicket, ticketPeople, type JimffProgram } from '../link'
import { AWARD_REVIEW_MAX, FALLBACK_AWARDS, SEASONS, editPrompt, fallbackAward, parseAward, seasonOn } from '../awards'
import { AI_REV, DEFAULT_JIMFF_SETTINGS, FLOW_REV, effectiveFrame, frameNotice, normalizeJimffSettings, poseAt, withCuts, withFrame } from '../settings'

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

test('찍은 사진 확인 시간 — 기본 0(끔, 2026-12-18 흐름 단순화), 범위를 넘으면 자른다', () => {
  assert.equal(normalizeJimffSettings({}).reviewSec, 0)
  assert.equal(normalizeJimffSettings({ flowRev: FLOW_REV, reviewSec: 8 }).reviewSec, 8)
  assert.equal(normalizeJimffSettings({ flowRev: FLOW_REV, reviewSec: 99 }).reviewSec, 20)
})

test('흐름 판 — 옛 판으로 저장된 기기는 확인 화면 끔 · 컷 사이 3초로 한 번 바뀌고, 다른 값은 그대로', () => {
  const old = normalizeJimffSettings({ reviewSec: 8, gapSec: 6, cuts: 2, firstSec: 7 })
  assert.equal(old.reviewSec, 0)
  assert.equal(old.gapSec, 3)
  assert.equal(old.cuts, 2)
  assert.equal(old.firstSec, 7)
  assert.equal(old.flowRev, FLOW_REV)
  // 한 번 바뀐 뒤(새 판) 운영자가 다시 켠 값은 그대로
  assert.equal(normalizeJimffSettings({ ...old, reviewSec: 5 }).reviewSec, 5)
})

test('카메라 모양 · 안내 소리 · 무대 방향 — 아는 값만, 아니면 기본(세로 · 켬 80 · 오른쪽)', () => {
  const d = normalizeJimffSettings({})
  assert.equal(d.orientation, 'portrait')
  assert.equal(d.sound, true)
  assert.equal(d.soundVol, 80)
  assert.equal(d.stageSide, 'right')
  const s = normalizeJimffSettings({ orientation: 'landscape', sound: false, soundVol: 300, stageSide: 'left' })
  assert.equal(s.orientation, 'landscape')
  assert.equal(s.sound, false)
  assert.equal(s.soundVol, 100)
  assert.equal(s.stageSide, 'left')
  assert.equal(normalizeJimffSettings({ orientation: 'sideways', stageSide: 'up' }).orientation, 'portrait')
})

// ───────────── 두 화면판(2026-12-18) ─────────────
test('두 화면판 — 프로그램 목록은 아는 것만, 다 빠지면 기본 셋', () => {
  // 2026-12-23 — 프로그램 켜고 끄기를 없앴다: 저장된 값과 상관없이 늘 전부(레드카펫 한 체험)
  assert.deepEqual(normalizeJimffSettings({ programs: ['face', 'x', 'photo'] }).programs, ['photo', 'saju', 'face'])
  assert.deepEqual(normalizeJimffSettings({ programs: [] }).programs, ['photo', 'saju', 'face'])
  assert.equal(normalizeJimffSettings({ readingZoom: 99 }).readingZoom, 40)
})
test('두 화면판 — 예약은 꺼 둔 프로그램 · 이미 시작한 표 · 생일 없는 사주를 받지 않는다', () => {
  const state = { next: null, seen: new Set(['old']), programs: ['photo', 'saju'] as JimffProgram[] }
  assert.equal(acceptTicket({ id: 'a', program: 'face' }, state), null)
  assert.equal(acceptTicket({ id: 'old', program: 'photo' }, state), null)
  assert.equal(acceptTicket({ id: 'b', program: 'saju' }, state), null)
  assert.equal(acceptTicket({ id: 'c', program: 'photo' }, state)?.id, 'c')
})

test('예약이 있으면 다른 표로 덮어쓰지 않는다 — 같은 표를 다시 보낸 것은 그대로(점검 G-4)', () => {
  const held = { id: 'first', program: 'face' as JimffProgram }
  const state = { next: held, seen: new Set<string>(), programs: ['photo', 'saju', 'face'] as JimffProgram[] }
  assert.equal(acceptTicket({ id: 'second', program: 'photo' }, state)?.id, 'first')
  assert.equal(acceptTicket({ id: 'first', program: 'face' }, state)?.id, 'first')
  assert.equal(acceptTicket({ id: 'x', program: 'photo' }, { ...state, next: null })?.id, 'x')
})

test('운영자 번호 — 네 자리 숫자만, 아니면 기본값', () => {
  assert.equal(normalizeJimffSettings({}).operatorPin, DEFAULT_JIMFF_SETTINGS.operatorPin)
  assert.equal(normalizeJimffSettings({ operatorPin: '1234' }).operatorPin, '1234')
  assert.equal(normalizeJimffSettings({ operatorPin: '12a4' }).operatorPin, DEFAULT_JIMFF_SETTINGS.operatorPin)
  assert.equal(normalizeJimffSettings({ operatorPin: 1234 }).operatorPin, DEFAULT_JIMFF_SETTINGS.operatorPin)
})

test('인화하는 곳 — 기본 이 부스, desk 만 따로 받는다', () => {
  assert.equal(normalizeJimffSettings({}).printAt, 'desk')
  assert.equal(normalizeJimffSettings({ printAt: 'booth' }).printAt, 'booth')
  assert.equal(normalizeJimffSettings({ printAt: 'BOOTH' }).printAt, 'desk')
})

test('시즌 이름 — 크리스마스로 특정하지 않는다(2026-12-18 사용자)', () => {
  for (const s of Object.values(SEASONS)) {
    assert.doesNotMatch(`${s.label} ${s.band}`, /크리스마스|성탄|산타/)
    assert.doesNotMatch(s.outfit, /christmas|santa/i)
  }
})

test('AI 레드카펫은 옷만 바꾼다 — 사람 · 얼굴 · 자리 · 배경은 찍은 사진 그대로(2026-12-20 · 12-23 사용자)', () => {
  for (const season of ['xmas', 'newyear'] as const) {
    const p = editPrompt(season, false)
    assert.match(p, /KEEP EXACTLY AS IN IMAGE 1/)
    // 배경은 사진 1 그대로 · 옷만(2026-12-23 「배경이 다 제각각 — 딱 옷만」)
    assert.match(p, /KEEP THE BACKGROUND EXACTLY AS IN IMAGE 1/)
    assert.match(p, /CHANGE ONLY THE CLOTHES/)
    assert.doesNotMatch(p, /photo wall of image 2|image 2 \(the official/i)
    // 배경 사람은 지운다 · 구도를 넓히지 않는다(4차 점검 A-1 · A-2)
    assert.match(p, /removed completely/)
    assert.match(p, /do not zoom out/)
    // 차단 · 미화 위험 말을 쓰지 않는다(A-5)
    assert.doesNotMatch(p, /body shape|slim|flattering|\bskin\b,|Kids get/i)
    assert.doesNotMatch(p, /image 2/i)
    // 예전 방식(사람을 새로 그리는 전신 · 낮은 앵글 지시)이 섞이지 않는다
    assert.doesNotMatch(p, /8\.5-heads|crouching low/)
  }
  // 얼굴 확대를 보낼 때만 image 2(얼굴 참고) 설명이 붙는다 — 포토존 판을 안 보내 두 번째 그림이다
  assert.match(editPrompt('xmas', true), /Image 2 is a reference only/)
  assert.match(editPrompt('xmas', true), /Do not paste image 2/)
})

test('레드카펫 + 사주 · 관상 — 표의 사람 수(1~4), 없으면 null', () => {
  assert.equal(ticketPeople(null), null)
  assert.equal(ticketPeople({}), null)
  assert.equal(ticketPeople({ people: 1 }), 1)
  assert.equal(ticketPeople({ people: 3 }), 3)
  assert.equal(ticketPeople({ people: 9 }), 4)
  assert.equal(ticketPeople({ people: 0 }), null)
  // 생년월일을 같이 들고 온 레드카펫 표도 받는다
  const t = { id: 'a', program: 'photo' as JimffProgram, people: 2, births: [null, null] }
  assert.equal(acceptTicket(t, { next: null, seen: new Set(), programs: ['photo'] }), t)
})
