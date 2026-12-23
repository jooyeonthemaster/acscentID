// 부스 결과 사진 보관 기간 — 펀그라운드(site=funground) 24시간 · 그 밖 7일 (2026-12-07)
// 실행: npx esbuild src/lib/photobooth/__tests__/result-photo.test.ts --bundle --platform=node --format=cjs --outfile=.test-build/result-photo/result-photo.test.cjs --log-level=warning && node --test .test-build/result-photo/result-photo.test.cjs
import assert from 'node:assert/strict'
import test from 'node:test'
import {
  RESULT_PHOTO_SHORT_TTL_HOURS,
  RESULT_PHOTO_TTL_HOURS,
  createResultToken,
  formatResultKeep,
  isResultExpired,
  isResultToken,
  isResultPart,
  resultFileOf,
  resultPartPath,
  resultPhotoImagePath,
  resultRetentionForSite,
  resultTokenCreatedAt,
  resultTokenExpiresAt,
  resultTokenFromUrl,
  resultTokenTtlHours,
  resultPhotoPath,
  RESULT_PHOTO_EVENT_UNTIL,
} from '../result-photo'
import { boothText } from '../../booth/i18n'

const HOUR = 60 * 60 * 1000
const NOW = Date.UTC(2026, 11, 7, 3, 0, 0)

test('site 표시 → 보관 종류: 펀그라운드만 24시간', () => {
  assert.equal(resultRetentionForSite('funground'), 'day')
  assert.equal(resultRetentionForSite('jimff'), 'event')
  for (const site of [undefined, null, '', 'nh', 'FUNGROUND', 'JIMFF', 1, {}]) assert.equal(resultRetentionForSite(site), 'week')
})

test('JIMFFLEX 토큰은 2027-03-01(한국 시간)이 끝날 때까지 · 그 뒤에 올리면 7일 · 따로 폴더', () => {
  const ev = createResultToken(NOW, 'event')
  assert.equal(ev.length, 29)
  assert.equal(ev[8], 'j')
  assert.ok(isResultToken(ev))
  assert.equal(resultTokenCreatedAt(ev), NOW)
  assert.ok(resultTokenExpiresAt(ev) >= RESULT_PHOTO_EVENT_UNTIL)
  assert.ok(resultTokenExpiresAt(ev) - RESULT_PHOTO_EVENT_UNTIL < HOUR)
  assert.equal(isResultExpired(ev, Date.parse('2027-03-01T23:00:00+09:00')), false)
  assert.equal(isResultExpired(ev, Date.parse('2027-03-02T01:00:00+09:00')), true)
  const late = createResultToken(Date.parse('2027-03-10T00:00:00+09:00'), 'event')
  assert.equal(resultTokenTtlHours(late), RESULT_PHOTO_TTL_HOURS)
  assert.match(resultPhotoPath(ev), /^photobooth\/results-event\//)
  assert.match(resultPhotoPath(createResultToken(NOW)), /^photobooth\/results\//)
  assert.equal(resultTokenFromUrl(`https://www.acscent.co.kr/booth/photo/${ev}?plain=1`), ev)
})

test('펀그라운드 토큰은 24시간, 기본 토큰은 7일', () => {
  const day = createResultToken(NOW, resultRetentionForSite('funground'))
  const week = createResultToken(NOW, resultRetentionForSite(undefined))
  assert.equal(day.length, 29)
  assert.equal(week.length, 28)
  assert.ok(isResultToken(day) && isResultToken(week))
  assert.equal(resultTokenCreatedAt(day), NOW)
  assert.equal(resultTokenCreatedAt(week), NOW)
  assert.equal(resultTokenTtlHours(day), RESULT_PHOTO_SHORT_TTL_HOURS)
  assert.equal(resultTokenTtlHours(week), RESULT_PHOTO_TTL_HOURS)
  assert.equal(resultTokenExpiresAt(day), NOW + 24 * HOUR)
  assert.equal(resultTokenExpiresAt(week), NOW + 7 * 24 * HOUR)

  assert.equal(isResultExpired(day, NOW + 24 * HOUR), false)
  assert.equal(isResultExpired(day, NOW + 24 * HOUR + 1), true)
  assert.equal(isResultExpired(week, NOW + 24 * HOUR + 1), false)
  assert.equal(isResultExpired(week, NOW + 7 * 24 * HOUR), false)
  assert.equal(isResultExpired(week, NOW + 7 * 24 * HOUR + 1), true)
})

test('예전 28자 토큰은 9번째 글자가 d 여도 7일', () => {
  const legacy = NOW.toString(36).padStart(8, '0').slice(-8) + 'd' + 'A'.repeat(19)
  assert.equal(legacy.length, 28)
  assert.ok(isResultToken(legacy))
  assert.equal(resultTokenTtlHours(legacy), RESULT_PHOTO_TTL_HOURS)
})

test('토큰 모양 검사 — 29자는 9번째가 d 일 때만', () => {
  const t = NOW.toString(36).padStart(8, '0').slice(-8)
  assert.ok(isResultToken(t + 'd' + 'B'.repeat(20)))
  assert.ok(!isResultToken(t + 'x' + 'B'.repeat(20)))
  assert.ok(!isResultToken(t + 'dd' + 'B'.repeat(20)))
  assert.ok(!isResultToken(t + 'B'.repeat(19)))
})

test('폰 저장 주소에서 토큰 · 표기', () => {
  const day = createResultToken(NOW, 'day')
  const week = createResultToken(NOW, 'week')
  assert.equal(resultTokenFromUrl(`https://www.acscent.co.kr/booth/photo/${day}?plain=1`), day)
  assert.equal(resultTokenFromUrl(`http://localhost:3124/booth/photo/${week}`), week)
  assert.equal(resultTokenFromUrl('https://www.acscent.co.kr/booth/photo/nope?plain=1'), null)
  assert.equal(formatResultKeep(24), '24시간')
  assert.equal(formatResultKeep(168), '7일')
})

test('폰 페이지 안내 — 7일 글자는 예전 그대로, 24시간은 시간으로', () => {
  const ko = boothText('ko')
  assert.equal(ko.photoPrivacy(168), '개인정보 보호를 위해 7일 뒤 자동으로 삭제돼요.')
  assert.equal(ko.photoPrivacy(24), '개인정보 보호를 위해 24시간 뒤 자동으로 삭제돼요.')
  assert.equal(ko.photoExpiredDesc(168)[1], '촬영 후 7일이 지나면 자동으로 삭제돼요.')
  assert.equal(ko.photoExpiredDesc(24)[1], '촬영 후 24시간이 지나면 자동으로 삭제돼요.')
  assert.equal(boothText('en').photoPrivacy(168), 'For your privacy, it is automatically deleted after 7 days.')
  assert.equal(boothText('en').photoPrivacy(24), 'For your privacy, it is automatically deleted after 24 hours.')
})

test('JIMFFLEX 덧붙은 결과지 — 사진 토큰-s1 · f4, 파일 이름에서 되읽기', () => {
  const ev = createResultToken(NOW, 'event')
  assert.equal(resultPartPath(ev, 's1'), `photobooth/results-event/${ev}-s1.jpg`)
  assert.deepEqual(resultFileOf(`${ev}-f4.jpg`), { token: ev, part: 'f4' })
  assert.deepEqual(resultFileOf(`${ev}.jpg`), { token: ev, part: null })
  assert.equal(resultFileOf('nope-s1.jpg'), null)
  assert.equal(isResultPart('s1'), true)
  assert.equal(isResultPart('f4'), true)
  assert.equal(isResultPart('f5'), false)
  assert.equal(isResultPart('x1'), false)
  assert.equal(isResultPart('s1/../x'), false)
  // r: 사주 · 관상을 먼저 올리고 합성이 끝나면 덧붙는 레드카펫 사진(2026-12-23)
  assert.equal(isResultPart('r'), true)
  assert.equal(isResultPart('r1'), false)
  assert.equal(resultPartPath(ev, 'r').endsWith(`${ev}-r.jpg`), true)
  assert.equal(resultPhotoImagePath(ev, true, 's2'), `/api/photobooth/result/${ev}?part=s2&download=1`)
  assert.equal(resultPhotoImagePath(ev), `/api/photobooth/result/${ev}`)
})
