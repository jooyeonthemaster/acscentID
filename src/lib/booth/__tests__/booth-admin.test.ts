// 포토부스 관리자 개편(2026-12-09) — 프로그램 묶음 다듬기 · 운영 안내 값 다듬기 · 남은 시간 글자
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { cleanFolders, defaultFolderName, FOLDER_ITEM_LIMIT, FOLDER_LIMIT } from '../folders'
import { normalizeBoothNotice, remainText, BOOTH_NOTICE_PRESETS } from '../notice'
import { addStat, kstDay, rangeDays, summarize, STATS_KEEP_DAYS, type StatsFile } from '../stats'
import { normalizeDevicePrefs } from '../device-prefs'
import { readFileSync } from 'node:fs'
import { readDeviceBoothMode, readDeviceBoothToken, takeShellStartMode } from '../device-mode'
import { BOOTH_MODES, BOOTH_MODE_IDS } from '../modes'
import { MODE_GROUPS, MODE_INFOS } from '../../../app/booth/admin/mode-info'
import { needsReinstall } from '../../device-update'

test('묶음: 없어진 모드 · 겹친 모드 · 빈 이름 · 이상한 id 를 뺀다', () => {
  const out = cleanFolders([
    { id: 'f-abc-1', name: '  12.15 농협  ', modes: ['nh-face', 'nh-face', 'no-such-mode', 3, 'nh-palm'], updatedAt: 'x' },
    { id: 'f-abc-1', name: '같은 id', modes: [] },
    { id: 'BAD ID', name: '대문자 id', modes: [] },
    { id: 'f-abc-2', name: '   ', modes: ['nh-face'] },
    null,
    'text',
  ])
  assert.equal(out.length, 1)
  assert.equal(out[0].name, '12.15 농협')
  assert.deepEqual(out[0].modes, ['nh-face', 'nh-palm'])
})

test('묶음: 개수 · 담는 수 상한', () => {
  const many = Array.from({ length: FOLDER_LIMIT + 5 }, (_, i) => ({ id: `f-x-${i}`, name: `묶음 ${i}`, modes: ['wow'] }))
  assert.equal(cleanFolders(many).length, FOLDER_LIMIT)
  assert.deepEqual(cleanFolders('nope'), [])
  assert.ok(FOLDER_ITEM_LIMIT >= 20)
})

test('묶음: 기본 이름은 한국 날짜', () => {
  assert.equal(defaultFolderName(new Date('2026-12-09T16:00:00Z')), '12.10 데모')
})

test('운영 안내: 저장값 다듬기 — 모르는 종류는 휴식, 운영 종료는 재개 시각 없음', () => {
  const odd = normalizeBoothNotice({ active: true, kind: 'party', title: '', resumeAt: 'soon' })
  assert.equal(odd.kind, 'break')
  assert.equal(odd.title, BOOTH_NOTICE_PRESETS.break.title)
  assert.equal(odd.resumeAt, null)
  assert.equal(odd.autoResume, true)
  const closed = normalizeBoothNotice({ active: true, kind: 'closed', resumeAt: 123, autoResume: false })
  assert.equal(closed.resumeAt, null)
  assert.equal(closed.autoResume, false)
  assert.equal(normalizeBoothNotice(undefined).active, false)
  assert.equal(normalizeBoothNotice({ title: 'x'.repeat(80) }).title.length, 40)
})

test('운영 안내: 남은 시간 글자', () => {
  assert.equal(remainText(15 * 60_000), '15:00')
  assert.equal(remainText(61_500), '01:02')
  assert.equal(remainText(-5), '00:00')
  assert.equal(remainText(3_900_000), '1시간 5분')
})

test('통계: 한국 시간 날짜 · 시간대로 더하고 프로그램별로 모은다', () => {
  const at = Date.UTC(2026, 11, 9, 15, 30) // 한국 12/10 00:30
  let f: StatsFile = { v: 1, days: {} }
  f = addStat(f, 'wow', 'start', 1, at)
  f = addStat(f, 'wow', 'start', 1, at)
  f = addStat(f, 'nh-face', 'start', 1, at)
  f = addStat(f, 'wow', 'done', 1, at)
  f = addStat(f, 'wow', 'print', 2, at)
  assert.equal(kstDay(at), '2026-12-10')
  assert.deepEqual(Object.keys(f.days), ['2026-12-10'])
  assert.equal(f.days['2026-12-10'].wow.hours[0], 2)
  const sum = summarize(f, ['2026-12-10'])
  assert.deepEqual([sum.total.start, sum.total.done, sum.total.print], [3, 1, 2])
  assert.deepEqual(sum.byMode.map((r) => r.mode), ['wow', 'nh-face'])
})

test('통계: 기간 날짜 · 오래된 날 버리기', () => {
  const now = Date.UTC(2026, 11, 9, 3) // 한국 12/09 12:00
  assert.deepEqual(rangeDays('today', now), ['2026-12-09'])
  assert.deepEqual(rangeDays('yesterday', now), ['2026-12-08'])
  assert.equal(rangeDays('30d', now).length, 30)
  let f: StatsFile = { v: 1, days: {} }
  f = addStat(f, 'wow', 'start', 1, now - (STATS_KEEP_DAYS + 3) * 86400_000)
  f = addStat(f, 'wow', 'start', 1, now)
  assert.deepEqual(Object.keys(f.days), ['2026-12-09'])
})

test('기기 설정: 모르는 값은 기본으로, 이름은 다듬는다', () => {
  const p = normalizeDevicePrefs({ name: '  1번   부스 ' + 'x'.repeat(40), volume: 0.33, idleSec: 60, standbySec: 7, cameraId: 5 })
  assert.equal(p.name.startsWith('1번 부스 x'), true)
  assert.equal(p.name.length, 20)
  assert.equal(p.volume, 1)
  assert.equal(p.idleSec, 60)
  assert.equal(p.standbySec, 0)
  assert.equal(p.cameraId, '')
})

test('설치 파일의 시작 프로그램: 모두 있는 모드이고, 주거복지 · SBS 로봇 쇼가 빠짐없이 들어 있다', () => {
  const ps = readFileSync('tools/booth-app/installer-template.ps1', 'utf8')
  const ids = [...ps.matchAll(/^ {2}@\('([a-z0-9-]+)',/gm)].map((m) => m[1])
  for (const id of ids) assert.ok(BOOTH_MODE_IDS.includes(id), id)
  const housing = BOOTH_MODES.filter((m) => m.id.startsWith('housing-')).map((m) => m.id)
  assert.deepEqual([...ids].sort(), [...housing, 'robot-show'].sort())
  assert.match(ps, new RegExp(`\\^\\[1-${ids.length}\\]\\$`))
})

test('관리자 프로그램 목록: 주거복지 여섯과 SBS 로봇 쇼가 자기 탭에 그림과 함께', () => {
  const of = (g: string) => MODE_INFOS.filter((m) => m.group === g)
  assert.equal(of('housing').length, 6)
  assert.deepEqual(of('robotshow').map((m) => [m.id, m.name]), [['robot-show', 'SBS 로봇 쇼']])
  for (const m of [...of('housing'), ...of('robotshow')]) assert.ok(m.thumb, m.id)
  assert.deepEqual([...new Set(MODE_INFOS.map((m) => m.group))].filter((g) => !MODE_GROUPS.some((x) => x.id === g)), [])
})

test('설치 때 고른 시작 프로그램은 고를 때마다 한 번만 — 그 뒤엔 관리자 창에서 고른 것이 남는다', () => {
  const box = new Map<string, string>()
  const g = globalThis as unknown as { window?: unknown; localStorage?: unknown }
  const shell = { startMode: 'robot-show', startStamp: '1' }
  g.window = { boothShell: shell }
  g.localStorage = { getItem: (k: string) => box.get(k) ?? null, setItem: (k: string, v: string) => void box.set(k, v), removeItem: (k: string) => void box.delete(k) }
  try {
    takeShellStartMode()
    assert.equal(readDeviceBoothMode(), 'robot-show')
    assert.equal(readDeviceBoothToken(), null)
    box.set('acscent-booth-device-mode-v1', JSON.stringify({ mode: 'housing-family', token: 't' }))
    takeShellStartMode()
    assert.equal(readDeviceBoothMode(), 'housing-family')
    Object.assign(shell, { startMode: 'housing-2046', startStamp: '2' })
    takeShellStartMode()
    assert.equal(readDeviceBoothMode(), 'housing-2046')
    Object.assign(shell, { startMode: 'no-such-mode', startStamp: '3' })
    takeShellStartMode()
    assert.equal(readDeviceBoothMode(), 'housing-2046')
  } finally { delete g.window; delete g.localStorage }
})

test('자동 업데이트가 없는 옛 앱(1.1.0 전)만 다시 설치를 안내한다', () => {
  assert.deepEqual(['1.0.0', '1.1.0', '1.1.9', '1.2.6'].map(needsReinstall), [true, false, false, false])
})
