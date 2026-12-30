// 사무실 상황판 판단 규칙 — 1분마다 같은 기억(memory)으로 이어 돌렸을 때 문제를 열고 · 알리고 · 닫는지
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { advanceCost } from '../cost'
import { applyDismissals, judgeBooth, judgeJimff, judgeSignage, thumbsOf, Tracker, type Outgoing } from '../watch'
import { cleanConfig, emptyMemory, type TargetMemory } from '../store'
import { MONITOR_TARGETS, mediaThumbFile, screenThumbFile, THUMB_FILE, type BoothBeatFile, type BoothBeatStatus, type DeviceAct, type MonitorLogEntry } from '../shared'
import type { OpsStatus } from '@/lib/booth/jimff/ops'
import type { SignageHello, SignageProbe } from '../probe'
import { cleanAlerts, DEFAULT_ALERTS, withinHours } from '@/lib/device-remote/shared'
import { hoursLabel, type CostFile, type MonitorDismissal, type TargetView } from '../shared'

const MIN = 60_000
// 한국 시간 2026-12-23 14:00(영업 시간 안) · 21:00(밖)
const DAY = Date.UTC(2026, 11, 23, 5, 0)
const NIGHT = Date.UTC(2026, 11, 23, 12, 0)
const cfg = { ...DEFAULT_ALERTS, offlineMin: 10 }
const def = (id: string) => MONITOR_TARGETS.find((t) => t.id === id)!

function run(id: string, mem: TargetMemory, now: number, live: boolean, fn: (t: Tracker) => unknown) {
  const logs: MonitorLogEntry[] = [], out: Outgoing[] = []
  const t = new Tracker(def(id), mem, now, live, logs, out)
  const r = fn(t) as { health: string; summary: string }
  return { ...r, logs, out, problems: Object.values(mem.open) }
}
const stage = (over: Partial<OpsStatus> = {}): OpsStatus => ({ dev: 'stage-a', role: 'stage', since: 1, at: 1, web: 'x', app: { version: '1.2.7', build: 'b', newer: false, staged: null, guest: '', error: '' }, phase: 'idle', camera: 'ready', todayShots: 3, ...over })

test('무대 카메라 — 3번 연달아 나쁘면 열고 알림, 좋아지면 해결 알림', () => {
  const mem = emptyMemory()
  for (let i = 0; i < 2; i++) {
    const r = run('jimff-stage', mem, DAY + i * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage({ camera: 'error' })] }, []))
    assert.equal(r.out.length, 0)
  }
  const r3 = run('jimff-stage', mem, DAY + 2 * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage({ camera: 'error' })] }, []))
  assert.equal(r3.out.length, 1)
  assert.equal(r3.out[0].kind, 'camera')
  assert.equal(r3.health, 'bad')
  // 이어지는 동안은 다시 안 알린다
  const r4 = run('jimff-stage', mem, DAY + 3 * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage({ camera: 'error' })] }, []))
  assert.equal(r4.out.length, 0)
  const r5 = run('jimff-stage', mem, DAY + 4 * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage()] }, []))
  assert.equal(r5.out.length, 1)
  assert.equal(r5.out[0].state, 'resolved')
  assert.equal(r5.health, 'ok')
})

test('꺼짐 — offlineMin 분 지나야 알림, 우리 쪽 확인 실패는 세지 않음', () => {
  const mem = emptyMemory()
  run('jimff-touch', mem, DAY, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage({ dev: 't', role: 'touch', linked: true })] }, []))
  const r5 = run('jimff-touch', mem, DAY + 5 * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [] }, []))
  assert.equal(r5.out.length, 0)
  assert.equal(r5.health, 'warn')
  const fail = run('jimff-touch', mem, DAY + 11 * MIN, true, (t) => judgeJimff(t, cfg, { ok: false, error: '실시간 채널 TIMED_OUT', devices: [] }, []))
  assert.equal(fail.out.length, 0)
  const r11 = run('jimff-touch', mem, DAY + 11 * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [] }, []))
  assert.equal(r11.out.length, 1)
  assert.equal(r11.out[0].kind, 'offline')
  const back = run('jimff-touch', mem, DAY + 12 * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage({ dev: 't', role: 'touch', linked: true })] }, []))
  assert.equal(back.out[0]?.state, 'resolved')
})

test('영업 시간 밖에 꺼짐 — 노션은 안 보내고 시간이 되면 그때', () => {
  const mem = emptyMemory()
  run('jimff-desk', mem, NIGHT - 20 * MIN, false, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage({ dev: 'd', role: 'desk', linked: true })] }, []))
  const night = run('jimff-desk', mem, NIGHT, false, (t) => judgeJimff(t, cfg, { ok: true, devices: [] }, []))
  assert.equal(night.out.length, 0)
  assert.equal(night.health, 'off')
  assert.equal(night.logs.find((l) => l.level === 'problem')?.notion, 'quiet')
  // 다음 날 아침 영업 시간 — 아직 꺼져 있으면 그때 알린다
  const morning = run('jimff-desk', mem, NIGHT + 14 * 60 * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [] }, []))
  assert.equal(morning.out.length, 1)
  assert.equal(morning.health, 'bad')
})

test('AI 합성 실패 — 15분 안에 세 번이면 한 번 알림', () => {
  const mem = emptyMemory()
  const inbox = [1, 2, 3].map((i) => ({ at: DAY - i * MIN, target: 'jimff-stage', kind: 'api-fail' as const, detail: '0/4컷 합성 · 시간 초과' }))
  const r = run('jimff-stage', mem, DAY, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage()] }, inbox))
  assert.equal(r.out.length, 1)
  assert.equal(r.out[0].kind, 'api-fail')
  const again = run('jimff-stage', mem, DAY + MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage()] }, inbox))
  assert.equal(again.out.length, 0)
  const later = run('jimff-stage', mem, DAY + 40 * MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage()] }, []))
  assert.equal(later.problems.length, 0)
})

function hello(over: { atA?: number; atB?: number; mode?: string; listB?: number; displays?: number } = {}): SignageProbe {
  const screen = (list: number) => ({ display: { id: 1 }, list: Array(list).fill({}), mode: over.mode ?? 'play', pinned: null })
  const h: SignageHello = {
    state: { media: [{}, {}], screens: { A: screen(5), B: screen(over.listB ?? 5) } },
    status: { A: { at: over.atA ?? 100, mediaId: 'm', index: 0, count: 5 }, B: { at: over.atB ?? 100, mediaId: (over.listB ?? 5) ? 'm' : null, index: 1, count: over.listB ?? 5 } },
    displays: [{ id: 1, index: 1, w: 1080, h: 1920, primary: true, usedBy: ['A'] }, ...(over.displays === 1 ? [] : [{ id: 2, index: 2, w: 1080, h: 1920, primary: false, usedBy: ['B'] }])],
    info: { version: '1.2.3', remote: { connected: true, via: 'ws' } },
  }
  return { ok: true, hello: h, via: 'ws', ms: 200 }
}

test('사이니지 — 화면 창 보고가 3분 멈추면 송출 문제, 다른 화면은 그대로', () => {
  const mem = emptyMemory()
  let at = 1000
  for (let i = 0; i < 3; i++) { at += 60_000; run('jimff-signage', mem, DAY + i * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ atA: at, atB: at }))) }
  // A 만 멈춤 — 같은 값이 세 번 이어지면(3분) 한 번 알림
  const frozen = at
  const outs: Outgoing[][] = []
  let r = run('jimff-signage', mem, DAY + 3 * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ atA: frozen, atB: at + 60_000 })))
  outs.push(r.out)
  for (let i = 4; i <= 6; i++) { r = run('jimff-signage', mem, DAY + i * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ atA: frozen, atB: at + i * 60_000 }))); outs.push(r.out) }
  assert.deepEqual(outs.map((o) => o.length), [0, 0, 1, 0])
  const sent = outs[2][0]
  assert.equal(sent.kind, 'screen')
  assert.match(sent.title, /화면 A/)
  assert.equal(r.problems.length, 1)
  assert.equal(r.health, 'bad')
})

test('사이니지 — 잇달아 누른 「지금 확인」(20초 안)은 멈춤으로 안 센다', () => {
  const mem = emptyMemory()
  run('jimff-signage', mem, DAY, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ atA: 5, atB: 5 })))
  for (let i = 1; i <= 5; i++) {
    const r = run('jimff-signage', mem, DAY + i * 3000, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ atA: 5, atB: 5 })))
    assert.equal(r.problems.length, 0)
  }
})

test('사이니지 — 모니터 하나 빠짐 · 목록 빔은 문제, 검은 화면(직접)은 확인 필요만', () => {
  const mem = emptyMemory()
  let r = run('jimff-signage', mem, DAY, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ displays: 1 })))
  for (let i = 1; i <= 2; i++) r = run('jimff-signage', mem, DAY + i * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ displays: 1, atA: 100 + i * 60_000, atB: 100 + i * 60_000 })))
  assert.equal(r.out.length, 1)
  assert.match(r.out[0].message, /모니터/)
  const mem2 = emptyMemory()
  const black = run('jimff-signage', mem2, DAY, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ mode: 'black' })))
  assert.equal(black.health, 'warn')
  assert.equal(black.problems.length, 0)
})

test('사이니지 — PC 가 답 없으면 offlineMin 뒤 꺼짐', () => {
  const mem = emptyMemory()
  run('jimff-signage', mem, DAY, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello()))
  const none: SignageProbe = { ok: false, error: 'PC 가 응답하지 않아요', hello: null, via: null, ms: 19000 }
  assert.equal(run('jimff-signage', mem, DAY + 9 * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', none)).out.length, 0)
  const r = run('jimff-signage', mem, DAY + 10 * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', none))
  assert.equal(r.out.length, 1)
  assert.equal(r.out[0].kind, 'offline')
})

// ───────────── 기기 행동 기록(2026-12-23 「모든 기기의 모든 액션」)

test('JIMFFLEX 기기 행동 — 상태에 붙어 온 일은 한 번만 기록(성공 · 실패 그대로)', () => {
  const mem = emptyMemory()
  const a1 = { at: DAY - 30_000, src: 'stage', kind: 'api', ok: true, detail: 'AI 합성 200', ms: 14000 }
  const a2 = { at: DAY - 20_000, src: 'stage', kind: 'print', ok: false, detail: '인화 실패 — 용지 없음' }
  const r1 = run('jimff-stage', mem, DAY, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage({ acts: [a1, a2] })] }, []))
  const acts1 = r1.logs.filter((e) => e.level === 'action')
  assert.equal(acts1.length, 2)
  assert.equal(acts1[0].at, a1.at)
  assert.equal(acts1[0].ok, true)
  assert.equal(acts1[0].ms, 14000)
  assert.match(acts1[1].title, /^✗ 인화/)
  // 다음 확인 — 같은 일은 다시 안 적고 새 일만
  const a3 = { at: DAY + 10_000, src: 'stage', kind: 'step', ok: true, detail: '촬영 중' }
  const r2 = run('jimff-stage', mem, DAY + MIN, true, (t) => judgeJimff(t, cfg, { ok: true, devices: [stage({ acts: [a1, a2, a3] })] }, []))
  const acts2 = r2.logs.filter((e) => e.level === 'action')
  assert.equal(acts2.length, 1)
  assert.equal(acts2[0].message, '촬영 중')
})

test('사이니지 — 처음엔 기억만, 재생 방식 · 모니터가 바뀌면 기기 행동으로', () => {
  const mem = emptyMemory()
  const first = run('jimff-signage', mem, DAY, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ atA: 1, atB: 1 })))
  assert.equal(first.logs.filter((e) => e.level === 'action').length, 0)
  const r = run('jimff-signage', mem, DAY + MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ atA: 2, atB: 2, mode: 'black' })))
  const acts = r.logs.filter((e) => e.level === 'action')
  assert.ok(acts.some((e) => /재생 방식 재생 → 검은 화면/.test(e.message)), JSON.stringify(acts))
  const same = run('jimff-signage', mem, DAY + 2 * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ atA: 3, atB: 3, mode: 'black' })))
  assert.equal(same.logs.filter((e) => e.level === 'action').length, 0)
})

test('사이니지 — 옛 문구로 기억한 상태(문구 통일 전)는 비교하지 않고 지금 값만 기억', () => {
  const mem = emptyMemory()
  mem.sig = { monitors: '2', media: '2', app: '1.2.3', remote: '실시간', update: '', 'A.on': '씀', 'A.mode': '재생', 'A.pinned': '목록 차례로', 'A.list': '5', 'A.monitor': '모니터에 나감' }
  const r = run('jimff-signage', mem, DAY, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello()))
  assert.equal(r.logs.filter((e) => e.level === 'action').length, 0)
  const off = run('jimff-signage', mem, DAY + MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', hello({ displays: 1, atA: 2, atB: 2 })))
  const acts = off.logs.filter((e) => e.level === 'action')
  assert.ok(acts.some((e) => e.ok === false && /화면 B 모니터 연결됨 → 신호 없음/.test(e.message)), JSON.stringify(acts))
})

test('statusActs — 무대 단계 · 팀 촬영 · 데스크 결과 · 끊김', async () => {
  const { statusActs, cleanActs } = await import('../shared')
  assert.deepEqual(statusActs('stage', null, { phase: 'shoot' }), [])
  const s = statusActs('stage', { phase: 'idle', todayShots: 3, camera: 'ready' }, { phase: 'shoot', todayShots: 4, camera: 'error', program: 'saju' })
  assert.deepEqual(s.map((a) => [a.kind, a.ok, a.detail]), [['step', true, '촬영 중'], ['shot', true, '팀 촬영 완료 · 오늘 4팀'], ['state', false, '카메라 오류']])
  const d = statusActs('desk', { items: 2, waiting: 0, linked: true }, { items: 3, waiting: 1, linked: false })
  assert.deepEqual(d.map((a) => a.detail), ['결과 도착 · 오늘 3장', '인화 대기 0 → 1장', '부스 연결 끊김'])
  // 서버가 받는 목록 — src 가 다르거나 시각이 이상한 것은 버린다
  const now = DAY
  const got = cleanActs([{ at: now - 1000, src: 'fg', kind: 'api', ok: false, detail: 'x', ms: 12.4 }, { at: now - 1000, src: 'stage', kind: 'api', ok: true, detail: 'y' }, { at: now + 7200_000, src: 'fg', kind: 'api', ok: true, detail: 'z' }, { at: now, src: 'fg', kind: 'BAD KIND', ok: true, detail: 'w' }], now, 'fg')
  assert.deepEqual(got, [{ at: now - 1000, src: 'fg', kind: 'api', ok: false, detail: 'x', ms: 12 }])
})

test('썸네일 — 기기 화면은 올라온 것만, 사이니지는 화면마다 트는 것 · PC 가 답 없으면 지난 것', () => {
  const now = DAY
  const fg = def('funground-byeollae')
  assert.deepEqual(thumbsOf(fg, emptyMemory(), undefined, {}, now), [])
  const shot = { [screenThumbFile(fg.id)]: now - 30_000 }
  assert.deepEqual(thumbsOf(fg, emptyMemory(), undefined, shot, now), [{ file: 'screen-funground-byeollae.jpg', at: now - 30_000, kind: 'screen', caption: '현재 화면' }])

  const sg = def('jimff-signage'), mem = emptyMemory()
  const pr = hello()
  pr.hello!.state.media = [{ id: 'm', name: '레드카펫 영상.mp4' }]
  const times = { [mediaThumbFile(sg.id, 'm')]: now - 5 * MIN }
  const got = thumbsOf(sg, mem, pr, times, now)
  assert.deepEqual(got.map((t) => t.caption), ['화면 A · 레드카펫 영상', '화면 B · 레드카펫 영상'])
  assert.ok(got.every((t) => THUMB_FILE.test(t.file)))
  // 그림이 아직 없으면 빼고, PC 가 답하지 않으면 지난번 것
  assert.deepEqual(thumbsOf(sg, emptyMemory(), pr, {}, now), [])
  assert.deepEqual(thumbsOf(sg, mem, { ok: false, error: 'x', hello: null, via: null, ms: 0 }, times, now + MIN), got)
  assert.equal(THUMB_FILE.test('../snapshot.json'), false)
})

// 별내 앱 꺼짐(2026-12-23 「앱 종료가 되었으면 그것도 기록에」) — 다시 켜진 첫 신호에서 꺼져 있던 시간 한 줄
test('별내 — 꺼졌다 켜지면 「앱 꺼져 있었음」, 다시 불러오기(몇 초)는 안 적음', async () => {
  const { offSpanEvent } = await import('@/lib/device-remote/alerts')
  const base = { at: 0, bootAt: 0, app: '1.2.8', web: null, inApp: true, screen: 'start', notice: { active: false, kind: '', title: '', resumeAt: null }, hidden: [], camera: null, printer: null, printerState: null, printerDetail: null, fakeGuest: false, lastGuestAt: null, lastPrintAt: null, applied: {} }
  const closedAt = NIGHT - 30 * MIN
  const prev = { ...base, bootAt: 1, receivedAt: closedAt, closing: { at: closedAt, reason: '관리자 창에서 앱 종료' } }
  const morning = NIGHT + 11 * 60 * MIN
  const off = offSpanEvent(prev, { ...base, bootAt: 1000, at: 4000 }, morning)
  assert.ok(off)
  assert.equal(off.kind, 'off')
  assert.match(off.detail, /^20:30 ~ 07:59 \(11시간 30분\) · 관리자 창에서 앱 종료$/)
  // 닫힌다는 신호 없이 끊김(전원)
  assert.match(offSpanEvent({ ...prev, closing: null }, { ...base, bootAt: 1000, at: 4000 }, morning)!.detail, /닫힌다는 신호 없이/)
  // 예전 화면(닫힘 신호 없음)인데 관리자 창이 마지막 화면
  assert.match(offSpanEvent({ ...prev, closing: null, screen: 'admin' }, { ...base, bootAt: 1000, at: 4000 }, morning)!.detail, /관리자 창에서 앱을 끈 것으로/)
  // 다시 불러오기 — 지난 신호가 몇 초 전
  assert.equal(offSpanEvent({ ...prev, receivedAt: morning - 10_000 }, { ...base, bootAt: 1000, at: 4000 }, morning), null)
  // 같은 화면(켜짐 기록이 늦게 간 것)
  assert.equal(offSpanEvent(prev, { ...base, bootAt: 1, at: 4000 }, morning), null)
})

// 관리자가 스스로 끈 것은 「앱 종료됨」 — 꺼짐 알림을 보내지 않는다
test('별내 — 관리자 창 「앱 종료」는 꺼짐 알림 없음', async () => {
  const { judgeOffline } = await import('@/lib/device-remote/alerts')
  const base = { at: 0, bootAt: 1, app: '1.2.8', web: null, inApp: true, screen: 'admin', notice: { active: false, kind: '', title: '', resumeAt: null }, hidden: [], camera: null, printer: null, printerState: null, printerDetail: null, fakeGuest: false, lastGuestAt: null, lastPrintAt: null, applied: {} }
  const settings = { ...DEFAULT_ALERTS, enabled: true, offlineMin: 15 }
  const st = () => ({ open: {}, sent: {} }) as Parameters<typeof judgeOffline>[0]['state']
  const quitStatus = { ...base, receivedAt: DAY - 30 * MIN, closing: { at: DAY - 30 * MIN, reason: '관리자 창에서 앱 종료', admin: true } }
  assert.equal(judgeOffline({ device: 'funground-byeollae', status: quitStatus, settings, state: st(), now: DAY }), null)
  // 화면만 닫힌 것(관리자 창 아님)은 그대로 알린다
  const shut = { ...quitStatus, closing: { at: DAY - 30 * MIN, reason: '화면 닫힘' } }
  assert.ok(judgeOffline({ device: 'funground-byeollae', status: shut, settings, state: st(), now: DAY }))
})

// ───────────── 일반 포토부스(재능대 고르기 부스, 2026-12-25)

const boothStatus = (now: number, over: Partial<BoothBeatStatus> = {}): BoothBeatStatus => ({
  at: now, bootAt: now - 3600_000, app: '1.2.9', web: 'w', inApp: true, screen: 'pick',
  camera: { reachable: true, connected: true, model: 'Canon EOS 200D', error: null, seen: true },
  printer: 'DS620', printerState: 'ok', printerDetail: null,
  today: { day: new Date(now + 9 * 3600_000).toISOString().slice(0, 10), starts: { tone: 2, skin: 1 }, prints: 3, printFails: 0 },
  lastGuestAt: now - 5 * MIN, lastPrintAt: now - 4 * MIN, ...over,
})
const boothFile = (receivedAt: number, over: Partial<BoothBeatStatus> = {}, unit = 'abc123def'): BoothBeatFile => ({ units: { [unit]: { status: boothStatus(receivedAt, over), receivedAt } } })
const noActs = { fresh: [] as DeviceAct[], recent: [] as DeviceAct[] }

test('부스 — 정상이면 오늘 손님 · 인화 · 카메라 · 프린터, 응답 없으면 offlineMin 뒤 꺼짐 알림', () => {
  const mem = emptyMemory()
  const ok = run('jeiu-pick', mem, DAY, true, (t) => judgeBooth(t, cfg, boothFile(DAY), noActs))
  assert.equal(ok.health, 'ok')
  assert.equal(ok.summary, '대기 중 · 오늘 3명')
  const r5 = run('jeiu-pick', mem, DAY + 5 * MIN, true, (t) => judgeBooth(t, cfg, boothFile(DAY), noActs))
  assert.equal(r5.out.length, 0)
  assert.equal(r5.health, 'warn')
  const r11 = run('jeiu-pick', mem, DAY + 11 * MIN, true, (t) => judgeBooth(t, cfg, boothFile(DAY), noActs))
  assert.equal(r11.out.length, 1)
  assert.equal(r11.out[0].kind, 'offline')
  assert.equal(r11.health, 'bad')
  const back = run('jeiu-pick', mem, DAY + 12 * MIN, true, (t) => judgeBooth(t, cfg, boothFile(DAY + 12 * MIN), noActs))
  assert.equal(back.out[0]?.state, 'resolved')
})

test('부스 — 앱이 다시 켜져 옛 화면이 닫힘 신호 없이 사라지면 「같은 모드 화면」으로 세지 않고, 둘이 같이 돌면 센다', () => {
  const now = DAY
  const old = { status: boothStatus(now - 2 * MIN, { bootAt: now - 20 * MIN }), receivedAt: now - 2 * MIN }
  const fresh = { status: boothStatus(now, { bootAt: now - 90_000 }), receivedAt: now }
  let seen: string[] = []
  const r = run('jeiu-pick', emptyMemory(), now, true, (t) => { const v = judgeBooth(t, cfg, { units: { old1234ab: old, new1234ab: fresh } }, noActs); seen = t.details.map((d) => d.label); return v })
  assert.ok(!seen.includes('같은 모드 화면'))
  assert.equal(r.health, 'ok')
  const twin = { status: boothStatus(now - 30_000, { bootAt: now - 20 * MIN }), receivedAt: now - 30_000 }
  run('jeiu-pick', emptyMemory(), now, true, (t) => { judgeBooth(t, cfg, { units: { old1234ab: twin, new1234ab: fresh } }, noActs); seen = t.details.map((d) => d.label) })
  assert.ok(seen.includes('같은 모드 화면'))
})

test('부스 — 캐논 끊김 3분이면 카메라 장애, 웹캠 부스(브리지 못 봄)는 안 셈', () => {
  const mem = emptyMemory()
  const cam = { reachable: true, connected: false, model: null, error: 'no camera', seen: true }
  for (let i = 0; i < 2; i++) assert.equal(run('jeiu-pick', mem, DAY + i * MIN, true, (t) => judgeBooth(t, cfg, boothFile(DAY + i * MIN, { camera: cam }), noActs)).out.length, 0)
  const r3 = run('jeiu-pick', mem, DAY + 2 * MIN, true, (t) => judgeBooth(t, cfg, boothFile(DAY + 2 * MIN, { camera: cam }), noActs))
  assert.equal(r3.out[0]?.kind, 'camera')
  const web = emptyMemory()
  for (let i = 0; i < 4; i++) {
    const r = run('jeiu-pick', web, DAY + i * MIN, true, (t) => judgeBooth(t, cfg, boothFile(DAY + i * MIN, { camera: { reachable: false, connected: false, model: null, error: null, seen: false } }), noActs))
    assert.equal(r.out.length, 0)
    assert.equal(r.health, 'ok')
  }
})

test('부스 — 기기 일은 한 번만 기록, AI 실패 15분에 세 번이면 알림 · 인화 실패 두 번이면 알림', () => {
  const mem = emptyMemory()
  const fail = (i: number): DeviceAct => ({ at: DAY - i * MIN, src: 'booth', kind: 'api', ok: false, detail: '스킨 분석 (/api/photobooth/skin) 503', program: 'skin' })
  const acts = [fail(3), fail(2), fail(1)]
  const r = run('jeiu-pick', mem, DAY, true, (t) => judgeBooth(t, cfg, boothFile(DAY), { fresh: acts, recent: acts }))
  assert.equal(r.logs.filter((e) => e.level === 'action').length, 3)
  assert.equal(r.out.length, 1)
  assert.equal(r.out[0].kind, 'api-fail')
  const p = [{ at: DAY - MIN, src: 'booth', kind: 'print', ok: false, detail: '인화 실패 — 용지 없음' }, { at: DAY - 30_000, src: 'booth', kind: 'print', ok: false, detail: '인화 실패 — 용지 없음' }]
  const r2 = run('jeiu-pick', emptyMemory(), DAY, true, (t) => judgeBooth(t, cfg, boothFile(DAY), { fresh: [], recent: p }))
  assert.equal(r2.out[0]?.kind, 'print-fail')
})

test('부스 — 화면이 닫히며 보낸 신호는 「화면 닫힘」, 앱이 있는 화면을 브라우저 시험 화면보다 먼저', () => {
  const mem = emptyMemory()
  const closed = boothFile(DAY, { closing: { at: DAY, reason: '화면 닫힘' } })
  const r = run('jeiu-pick', mem, DAY + 2 * MIN, true, (t) => judgeBooth(t, cfg, closed, noActs))
  assert.match(r.summary, /화면 닫힘/)
  assert.equal(r.logs.filter((e) => e.title === '부스 화면 닫힘').length, 1)
  const two: BoothBeatFile = { units: { ...boothFile(DAY, { screen: 'tone' }, 'appunit1').units, ...boothFile(DAY + 30_000, { inApp: false, app: null }, 'browser1').units } }
  const r2 = run('jeiu-pick', emptyMemory(), DAY + MIN, true, (t) => judgeBooth(t, cfg, two, noActs))
  assert.match(r2.summary, /TONE! 체험 중/)
  assert.equal(r2.health, 'warn')
})

// 상황판 「메모 남기고 알림 해제」(2026-12-25) — 크론이 판단(judge)한 뒤 붙인다
function runD(mem: TargetMemory, now: number, file: BoothBeatFile, dismissals: MonitorDismissal[]) {
  const logs: MonitorLogEntry[] = [], out: Outgoing[] = []
  const t = new Tracker(def('jeiu-pick'), mem, now, true, logs, out)
  t.dismissals = dismissals
  const r = judgeBooth(t, cfg, file, { fresh: [], recent: [] })
  const view: TargetView = { id: 'jeiu-pick', ...r, details: t.details, problems: Object.values(mem.open), live: true, hours: '' }
  applyDismissals(t, view)
  return { view, logs, out }
}

test('알림 해제 — 메모와 함께 해제하면 회색 · 노션 안 보냄 · 기록 한 줄, 취소하면 다시, 복구 뒤 새 문제는 다시 울림', () => {
  const mem = emptyMemory()
  const quiet = boothFile(DAY)
  const open = runD(mem, DAY + 11 * MIN, quiet, [])
  assert.equal(open.view.health, 'bad')
  const p = open.view.problems[0]
  assert.equal(p.key, 'offline')
  const d: MonitorDismissal = { target: 'jeiu-pick', key: 'offline', since: p.since, at: DAY + 12 * MIN, memo: '행사를 일찍 마쳤어요' }
  const muted = runD(mem, DAY + 13 * MIN, quiet, [d])
  assert.equal(muted.view.health, 'muted')
  assert.match(muted.view.summary, /알림 해제 · 부스 응답 없음 — 행사를 일찍 마쳤어요/)
  assert.deepEqual(muted.view.problems[0].dismissed, { at: d.at, memo: d.memo })
  assert.equal(muted.logs.filter((e) => e.kind === 'dismiss').length, 1)
  // 다음 확인 — 기록은 다시 안 적고, 쿨다운이 지나도 노션으로 안 보낸다
  const later = runD(mem, DAY + 60 * MIN, quiet, [d])
  assert.equal(later.logs.filter((e) => e.kind === 'dismiss').length, 0)
  assert.equal(later.out.length, 0)
  assert.equal(later.view.health, 'muted')
  // 해제 취소
  const back = runD(mem, DAY + 61 * MIN, quiet, [])
  assert.equal(back.view.health, 'bad')
  assert.equal(back.view.problems[0].dismissed, undefined)
  assert.equal(back.logs.filter((e) => e.kind === 'dismiss' && /취소/.test(e.title)).length, 1)
  // 다시 해제 → 복구 → 새로 끊기면 새 문제라 다시 울린다
  runD(mem, DAY + 62 * MIN, quiet, [d])
  const ok = runD(mem, DAY + 63 * MIN, boothFile(DAY + 63 * MIN), [d])
  assert.equal(ok.view.problems.length, 0)
  assert.equal(ok.view.health, 'ok')
  const again = runD(mem, DAY + 80 * MIN, boothFile(DAY + 63 * MIN), [d])
  assert.equal(again.view.health, 'bad')
  assert.equal(again.view.problems[0].dismissed, undefined)
})

test('요일마다 다른 알림 시간 — 재능대 토 14~17 · 일 14~19', () => {
  const a = cleanAlerts({ ...DEFAULT_ALERTS, open: '14:00', close: '19:00', byDay: { 6: { open: '14:00', close: '17:00' }, 0: { open: '14:00', close: '19:00' }, 9: { open: 'x', close: 'y' } } })
  assert.deepEqual(Object.keys(a.byDay ?? {}), ['0', '6'])
  const kst = (d: string, hm: string) => Date.parse(`${d}T${hm}:00+09:00`)
  assert.equal(withinHours(a, kst('2026-12-26', '16:30')), true)   // 토
  assert.equal(withinHours(a, kst('2026-12-26', '17:30')), false)  // 토 17시 뒤
  assert.equal(withinHours(a, kst('2026-12-27', '18:30')), true)   // 일
  assert.equal(withinHours(a, kst('2026-12-26', '13:30')), false)
  assert.match(hoursLabel(a), /토 14:00~17:00/)
  assert.equal(cleanAlerts(DEFAULT_ALERTS).byDay, undefined)
})

test('AI 비용 — 처음은 한국 9시(UTC 0시)부터 어림, 다음 날은 전날 마지막 값부터, 키를 갈아도 센 것은 지킨다', () => {
  const file: CostFile = { days: {}, last: {} }
  const kst = (d: string, hm: string) => Date.parse(`${d}T${hm}:00+09:00`)
  advanceCost(file, 'jeiu', { usage: 22.7, daily: 7.4, limit: 250, remaining: 227.3 }, kst('2026-12-25', '17:30'))
  assert.equal(file.days['2026-12-25'].jeiu.usd, 7.4)
  assert.equal(file.days['2026-12-25'].jeiu.from, kst('2026-12-25', '09:00'))
  advanceCost(file, 'jeiu', { usage: 23.2, daily: 7.9, limit: 250, remaining: 226.8 }, kst('2026-12-25', '23:59'))
  assert.equal(file.days['2026-12-25'].jeiu.usd, 7.9)
  advanceCost(file, 'jeiu', { usage: 25.2, daily: 2, limit: 250, remaining: 224.8 }, kst('2026-12-26', '15:00'))
  assert.equal(file.days['2026-12-26'].jeiu.usd, 2)
  assert.equal(file.days['2026-12-26'].jeiu.from, kst('2026-12-26', '00:00'))
  advanceCost(file, 'jeiu', { usage: 0.5, daily: 0.5, limit: 250, remaining: 249.5 }, kst('2026-12-26', '15:10'))
  assert.equal(file.days['2026-12-26'].jeiu.usd, 2)
  advanceCost(file, 'jeiu', { usage: 1.5, daily: 1.5, limit: 250, remaining: 248.5 }, kst('2026-12-26', '15:20'))
  assert.equal(file.days['2026-12-26'].jeiu.usd, 3)
  // 한국 새벽에 처음 재면 지금부터
  const f2: CostFile = { days: {}, last: {} }
  advanceCost(f2, 'x', { usage: 10, daily: 4, limit: null, remaining: null }, kst('2026-12-26', '03:00'))
  assert.equal(f2.days['2026-12-26'].x.usd, 0)
})

test('상황판에 보이기 — 옛 설정(shown 없음)은 켜짐, 끈 것만 꺼짐 · 다른 설정은 그대로', () => {
  const c = cleanConfig({ targets: { 'jeiu-pick': { enabled: true, shown: false, alerts: { ...cfg, open: '14:00' } }, 'jimff-stage': { enabled: false, alerts: cfg } } })
  assert.equal(c.targets['jeiu-pick'].shown, false)
  assert.equal(c.targets['jeiu-pick'].alerts.open, '14:00')
  assert.equal(c.targets['jimff-stage'].shown, true)
  assert.equal(c.targets['jimff-stage'].enabled, false)
  assert.equal(c.targets['funground-byeollae'].shown, true)
})

// ───────────── 롯데시네마 cine SALON(무인 · 밤에 끌 수 있음, 2026-12-30)

test('롯데 — 마감(22:00~) · 밤 · 영업 준비(~10:30)에 꺼져 있으면 알리지 않고, 10:30 지나도 안 켜지면 알림', () => {
  const lcfg = { ...cfg, open: '00:00', close: '00:00' }
  const off = Date.UTC(2026, 11, 31, 13, 0) // 한국 22:00
  const mem = emptyMemory()
  const night = run('lotte-cine', mem, off + 60 * MIN, true, (t) => judgeBooth(t, lcfg, boothFile(off), noActs))
  assert.equal(night.health, 'off')
  assert.equal(night.out.length, 0)
  const prep = run('lotte-cine', mem, Date.UTC(2027, 0, 1, 0, 50), true, (t) => judgeBooth(t, lcfg, boothFile(off), noActs)) // 한국 09:50
  assert.equal(prep.out.length, 0)
  assert.match(prep.summary, /영업 준비 중/)
  const morning = Date.UTC(2027, 0, 1, 1, 35) // 한국 10:35
  const late = run('lotte-cine', mem, morning, true, (t) => judgeBooth(t, lcfg, boothFile(off), noActs))
  assert.equal(late.out.length, 1)
  assert.equal(late.out[0].kind, 'offline')
})

test('롯데 — 인화지 30장 아래면 알림 · 100장 아래는 노랑만, 한 단계 15분 넘으면 화면 멈춤', () => {
  const now = Date.UTC(2027, 0, 2, 5, 0) // 한국 14:00
  const few = run('lotte-cine', emptyMemory(), now, true, (t) => judgeBooth(t, cfg, boothFile(now, { paper: { left: 25, roll: '6x4 700장', why: null, at: now } }), noActs))
  assert.equal(few.out.length, 1)
  assert.equal(few.out[0].kind, 'printer')
  const some = run('lotte-cine', emptyMemory(), now, true, (t) => judgeBooth(t, cfg, boothFile(now, { paper: { left: 80, roll: '6x4 700장', why: null, at: now } }), noActs))
  assert.equal(some.out.length, 0)
  assert.equal(some.health, 'warn')
  const stuck = run('lotte-cine', emptyMemory(), now, true, (t) => judgeBooth(t, cfg, boothFile(now, { screen: 'lotte-cine-saju-palm', screenSince: now - 20 * MIN }), noActs))
  assert.equal(stuck.out[0]?.kind, 'screen')
  const fine = run('lotte-cine', emptyMemory(), now, true, (t) => judgeBooth(t, cfg, boothFile(now, { screen: 'lotte-cine-saju-palm', screenSince: now - 2 * MIN }), noActs))
  assert.equal(fine.out.length, 0)
})

test('롯데 — 키 남은 한도 10% 아래면 알림(금액은 안 씀)', () => {
  const now = Date.UTC(2027, 0, 2, 5, 0)
  const low = run('lotte-cine', emptyMemory(), now, true, (t) => judgeBooth(t, cfg, boothFile(now), noActs, { limit: 1000, remaining: 60 }))
  assert.equal(low.out.length, 1)
  assert.ok(!/\$|달러|\d+원/.test(low.out[0].message))
  const ok = run('lotte-cine', emptyMemory(), now, true, (t) => judgeBooth(t, cfg, boothFile(now), noActs, { limit: 1000, remaining: 900 }))
  assert.equal(ok.out.length, 0)
})

test('롯데 — 앱을 끄고(닫힘 신호) PC 를 꺼도 「앱 종료됨」(알림 없음), 다음 10:30 지나도 안 켜지면 알림', () => {
  const lcfg = { ...cfg, open: '00:00', close: '00:00' }
  const quitAt = Date.UTC(2027, 0, 2, 5, 0) // 한국 14:00 — 낮에 끔
  const file = boothFile(quitAt - 1000, { closing: { at: quitAt, reason: '앱 끔(관리자 종료)' } })
  const mem = emptyMemory()
  const later = run('lotte-cine', mem, quitAt + 120 * MIN, true, (t) => judgeBooth(t, lcfg, file, noActs))
  assert.equal(later.health, 'quit')
  assert.equal(later.out.length, 0)
  const next = Date.UTC(2027, 0, 3, 1, 35) // 다음 날 한국 10:35
  const morning = run('lotte-cine', mem, next, true, (t) => judgeBooth(t, lcfg, file, noActs))
  assert.equal(morning.out[0]?.kind, 'offline')
  // 닫힘 신호 없이 끊김(앱이 죽음 · 전원 뽑힘)은 예전처럼 알림
  const dead = run('lotte-cine', emptyMemory(), quitAt + 30 * MIN, true, (t) => judgeBooth(t, lcfg, boothFile(quitAt), noActs))
  assert.equal(dead.out[0]?.kind, 'offline')
})

test('롯데 — 영업 준비(09:30~10:30) · 마감(22:00~23:00)에는 카메라 · 프린터 끊김 · 관리자 창 · 다시 켜기를 알리지 않고, 영업 중에는 알림', () => {
  const lcfg = { ...cfg, open: '00:00', close: '00:00' }
  const camOff = { camera: { seen: true, reachable: true, connected: false, model: null, error: '' } } as Partial<BoothBeatStatus>
  // 09:40 ~ 09:50 — 켜고 카메라 연결 중(여러 번 봐도 알림 없음) · 관리자 창도 노랑 아님
  const mem = emptyMemory()
  for (let i = 0; i < 5; i++) {
    const at = Date.UTC(2027, 0, 2, 0, 40 + i * 2)
    const r = run('lotte-cine', mem, at, true, (t) => judgeBooth(t, lcfg, boothFile(at, { ...camOff, screen: 'admin' }), noActs))
    assert.equal(r.out.length, 0)
    assert.notEqual(r.health, 'warn')
    assert.match(r.summary, /영업 준비 중/)
  }
  // 10:30 지나서도 카메라가 안 붙어 있으면 그때부터 세어 알림
  let opened = 0
  for (let i = 0; i < 3; i++) {
    const at = Date.UTC(2027, 0, 2, 1, 31 + i)
    opened += run('lotte-cine', mem, at, true, (t) => judgeBooth(t, lcfg, boothFile(at, camOff), noActs)).out.length
  }
  assert.equal(opened, 1)
  // 22:20 마감 — 화면을 새로고침 · 닫아도(닫힘 신호) · 꺼져도 알리지 않음
  const close = Date.UTC(2027, 0, 2, 13, 20)
  const m2 = emptyMemory()
  const shut = run('lotte-cine', m2, close + 20 * MIN, true, (t) => judgeBooth(t, lcfg, boothFile(close, { closing: { at: close + 10_000, reason: '화면 닫힘(새로고침)' } }), noActs))
  assert.equal(shut.out.length, 0)
  assert.match(shut.summary, /마감/)
  // 마감 시간 시험 인화 실패가 몰려도 알리지 않음
  const pf = [0, 1].map((k) => ({ at: close + k * MIN, src: 'booth', kind: 'print', ok: false, detail: '시험 인화' })) as DeviceAct[]
  const printTest = run('lotte-cine', emptyMemory(), close + 3 * MIN, true, (t) => judgeBooth(t, lcfg, boothFile(close + 3 * MIN), { fresh: pf, recent: pf }))
  assert.equal(printTest.out.length, 0)
  // 영업 중(14:00) 인화 실패 두 번은 알림
  const day = Date.UTC(2027, 0, 2, 5, 0)
  const pf2 = [0, 1].map((k) => ({ at: day + k * MIN, src: 'booth', kind: 'print', ok: false, detail: '용지 없음' })) as DeviceAct[]
  const printDay = run('lotte-cine', emptyMemory(), day + 3 * MIN, true, (t) => judgeBooth(t, lcfg, boothFile(day + 3 * MIN), { fresh: pf2, recent: pf2 }))
  assert.equal(printDay.out[0]?.kind, 'print-fail')
})
