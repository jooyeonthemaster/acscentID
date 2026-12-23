// 사무실 상황판 판단 규칙 — 1분마다 같은 기억(memory)으로 이어 돌렸을 때 문제를 열고 · 알리고 · 닫는지
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { judgeJimff, judgeSignage, Tracker, type Outgoing } from '../watch'
import { emptyMemory, type TargetMemory } from '../store'
import { MONITOR_TARGETS, type MonitorLogEntry } from '../shared'
import type { OpsStatus } from '@/lib/booth/jimff/ops'
import type { SignageHello, SignageProbe } from '../probe'
import { DEFAULT_ALERTS } from '@/lib/device-remote/shared'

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
  const none: SignageProbe = { ok: false, error: 'PC 가 답하지 않아요', hello: null, via: null, ms: 19000 }
  assert.equal(run('jimff-signage', mem, DAY + 9 * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', none)).out.length, 0)
  const r = run('jimff-signage', mem, DAY + 10 * MIN, true, (t) => judgeSignage(t, cfg, 'ABCD-EFGH', none))
  assert.equal(r.out.length, 1)
  assert.equal(r.out[0].kind, 'offline')
})
