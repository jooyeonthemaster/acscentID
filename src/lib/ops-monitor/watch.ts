// 사무실 상황판 — 1분마다 한 번 돌리는 판단(서버 전용). 크론 /api/cron/ops-watch 와 상황판 「지금 확인」이 부른다.
//
// 기기마다 확인한 값 → 문제를 연다 · 닫는다 → 노션(ERP)으로 알린다 → snapshot(상황판) · memory(다음 판단) · log(기록)를 저장.
// 알리는 규칙(JIMFFLEX · 사이니지 — 별내는 원래 별내 원격 관리가 알리고 여기는 보여 주기만):
//   꺼짐        답이 알림 설정의 offlineMin 분(기본 10분) 넘게 없다
//   카메라      무대 TV 카메라가 3분 넘게 준비 안 됨(오류 · 켜는 중에 멈춤)
//   화면 · 송출  터치 화면 · 안내데스크가 3분 넘게 무대와 안 이어짐 / 사이니지 화면 창이 3분 넘게 멈춤 · 모니터 빠짐 · 띄울 것 없음 · 못 트는 파일
//   AI 합성     15분 안에 세 번 원본으로 인화(합성 실패)
// 노션은 영업 시간 · 감시 켬일 때만, 같은 문제는 30분에 한 번. 영업 시간 밖에 열린 문제는 시간이 되면 그때 알린다. 알린 문제가 풀리면 「해결」도 보낸다.
// 기록에는 기기가 한 일도 하나하나(성공 · 실패, 2026-12-23 사용자 「모든 기기의 모든 액션」): 별내는 기기 일 파일(acts-<날짜>),
// JIMFFLEX 는 상태에 붙어 온 최근 일, 사이니지는 확인할 때마다 바뀐 상태(재생 방식 · 목록 · 모니터 · 앱 · 원격 연결).

import { randomBytes } from 'node:crypto'
import { sendToErp, type AlertKind } from '@/lib/device-remote/alerts'
import { ago, inKstWindow, PRINTER_LABEL, withinHours, type AlertSettings } from '@/lib/device-remote/shared'
import { kstDayOf, listFolderTimes, readActsDay, readAlertState, readControl, readEvents, readJson, readStats, readStatus, writeBytes } from '@/lib/device-remote/store'
import { OPS_ROLE_LABEL, type OpsStatus } from '@/lib/booth/jimff/ops'
import { RESULT_PHOTO_BUCKET, RESULT_PHOTO_EVENT_DIR, resultFileOf, resultTokenCreatedAt } from '@/lib/photobooth/result-photo'
import { createServiceRoleClient } from '@/lib/supabase/service'
import { readCostFile, updateCosts } from './cost'
import { probeAll, type JimffProbe, type SignageProbe } from './probe'
import {
  appendLog, emptyMemory, readConfig, readDismissals, readInbox, readMemory, writeMemory, writeSnapshot,
  type InboxItem, type TargetMemory,
} from './store'
import {
  actLine, boothBeatPath, businessPhase, COST_SOURCES, hoursLabel, mediaThumbFile, MONITOR_TARGETS, PHASE_LABEL, problemAckKey, screenThumbFile, THUMB_DIR, TOUCH_VIEW,
  type BoothBeatFile, type BoothBeatStatus, type MonitorDismissal, type DeviceAct, type ThumbRef, type Health, type MonitorConfig, type MonitorDetail, type MonitorKind, type MonitorLogEntry, type MonitorProblem, type MonitorSnapshot, type TargetDef, type TargetView,
} from './shared'

const COOLDOWN_MS = 30 * 60_000
const BAD_BEATS = 3
const KST_DAY = (ts: number) => new Date(ts + 9 * 3600_000).toISOString().slice(0, 10)
const hm = (ts: number) => new Intl.DateTimeFormat('ko', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ts))
const logId = () => Date.now().toString(36) + randomBytes(3).toString('hex')
const fullName = (t: TargetDef) => `${t.group} ${t.label}`

export interface Outgoing { def: TargetDef; kind: MonitorKind; state: 'problem' | 'resolved'; title: string; message: string; log: MonitorLogEntry }

/** 기기 하나의 판단 — 문제 열기 · 닫기 · 알릴 것 고르기 */
export class Tracker {
  readonly details: MonitorDetail[] = []
  /** 별내처럼 다른 곳이 연 문제(보여 주기만) */
  external: MonitorProblem[] = []
  /** 상황판에서 메모와 함께 「알림 해제」한 것(이 기기 것만) — 해제한 문제는 노션으로 알리지 않고 카드 판단에서 뺀다 */
  dismissals: MonitorDismissal[] = []
  private opened: MonitorProblem[] = []
  constructor(
    readonly def: TargetDef, readonly mem: TargetMemory, readonly now: number, readonly live: boolean,
    private readonly logs: MonitorLogEntry[], private readonly out: Outgoing[],
  ) {}

  log(level: MonitorLogEntry['level'], kind: string, title: string, message: string, extra: Partial<MonitorLogEntry> = {}) {
    const e: MonitorLogEntry = { id: logId(), at: this.now, target: this.def.id, level, kind, title, message, ...extra }
    this.logs.push(e)
    return e
  }
  detail(label: string, value: string, tone?: MonitorDetail['tone']) { this.details.push({ label, value, ...(tone ? { tone } : {}) }) }
  /** 기기가 한 일 하나를 기록에(그 일이 일어난 때로) */
  act(a: DeviceAct) {
    const { title, message } = actLine(a)
    this.log('action', a.kind, title, message, { at: a.at, ok: a.ok, ...(a.ms !== undefined ? { ms: a.ms } : {}), ...(a.program ? { program: a.program } : {}) })
  }

  /** 이번 확인에서 본 상태 — 나쁨이 beats 번 이어지면 문제를 연다, 좋아지면 닫는다 */
  check(key: string, kind: MonitorKind, bad: boolean, title: string, message: string, beats = BAD_BEATS) {
    const open = this.mem.open[key]
    if (bad) {
      this.mem.bad[key] = (this.mem.bad[key] ?? 0) + 1
      if (open) { open.message = message; return }
      if (this.mem.bad[key] >= beats) {
        const p: MonitorProblem = { key, kind, title, message, since: this.now, alerted: false }
        this.mem.open[key] = p
        this.opened.push(p)
      }
      return
    }
    this.mem.bad[key] = 0
    if (open) this.resolve(key, `${open.title} 복구됨`, `${hm(this.now)}에 복구됐어요. ${hm(open.since)}부터 ${ago(open.since, this.now).replace(' 전', '')} 동안 장애였어요.`)
  }

  /** 한 번 일어나고 저절로 사라지는 문제(합성 실패가 몰림) — ttl 지나면 닫는다 */
  burst(key: string, kind: MonitorKind, title: string, message: string, ttlMs: number) {
    const open = this.mem.open[key]
    if (open && this.now - open.since < ttlMs) return
    if (open) delete this.mem.open[key]
    const p: MonitorProblem = { key, kind, title, message, since: this.now, alerted: false }
    this.mem.open[key] = p
    this.opened.push(p)
  }
  expire(key: string, ttlMs: number) {
    const open = this.mem.open[key]
    if (open && this.now - open.since >= ttlMs) delete this.mem.open[key]
  }

  resolve(key: string, title: string, message: string) {
    const open = this.mem.open[key]
    if (!open) return
    delete this.mem.open[key]
    const e = this.log('resolved', open.kind, title, message, { notion: open.alerted ? undefined : 'quiet' })
    // 알렸던 문제만 「해결」을 보낸다(영업 시간 밖이어도 — 열린 걱정을 닫게)
    if (open.alerted) this.out.push({ def: this.def, kind: open.kind, state: 'resolved', title: `${fullName(this.def)} ${title}`, message, log: e })
  }

  dismissalOf(p: Pick<MonitorProblem, 'key' | 'since'>): MonitorDismissal | undefined {
    return this.dismissals.find((d) => d.key === p.key && d.since === p.since)
  }

  /** 끝 — 아직 안 알린 열린 문제를 (영업 시간이면) 알린다. 돌려주는 것은 「알림 해제」 안 한 문제(카드 판단용) */
  finish(): MonitorProblem[] {
    const fresh = new Set(this.opened)
    for (const p of Object.values(this.mem.open)) {
      const can = this.live && this.now - (this.mem.sent[p.key] ?? 0) > COOLDOWN_MS && !this.dismissalOf(p)
      if (fresh.has(p)) {
        const e = this.log('problem', p.kind, p.title, p.message, { notion: can ? undefined : 'quiet' })
        if (can) this.queue(p, e)
      } else if (!p.alerted && can) {
        const e = this.log('info', p.kind, `${p.title} · 계속되는 장애`, `${hm(p.since)}부터 계속되는 장애예요. 그때는 영업 시간 밖이었거나 막 알린 뒤라 지금 알려요. ${p.message}`)
        this.queue(p, e)
      }
    }
    return Object.values(this.mem.open).filter((p) => !this.dismissalOf(p))
  }
  private queue(p: MonitorProblem, e: MonitorLogEntry) {
    p.alerted = true
    this.mem.sent[p.key] = this.now
    this.out.push({ def: this.def, kind: p.kind, state: 'problem', title: `${fullName(this.def)} ${p.title}`, message: p.message, log: e })
  }
}

/**
 * 「알림 해제」를 카드에 붙인다(2026-12-25) — 문제마다 해제 표 · 기록에 해제 / 해제 취소 한 줄 · 열린 문제가 모두 해제면 카드는 회색 「알림 해제」.
 * 크론이 판단한 뒤(judge*) 부른다. 해제는 그 문제(같은 key · since)에만 — 복구됐다 다시 생기면 새 문제라 다시 울린다
 */
export function applyDismissals(t: Tracker, view: TargetView): void {
  const { mem } = t
  const logged = new Set(mem.dismissLogged ?? [])
  const keep = new Set<string>()
  for (const p of view.problems) {
    const ack = problemAckKey(view.id, p)
    const d = t.dismissalOf(p)
    if (d) {
      p.dismissed = { at: d.at, memo: d.memo }
      keep.add(ack)
      if (!logged.has(ack)) t.log('info', 'dismiss', `알림 해제 · ${p.title}`, d.memo ? `메모: ${d.memo}` : '메모 없음', { at: d.at })
    } else {
      delete p.dismissed
      if (logged.has(ack)) t.log('info', 'dismiss', `알림 해제 취소 · ${p.title}`, '다시 경고하고 노션으로 알려요.')
    }
  }
  mem.dismissLogged = [...keep]
  const muted = view.problems.filter((p) => p.dismissed)
  if (!muted.length) return
  const active = view.problems.filter((p) => !p.dismissed)
  if (!active.length) {
    if (view.health !== 'paused') view.health = 'muted'
    const m = muted[0]
    view.summary = `알림 해제 · ${m.title}${m.dismissed?.memo ? ` — ${m.dismissed.memo}` : ''}`
  } else if (muted.some((p) => view.summary === p.title)) view.summary = active[0].title
}

function healthOf(problems: MonitorProblem[], live: boolean, warn: boolean, offline: boolean): Health {
  if (offline && !live) return 'off'
  if (problems.length) return live ? 'bad' : 'warn'
  return warn ? 'warn' : 'ok'
}

// ───────────── JIMFFLEX 현장 기기(무대 · 터치 · 데스크)


/** JIMFFLEX 오늘 손님 — 결과 저장소(행사 폴더)의 오늘 팀 · 사람 수 · 마지막 팀 시각. 세 기기 카드가 같이 쓴다(관리자 「결과 보기」와 같은 셈) */
export interface JimffGuests { teams: number; people: number; lastAt: number | null }

export async function readJimffGuests(now: number): Promise<JimffGuests | null> {
  const sb = createServiceRoleClient()
  // 토큰 앞 8글자가 만든 시각(36진수)이라 이름 거꾸로 = 최근 것부터. 하루 팀 · 결과지가 1000개를 넘을 일은 없다
  const { data, error } = await sb.storage.from(RESULT_PHOTO_BUCKET).list(RESULT_PHOTO_EVENT_DIR, { limit: 1000, sortBy: { column: 'name', order: 'desc' } })
  if (error || !data) return null
  const today = KST_DAY(now)
  const teams = new Map<string, number>()
  let lastAt: number | null = null
  for (const f of data) {
    const r = resultFileOf(f.name)
    if (!r) continue
    const at = resultTokenCreatedAt(r.token)
    if (at > now + 60_000) continue
    if (lastAt === null || at > lastAt) lastAt = at
    if (KST_DAY(at) !== today) continue
    const n = r.part && /^[sf]\d$/.test(r.part) ? Number(r.part.slice(1)) : 1
    teams.set(r.token, Math.max(teams.get(r.token) ?? 1, n))
  }
  return { teams: teams.size, people: [...teams.values()].reduce((a, b) => a + b, 0), lastAt }
}

/** 기기 카드 공통 줄 — 모든 기기가 같은 차례: 지금 · 오늘 · 마지막 손님 · (기기마다 장비) · 앱 (2026-12-23 사용자 「상태창 통일감」) */
const lastGuestLine = (at: number | null | undefined, now: number) => (at ? `${hm(at)} (${ago(at, now)})` : '오늘 없음')

export function judgeJimff(t: Tracker, cfg: AlertSettings, probe: JimffProbe, inbox: InboxItem[], guests: JimffGuests | null = null): Pick<TargetView, 'health' | 'summary' | 'lastSeen'> {
  const { def, mem, now, live } = t
  const role = def.role!
  if (!probe.ok) {
    t.detail('확인', `이번 확인 실패 · ${probe.error ?? ''}`, 'warn')
    return { health: mem.lastSeen ? 'warn' : 'unknown', summary: '서버가 이번에는 확인하지 못했어요', lastSeen: mem.lastSeen }
  }
  const mine = probe.devices.filter((d) => d.role === role)
  // 앱으로 켠 기기를 먼저(브라우저로 연 시험 화면보다) · 같은 역할이 여럿이면 늦게 켠 것
  const pick = [...mine].sort((a, b) => Number(Boolean(b.app)) - Number(Boolean(a.app)) || b.since - a.since)[0] as OpsStatus | undefined
  const silentMin = mem.lastSeen ? Math.floor((now - mem.lastSeen) / 60_000) : null
  if (!pick) {
    const off = silentMin !== null && silentMin >= cfg.offlineMin
    t.check('offline', 'offline', off, `${OPS_ROLE_LABEL[role]} 응답 없음`,
      `${silentMin ?? '?'}분째 응답이 없어요(마지막 응답 ${mem.lastSeen ? hm(mem.lastSeen) : '기록 없음'}). 현장에 앱과 와이파이를 확인해 달라고 해 주세요.`, 1)
    const problems = t.finish()
    if (!mem.lastSeen) return { health: 'unknown', summary: '아직 이 기기에서 응답이 없어요', lastSeen: null }
    t.detail('마지막 응답', `${hm(mem.lastSeen)} (${ago(mem.lastSeen, now)})`, off ? 'bad' : 'warn')
    return { health: off ? healthOf(problems, live, true, true) : 'warn', summary: off ? `${silentMin}분째 응답 없음` : `${silentMin}분째 응답 없음 · 지켜보는 중`, lastSeen: mem.lastSeen }
  }
  mem.lastSeen = now
  t.check('offline', 'offline', false, '', '', 1)
  // 기기가 한 일(상태에 붙어 온 최근 10분) — 지난번에 옮긴 뒤 것만
  const acts = (pick.acts ?? []).filter((a) => a.at > (mem.cursor ?? 0))
  for (const a of acts) t.act(a)
  if (acts.length) mem.cursor = Math.max(mem.cursor ?? 0, ...acts.map((a) => a.at))
  let warn = false
  let summary = '정상'
  // 오늘 · 마지막 손님 — 결과 저장소(못 읽으면 무대 TV 가 센 오늘 촬영 수)
  const stage = probe.devices.find((d) => d.role === 'stage')
  const todayTeams = guests?.teams ?? stage?.todayShots ?? pick.todayShots ?? 0
  const todayLine = guests ? `${guests.teams}팀 · 손님 ${guests.people}명` : `${todayTeams}팀`
  const lastAt = guests?.lastAt && KST_DAY(guests.lastAt) === KST_DAY(now) ? guests.lastAt : null
  const common = (nowLabel: string, tone?: MonitorDetail['tone']) => {
    t.detail('지금', nowLabel, tone)
    t.detail('오늘', todayLine)
    t.detail('마지막 손님', lastGuestLine(lastAt, now))
  }

  if (role === 'stage') {
    const cam = pick.camera ?? ''
    t.check('camera', 'camera', cam !== 'ready', '카메라 장애',
      `무대 TV 카메라가 3분 넘게 ${cam === 'error' ? '오류 상태' : '준비되지 않은 상태'}라 손님이 촬영할 수 없어요. 카메라 전원과 USB 선을 확인하고 통합 관리자 운영자 화면에서 「카메라 다시 연결」을 눌러 주세요.`)
    const phase = PHASE_LABEL[pick.phase ?? ''] ?? pick.phase ?? '—'
    common(pick.making && pick.phase === 'idle' ? `${phase} · AI 합성 중` : phase)
    t.detail('카메라', cam === 'ready' ? '연결됨' : cam === 'error' ? '오류' : cam === 'starting' ? '켜는 중' : '알 수 없음', cam === 'ready' ? 'ok' : 'bad')
    if (pick.operator) { t.detail('운영자 화면', '열려 있음', 'warn'); warn = true }
    summary = cam === 'ready' ? `${phase} · 오늘 ${todayTeams}팀` : '카메라 확인 필요'
    // AI 합성 실패(부스가 원본으로 인화) — 15분 안에 세 번
    const fails = inbox.filter((e) => e.target === def.id && e.kind === 'api-fail' && now - e.at < 15 * 60_000)
    if (fails.length >= 3) t.burst('ai', 'api-fail', `AI 합성 실패 ${fails.length}번`, `최근 15분 동안 AI 합성이 ${fails.length}번 실패해 원본 사진으로 인화했어요(마지막 실패: ${fails[fails.length - 1].detail.slice(0, 120)}). AI 서버, 키 한도, 현장 인터넷을 확인해 주세요.`, COOLDOWN_MS)
    else t.expire('ai', COOLDOWN_MS)
    const today = inbox.filter((e) => e.target === def.id && e.kind === 'api-fail' && KST_DAY(e.at) === KST_DAY(now)).length
    t.detail('오늘 합성 실패', `${today}번`, today ? 'warn' : 'ok')
  } else {
    const linked = pick.linked !== false
    const what = role === 'touch' ? '터치 화면과 무대 TV 연결이' : '안내데스크와 부스 연결이'
    t.check('link', 'screen', !linked, role === 'touch' ? '무대 TV 연결 끊김' : '부스 연결 끊김',
      `${what} 3분 넘게 끊겨 ${role === 'touch' ? '손님이 접수할 수 없어요' : '찍은 사진이 데스크로 오지 않아요'}. 두 기기의 앱과 와이파이를 확인하고 통합 관리자에서 「새로고침」을 눌러 주세요.`)
    if (role === 'touch') {
      const view = TOUCH_VIEW[pick.view ?? ''] ?? pick.view ?? '—'
      common(view)
      t.detail('무대 TV', linked ? '연결됨' : '연결 끊김', linked ? 'ok' : 'bad')
      summary = linked ? `${view} · 오늘 ${todayTeams}팀` : '무대 TV 연결 끊김'
    } else {
      const waiting = pick.waiting ?? 0
      const nowLabel = waiting ? `인화 대기 ${waiting}장` : '대기 중'
      common(nowLabel, waiting >= 5 ? 'warn' : undefined)
      t.detail('부스', linked ? '연결됨' : '연결 끊김', linked ? 'ok' : 'bad')
      if (waiting >= 5) warn = true
      summary = linked ? `${nowLabel} · 오늘 ${todayTeams}팀` : '부스 연결 끊김'
    }
  }
  if (pick.app) {
    t.detail('앱', `${pick.app.version}${pick.app.staged ? ' · 업데이트 대기' : ''}`)
    if (pick.app.error) { t.detail('앱 오류', pick.app.error.slice(0, 80), 'warn'); warn = true }
  } else { t.detail('앱', '브라우저로 열림', 'warn'); warn = true }
  if (mine.length > 1) { t.detail('같은 역할 기기', `${mine.length}대 실행 중`, 'warn'); warn = true }
  const problems = t.finish()
  return { health: healthOf(problems, live, warn, false), summary: problems.length ? problems[0].title : summary, lastSeen: now }
}

// ───────────── 사이니지 PC

const r0 = (r: { connected?: boolean; via?: string } | undefined) => (r?.connected ? (r.via === 'http' ? '우회 연결' : '실시간') : '연결 끊김')

export function judgeSignage(t: Tracker, cfg: AlertSettings, code: string | undefined, probe: SignageProbe | undefined): Pick<TargetView, 'health' | 'summary' | 'lastSeen'> {
  const { mem, now, live } = t
  if (!code) { t.finish(); return { health: 'unknown', summary: '상황판 설정에서 원격 코드를 넣어 주세요', lastSeen: null } }
  if (!probe || !probe.ok || !probe.hello) {
    // 우리 쪽(실시간 서버)이 문제면 꺼짐으로 세지 않는다
    if (probe?.error?.startsWith('실시간 채널')) {
      t.detail('확인', `이번 확인 실패 · ${probe.error}`, 'warn')
      t.finish()
      return { health: mem.lastSeen ? 'warn' : 'unknown', summary: '서버가 이번에는 확인하지 못했어요', lastSeen: mem.lastSeen }
    }
    const silentMin = mem.lastSeen ? Math.floor((now - mem.lastSeen) / 60_000) : null
    const off = silentMin !== null && silentMin >= cfg.offlineMin
    t.check('offline', 'offline', off, '사이니지 PC 응답 없음',
      `사이니지 PC 가 ${silentMin ?? '?'}분째 응답하지 않아요(마지막 응답 ${mem.lastSeen ? hm(mem.lastSeen) : '기록 없음'}). PC 전원 · 앱 · 인터넷을 애니데스크로 확인하거나 현장에 확인해 달라고 해 주세요.`, 1)
    const problems = t.finish()
    if (!mem.lastSeen) return { health: 'unknown', summary: `아직 응답이 없어요(${probe?.error ?? ''})`, lastSeen: null }
    t.detail('마지막 응답', `${hm(mem.lastSeen)} (${ago(mem.lastSeen, now)})`, off ? 'bad' : 'warn')
    return { health: off ? healthOf(problems, live, true, true) : 'warn', summary: off ? `${silentMin}분째 응답 없음` : `${silentMin}분째 응답 없음 · 지켜보는 중`, lastSeen: mem.lastSeen }
  }
  const h = probe.hello
  mem.lastSeen = now
  t.check('offline', 'offline', false, '', '', 1)
  const prev = mem.prev ?? {}
  // 화면 창은 10초마다 보고한다 — 지난 확인과 20초 넘게 떨어져 있을 때만 「멈춤」을 잰다(시계는 PC 것이라 서로 비교만).
  // 간격이 좁은 확인(「지금 확인」을 잇달아 누름)은 지난 값을 그대로 두고 멈춤을 세지 않는다
  const spaced = now - (prev._probe ?? 0) > 20_000
  const next: Record<string, number> = spaced ? { _probe: now } : { ...prev }
  let warn = false
  const lines: string[] = []
  for (const x of ['A', 'B']) {
    const sc = h.state.screens?.[x]
    if (!sc || sc.display === 'off') { t.detail(`화면 ${x}`, '사용 안 함'); continue }
    const st = h.status?.[x] ?? null
    if (spaced && st) next[x] = st.at
    const frozen = Boolean(spaced && st && prev[x] !== undefined && st.at === prev[x])
    const onMonitor = h.displays?.some((d) => d.usedBy?.includes(x))
    const empty = (sc.list?.length ?? 0) === 0 && !sc.pinned
    const cantPlay = sc.mode === 'play' && !empty && Boolean(st) && !st?.mediaId
    // [카드 칸에 쓰는 짧은 말, 알림 문장]
    const [why, whyMsg] = !st ? ['화면 창 응답 없음', `사이니지 화면 ${x} 창이 응답하지 않아요. 창이 닫혔을 수 있으니 사이니지 원격이나 애니데스크로 확인해 주세요.`]
      : frozen ? ['화면 창 멈춤', `사이니지 화면 ${x} 창이 1분 넘게 멈춰 있어요. 사이니지 원격이나 애니데스크로 확인해 주세요.`]
      : !onMonitor ? ['모니터 신호 없음', `사이니지 화면 ${x}가 모니터에 나오지 않아요. 모니터 전원과 HDMI 연결을 확인해 주세요.`]
      : empty ? ['재생 목록 비어 있음', `사이니지 화면 ${x}의 재생 목록이 비어 있어요. 사이니지 원격에서 사진이나 영상을 넣어 주세요.`]
      : cantPlay ? ['재생할 수 없는 파일', `사이니지 화면 ${x}가 재생 목록의 파일을 재생하지 못하고 있어요. 지원하지 않는 형식일 수 있으니 사이니지 원격으로 확인해 주세요.`]
      : ['', '']
    if (spaced || why) t.check(`screen-${x}`, 'screen', Boolean(why), `화면 ${x} 재생 장애`, whyMsg)
    const manual = sc.mode === 'black' ? '검은 화면(수동)' : sc.mode === 'pause' ? '일시 정지(수동)' : ''
    if (manual) warn = true
    const playing = st?.mediaId ? `재생 중 ${Math.max(1, (st.index ?? 0) + 1)}/${st.count}` : '—'
    t.detail(`화면 ${x}`, why || manual || (sc.pinned ? '고정 재생 중' : playing), why ? 'bad' : manual ? 'warn' : 'ok')
    lines.push(`${x} ${why ? '장애' : manual ? manual.split('(')[0] : '재생 중'}`)
  }
  mem.prev = next
  // 바뀐 상태를 기록에(재생 방식 · 고정 · 목록 수 · 모니터 · 보관함 · 앱 · 원격 연결) — 처음 확인 때는 지금 값만 기억
  const sig: Record<string, string> = {
    monitors: String(h.displays?.length ?? 0), media: String(h.state.media?.length ?? 0), app: h.info?.version ?? '',
    remote: r0(h.info?.remote), update: h.info?.update?.state === 'error' ? `실패 ${h.info.update.error ?? ''}`.slice(0, 60) : '',
  }
  for (const x of ['A', 'B']) {
    const sc = h.state.screens?.[x]
    sig[`${x}.on`] = !sc || sc.display === 'off' ? '사용 안 함' : '사용'
    if (!sc || sc.display === 'off') continue
    sig[`${x}.mode`] = sc.mode === 'black' ? '검은 화면' : sc.mode === 'pause' ? '일시 정지' : '재생'
    sig[`${x}.pinned`] = sc.pinned ? '고정' : '고정 해제'
    sig[`${x}.list`] = String(sc.list?.length ?? 0)
    sig[`${x}.monitor`] = h.displays?.some((d) => d.usedBy?.includes(x)) ? '연결됨' : '신호 없음'
  }
  // 기억해 둔 값은 화면 문구 그대로라, 문구를 바꾸면(2026-12-24 문구 통일) 옛 값과 비교하지 않고 지금 값만 기억한다 — 바뀌지 않은 상태가 기록에 「바뀜」으로 남지 않게
  sig._v = '2'
  const was = mem.sig?._v === sig._v ? mem.sig : undefined
  if (was) {
    for (const [k, v] of Object.entries(sig)) {
      if (was[k] === undefined || was[k] === v) continue
      const [scr, field] = k.includes('.') ? k.split('.') : ['', k]
      const name = scr ? `화면 ${scr} ` : ''
      const label = field === 'mode' ? '재생 방식' : field === 'pinned' ? '고정 상태' : field === 'list' ? '재생 목록' : field === 'monitor' ? '모니터' : field === 'on' ? '사용' : field === 'monitors' ? '연결된 모니터' : field === 'media' ? '보관함' : field === 'app' ? '앱 버전' : field === 'remote' ? '원격 연결' : '업데이트'
      const unit = field === 'list' || field === 'media' ? '개' : field === 'monitors' ? '대' : ''
      const bad = (field === 'monitor' && v === '신호 없음') || (field === 'remote' && v === '연결 끊김') || (field === 'update' && v !== '') || (field === 'monitors' && Number(v) < Number(was[k]))
      t.act({ at: now, src: 'signage', kind: 'state', ok: !bad, detail: `${name}${label} ${was[k] || '없음'}${unit} → ${v || '없음'}${unit}` })
    }
  }
  mem.sig = sig
  t.detail('모니터', `${h.displays?.length ?? 0}대 연결됨`)
  t.detail('보관함', `${h.state.media?.length ?? 0}개`)
  const r = h.info?.remote
  t.detail('원격 연결', r?.connected ? (r.via === 'http' ? '우회 연결(HTTPS)' : '실시간') : '연결 끊김', r?.connected ? (r.via === 'http' ? 'warn' : 'ok') : 'warn')
  if (probe.via === 'mailbox') { t.detail('연결 방식', '우회 연결', 'warn') }
  if (h.info?.update?.state === 'error') { t.detail('업데이트', `실패 · ${h.info.update.error ?? ''}`.slice(0, 80), 'warn'); warn = true }
  const skipped = h.info?.inboxSkipped?.length ?? 0
  if (skipped) { t.detail('가져오기 폴더', `가져오지 못한 파일 ${skipped}개`, 'warn'); warn = true }
  t.detail('앱', h.info?.version ?? '—')
  const problems = t.finish()
  return { health: healthOf(problems, live, warn, false), summary: problems.length ? problems[0].title : lines.join(' · ') || '실행 중', lastSeen: now }
}

// ───────────── 별내 체험기(보여 주기만 — 알림은 별내 원격 관리 lib/device-remote)

const FG_OPEN_TITLE: Record<string, string> = { offline: '응답 없음', camera: '카메라 장애', printer: '프린터 장애' }
const FG_SENT_TITLE: Record<string, string> = { 'print-fail': '인쇄 실패 반복', 'api-fail': '결과물 생성 실패 반복' }
const FG_EVENT_TITLE: Record<string, string> = { 'print-fail': '인쇄 실패', 'api-fail': '서버 · AI 실패', error: '화면 오류', camera: '카메라', boot: '실행 · 새로고침', remote: '원격 명령', network: '인터넷 끊김', off: '앱 꺼져 있었음' }

/** 별내 기기 일 — 지난번 읽은 뒤 것(어제 · 오늘 파일). on = 이 기기가 기기 일을 보내기 시작했나(그 전 앱 화면은 문제 기록만) */
async function readFgActs(device: string, mem: TargetMemory, now: number): Promise<{ on: boolean; list: DeviceAct[] }> {
  const after = mem.actCursor ?? now - 2 * 3600_000
  const days = [...new Set([kstDayOf(Math.max(after, now - 86400_000)), kstDayOf(now)])]
  const all = (await Promise.all(days.map((d) => readActsDay(device, d)))).flat()
  const list = all.filter((a) => a.at > after)
  if (list.length) mem.actCursor = Math.max(...list.map((a) => a.at))
  return { on: all.length > 0 || mem.actCursor !== undefined, list }
}

async function judgeFunground(t: Tracker, monitorOn: boolean): Promise<Pick<TargetView, 'health' | 'summary' | 'lastSeen' | 'live' | 'hours'>> {
  const { def, mem, now } = t
  const [status, state, events, control, stats] = await Promise.all([readStatus(def.id), readAlertState(def.id), readEvents(def.id), readControl(def.id), readStats(def.id)])
  const hours = control.alerts
  const live = monitorOn && hours.enabled && withinHours(hours, now)
  const problems: MonitorProblem[] = []
  // 열린 문제(꺼짐 · 카메라 · 프린터) — 별내 원격 관리가 노션으로 이미 알렸다
  const open: Record<string, MonitorProblem> = {}
  for (const [k, since] of Object.entries(state.open)) {
    const p: MonitorProblem = { key: k, kind: (k as MonitorKind), title: FG_OPEN_TITLE[k] ?? k, message: '', since, alerted: true, external: true }
    if (k === 'offline' && status?.closing) p.title = '연결 끊김'
    p.message = k === 'offline' && status?.closing ? `${hm(status.closing.at)}에 앱이 꺼졌어요(${status.closing.reason}). 일부러 끈 게 아니면 매장에 앱을 다시 실행해 달라고 해 주세요.`
      : k === 'offline' ? `${ago(status?.receivedAt, now).replace(' 전', '')}째 응답이 없어요. 매장에 기기 전원과 인터넷, 앱을 확인해 달라고 해 주세요.`
      : k === 'camera' ? `캐논 카메라가 연결되지 않아요${status?.camera?.error ? `(${status.camera.error.slice(0, 80)})` : ''}. 카메라 전원, USB 선, 렌즈 캡을 확인해 주세요.`
      : `사진 프린터가 ${status?.printerState ? PRINTER_LABEL[status.printerState] : '장애'} 상태예요. 전원, USB 선, 용지를 확인해 주세요.`
    open[k] = p
    problems.push(p)
  }
  for (const [k, at] of Object.entries(state.sent)) {
    if (!FG_SENT_TITLE[k] || now - at > COOLDOWN_MS) continue
    const recent = events.filter((e) => e.kind === k && now - e.at < 20 * 60_000)
    problems.push({ key: k, kind: k as MonitorKind, title: FG_SENT_TITLE[k], message: recent.length ? `최근 ${recent.length}번 실패했어요(마지막: ${recent[recent.length - 1].detail.slice(0, 120)}).` : '최근 실패가 반복됐어요.', since: at, alerted: true, external: true })
  }
  // 기록 — 열림 · 닫힘 · 새 알림 · 새 문제 기록
  const before = mem.open
  for (const [k, p] of Object.entries(open)) if (!before[k] || before[k].since !== p.since) t.log('problem', p.kind, p.title, p.message, { notion: 'external' })
  for (const [k, p] of Object.entries(before)) if (!open[k]) t.log('resolved', p.kind, `${p.title} 복구됨`, `${hm(now)} 확인 때 복구돼 있었어요.`, { notion: 'external' })
  for (const [k, at] of Object.entries(state.sent)) if (FG_SENT_TITLE[k] && at > (mem.sent[k] ?? 0) && mem.cursor) t.log('problem', k, FG_SENT_TITLE[k], problems.find((p) => p.key === k)?.message ?? '', { notion: 'external' })
  mem.open = open
  mem.sent = { ...state.sent }
  const cursor = mem.cursor ?? now - 2 * 3600_000
  // 서버 요청 실패 · 인화 실패는 기기 일(acts)에 성공과 함께 하나하나 온다 — 문제 기록 쪽은 건너뛴다(같은 일이 두 줄로 안 나오게)
  const fgActs = await readFgActs(def.id, mem, now)
  for (const e of events.filter((x) => x.at > cursor)) {
    if (fgActs.on && (e.kind === 'api-fail' || e.kind === 'print-fail')) continue
    t.log(e.kind === 'boot' || e.kind === 'remote' ? 'info' : 'event', e.kind, `${FG_EVENT_TITLE[e.kind] ?? e.kind}${e.program ? ` · ${e.program.toUpperCase()}` : ''}`, e.detail, { at: e.at })
  }
  mem.cursor = Math.max(cursor, ...events.map((e) => e.at))
  for (const a of fgActs.list) t.act(a)

  const lastSeen = status?.receivedAt ?? null
  mem.lastSeen = lastSeen
  const silent = lastSeen ? now - lastSeen : Infinity
  let warn = false
  if (!status) return { health: 'unknown', summary: '아직 응답이 없어요', lastSeen: null, live, hours: hoursLabel(hours) }
  // 앱이 꺼졌다(닫히며 보낸 마지막 신호 뒤 1분 넘게 조용 — 다시 불러오기면 몇 초 안에 새 신호가 덮는다). 기록엔 한 번만
  const closed = status.closing && silent > 90_000 ? status.closing : null
  // 관리자가 스스로 끈 것(관리자 창 「앱 종료」) — 연결 끊김이 아니라 「앱 종료됨」. 예전 화면(닫힘 신호 없음)은 관리자 창이 열린 채 3분 넘게 끊겼으면 그렇게 본다
  const quit = closed?.admin ? { at: closed.at, why: '관리자 창에서 종료' }
    : !status.closing && status.screen === 'admin' && silent > 3 * 60_000 ? { at: status.receivedAt, why: '관리자 창이 열린 채 끊겨 관리자 창에서 종료한 것으로 보여요' } : null
  if (quit) {
    if (mem.closedLogged !== quit.at) { t.log('info', 'off', '앱 종료됨', `${hm(quit.at)} · ${quit.why}`, { at: status.receivedAt }); mem.closedLogged = quit.at }
    t.detail('앱 종료됨', `${hm(quit.at)} · ${quit.why}`)
    // 꺼짐 알림이 이미 열려 있었어도(예전 화면) 카드에선 문제로 보이지 않게 — 기억(mem.open)은 그대로 둬야 다음 확인 때 다시 적지 않는다
    if (open.offline) problems.splice(problems.indexOf(open.offline), 1)
  } else if (closed) {
    if (mem.closedLogged !== closed.at) { t.log('event', 'off', '연결 끊김', `${hm(closed.at)} · ${closed.reason}`, { at: status.receivedAt }); mem.closedLogged = closed.at }
    t.detail('연결 끊김', `${hm(closed.at)} · ${closed.reason}`, 'warn'); warn = true
  } else if (silent > 3 * 60_000 && !open.offline) { t.detail('응답', `${Math.floor(silent / 60_000)}분째 없음`, 'warn'); warn = true }
  const today = stats.days[KST_DAY(now)] ?? {}
  const sum = (k: 'start' | 'print') => Object.values(today).reduce((s, c) => s + (c[k] ?? 0), 0)
  t.detail('지금', quit ? '앱 종료됨' : status.screen === 'start' ? '대기 중(시작 화면)' : status.screen === 'admin' ? '관리자 창' : `${status.screen.toUpperCase()} 체험 중`)
  t.detail('오늘', `손님 ${sum('start')}명 · 인쇄 ${sum('print')}장`)
  t.detail('마지막 손님', lastGuestLine(status.lastGuestAt && KST_DAY(status.lastGuestAt) === KST_DAY(now) ? status.lastGuestAt : null, now))
  if (status.camera) t.detail('카메라', status.camera.connected ? status.camera.model ?? '연결됨' : '연결 끊김', status.camera.connected ? 'ok' : 'bad')
  if (status.printerState) t.detail('프린터', PRINTER_LABEL[status.printerState], status.printerState === 'ok' ? 'ok' : 'bad')
  if (status.notice.active) { t.detail('운영 안내', status.notice.title || '안내 표시 중', 'warn'); warn = true }
  if (status.fakeGuest) { t.detail('가상 손님 시험', '켜져 있음', 'warn'); warn = true }
  if (status.hidden.length) t.detail('꺼 둔 체험', status.hidden.join(' · ').toUpperCase())
  const nets = events.filter((e) => e.kind === 'network' && KST_DAY(e.at) === KST_DAY(now))
  if (nets.length) { t.detail('오늘 인터넷 끊김', `${nets.length}번 · 마지막 ${nets[nets.length - 1].detail.split(' 끊김')[0]}`, 'warn') }
  t.detail('앱', status.app ?? '브라우저로 열림')
  const health: Health = quit && !problems.length ? 'quit' : (open.offline || closed) && !live ? 'off' : problems.length ? (live ? 'bad' : 'warn') : warn ? 'warn' : 'ok'
  const summary = quit && !problems.length ? `앱 종료됨 · ${hm(quit.at)}` : problems.length ? problems[0].title : closed ? `연결 끊김 · ${hm(closed.at)}` : warn && silent > 3 * 60_000 ? `${Math.floor(silent / 60_000)}분째 응답 없음` : `${status.screen === 'start' ? '대기 중' : `${status.screen.toUpperCase()} 체험 중`} · 오늘 ${sum('start')}명`
  // 별내 문제는 Tracker 의 열린 문제가 아니다 — 보여 주기용으로 따로 돌려준다
  t.external = problems
  return { health, summary, lastSeen, live, hours: hoursLabel(hours) }
}

// ───────────── 일반 포토부스(재능대 고르기 부스 등, 2026-12-25) — 부스 화면이 1분마다 보낸 상태(lib/ops-monitor/booth-beat.ts)

const BOOTH_PROGRAM: Record<string, string> = { tone: 'TONE!', skin: 'SKIN!', 'idol-makeup': 'IDOL!', 'lotte-cine-saju-palm': '사주+손금' }
const boothProgram = (id: string) => BOOTH_PROGRAM[id] ?? id.toUpperCase()
/** AI 가 몰려 실패할 때 볼 키 — 행사 전용 키가 있으면 그 이름(롯데시네마는 부스 공용 키를 같이 쓴다) */
const boothKeyLine = (id: string) => { const k = COST_SOURCES.find((c) => c.targets.includes(id))?.keyName; return k ? `행사 키(${k})` : '부스 AI 키(공용)' }
/** 고르기 부스는 「고르는 화면」, 프로그램 하나짜리 부스는 「시작 화면」 */
const boothIdle = (id: string) => (id === 'jeiu-pick' ? '고르는 화면' : '시작 화면')
/** 신호가 이보다 오래되면 카메라 · 프린터는 이번에 판단하지 않는다(지난 값으로 장애를 세지 않게) */
const BOOTH_FRESH_MS = 150_000
const BOOTH_BURST_MS = 15 * 60_000
/** AI · 저장 요청(실패가 몰리면 알릴 것) */
const BOOTH_AI_API = /\/api\/photobooth\/(skin|tone|idol|program|result|reading|portrait)|\/api\/kiosk\/share/

/** 부스 기기 일 — 지난번 읽은 뒤 것(기록에 옮길 것)과 최근 15분 것(실패가 몰렸나) */
async function readBoothActs(device: string, mem: TargetMemory, now: number): Promise<{ fresh: DeviceAct[]; recent: DeviceAct[] }> {
  const after = mem.actCursor ?? now - 2 * 3600_000
  const days = [...new Set([kstDayOf(Math.min(after, now - BOOTH_BURST_MS)), kstDayOf(now)])].slice(-2)
  const all = (await Promise.all(days.map((d) => readActsDay(device, d)))).flat()
  const fresh = all.filter((a) => a.at > after)
  if (fresh.length) mem.actCursor = Math.max(...fresh.map((a) => a.at))
  return { fresh, recent: all.filter((a) => now - a.at < BOOTH_BURST_MS) }
}

/** 행사 키 한도 — 남은 몫이 이 비율 · 금액 아래면 알린다(금액은 알림 글에 싣지 않는다 — 화면에 원가 표시 금지) */
const KEY_LOW_RATIO = 0.1
const KEY_LOW_USD = 30
/** 남은 인화지(4x6 장) — 노랑 · 노션 알림 */
const PAPER_WARN = 100
const PAPER_ALERT = 30
/** 시작 화면이 아닌 한 단계가 이만큼 이어지면 멈춘 것(손님이 없으면 흐름은 스스로 시작 화면으로 돌아온다) */
const STUCK_MS = 15 * 60_000

/** after 다음에 오는 한국 시각 HH:MM(같은 날 지났으면 다음 날) */
function nextKstTime(hhmm: string, after: number): number {
  const day = new Date(after + 9 * 3600_000).toISOString().slice(0, 10)
  let at = Date.parse(`${day}T${/^\d{2}:\d{2}$/.test(hhmm) ? hhmm : '09:00'}:00+09:00`)
  if (at <= after) at += 86_400_000
  return at
}

export function judgeBooth(t: Tracker, cfg: AlertSettings, file: BoothBeatFile | null, acts: { fresh: DeviceAct[]; recent: DeviceAct[] }, key: { limit: number | null; remaining: number | null } | null = null): Pick<TargetView, 'health' | 'summary' | 'lastSeen'> {
  const { mem, now, live } = t
  for (const a of acts.fresh) t.act(a)
  const units = Object.values(file?.units ?? {})
  // 앱으로 켠 화면을 먼저(브라우저로 연 시험 화면보다) · 그다음 늦게 받은 것
  const pick = [...units].sort((a, b) => Number(b.status.inApp) - Number(a.status.inApp) || b.receivedAt - a.receivedAt)[0]
  if (!pick) {
    t.finish()
    return { health: 'unknown', summary: '아직 이 부스에서 응답이 없어요. 부스 화면이 새 배포를 받으면 1~2분 안에 와요.', lastSeen: null }
  }
  const st = pick.status
  const seen = pick.receivedAt
  mem.lastSeen = seen
  const silent = now - seen
  const silentMin = Math.floor(silent / 60_000)
  const closed = st.closing && silent > 90_000 ? st.closing : null
  const off = silentMin >= cfg.offlineMin
  // 일부러 끈 앱 — 앱(1.2.13~)이 끄기 직전 「앱 끔(관리자 종료 · 창 닫힘 …)」「PC 끔」을 보내고, 창을 닫아도 닫힘 신호가 온다(꺼져 버린 것은 신호가 없다).
  //   까닭 없는 「화면 닫힘」(새로고침 · 옛 앱 · 브라우저)은 예전처럼 알린다. 관리자 창이 열린 채 3분 넘게 끊긴 것은 관리자 창에서 끈 것으로 본다. 그런 꺼짐은 「앱 종료됨」(회색 · 알림 없음) — 2026-12-30 사용자 「앱 종료하고 끄면 종료된 셈으로」.
  //   단 다음 영업 시작(밤 꺼 둠이 끝나는 때, 없으면 알림 시작 시각)이 지나도 안 켜져 있으면 그때는 알린다(무인 부스를 아침에 아무도 안 켠 것)
  // 영업 준비 · 마감 시간(TargetDef.business) — 그동안 켜고 끄기 · 다시 켜기 · 관리자 창 · 카메라 · 프린터 연결 · 시험 인화는 영업 개시 · 마감 행동으로 보고 알리지 않는다
  const prep = businessPhase(t.def, now)
  const quitAt = closed && /^(앱 끔|PC 끔)/.test(closed.reason) && !/다시 켜기/.test(closed.reason) ? closed.at : !st.closing && st.screen === 'admin' && silent > 3 * 60_000 ? seen : null
  const quit = quitAt !== null && now < nextKstTime(t.def.offOk?.to ?? cfg.open, quitAt) ? { at: quitAt, why: closed ? closed.reason : '관리자 창이 열린 채 끊겨 관리자 창에서 끈 것으로 보여요' } : null
  if (quit) {
    if (mem.open.offline && !mem.open.offline.alerted) delete mem.open.offline
    mem.bad.offline = 0
    if (mem.closedLogged !== quit.at) { t.log('info', 'off', '앱 종료됨', `${hm(quit.at)} · ${quit.why}`, { at: quit.at }); mem.closedLogged = quit.at }
    t.detail('지금', `앱 종료됨 — ${hm(quit.at)} · ${quit.why}`)
    t.detail('마지막 응답', `${hm(seen)} (${ago(seen, now)})`)
    t.finish()
    return { health: 'quit', summary: `앱 종료됨 · ${hm(quit.at)}`, lastSeen: seen }
  }
  // 꺼 두어도 되는 밤(TargetDef.offOk) — 꺼져 있으면 알리지 않고 회색. 그 시간이 끝나도 안 켜져 있으면 그때 알린다
  const nightOff = Boolean(off && t.def.offOk && inKstWindow(t.def.offOk.from, t.def.offOk.to, now))
  if (nightOff) {
    // 아직 안 알린 꺼짐은 조용히 지운다(밤에 끈 것). 이미 알린 것은 다시 켜질 때 「복구」로 닫히게 둔다
    if (mem.open.offline && !mem.open.offline.alerted) delete mem.open.offline
    mem.bad.offline = 0
    const why = prep ? prep.label : `밤(${t.def.offOk!.from}~${t.def.offOk!.to})`
    if (closed && mem.closedLogged !== closed.at) { t.log('event', 'off', `부스 화면 닫힘(${prep ? (prep.phase === 'open' ? '영업 준비' : '마감') : '밤'})`, `${hm(closed.at)} · ${closed.reason}`, { at: closed.at }); mem.closedLogged = closed.at }
    t.detail('지금', `꺼짐 — ${why}이라 알리지 않아요`)
    t.detail('마지막 응답', `${hm(seen)} (${ago(seen, now)})`)
    t.finish()
    return { health: 'off', summary: `${prep ? (prep.phase === 'open' ? '영업 준비 중' : '마감') : '밤이라 꺼 둠'} · 마지막 응답 ${hm(seen)}`, lastSeen: seen }
  }
  t.check('offline', 'offline', off && !prep, closed ? '부스 화면 닫힘' : '부스 응답 없음',
    closed ? `${hm(closed.at)}에 부스 화면이 닫혔어요(${closed.reason}). 일부러 끈 게 아니면 현장에 부스 앱을 다시 켜 달라고 해 주세요.`
      : `${silentMin}분째 응답이 없어요(마지막 응답 ${hm(seen)}). 현장에 부스 PC 전원 · 앱 · 인터넷을 확인해 달라고 해 주세요.`, 1)
  if (closed && mem.closedLogged !== closed.at) { t.log('event', 'off', prep ? `부스 화면 닫힘(${prep.phase === 'open' ? '영업 준비' : '마감'})` : '부스 화면 닫힘', `${hm(closed.at)} · ${closed.reason}`, { at: closed.at }); mem.closedLogged = closed.at }
  if (prep) t.detail('영업', `${prep.label} — 켜고 끄기 · 다시 켜기 · 연결 끊김은 알리지 않아요`)

  let warn = false
  const fresh = silent < BOOTH_FRESH_MS
  const cam = st.camera
  if (fresh && cam?.seen) {
    const bad = !prep && (!cam.reachable || !cam.connected)
    t.check('camera', 'camera', bad, '카메라 장애',
      !cam.reachable ? '캐논 카메라 연결 프로그램이 3분 넘게 응답하지 않아 손님이 촬영할 수 없어요. 현장에 부스 앱을 다시 켜 달라고 해 주세요.'
        : `캐논 카메라가 3분 넘게 연결되지 않아요${cam.error ? `(${cam.error.slice(0, 80)})` : ''}. 카메라 전원, USB 선, 렌즈 캡을 확인해 주세요.`)
  }
  if (fresh && st.printerState) {
    t.check('printer', 'printer', !prep && st.printerState !== 'ok', '프린터 장애',
      `사진 프린터가 3분 넘게 ${PRINTER_LABEL[st.printerState]} 상태예요${st.printerDetail ? `(${st.printerDetail.slice(0, 80)})` : ''}. 전원, USB 선, 용지 · 리본을 확인해 주세요. 그동안 손님은 QR 로만 받아요.`)
  }
  // 남은 인화지(앱이 프린터에 직접 물은 것) — 100장 아래 노랑 · 30장 아래 노션 알림(2026-12-30 롯데 원격 대비)
  const paper = fresh && st.paper && typeof st.paper.left === 'number' ? st.paper : null
  if (paper) {
    const left = paper.left!
    t.check('paper', 'printer', !prep && left <= PAPER_ALERT, `인화지 ${left}장 남음`,
      `사진 프린터 인화지가 ${left}장 남았어요${paper.roll ? `(${paper.roll})` : ''}. 현장에 새 롤과 리본을 갈아 달라고 해 주세요. 다 떨어지면 손님은 QR 로만 받아요.`, 1)
    if (left <= PAPER_WARN) warn = true
  }
  // 한 단계에 오래 머묾 — 손님이 없으면 흐름은 스스로 시작 화면으로 돌아오니, 15분 넘게 같은 단계면 화면이 멈춘 것
  const stuck = !prep && fresh && !closed && st.screen !== 'pick' && st.screen !== 'admin' && typeof st.screenSince === 'number' && st.screenSince > 0 && now - st.screenSince > STUCK_MS
  t.check('stuck', 'screen', stuck, '화면 멈춤', `부스 화면이 ${st.screenSince ? hm(st.screenSince) : ''}부터 ${boothProgram(st.screen)} 한 단계에 머물러 있어요(손님이 없으면 저절로 시작 화면으로 돌아와야 해요). 상황판에서 「화면 다시 불러오기」를 누르거나 현장에 확인해 달라고 해 주세요.`, 1)
  // 손님이 오래 없음 — 영업 중 한가운데(idleAlert)에만. 터치가 안 되거나 화면이 꺼진 것을 잡는다
  const idle = t.def.idleAlert
  if (idle) {
    const today0 = st.today.day === KST_DAY(now) ? st.today : null
    const since = Math.max(st.lastGuestAt && KST_DAY(st.lastGuestAt) === KST_DAY(now) ? st.lastGuestAt : 0, st.bootAt, Date.parse(`${KST_DAY(now)}T${idle.from}:00+09:00`))
    const quiet = fresh && !closed && st.screen === 'pick' && inKstWindow(idle.from, idle.to, now) && now - since > idle.minutes * 60_000
    t.check('idle', 'screen', quiet, `손님 없음 ${Math.floor((now - since) / 60_000)}분`,
      `${hm(since)} 뒤로 체험을 시작한 손님이 없어요(오늘 ${today0 ? Object.values(today0.starts).reduce((a, b) => a + b, 0) : 0}명). 화면이 꺼졌거나 터치가 안 되는지, 부스 앞이 막혔는지 현장에 확인해 달라고 해 주세요.`, 1)
  }
  // AI 글 — 미리 쓴 글로 대신한 것이 15분에 세 번이면 키 · 인터넷 확인(롯데)
  const aiLocal = acts.recent.filter((a) => a.kind === 'ai' && !a.ok)
  if (!prep && aiLocal.length >= 3) t.burst('ai-local', 'api-fail', `AI 글 대신 미리 쓴 글 ${aiLocal.length}번`, `최근 15분 동안 AI 풀이를 못 받아 미리 써 둔 글로 ${aiLocal.length}번 대신했어요(마지막: ${aiLocal[aiLocal.length - 1].detail.slice(0, 120)}). 손님은 그대로 결과를 받지만, ${boothKeyLine(t.def.id)} 한도와 현장 인터넷을 확인해 주세요.`, COOLDOWN_MS)
  else t.expire('ai-local', COOLDOWN_MS)
  // 행사 키 한도 — 거의 다 쓰면 AI 풀이 · 결과 저장이 막힌다
  if (key && typeof key.remaining === 'number' && typeof key.limit === 'number' && key.limit > 0) {
    const low = key.remaining < Math.max(KEY_LOW_USD, key.limit * KEY_LOW_RATIO)
    t.check('key-low', 'api-fail', low, 'AI 키 한도 거의 다 씀', `${boothKeyLine(t.def.id)} 남은 한도가 10% 아래예요. 다 쓰면 AI 풀이 대신 미리 쓴 글이 나가요. 오픈라우터에서 그 키 한도를 올려 주세요.`, 1)
  }
  // 실패가 몰림 — 인화 15분에 두 번 · AI · 저장 요청 15분에 세 번
  const printFails = acts.recent.filter((a) => a.kind === 'print' && !a.ok)
  if (!prep && printFails.length >= 2) t.burst('print-fail', 'print-fail', `인화 실패 ${printFails.length}번`, `최근 15분 동안 인화가 ${printFails.length}번 실패했어요(마지막: ${printFails[printFails.length - 1].detail.slice(0, 120)}). 프린터 용지 · 리본 · 전원을 확인해 주세요.`, COOLDOWN_MS)
  else t.expire('print-fail', COOLDOWN_MS)
  const apiFails = acts.recent.filter((a) => a.kind === 'api' && !a.ok && BOOTH_AI_API.test(a.detail))
  if (!prep && apiFails.length >= 3) t.burst('api-fail', 'api-fail', `AI · 저장 실패 ${apiFails.length}번`, `최근 15분 동안 AI · 결과 저장 요청이 ${apiFails.length}번 실패했어요(마지막: ${apiFails[apiFails.length - 1].detail.slice(0, 120)}). ${boothKeyLine(t.def.id)} 한도와 현장 인터넷을 확인해 주세요.`, COOLDOWN_MS)
  else t.expire('api-fail', COOLDOWN_MS)

  const today: BoothBeatStatus['today'] = st.today.day === KST_DAY(now) ? st.today : { day: KST_DAY(now), starts: {}, prints: 0, printFails: 0 }
  const guests = Object.values(today.starts).reduce((a, b) => a + b, 0)
  const per = Object.entries(today.starts).filter(([, n]) => n > 0).map(([id, n]) => `${boothProgram(id)} ${n}`).join(' · ')
  const nowLabel = closed ? '화면 닫힘' : st.screen === 'pick' ? `대기 중(${boothIdle(t.def.id)})` : st.screen === 'admin' ? '관리자 창' : `${boothProgram(st.screen)} 체험 중`
  t.detail('지금', nowLabel, closed && !prep ? 'warn' : st.screen === 'admin' && !prep ? 'warn' : undefined)
  t.detail('오늘', `손님 ${guests}명${per ? `(${per})` : ''} · 인화 ${today.prints}장${today.printFails ? ` · 인화 실패 ${today.printFails}번` : ''}`, today.printFails ? 'warn' : undefined)
  t.detail('마지막 손님', lastGuestLine(st.lastGuestAt && KST_DAY(st.lastGuestAt) === KST_DAY(now) ? st.lastGuestAt : null, now))
  if (cam) t.detail('카메라', !cam.seen ? '웹캠(캐논 연결 프로그램 없음)' : cam.connected ? cam.model ?? '캐논 연결됨' : !cam.reachable ? '연결 프로그램 응답 없음' : '캐논 연결 끊김', !cam.seen ? undefined : cam.connected ? 'ok' : 'bad')
  if (st.printerState) t.detail('프린터', `${PRINTER_LABEL[st.printerState]}${st.printer ? ` · ${st.printer}` : ''}`, st.printerState === 'ok' ? 'ok' : 'bad')
  if (st.paper) t.detail('인화지', typeof st.paper.left === 'number' ? `${st.paper.left}장 남음${st.paper.roll ? ` · ${st.paper.roll}` : ''}` : `모름 · ${st.paper.why ?? '확인 중'}`,
    typeof st.paper.left !== 'number' ? 'warn' : st.paper.left <= PAPER_ALERT ? 'bad' : st.paper.left <= PAPER_WARN ? 'warn' : 'ok')
  if (today.ai) t.detail('AI 풀이', `오늘 ${today.ai}번${today.aiLocal ? ` · 미리 쓴 글로 대신 ${today.aiLocal}번` : ''}`, today.aiLocal && today.aiLocal * 3 > today.ai ? 'warn' : undefined)
  if (!off && silent > 3 * 60_000) { t.detail('응답', `${silentMin}분째 없음`, 'warn'); warn = true }
  if (st.screen === 'admin' && !prep) warn = true
  // 전용 앱(주소 only — 시네살롱 앱)이면 그 이름, 아니면 일반 포토부스 앱. 화면 버전(배포 번호)도 같이
  const appKind = st.locked ? `${st.appName || '전용 앱'}(전용)` : '일반 포토부스 앱'
  t.detail('앱', st.inApp ? `${appKind} ${st.app ?? ''}`.trim() : '브라우저로 열림', st.inApp ? undefined : 'warn')
  if (!st.inApp) warn = true
  // 다른 화면 — 지금 화면이 켜진 뒤에도 응답한 것만. 앱 업데이트 · 다시 켜기로 옛 화면이 닫힘 신호 없이 사라지면
  // 5분 동안 「2곳에서 실행 중」으로 잘못 떴다(2026-12-29 롯데 1.2.10 업데이트, 사용자 「2곳에서 실행중이라고 뜨는 이유」)
  const others = units.filter((u) => u !== pick && now - u.receivedAt < 5 * 60_000 && u.receivedAt > st.bootAt)
  if (others.length) { t.detail('같은 모드 화면', `${others.length + 1}곳에서 실행 중`, 'warn'); warn = true }
  const problems = t.finish()
  const summary = problems.length ? problems[0].title : prep ? `${prep.phase === 'open' ? '영업 준비 중' : '마감 중'} · ${closed ? '화면 닫힘' : st.screen === 'pick' ? '대기 중' : nowLabel} · 오늘 ${guests}명` : closed ? `화면 닫힘 · ${hm(closed.at)}` : warn && silent > 3 * 60_000 ? `${silentMin}분째 응답 없음` : `${st.screen === 'pick' ? '대기 중' : nowLabel} · 오늘 ${guests}명`
  return { health: healthOf(problems, live, warn, off), summary, lastSeen: seen }
}

// ───────────── 한 번 돌리기

export async function runWatch(): Promise<{ snapshot: MonitorSnapshot; sent: number; failed: number }> {
  const t0 = Date.now()
  const [config, memory, inbox, dismissals] = await Promise.all([readConfig(), readMemory(), readInbox(), readDismissals()])
  const dismissOf = (id: string) => dismissals.filter((d) => d.target === id)
  const signageCodes: Record<string, string> = {}
  for (const [id, s] of Object.entries(config.signage)) if (config.targets[id]?.enabled && config.targets[id]?.shown) signageCodes[id] = s.code
  // 상황판 썸네일 — 받아 둔 그림 목록(이름 → 올라온 때). 사이니지는 처음 보는 것만 PC 에 청한다
  const thumbTimes = await listFolderTimes(THUMB_DIR).catch(() => ({} as Record<string, number>))
  // JIMFFLEX 기기를 모두 상황판에서 껐으면 채널 · 결과 저장소에 묻지 않는다
  const jimffOn = MONITOR_TARGETS.some((d) => d.type === 'jimff' && config.targets[d.id]?.shown)
  const [probes, jimffGuests] = await Promise.all([
    probeAll(signageCodes, (target, mediaId) => mediaThumbFile(target, mediaId) in thumbTimes, jimffOn),
    jimffOn ? readJimffGuests(Date.now()).catch(() => null) : Promise.resolve(null),
    // AI 비용 — 현장 키 누적 사용액을 재서 날짜별로(비용 비밀번호로만 보인다). 실패해도 확인은 이어 간다
    updateCosts().then((e) => { if (e) console.error('[ops-watch]', e) }, (e) => console.error('[ops-watch] AI 비용 저장 실패', e instanceof Error ? e.message : e)),
  ])
  const now = Date.now()
  for (const [target, pr] of Object.entries(probes.signage)) {
    for (const [mediaId, data] of Object.entries(pr.thumbs ?? {})) {
      const file = mediaThumbFile(target, mediaId)
      try {
        await writeBytes(`${THUMB_DIR}/${file}`, Buffer.from(data.split(',')[1] ?? '', 'base64'), 'image/jpeg')
        thumbTimes[file] = now
      } catch { /* 다음 확인 때 다시 */ }
    }
  }
  // 행사 키 한도(크론이 방금 잰 것) — 부스 카드가 「한도 거의 다 씀」을 알린다
  const costLast = await readCostFile().then((f) => f.last).catch(() => ({} as Awaited<ReturnType<typeof readCostFile>>['last']))
  const keyOf = (id: string) => { const src = COST_SOURCES.find((c) => c.targets.includes(id)); return src ? costLast[src.id] ?? null : null }
  const logs: MonitorLogEntry[] = []
  const out: Outgoing[] = []
  const errors: string[] = []
  if (!probes.jimff.ok) errors.push(`JIMFFLEX 확인 실패: ${probes.jimff.error}`)

  // 상자(다른 API 가 남긴 일) → 기록
  const inboxCursor = memory.targets._inbox?.cursor ?? 0
  for (const e of inbox.filter((x) => x.at > inboxCursor)) {
    logs.push({ id: logId(), at: e.at, target: e.target, level: 'event', kind: e.kind, title: e.kind === 'api-fail' ? 'AI 합성 실패 → 원본 인화' : e.kind === 'print-fail' ? '인쇄 실패' : 'AI 합성 일부 실패 · 다시 시도', message: e.detail })
  }
  memory.targets._inbox = { ...emptyMemory(), cursor: Math.max(inboxCursor, ...inbox.map((e) => e.at)) }

  const views: TargetView[] = []
  for (const def of MONITOR_TARGETS) {
    const cfg = config.targets[def.id]
    const mem: TargetMemory = { ...emptyMemory(), ...(memory.targets[def.id] ?? {}) }
    memory.targets[def.id] = mem
    // 상황판에서 끈 기기 — 묻지도 판단하지도 않는다(카드 · 경고 · 노션 없음). 기억은 그대로 두어 다시 켜면 이어 간다
    if (!cfg.shown) continue
    try {
      if (def.type === 'funground') {
        const t = new Tracker(def, mem, now, false, logs, out)
        t.dismissals = dismissOf(def.id)
        const r = await judgeFunground(t, cfg.enabled)
        const view: TargetView = { id: def.id, ...r, health: cfg.enabled ? r.health : 'paused', details: t.details, problems: t.external }
        applyDismissals(t, view)
        views.push(view)
        continue
      }
      // 행사 끝(TargetDef.until) — 저절로 감시를 멈춘다(상황판에서 끄지 않아도)
      if (def.until && KST_DAY(now) >= def.until) {
        views.push({ id: def.id, health: 'paused', summary: `행사 끝(${def.until.slice(5).replace('-', '/')}부터 감시 멈춤)`, lastSeen: mem.lastSeen, details: [], problems: [], live: false, hours: hoursLabel(cfg.alerts) })
        continue
      }
      if (!cfg.enabled) {
        views.push({ id: def.id, health: 'paused', summary: '상황판 감시를 꺼 두었어요', lastSeen: mem.lastSeen, details: [], problems: [], live: false, hours: hoursLabel(cfg.alerts) })
        continue
      }
      const live = cfg.alerts.enabled && withinHours(cfg.alerts, now)
      const t = new Tracker(def, mem, now, live, logs, out)
      t.dismissals = dismissOf(def.id)
      const r = def.type === 'jimff' ? judgeJimff(t, cfg.alerts, probes.jimff, inbox, jimffGuests)
        : def.type === 'booth' ? judgeBooth(t, cfg.alerts, await readJson<BoothBeatFile>(boothBeatPath(def.id)), await readBoothActs(def.id, mem, now), keyOf(def.id))
        : judgeSignage(t, cfg.alerts, config.signage[def.id]?.code, probes.signage[def.id])
      const view: TargetView = { id: def.id, ...r, details: t.details, problems: Object.values(mem.open), live, hours: hoursLabel(cfg.alerts) }
      applyDismissals(t, view)
      views.push(view)
    } catch (error) {
      const msg = error instanceof Error ? error.message : String(error)
      errors.push(`${fullName(def)}: ${msg}`)
      views.push({ id: def.id, health: 'unknown', summary: `확인 중 오류 · ${msg}`, lastSeen: mem.lastSeen, details: [], problems: Object.values(mem.open), live: false, hours: hoursLabel(cfg.alerts) })
    }
  }

  for (const v of views) {
    const def = MONITOR_TARGETS.find((d) => d.id === v.id)
    const mem = memory.targets[v.id]
    if (def && mem) v.thumbs = thumbsOf(def, mem, probes.signage[def.id], thumbTimes, now)
  }

  // 노션(ERP)으로 — 기록에 보냈는지 남긴다
  let sent = 0, failed = 0
  for (const o of out) {
    const alert = { device: o.def.id, kind: o.kind as AlertKind, state: o.state, title: o.title, message: o.message, at: now }
    let r = await sendToErp(alert, { label: fullName(o.def), link: o.def.link })
    // ERP 가 아직 화면 · 송출(screen)을 모르면 꺼짐 칸으로라도(제목에 내용이 있다)
    if (!r.ok && o.kind === 'screen' && /^ERP 400/.test(r.error ?? '')) r = await sendToErp({ ...alert, kind: 'offline' }, { label: fullName(o.def), link: o.def.link })
    o.log.notion = r.ok ? 'sent' : 'failed'
    if (!r.ok) { o.log.error = r.error?.slice(0, 200); failed++; console.error('[ops-watch] 알림 못 보냄', o.def.id, o.kind, r.error) } else sent++
  }

  const snapshot: MonitorSnapshot = { at: now, took: Date.now() - t0, targets: views, errors }
  memory.at = now
  await Promise.all([writeSnapshot(snapshot), writeMemory(memory), appendLog(logs)])
  return { snapshot, sent, failed }
}

/**
 * 기기 카드 썸네일 — 별내 · JIMFFLEX 는 기기가 올린 지금 화면, 사이니지는 화면 A · B 가 지금 트는 것.
 * 사이니지 PC 가 답하지 않으면 지난번 것을 그대로(올라온 때가 오래돼 상황판이 흐리게 보인다)
 */
export function thumbsOf(def: TargetDef, mem: TargetMemory, probe: SignageProbe | undefined, times: Record<string, number>, now: number): ThumbRef[] {
  if (def.type !== 'signage') {
    const file = screenThumbFile(def.id)
    return times[file] ? [{ file, at: times[file], kind: 'screen', caption: '현재 화면' }] : []
  }
  const h = probe?.ok ? probe.hello : null
  if (!h) return mem.thumbs ?? []
  const names = new Map<string, string>()
  for (const m of h.state?.media ?? []) {
    const x = m as { id?: unknown; name?: unknown }
    if (typeof x.id === 'string') names.set(x.id, typeof x.name === 'string' ? x.name : '')
  }
  const out: ThumbRef[] = []
  for (const x of ['A', 'B']) {
    const sc = h.state?.screens?.[x]
    const id = h.status?.[x]?.mediaId
    if (!sc || sc.display === 'off' || !id) continue
    const file = mediaThumbFile(def.id, id)
    if (!times[file]) continue
    out.push({ file, at: now, kind: 'media', caption: `화면 ${x}${names.get(id) ? ` · ${names.get(id)!.replace(/\.[a-z0-9]{2,5}$/i, '')}` : ''}` })
  }
  mem.thumbs = out
  return out
}

/** 상황판 「노션 알림 시험」 */
export async function sendTestAlert(): Promise<{ ok: boolean; error?: string }> {
  const now = Date.now()
  const r = await sendToErp(
    { device: 'ops-monitor', kind: 'test', state: 'problem', at: now, title: '사무실 상황판 알림 시험', message: '사무실 상황판(/ops-monitor)에서 보낸 시험 알림이에요. 현장 기기에 문제가 생기면 이렇게 와요.' },
    { label: '사무실 상황판', link: 'https://www.acscent.co.kr/ops-monitor' },
  )
  await appendLog([{ id: logId(), at: now, target: 'ops-monitor', level: 'info', kind: 'test', title: '노션 알림 시험', message: r.ok ? '보냈어요. 노션 「기기알림」을 확인해 주세요.' : `보내지 못했어요: ${r.error}`, notion: r.ok ? 'sent' : 'failed' }])
  return r
}

export type { MonitorConfig }
