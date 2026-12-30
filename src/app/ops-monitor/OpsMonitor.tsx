'use client'

// 사무실 상황판 화면 — 사무실 모니터에 늘 켜 두는 한 장(1920×1080 기준, 노트북도 됨).
//   15초마다 서버가 만든 지금 상태(snapshot)와 기록(log)을 읽는다. 영업 시간 안의 새 문제가 있으면 화면 가득 경고 + 관련 기록 + 경고음,
//   「확인했어요」를 누를 때까지(이 브라우저에 기억). 노션 알림은 서버가 따로 보낸다 — 이 화면이 꺼져 있어도 간다.
//   「메모 남기고 알림 해제」(2026-12-25)는 서버에 남는다 — 모든 상황판에서 경고가 멈추고, 노션도 더 안 보내고, 카드는 회색, 메모는 기록에.
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react'
import { ago, DEFAULT_ALERTS, type AlertSettings } from '@/lib/device-remote/shared'
import {
  BOOTH_CMD_LABEL, businessLabel, DAY_NAMES, DISMISS_MEMO_MAX, DISMISS_PRESETS, HEALTH_LABEL, problemAckKey, THUMB_STALE_MS,
  type BoothCmd, type CostView, type Health, type ThumbRef, type MonitorLogEntry, type MonitorProblem, type MonitorSnapshot, type MonitorTargetConfig, type TargetDef, type TargetView,
} from '@/lib/ops-monitor/shared'
import './ops-monitor.css'

interface Data {
  now: number
  targets: TargetDef[]
  snapshot: MonitorSnapshot | null
  log: MonitorLogEntry[]
  /** 기록의 날짜(한국) · 그날 전체 줄 수(log 는 끝 1000줄일 수 있다) */
  logDay: string
  logTotal: number
  config: { targets: Record<string, MonitorTargetConfig>; signage: Record<string, { code: string }> }
}

const POLL_MS = 15_000
/** 크론은 1분마다 — 이만큼 새 확인이 없으면 감시 서버가 멈춘 것 */
const STALE_MS = 4 * 60_000
const ACK_KEY = 'ops-monitor-acked-v1'
const SOUND_KEY = 'ops-monitor-sound-v1'
const ALARM_EVERY_MS = 15_000
/** AI 비용 — 1분마다 다시 · 표는 두 달 */
const COST_POLL_MS = 60_000
const COST_DAYS = 62

const hm = (ts: number) => new Intl.DateTimeFormat('ko', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ts))
const hms = (ts: number) => new Intl.DateTimeFormat('ko', { timeZone: 'Asia/Seoul', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' }).format(new Date(ts))
const dayLabel = (ts: number) => new Intl.DateTimeFormat('ko', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' }).format(new Date(ts))
const kstDay = (ts: number) => new Date(ts + 9 * 3600_000).toISOString().slice(0, 10)

async function api(body?: unknown, query = ''): Promise<{ status: number; json: Record<string, unknown> }> {
  const res = await fetch(`/api/ops-monitor${query}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), cache: 'no-store' } : { cache: 'no-store' })
  return { status: res.status, json: ((await res.json().catch(() => ({}))) as Record<string, unknown>) }
}

// ───────────── 경고음(사무실에서 들리게 — 두 음 세 번)

function useAlarm() {
  const ctxRef = useRef<AudioContext | null>(null)
  const [ready, setReady] = useState(false)
  const unlock = useCallback(() => {
    try {
      if (!ctxRef.current) ctxRef.current = new AudioContext()
      void ctxRef.current.resume().then(() => setReady(ctxRef.current?.state === 'running'))
    } catch { /* 소리 없는 기기 */ }
  }, [])
  useEffect(() => {
    const on = () => unlock()
    window.addEventListener('pointerdown', on)
    window.addEventListener('keydown', on)
    return () => { window.removeEventListener('pointerdown', on); window.removeEventListener('keydown', on) }
  }, [unlock])
  const ring = useCallback(() => {
    const ctx = ctxRef.current
    if (!ctx || ctx.state !== 'running') return
    const t0 = ctx.currentTime + 0.05
    for (let i = 0; i < 6; i++) {
      const o = ctx.createOscillator(), g = ctx.createGain()
      o.type = 'square'
      o.frequency.value = i % 2 ? 660 : 990
      const at = t0 + i * 0.28
      g.gain.setValueAtTime(0, at)
      g.gain.linearRampToValueAtTime(0.18, at + 0.02)
      g.gain.setValueAtTime(0.18, at + 0.2)
      g.gain.linearRampToValueAtTime(0, at + 0.24)
      o.connect(g).connect(ctx.destination)
      o.start(at); o.stop(at + 0.26)
    }
  }, [])
  return { ready, ring, unlock }
}

/** 화면이 꺼지지 않게(지원하는 브라우저만) */
function useWakeLock(on: boolean) {
  useEffect(() => {
    if (!on) return
    let lock: { release: () => Promise<void> } | null = null
    const nav = navigator as Navigator & { wakeLock?: { request: (t: 'screen') => Promise<{ release: () => Promise<void> }> } }
    const take = () => { if (document.visibilityState === 'visible') nav.wakeLock?.request('screen').then((l) => { lock = l }).catch(() => {}) }
    take()
    document.addEventListener('visibilitychange', take)
    return () => { document.removeEventListener('visibilitychange', take); void lock?.release().catch(() => {}) }
  }, [on])
}

// ───────────── 화면

export function OpsMonitor() {
  const [phase, setPhase] = useState<'loading' | 'login' | 'ready'>('loading')
  const [data, setData] = useState<Data | null>(null)
  const [fails, setFails] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [acked, setAcked] = useState<Record<string, number>>({})
  const [sound, setSound] = useState(true)
  const [settings, setSettings] = useState(false)
  const [checking, setChecking] = useState(false)
  const [logFilter, setLogFilter] = useState<LogFilter>('all')
  /** 기록 — 볼 날짜(null = 오늘) · 그날 전부 받기 · 기기 하나만 */
  const [logDay, setLogDay] = useState<string | null>(null)
  const [logFull, setLogFull] = useState(false)
  const [logWho, setLogWho] = useState('')
  const queryRef = useRef('')
  queryRef.current = `?${logDay ? `day=${logDay}&` : ''}${logFull ? 'full=1' : ''}`
  const [toast, setToast] = useState('')
  const [zoom, setZoom] = useState<{ t: ThumbRef; name: string } | null>(null)
  const [results, setResults] = useState<TargetDef | null>(null)
  /** 「메모 남기고 알림 해제」 창 — 문제 여럿을 한 메모로(경고 창에서 모두) */
  const [dismiss, setDismiss] = useState<{ view: TargetView; p: MonitorProblem }[] | null>(null)
  /** AI 비용 — 비용 비밀번호로 연 브라우저만(null = 잠김). 창: unlock 비밀번호 · table 날짜별 표 */
  const [cost, setCost] = useState<CostView | null>(null)
  const [costWin, setCostWin] = useState<'unlock' | 'table' | null>(null)
  const alarm = useAlarm()
  useWakeLock(phase === 'ready')

  const load = useCallback(async () => {
    try {
      const { status, json } = await api(undefined, queryRef.current)
      if (status === 401) { setPhase('login'); return }
      if (status !== 200) throw new Error(String(json.error ?? status))
      setData(json as unknown as Data)
      setFails(0)
      setPhase('ready')
    } catch { setFails((n) => n + 1) }
  }, [])

  const loadCost = useCallback(async () => {
    const res = await fetch(`/api/ops-monitor/cost?days=${COST_DAYS}`, { cache: 'no-store' }).catch(() => null)
    if (!res) return
    if (res.status === 401) { setCost(null); return }
    if (res.ok) setCost((await res.json()) as CostView)
  }, [])
  useEffect(() => {
    if (phase !== 'ready') return
    void loadCost()
    const t = window.setInterval(() => void loadCost(), COST_POLL_MS)
    return () => window.clearInterval(t)
  }, [phase, loadCost])

  useEffect(() => {
    void load()
    const timer = window.setInterval(() => void load(), POLL_MS)
    const vis = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', vis)
    return () => { window.clearInterval(timer); document.removeEventListener('visibilitychange', vis) }
  }, [load])
  // 날짜 · 전부 받기를 바꾸면 바로 다시 읽는다
  useEffect(() => { if (phase === 'ready') void load() }, [logDay, logFull]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(t) }, [])
  useEffect(() => {
    try {
      const raw = JSON.parse(localStorage.getItem(ACK_KEY) ?? '{}') as Record<string, number>
      const keep = Object.fromEntries(Object.entries(raw).filter(([, at]) => Date.now() - at < 3 * 86400_000))
      setAcked(keep)
      setSound(localStorage.getItem(SOUND_KEY) !== 'off')
    } catch { /* 처음 */ }
  }, [])
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(''), 4000); return () => window.clearTimeout(t) }, [toast])

  const defs = useMemo(() => new Map((data?.targets ?? []).map((t) => [t.id, t])), [data?.targets])
  /** 상황판에 보이기를 끈 기기(2026-12-28 — 행사가 끝난 현장) — 카드 · 경고에서 뺀다 */
  const hiddenIds = useMemo(() => new Set((data?.targets ?? []).filter((t) => data?.config.targets[t.id]?.shown === false).map((t) => t.id)), [data?.targets, data?.config])
  const views = useMemo(() => (data?.snapshot?.targets ?? []).filter((v) => !hiddenIds.has(v.id)), [data?.snapshot, hiddenIds])

  // 경고 — 영업 시간 안(live) 문제 중 아직 「확인」 안 한 것
  const alerts = useMemo(() => views.flatMap((v) => (v.live ? v.problems.filter((p) => !p.dismissed).map((p) => ({ view: v, p, key: problemAckKey(v.id, p) })) : [])).filter((a) => !acked[a.key]), [views, acked])
  const openCount = views.reduce((n, v) => n + v.problems.filter((p) => !p.dismissed).length, 0)
  const warnCount = views.filter((v) => v.health === 'warn').length
  const stale = data?.snapshot ? now - data.snapshot.at > STALE_MS : phase === 'ready'

  const ringRef = useRef(alarm.ring)
  ringRef.current = alarm.ring
  useEffect(() => {
    if (!alerts.length || !sound) return
    ringRef.current()
    const t = window.setInterval(() => ringRef.current(), ALARM_EVERY_MS)
    return () => window.clearInterval(t)
  }, [alerts.length, sound])
  useEffect(() => {
    document.title = alerts.length ? `🚨 장애 ${alerts.length}건 · 현장 기기 상황판` : openCount ? `⚠ ${openCount}건 · 현장 기기 상황판` : '현장 기기 상황판'
  }, [alerts.length, openCount])

  const ackAll = () => {
    const next = { ...acked }
    for (const a of alerts) next[a.key] = Date.now()
    setAcked(next)
    try { localStorage.setItem(ACK_KEY, JSON.stringify(next)) } catch { /* 저장 못 함 */ }
  }
  /** 서버에 해제 · 해제 취소를 남기고 바로 새 상태를 받는다 */
  const sendDismiss = async (list: { view: TargetView; p: MonitorProblem }[], memo: string | null) => {
    for (const { view, p } of list) {
      const { status, json } = await api({ action: memo === null ? 'undismiss' : 'dismiss', target: view.id, key: p.key, since: p.since, memo })
      if (status !== 200) throw new Error(String(json.error ?? status))
    }
    await load()
    setToast(memo === null ? '알림 해제를 취소했어요. 다시 경고하고 노션으로 알려요.' : `알림 ${list.length}건을 해제했어요. 메모는 기록에 남았어요.`)
  }
  const undismiss = (view: TargetView, p: MonitorProblem) => {
    if (!window.confirm(`「${p.title}」 알림 해제를 취소할까요? 다시 경고가 울리고 노션으로 알려요.`)) return
    sendDismiss([{ view, p }], null).catch((error) => setToast(`취소하지 못했어요: ${error instanceof Error ? error.message : ''}`))
  }
  const toggleSound = () => {
    const v = !sound
    setSound(v)
    alarm.unlock()
    try { localStorage.setItem(SOUND_KEY, v ? 'on' : 'off') } catch { /* 저장 못 함 */ }
  }
  /** 묶음(현장) 하나를 상황판에서 끄거나 다시 켠다 — 서버가 저장 · 기록 · 바로 한 번 확인 */
  const setShown = async (group: string, shown: boolean) => {
    if (!data) return
    const ids = data.targets.filter((t) => t.group === group).map((t) => t.id)
    if (!shown && !window.confirm(`「${group}」을 상황판에서 끌까요?\n\n카드가 사라지고 감시 · 경고 · 노션 알림이 멈춰요. 기록 · 결과물 · AI 비용은 그대로 남고, 아래 「꺼 둔 현장」에서 언제든 다시 켤 수 있어요.`)) return
    try {
      const { status, json } = await api({ action: 'show', targets: ids, shown })
      if (status !== 200) throw new Error(String(json.error ?? status))
      await load()
      setToast(shown ? `「${group}」을 다시 켰어요. 지금부터 다시 감시해요.` : `「${group}」을 상황판에서 껐어요.`)
    } catch (error) { setToast(`바꾸지 못했어요: ${error instanceof Error ? error.message : ''}`) }
  }
  /** 포토부스 원격 명령 — 서버에 적어 두면 부스가 다음 1분 신호에서 받아 한다 */
  const sendCmd = async (t: TargetDef, cmd: BoothCmd) => {
    const label = BOOTH_CMD_LABEL[cmd]
    const warn = cmd === 'reboot-pc' ? '\n\nPC 가 15초 뒤 꺼졌다 켜져요. 다시 켜지는 데 2~3분 걸리고, 자동 로그인이 안 돼 있으면 현장에서 로그인해야 해요.'
      : cmd === 'restart-app' ? '\n\n앱이 꺼졌다 바로 다시 켜져요(인쇄 중이면 끝난 뒤).' : ''
    if (!window.confirm(`${t.group} ${t.label}에 「${label}」을 보낼까요?${warn}`)) return
    try {
      const { status, json } = await api({ action: 'boothCmd', target: t.id, cmd })
      if (status !== 200) throw new Error(String(json.error ?? status))
      setToast(`「${label}」을 보냈어요. 부스가 1분 안에 해요.`)
      void load()
    } catch (error) { setToast(`보내지 못했어요: ${error instanceof Error ? error.message : ''}`) }
  }
  const checkNow = async () => {
    setChecking(true)
    try {
      const { status, json } = await api({ action: 'check' })
      if (status !== 200) throw new Error(String(json.error ?? status))
      await load()
      setToast(`확인했어요.${Number(json.sent) ? ` 노션 알림 ${json.sent}건을 보냈어요.` : ''}`)
    } catch (error) { setToast(`확인하지 못했어요: ${error instanceof Error ? error.message : ''}`) } finally { setChecking(false) }
  }

  if (phase === 'loading') return <div className="om om--center"><p className="om-soft">불러오는 중…</p></div>
  if (phase === 'login') return <Login onDone={() => { alarm.unlock(); void load() }} />
  if (!data) return null

  const overall: Health = alerts.length || views.some((v) => v.health === 'bad') ? 'bad' : warnCount || stale ? 'warn' : 'ok'
  const shownTargets = data.targets.filter((t) => !hiddenIds.has(t.id))
  const groups = [...new Set(shownTargets.map((t) => t.group))]
  const hiddenGroups = [...new Set(data.targets.filter((t) => hiddenIds.has(t.id)).map((t) => t.group))]

  return (
    <div className={`om${alerts.length ? ' om--alarm' : ''}`}>
      <header className="om-top">
        <div className="om-brand">
          <h1>현장 기기 상황판</h1>
          <p>포토부스 · 체험기 · 사이니지 상태를 서버가 1분마다 확인해요</p>
        </div>
        <div className={`om-overall om-overall--${overall}`}>
          <span className="om-dot" />
          {overall === 'ok' ? '모두 정상' : overall === 'bad' ? `장애 ${Math.max(openCount, alerts.length)}건` : stale ? '감시 확인 필요' : `확인 필요 ${warnCount}`}
        </div>
        <div className="om-clock">
          <strong>{hms(now)}</strong>
          <span>{dayLabel(now)} · {data.snapshot ? `${ago(data.snapshot.at, now)} 갱신 · ${(data.snapshot.took / 1000).toFixed(1)}초` : '갱신 기록 없음'}</span>
        </div>
        <div className="om-tools">
          <button type="button" className="om-btn" onClick={checkNow} disabled={checking}>{checking ? '확인 중…' : '지금 확인'}</button>
          <button type="button" className={`om-btn${sound ? '' : ' om-btn--off'}`} onClick={toggleSound} aria-pressed={sound}>{sound ? (alarm.ready ? '🔔 소리 켜짐' : '🔈 눌러서 소리 켜기') : '🔕 소리 꺼짐'}</button>
          <button type="button" className="om-btn" onClick={() => setCostWin(cost ? 'table' : 'unlock')}>{cost ? 'AI 비용' : '🔒 AI 비용'}</button>
          <button type="button" className="om-btn" onClick={() => setSettings(true)}>설정</button>
        </div>
      </header>

      {(stale || fails >= 2 || (data.snapshot?.errors.length ?? 0) > 0) && (
        <div className="om-banners">
          {fails >= 2 && <p className="om-banner om-banner--bad">이 화면이 서버에 {fails}번 연달아 연결하지 못했어요. 현장 알림은 서버가 따로 보내니 사무실 인터넷만 확인해 주세요.</p>}
          {stale && <p className="om-banner om-banner--warn">{data.snapshot ? `감시 서버가 ${ago(data.snapshot.at, now)}부터 확인하지 않았어요.` : '감시 서버의 확인 기록이 없어요.'} 1분마다 도는 확인(크론)이 멈췄을 수 있으니 「지금 확인」을 눌러 주세요.</p>}
          {data.snapshot?.errors.map((e) => <p key={e} className="om-banner om-banner--warn">{e}</p>)}
        </div>
      )}

      <main className="om-main">
        <section className="om-boards" aria-label="기기">
          {groups.map((g) => (
            // 기기 한 대짜리 묶음(별내 · 사이니지)은 한 줄에 같이 — 썸네일이 들어가도 1920×1080 한 화면에
            <div key={g} className="om-group" style={{ '--span': Math.min(3, shownTargets.filter((t) => t.group === g).length) } as CSSProperties}>
              <h2>
                {g}
                {cost && <GroupCost cost={cost} targets={shownTargets.filter((t) => t.group === g).map((t) => t.id)} onOpen={() => setCostWin('table')} />}
                <button type="button" className={`om-group-off${cost ? '' : ' om-group-off--alone'}`} onClick={() => void setShown(g, false)} title="행사가 끝난 현장을 상황판에서 숨겨요">끄기</button>
              </h2>
              <div className="om-cards">
                {shownTargets.filter((t) => t.group === g).map((t) => {
                  const v = views.find((x) => x.id === t.id)
                  return <Card key={t.id} def={t} view={v} now={now} acked={acked} onZoom={(th) => setZoom({ t: th, name: `${t.group} ${t.label}` })} onResults={t.type === 'signage' ? undefined : () => setResults(t)}
                    onDismiss={(view, p) => setDismiss([{ view, p }])} onUndismiss={undismiss} onCmd={t.type === 'booth' ? (cmd) => void sendCmd(t, cmd) : undefined} />
                })}
              </div>
            </div>
          ))}
          {!groups.length && <p className="om-soft om-boards-empty">상황판에 켠 현장이 없어요. 아래 「꺼 둔 현장」에서 켜 주세요.</p>}
          {hiddenGroups.length > 0 && (
            <div className="om-hidden" aria-label="꺼 둔 현장">
              <span>꺼 둔 현장</span>
              {hiddenGroups.map((g) => (
                <button key={g} type="button" className="om-hidden-chip" onClick={() => void setShown(g, true)} title="다시 상황판에 보이고 감시해요">{g} <b>다시 켜기</b></button>
              ))}
            </div>
          )}
        </section>
        <LogPanel
          data={data} defs={defs} filter={logFilter} setFilter={setLogFilter} now={now} who={logWho} setWho={setLogWho}
          setDay={(d) => { setLogFull(false); setLogDay(d === kstDay(Date.now()) ? null : d) }} full={logFull} onFull={() => setLogFull(true)}
        />
      </main>

      {alerts.length > 0 && !dismiss && <AlarmOverlay alerts={alerts} log={data.logDay === kstDay(now) ? data.log : []} defs={defs} now={now} onAck={ackAll} onDismiss={(list) => setDismiss(list)} soundReady={alarm.ready && sound} />}
      {dismiss && <DismissDialog list={dismiss} defs={defs} onClose={() => setDismiss(null)} onSend={async (memo) => { await sendDismiss(dismiss, memo); setDismiss(null) }} />}
      {settings && <Settings data={data} onClose={() => setSettings(false)} onSaved={(msg) => { setToast(msg); void load() }} onLogout={async () => { await api({ action: 'logout' }); setSettings(false); setPhase('login') }} />}
      {zoom && (
        <div className="om-zoom" role="dialog" aria-label={`${zoom.name} 화면`} onClick={() => setZoom(null)}>
          <figure>
            {/* eslint-disable-next-line @next/next/no-img-element -- 로그인 쿠키로 받는 그림(next/image 최적화를 거치지 않는다) */}
            <img src={thumbSrc(zoom.t)} alt={zoom.t.caption} />
            <figcaption>{zoom.name} · {zoom.t.caption}{zoom.t.kind === 'screen' ? ` · ${ago(zoom.t.at, now)}` : ''} <span>(누르면 닫혀요)</span></figcaption>
          </figure>
        </div>
      )}
      {results && <ResultsDialog def={results} onClose={() => setResults(null)} />}
      {costWin === 'unlock' && <CostUnlock onClose={() => setCostWin(null)} onDone={async () => { await loadCost(); setCostWin('table') }} />}
      {costWin === 'table' && cost && <CostDialog cost={cost} onClose={() => setCostWin(null)} onLock={async () => { await fetch('/api/ops-monitor/cost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'lock' }) }).catch(() => null); setCost(null); setCostWin(null); setToast('AI 비용을 잠갔어요.') }} />}
      {toast && <p className="om-toast" role="status">{toast}</p>}
    </div>
  )
}

function Login({ onDone }: { onDone: () => void }) {
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    const { status, json } = await api({ action: 'login', password: pw }).catch(() => ({ status: 0, json: { error: '서버에 연결하지 못했어요.' } as Record<string, unknown> }))
    setBusy(false)
    if (status === 200) onDone()
    else { setError(String(json.error ?? '로그인하지 못했어요.')); setPw('') }
  }
  return (
    <div className="om om--center">
      <form className="om-login" onSubmit={submit}>
        <h1>현장 기기 상황판</h1>
        <p className="om-soft">사무실 모니터용이에요. 한 번 로그인하면 30일 동안 유지돼요.</p>
        <input type="password" inputMode="numeric" autoComplete="current-password" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder="비밀번호" aria-label="비밀번호" />
        {error && <p className="om-error" role="alert">{error}</p>}
        <button type="submit" className="om-btn om-btn--primary" disabled={busy || pw.length < 4}>{busy ? '로그인 중…' : '로그인'}</button>
      </form>
    </div>
  )
}

const thumbSrc = (t: ThumbRef) => `/api/ops-monitor/thumb?f=${encodeURIComponent(t.file)}&v=${t.kind === 'screen' ? t.at : 0}`

/** 기기 화면 그림 — 별내 · JIMFFLEX 는 1분마다 찍어 올린 지금 화면, 사이니지는 화면 A · B 가 지금 트는 것 */
function Thumbs({ def, view, now, onZoom }: { def: TargetDef; view: TargetView | undefined; now: number; onZoom: (t: ThumbRef) => void }) {
  const list = view?.thumbs ?? []
  if (list.length === 0) {
    // JIMFFLEX 기기 쪽 화면 보내기는 아직 배포 전(로컬 브랜치 ops-thumb-jimff, 사용자 확인 뒤 앱 채널로) — 「1~2분 안에」라고 하면 끝없이 기다리게 된다(2026-12-23)
    const msg = def.type === 'signage' ? '화면 미리보기 대기 중'
      : def.type === 'jimff' ? '화면 미리보기 없음. JIMFFLEX 기기는 앱 업데이트 뒤부터 화면을 보내요.'
      : def.type === 'booth' ? '화면 미리보기 대기 중. 부스 앱 안에서만 나와요(브라우저로 열면 없음).'
      : '화면 미리보기 대기 중. 체험기 앱을 새로고침하면 1~2분 안에 나와요.'
    return <div className="om-thumbs om-thumbs--none"><span>{msg}</span></div>
  }
  return (
    <div className={`om-thumbs om-thumbs--${list.length > 1 ? 'two' : 'one'}`}>
      {list.map((t, i) => {
        // 화면 A · B 가 같은 파일을 틀면 file 이 같다 — file 만 key 로 쓰면 React 가 옛 그림을 못 지워 썸네일이 쌓인다(2026-12-23)
        const old = t.kind === 'screen' && now - t.at > THUMB_STALE_MS
        return (
          <button key={`${i}:${t.file}`} type="button" className={`om-thumb${old ? ' om-thumb--old' : ''}`} onClick={() => onZoom(t)} aria-label={`${t.caption} 크게 보기`}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 로그인 쿠키로 받는 그림 */}
            <img src={thumbSrc(t)} alt="" loading="lazy" decoding="async" />
            <span className="om-thumb-cap">{t.caption}{t.kind === 'screen' ? ` · ${old ? `${ago(t.at, now)} 화면` : ago(t.at, now)}` : ''}</span>
          </button>
        )
      })}
    </div>
  )
}

function Card({ def, view, now, acked, onZoom, onResults, onDismiss, onUndismiss, onCmd }: {
  def: TargetDef; view: TargetView | undefined; now: number; acked: Record<string, number>; onZoom: (t: ThumbRef) => void; onResults?: () => void
  onDismiss: (view: TargetView, p: MonitorProblem) => void; onUndismiss: (view: TargetView, p: MonitorProblem) => void
  onCmd?: (cmd: BoothCmd) => void
}) {
  const health: Health = view?.health ?? 'unknown'
  // 카드를 누르면 이 기기 결과물(미리보기 · 내려받기) — 안의 썸네일 · 링크 · 단추는 제 할 일만(2026-12-23)
  const open = onResults ? (e: React.MouseEvent) => { if (!(e.target as HTMLElement).closest('button, a, summary, input, select')) onResults() } : undefined
  return (
    <article className={`om-card om-card--${health}${onResults ? ' om-card--click' : ''}`} onClick={open}>
      <header>
        <span className="om-dot" />
        <div className="om-card-name">
          <h3>{def.label}</h3>
          <p>{def.place}</p>
        </div>
        <span className={`om-chip om-chip--${health}`}>{HEALTH_LABEL[health]}</span>
      </header>
      <Thumbs def={def} view={view} now={now} onZoom={onZoom} />
      <p className="om-summary">{view?.summary ?? '아직 확인 전이에요'}</p>
      {view && view.problems.length > 0 && (
        <ul className="om-problems">
          {view.problems.map((p) => p.dismissed ? (
            <li key={p.key} className="om-problem--muted">
              <strong>{p.title}</strong>
              <span>{hm(p.since)}부터 · {hm(p.dismissed.at)}에 알림 해제</span>
              {p.dismissed.memo && <em className="om-memo">메모 · {p.dismissed.memo}</em>}
              <button type="button" className="om-btn om-btn--sm om-problem-act" onClick={() => onUndismiss(view, p)}>해제 취소</button>
            </li>
          ) : (
            <li key={p.key}>
              <strong>{p.title}</strong>
              <span>{hm(p.since)}부터 · {p.external ? '별내 원격 관리가 노션 알림 보냄' : p.alerted ? '노션 알림 보냄' : view.live ? '알림 대기 중' : '영업 시간 밖 · 영업 시간에 알림'}{acked[problemAckKey(view.id, p)] ? ' · 확인함' : ''}</span>
              {p.message && <em>{p.message}</em>}
              <button type="button" className="om-btn om-btn--sm om-problem-act" onClick={() => onDismiss(view, p)}>메모 남기고 알림 해제</button>
            </li>
          ))}
        </ul>
      )}
      {view && view.details.length > 0 && (
        <dl className="om-details">
          {view.details.map((d) => (
            <div key={d.label} className={d.tone ? `om-tone--${d.tone}` : undefined}>
              <dt>{d.label}</dt>
              <dd>{d.value}</dd>
            </div>
          ))}
        </dl>
      )}
      <footer>
        <span>{view?.lastSeen ? `마지막 응답 ${ago(view.lastSeen, now)}` : '응답 기록 없음'}</span>
        <span>알림 시간 {view?.hours ?? '—'}</span>
        {businessLabel(def) && <span>{businessLabel(def)}</span>}
        {onResults && <button type="button" className="om-card-results" onClick={onResults}>결과물 보기</button>}
        <a href={def.link} target="_blank" rel="noreferrer">{def.linkLabel} ↗</a>
      </footer>
      {onCmd && (
        <details className="om-cmd">
          <summary>원격 명령</summary>
          <p>부스가 1분 안에 받아서 해요. 손님이 체험 중이면 끝날 때까지 기다려요(한 화면에 3분 넘게 멈춰 있으면 바로 해요). 10분 안에 못 받으면 버려요.</p>
          <div>
            {(Object.keys(BOOTH_CMD_LABEL) as BoothCmd[]).map((c) => (
              <button key={c} type="button" className={`om-btn om-btn--sm${c === 'reboot-pc' ? ' om-cmd--hard' : ''}`} onClick={() => onCmd(c)}>{BOOTH_CMD_LABEL[c]}</button>
            ))}
          </div>
        </details>
      )}
    </article>
  )
}

const NOTION_LABEL: Record<NonNullable<MonitorLogEntry['notion']>, string> = { sent: '노션 보냄', failed: '노션 보내기 실패', quiet: '영업 시간 밖 · 안 보냄', external: '별내 원격 관리가 노션 보냄' }

function shortName(defs: Map<string, TargetDef>, id: string) {
  const d = defs.get(id)
  if (!d) return id === 'ops-monitor' ? '상황판' : id
  return d.type === 'funground' ? '별내' : d.type === 'signage' ? '사이니지' : d.type === 'booth' ? d.group.split(' ')[0] : d.label.split(' · ')[0]
}

function LogLine({ e, defs }: { e: MonitorLogEntry; defs: Map<string, TargetDef> }) {
  const tone = e.level === 'action' ? (e.ok === false ? ' om-log--fail' : ' om-log--ok') : ''
  return (
    <li className={`om-log-line om-log--${e.level}${tone}`}>
      <time>{e.level === 'action' ? hms(e.at) : hm(e.at)}</time>
      <span className="om-log-who">{shortName(defs, e.target)}</span>
      <div className="om-log-body">
        <strong>{e.title}</strong>
        {e.message && <span>{e.message}</span>}
        {e.notion && <small className={`om-notion om-notion--${e.notion}`}>{NOTION_LABEL[e.notion]}{e.error ? ` — ${e.error}` : ''}</small>}
      </div>
    </li>
  )
}

type LogFilter = 'all' | 'action' | 'problem'
const LOG_ROWS = 300
const shiftDay = (day: string, n: number) => new Date(Date.parse(`${day}T00:00:00Z`) + n * 86400_000).toISOString().slice(0, 10)

function LogPanel({ data, defs, filter, setFilter, now, who, setWho, setDay, full, onFull }: {
  data: Data; defs: Map<string, TargetDef>; filter: LogFilter; setFilter: (f: LogFilter) => void; now: number
  who: string; setWho: (id: string) => void; setDay: (day: string) => void; full: boolean; onFull: () => void
}) {
  // 거르기 · 기기 · 날짜를 바꾸면 처음 줄 수로
  const view = `${filter}|${who}|${data.logDay}`
  const [more, setMore] = useState({ view, rows: LOG_ROWS })
  const rows = more.view === view ? more.rows : LOG_ROWS
  const setRows = (f: (n: number) => number) => setMore({ view, rows: f(rows) })
  const all = [...data.log].reverse().filter((e) => (!who || e.target === who)
    && (filter === 'all' || (filter === 'action' ? e.level === 'action' : e.level === 'problem' || e.level === 'resolved')))
  const list = all.slice(0, rows)
  const today = kstDay(now)
  const acts = data.log.filter((e) => e.level === 'action' && (!who || e.target === who))
  const fails = acts.filter((e) => e.ok === false).length
  const hidden = data.logTotal - data.log.length
  return (
    <aside className="om-log" aria-label="기록">
      <header>
        <h2>기록</h2>
        <div className="om-log-day-nav" role="group" aria-label="기록 날짜">
          <button type="button" className="om-btn om-btn--sm" onClick={() => setDay(shiftDay(data.logDay, -1))} aria-label="전날">◀</button>
          <span>{data.logDay === today ? '오늘' : dayLabel(Date.parse(`${data.logDay}T03:00:00Z`))}</span>
          <button type="button" className="om-btn om-btn--sm" onClick={() => setDay(shiftDay(data.logDay, 1))} disabled={data.logDay >= today} aria-label="다음 날">▶</button>
        </div>
        <div className="om-seg" role="group" aria-label="기록 거르기">
          <button type="button" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>전체</button>
          <button type="button" aria-pressed={filter === 'action'} onClick={() => setFilter('action')}>기기 기록</button>
          <button type="button" aria-pressed={filter === 'problem'} onClick={() => setFilter('problem')}>장애 · 복구</button>
        </div>
        <select className="om-log-who-pick" value={who} onChange={(e) => setWho(e.target.value)} aria-label="기기">
          <option value="">모든 기기</option>
          {data.targets.map((t) => <option key={t.id} value={t.id}>{t.type === 'funground' ? '별내 체험기' : t.type === 'signage' ? '사이니지' : t.type === 'booth' ? `${t.group.split(' ')[0]} 포토부스` : `JIMFFLEX ${t.label.split(' · ')[0]}`}</option>)}
        </select>
      </header>
      <p className="om-log-sum">기기 기록 {acts.length}건{hidden > 0 ? '+' : ''} · 실패 <b className={fails ? 'om-tone-bad' : undefined}>{fails}</b>건{hidden > 0 ? ` · 앞의 ${hidden}줄은 불러오지 않음` : ''}</p>
      {list.length === 0 ? <p className="om-soft om-log-empty">{data.logDay === today ? '아직 기록이 없어요.' : '이 날 기록이 없어요.'}</p> : (
        <ol>
          {list.map((e, i) => {
            const day = kstDay(e.at)
            const sep = i === 0 || kstDay(list[i - 1].at) !== day ? <li key={`d-${day}`} className="om-log-day">{day === today ? '오늘' : dayLabel(e.at)}</li> : null
            return [sep, <LogLine key={e.id} e={e} defs={defs} />]
          })}
        </ol>
      )}
      {(all.length > rows || (hidden > 0 && !full)) && (
        <div className="om-log-more">
          {all.length > rows && <button type="button" className="om-btn om-btn--sm" onClick={() => setRows((n) => n + LOG_ROWS)}>{Math.min(LOG_ROWS, all.length - rows)}줄 더 보기</button>}
          {hidden > 0 && !full && <button type="button" className="om-btn om-btn--sm" onClick={onFull}>이 날 전체 불러오기({data.logTotal}줄)</button>}
        </div>
      )}
    </aside>
  )
}

function AlarmOverlay({ alerts, log, defs, now, onAck, onDismiss, soundReady }: {
  alerts: { view: TargetView; p: MonitorProblem; key: string }[]; log: MonitorLogEntry[]; defs: Map<string, TargetDef>; now: number
  onAck: () => void; onDismiss: (list: { view: TargetView; p: MonitorProblem }[]) => void; soundReady: boolean
}) {
  const ids = new Set(alerts.map((a) => a.view.id))
  const related = [...log].reverse().filter((e) => ids.has(e.target)).slice(0, 10)
  return (
    <div className="om-alarm" role="alertdialog" aria-modal="true" aria-labelledby="om-alarm-title">
      <div className="om-alarm-box">
        <header>
          <span className="om-alarm-icon" aria-hidden>!</span>
          <div>
            <h2 id="om-alarm-title">현장 기기 장애 {alerts.length}건</h2>
            <p>{hms(now)} · 노션 「기기알림」으로도 보냈어요{soundReady ? '' : ' · 소리를 들으려면 화면을 한 번 눌러 주세요'}</p>
          </div>
        </header>
        <ul className="om-alarm-list">
          {alerts.map(({ view, p, key }) => {
            const d = defs.get(view.id)
            return (
              <li key={key}>
                <div className="om-alarm-who">{d ? `${d.group} · ${d.label}` : view.id}<span>{hm(p.since)}부터 ({ago(p.since, now)})</span></div>
                <strong>{p.title}</strong>
                <p>{p.message}</p>
                <div className="om-alarm-acts">
                  {d && <a href={d.link} target="_blank" rel="noreferrer">{d.linkLabel} 열기 ↗</a>}
                  <button type="button" className="om-btn om-btn--sm" onClick={() => onDismiss([{ view, p }])}>이것만 메모 남기고 해제</button>
                </div>
              </li>
            )
          })}
        </ul>
        {related.length > 0 && (
          <div className="om-alarm-log">
            <h3>관련 기록</h3>
            <ol>{related.map((e) => <LogLine key={e.id} e={e} defs={defs} />)}</ol>
          </div>
        )}
        <div className="om-alarm-btns">
          <button type="button" className="om-btn om-btn--primary om-alarm-ack" onClick={() => onDismiss(alerts.map(({ view, p }) => ({ view, p })))} autoFocus>메모 남기고 알림 해제</button>
          <button type="button" className="om-btn om-alarm-ack-only" onClick={onAck}>확인만 · 이 화면 경고 끄기</button>
        </div>
        <p className="om-soft om-alarm-note">「알림 해제」는 모든 상황판에서 경고와 노션 알림을 멈추고 카드를 회색으로 바꿔요. 메모는 기록에 남아요. 「확인만」은 이 화면 경고만 끄고, 카드는 복구될 때까지 빨간색이에요. 둘 다 같은 장애가 새로 생기면 다시 울려요.</p>
      </div>
    </div>
  )
}

/** 메모 남기고 알림 해제 — 메모는 기록 · 카드에 남는다 */
function DismissDialog({ list, defs, onClose, onSend }: { list: { view: TargetView; p: MonitorProblem }[]; defs: Map<string, TargetDef>; onClose: () => void; onSend: (memo: string) => Promise<void> }) {
  const [memo, setMemo] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!memo.trim()) { setError('메모를 적어 주세요. 무엇 때문에 해제하는지 기록에 남아요.'); return }
    setBusy(true); setError('')
    try { await onSend(memo.trim()) } catch (err) { setError(`해제하지 못했어요: ${err instanceof Error ? err.message : ''}`); setBusy(false) }
  }
  return (
    <div className="om-dismiss" role="dialog" aria-modal="true" aria-labelledby="om-dismiss-title" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <form className="om-dismiss-box" onSubmit={submit}>
        <h2 id="om-dismiss-title">메모 남기고 알림 해제{list.length > 1 ? ` · ${list.length}건` : ''}</h2>
        <ul className="om-dismiss-list">
          {list.map(({ view, p }) => {
            const d = defs.get(view.id)
            return <li key={`${view.id}:${p.key}`}><b>{d ? `${d.group} · ${d.label}` : view.id}</b><span>{p.title} · {hm(p.since)}부터</span></li>
          })}
        </ul>
        <div className="om-dismiss-presets" role="group" aria-label="자주 쓰는 메모">
          {DISMISS_PRESETS.map((m) => <button key={m} type="button" className="om-btn om-btn--sm" aria-pressed={memo === m} onClick={() => { setMemo(m); setError('') }}>{m}</button>)}
        </div>
        <textarea value={memo} onChange={(e) => { setMemo(e.target.value); setError('') }} maxLength={DISMISS_MEMO_MAX} rows={3} autoFocus placeholder="예) 행사를 일찍 마쳐서 현장에서 PC를 껐어요" aria-label="메모" />
        <p className="om-soft">경고와 노션 알림이 멈추고 카드는 회색 「알림 해제」로 바뀌어요. 기기가 복구되면 평소처럼 닫히고, 같은 문제가 새로 생기면 다시 울려요.</p>
        {error && <p className="om-error" role="alert">{error}</p>}
        <footer>
          <button type="button" className="om-btn" onClick={onClose} disabled={busy}>닫기</button>
          <button type="submit" className="om-btn om-btn--primary" disabled={busy}>{busy ? '해제하는 중…' : '알림 해제'}</button>
        </footer>
      </form>
    </div>
  )
}

function Settings({ data, onClose, onSaved, onLogout }: { data: Data; onClose: () => void; onSaved: (msg: string) => void; onLogout: () => void }) {
  const [targets, setTargets] = useState(() => structuredClone(data.config.targets))
  const [codes, setCodes] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const setAlerts = (id: string, patch: Partial<AlertSettings>) => setTargets((t) => ({ ...t, [id]: { ...t[id], alerts: { ...(t[id]?.alerts ?? DEFAULT_ALERTS), ...patch } } }))
  const save = async () => {
    setBusy('save'); setError('')
    const signage = Object.fromEntries(Object.entries(codes).filter(([, c]) => c.trim()).map(([id, code]) => [id, { code }]))
    const { status, json } = await api({ action: 'config', config: { targets, signage } })
    setBusy('')
    if (status !== 200) { setError(String(json.error ?? '저장하지 못했어요.')); return }
    onSaved('설정을 저장했어요. 1분 안에 다음 확인부터 적용돼요.')
    onClose()
  }
  const test = async () => {
    setBusy('test'); setError('')
    const { status, json } = await api({ action: 'test' })
    setBusy('')
    if (status !== 200) setError(`노션 시험 알림을 보내지 못했어요: ${String(json.error ?? status)}`)
    else onSaved('노션 「기기알림」으로 시험 알림을 보냈어요.')
  }
  return (
    <div className="om-modal" role="dialog" aria-modal="true" aria-labelledby="om-set-title" onClick={(e) => { if (e.target === e.currentTarget) onClose() }}>
      <div className="om-modal-box">
        <header>
          <h2 id="om-set-title">상황판 설정</h2>
          <button type="button" className="om-btn" onClick={onClose}>닫기</button>
        </header>
        <p className="om-soft">노션 알림은 「알림 시간」 안에만 보내요. 알림 시간 밖에 생긴 장애는 알림 시간이 되면 보내요. 「상황판에 보이기」를 끄면 카드가 사라지고 감시 · 노션 알림도 멈춰요(행사가 끝난 현장).</p>
        <div className="om-set-list">
          {data.targets.map((t) => {
            const c = targets[t.id]
            if (!c) return null
            const fg = t.type === 'funground'
            return (
              <section key={t.id} className={`om-set${c.shown ? '' : ' om-set--hidden'}`}>
                <header>
                  <h3>{t.group} · {t.label}{c.shown ? '' : <small> · 상황판에서 꺼 둠</small>}</h3>
                  <label className="om-switch"><input type="checkbox" checked={c.shown} onChange={(e) => setTargets((x) => ({ ...x, [t.id]: { ...c, shown: e.target.checked } }))} /> 상황판에 보이기</label>
                  <label className="om-switch"><input type="checkbox" checked={c.enabled} disabled={!c.shown} onChange={(e) => setTargets((x) => ({ ...x, [t.id]: { ...c, enabled: e.target.checked } }))} /> 상황판 감시</label>
                </header>
                {fg ? (
                  <p className="om-soft">별내 알림 시간 · 노션 알림은 <a href={t.link} target="_blank" rel="noreferrer">별내 원격 관리</a>의 알림 설정을 따라요. 여기서 끄면 이 화면 경고만 꺼져요.</p>
                ) : (
                  <div className="om-set-row">
                    <label className="om-switch"><input type="checkbox" checked={c.alerts.enabled} onChange={(e) => setAlerts(t.id, { enabled: e.target.checked })} /> 노션 알림</label>
                    <label>알림 시간 <input type="time" value={c.alerts.open} onChange={(e) => setAlerts(t.id, { open: e.target.value })} /> ~ <input type="time" value={c.alerts.close} onChange={(e) => setAlerts(t.id, { close: e.target.value })} /></label>
                    <label><input type="number" min={5} max={180} value={c.alerts.offlineMin} onChange={(e) => setAlerts(t.id, { offlineMin: Number(e.target.value) })} aria-label="꺼짐으로 표시할 응답 없음 시간(분)" />분 동안 응답 없으면 꺼짐으로 표시</label>
                    <span className="om-days" role="group" aria-label="쉬는 요일">
                      쉬는 날
                      {DAY_NAMES.map((d, i) => (
                        <label key={d}><input type="checkbox" checked={c.alerts.closedDays.includes(i)} onChange={(e) => setAlerts(t.id, { closedDays: e.target.checked ? [...c.alerts.closedDays, i] : c.alerts.closedDays.filter((x) => x !== i) })} />{d}</label>
                      ))}
                    </span>
                    <ByDayHours alerts={c.alerts} onChange={(byDay) => setAlerts(t.id, { byDay })} />
                  </div>
                )}
                {t.type === 'signage' && (
                  <label className="om-set-code">원격 코드 <input value={codes[t.id] ?? ''} onChange={(e) => setCodes((x) => ({ ...x, [t.id]: e.target.value.toUpperCase() }))} placeholder={data.config.signage[t.id]?.code ?? '사이니지 앱 설정 탭의 8자리'} maxLength={9} /> <span className="om-soft">{data.config.signage[t.id] ? '바꿀 때만 입력해요' : '아직 없어요'}</span></label>
                )}
              </section>
            )
          })}
        </div>
        {error && <p className="om-error" role="alert">{error}</p>}
        <footer>
          <button type="button" className="om-btn" onClick={test} disabled={Boolean(busy)}>{busy === 'test' ? '보내는 중…' : '노션 알림 시험'}</button>
          <button type="button" className="om-btn" onClick={onLogout}>로그아웃</button>
          <button type="button" className="om-btn om-btn--primary" onClick={save} disabled={Boolean(busy)}>{busy === 'save' ? '저장 중…' : '저장'}</button>
        </footer>
      </div>
    </div>
  )
}

// ───────────── 결과물(기기 카드를 누르면) — 날짜별 미리보기 · 하나씩 / 모두(zip) 내려받기(2026-12-23 사용자)

interface ResultFile { label: string; url: string; name: string }
interface ResultItem { id: string; at: number; title: string; page: string | null; files: ResultFile[] }
interface ResultsBody { days: { day: string; count: number }[]; day: string | null; items: ResultItem[]; note: string }

/** 다른 주소(저장소 서명 주소)여도 이름을 붙여 내려받게 — 받아서 blob 으로 */
async function saveFile(url: string, name: string) {
  const res = await fetch(url)
  if (!res.ok) throw new Error(String(res.status))
  const href = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = href; a.download = name
  document.body.appendChild(a); a.click(); a.remove()
  window.setTimeout(() => URL.revokeObjectURL(href), 10_000)
}

function ResultsDialog({ def, onClose }: { def: TargetDef; onClose: () => void }) {
  const [day, setDay] = useState<string | null>(null)
  const [data, setData] = useState<ResultsBody | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [view, setView] = useState<{ item: number; file: number } | null>(null)
  const [zip, setZip] = useState<string | null>(null)
  const title = def.type === 'jimff' ? 'JIMFFLEX 포토부스 결과물' : `${def.label} 결과물`

  useEffect(() => {
    let gone = false
    const run = async () => {
      setBusy(true)
      const res = await fetch(`/api/ops-monitor/results?target=${encodeURIComponent(def.id)}${day ? `&day=${day}` : ''}`, { cache: 'no-store' }).catch(() => null)
      if (gone) return
      setBusy(false)
      const json = res ? await res.json().catch(() => null) : null
      if (!res?.ok || !json) { setError((json as { error?: string } | null)?.error ?? '결과를 불러오지 못했어요.'); return }
      setError(''); setData(json as ResultsBody)
    }
    void run()
    return () => { gone = true }
  }, [def.id, day])

  // 큰 그림 — 화살표로 넘기기, Esc 닫기
  const flat = useMemo(() => (data?.items ?? []).flatMap((it, i) => it.files.map((_, j) => ({ item: i, file: j }))), [data])
  useEffect(() => {
    const on = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { if (view) setView(null); else onClose() }
      if (!view || (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft')) return
      const at = flat.findIndex((x) => x.item === view.item && x.file === view.file)
      const next = flat[at + (e.key === 'ArrowRight' ? 1 : -1)]
      if (next) setView(next)
    }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [view, flat, onClose])

  const saveAll = async () => {
    if (!data?.items.length || zip) return
    const files = data.items.flatMap((it) => it.files)
    try {
      const { default: JSZip } = await import('jszip')
      const z = new JSZip()
      let done = 0
      setZip(`0 / ${files.length}`)
      // 여섯 개씩 나란히 받기
      for (let i = 0; i < files.length; i += 6) {
        await Promise.all(files.slice(i, i + 6).map(async (f) => {
          const res = await fetch(f.url).catch(() => null)
          if (res?.ok) z.file(f.name, await res.blob())
          setZip(`${++done} / ${files.length}`)
        }))
      }
      setZip('압축하는 중…')
      const blob = await z.generateAsync({ type: 'blob' })
      const href = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = href; a.download = `${def.type === 'jimff' ? 'jimfflex' : def.id}-${data.day ?? 'results'}.zip`
      document.body.appendChild(a); a.click(); a.remove()
      window.setTimeout(() => URL.revokeObjectURL(href), 30_000)
    } catch { setError('모두 받기에 실패했어요. 다시 눌러 주세요.') }
    setZip(null)
  }

  const cur = view && data ? data.items[view.item] : null
  const curFile = cur && view ? cur.files[view.file] : null
  const total = data?.items.reduce((s, it) => s + it.files.length, 0) ?? 0
  return (
    <div className="om-res" role="dialog" aria-label={title}>
      <header className="om-res-head">
        <div>
          <h2>{title}</h2>
          {data && <p className="om-soft">{data.note}</p>}
        </div>
        <div className="om-res-actions">
          <button type="button" className="om-btn om-btn--primary" disabled={!total || Boolean(zip)} onClick={() => void saveAll()}>
            {zip ? `받는 중 ${zip}` : `이 날 모두 받기(zip · ${total}개)`}
          </button>
          <button type="button" className="om-btn" onClick={onClose}>닫기</button>
        </div>
      </header>
      {data && data.days.length > 0 && (
        <div className="om-res-days" role="tablist" aria-label="날짜">
          {data.days.map((d) => (
            <button key={d.day} type="button" role="tab" aria-selected={d.day === data.day} onClick={() => setDay(d.day)}>
              {dayLabel(Date.parse(`${d.day}T03:00:00Z`))} <small>{d.count}{def.type === 'jimff' ? '팀' : '건'}</small>
            </button>
          ))}
        </div>
      )}
      {error && <p className="om-error" role="alert">{error}</p>}
      <div className="om-res-body" style={busy ? { opacity: 0.5 } : undefined}>
        {!data ? <p className="om-soft">불러오는 중…</p> : !data.items.length ? <p className="om-soft">아직 볼 결과물이 없어요.</p> : (
          <ul className="om-res-grid">
            {data.items.map((it, i) => (
              <li key={it.id} className="om-res-item">
                <button type="button" className="om-res-main" onClick={() => setView({ item: i, file: 0 })} aria-label={`${hm(it.at)} ${it.title} 크게 보기`}>
                  {/* eslint-disable-next-line @next/next/no-img-element -- 서명 주소 그림 */}
                  {it.files[0] ? <img src={it.files[0].url} alt="" loading="lazy" decoding="async" /> : <span>미리보기 없음</span>}
                </button>
                {it.files.length > 1 && (
                  <div className="om-res-subs">
                    {it.files.slice(1).map((f, j) => (
                      <button key={f.name} type="button" onClick={() => setView({ item: i, file: j + 1 })} title={f.label}>
                        {/* eslint-disable-next-line @next/next/no-img-element -- 서명 주소 그림 */}
                        <img src={f.url} alt={f.label} loading="lazy" decoding="async" />
                      </button>
                    ))}
                  </div>
                )}
                <p><b>{hm(it.at)}</b> · {it.title}</p>
              </li>
            ))}
          </ul>
        )}
      </div>
      {cur && curFile && (
        <div className="om-res-view" onClick={() => setView(null)}>
          <figure onClick={(e) => e.stopPropagation()}>
            {/* eslint-disable-next-line @next/next/no-img-element -- 서명 주소 그림 */}
            <img src={curFile.url} alt={curFile.label} />
            <figcaption>
              <span>{hm(cur.at)} · {cur.title} · {curFile.label} <small>({flat.findIndex((x) => x.item === view!.item && x.file === view!.file) + 1} / {flat.length}, ← → 로 넘기기)</small></span>
              <span className="om-res-actions">
                <button type="button" className="om-btn" onClick={() => void saveFile(curFile.url, curFile.name).catch(() => setError('내려받지 못했어요.'))}>내려받기</button>
                {cur.files.length > 1 && <button type="button" className="om-btn" onClick={() => void (async () => { for (const f of cur.files) await saveFile(f.url, f.name).catch(() => {}) })()}>이 팀 모두({cur.files.length})</button>}
                {cur.page && <a className="om-btn" href={cur.page} target="_blank" rel="noreferrer">손님 화면 ↗</a>}
                <button type="button" className="om-btn" onClick={() => setView(null)}>닫기</button>
              </span>
            </figcaption>
          </figure>
        </div>
      )}
    </div>
  )
}

/** 요일마다 다른 알림 시간 — 요일을 누르면 그날만 따로(누르지 않은 요일은 위 알림 시간) */
function ByDayHours({ alerts, onChange }: { alerts: AlertSettings; onChange: (byDay: AlertSettings['byDay']) => void }) {
  const byDay = alerts.byDay ?? {}
  const set = (i: number, h: { open: string; close: string } | null) => {
    const next = { ...byDay }
    if (h) next[i] = h
    else delete next[i]
    onChange(next)
  }
  return (
    <div className="om-byday" role="group" aria-label="요일마다 다른 알림 시간">
      <span>요일마다 다른 시간</span>
      {DAY_NAMES.map((d, i) => {
        const h = byDay[i]
        if (alerts.closedDays.includes(i)) return null
        return h ? (
          <span key={d} className="om-byday-on">
            <button type="button" className="om-btn om-btn--sm" aria-pressed onClick={() => set(i, null)} aria-label={`${d}요일 따로 정한 시간 빼기`}>{d}</button>
            <input type="time" value={h.open} onChange={(e) => set(i, { ...h, open: e.target.value })} aria-label={`${d}요일 시작`} />~<input type="time" value={h.close} onChange={(e) => set(i, { ...h, close: e.target.value })} aria-label={`${d}요일 끝`} />
          </span>
        ) : <button key={d} type="button" className="om-btn om-btn--sm" aria-pressed={false} onClick={() => set(i, { open: alerts.open, close: alerts.close })}>{d}</button>
      })}
    </div>
  )
}

// ───────────── AI 비용(2026-12-25) — 비용 비밀번호로 연 브라우저에서만. 키 전체 사용액(시험 · 제작 포함)

const usd = (n: number) => `$${n < 10 ? n.toFixed(2) : n.toFixed(1)}`
const krw = (n: number, rate: number) => `${Math.round(n * rate).toLocaleString('ko-KR')}원`

/** 묶음 제목 옆 — 오늘 이 묶음 키가 쓴 돈 */
function GroupCost({ cost, targets, onOpen }: { cost: CostView; targets: string[]; onOpen: () => void }) {
  const src = cost.sources.filter((s) => s.targets.some((t) => targets.includes(t)))
  if (!src.length) return null
  const today = cost.days.find((d) => d.day === cost.today)
  const sum = src.reduce((n, s) => n + (today?.by[s.id]?.usd ?? 0), 0)
  return <button type="button" className="om-group-cost" onClick={onOpen} title="AI 비용 표 열기">오늘 AI {krw(sum, cost.rate)} <small>{usd(sum)}</small></button>
}

function CostUnlock({ onClose, onDone }: { onClose: () => void; onDone: () => Promise<void> }) {
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true); setError('')
    const res = await fetch('/api/ops-monitor/cost', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action: 'unlock', password: pw }) }).catch(() => null)
    const json = res ? ((await res.json().catch(() => ({}))) as { error?: string }) : { error: '서버에 연결하지 못했어요.' }
    if (res?.ok) { await onDone(); return }
    setBusy(false); setPw(''); setError(json.error ?? '열지 못했어요.')
  }
  return (
    <div className="om-dismiss" role="dialog" aria-modal="true" aria-labelledby="om-cost-lock" onClick={(e) => { if (e.target === e.currentTarget && !busy) onClose() }}>
      <form className="om-dismiss-box om-cost-lock" onSubmit={submit}>
        <h2 id="om-cost-lock">AI 비용 열기</h2>
        <p className="om-soft">상황판 비밀번호와 다른 비용 비밀번호예요. 이 브라우저에서 한 번 열면 30일 동안 유지돼요.</p>
        <input type="password" inputMode="numeric" autoComplete="off" autoFocus value={pw} onChange={(e) => setPw(e.target.value)} placeholder="비용 비밀번호" aria-label="비용 비밀번호" />
        {error && <p className="om-error" role="alert">{error}</p>}
        <footer>
          <button type="button" className="om-btn" onClick={onClose} disabled={busy}>닫기</button>
          <button type="submit" className="om-btn om-btn--primary" disabled={busy || pw.length < 4}>{busy ? '여는 중…' : '열기'}</button>
        </footer>
      </form>
    </div>
  )
}

function CostDialog({ cost, onClose, onLock }: { cost: CostView; onClose: () => void; onLock: () => void }) {
  useEffect(() => {
    const on = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', on)
    return () => window.removeEventListener('keydown', on)
  }, [onClose])
  const { sources, rate } = cost
  const total = (by: Record<string, { usd: number }>) => sources.reduce((n, s) => n + (by[s.id]?.usd ?? 0), 0)
  // 달마다 합계
  const months = new Map<string, Record<string, number>>()
  for (const d of cost.days) {
    const m = months.get(d.day.slice(0, 7)) ?? {}
    for (const s of sources) m[s.id] = (m[s.id] ?? 0) + (d.by[s.id]?.usd ?? 0)
    months.set(d.day.slice(0, 7), m)
  }
  const sumOf = (by: Record<string, number>) => Object.values(by).reduce((a, b) => a + b, 0)
  const rows = cost.days.filter((d) => total(d.by) > 0 || d.day === cost.today)
  return (
    <div className="om-res" role="dialog" aria-modal="true" aria-labelledby="om-cost-title">
      <header className="om-res-head">
        <div>
          <h2 id="om-cost-title">AI 비용 · 현장마다 날짜별</h2>
          <p className="om-soft">현장 전용 오픈라우터 키가 쓴 돈 전부예요(시험 · 제작 포함). 1달러 {rate.toLocaleString('ko-KR')}원(ERP 기본값)으로 셈해요. 12/24까지는 ERP 기록, 그 뒤는 상황판이 1분마다 잰 값이에요.</p>
        </div>
        <div className="om-res-actions">
          <button type="button" className="om-btn" onClick={onLock}>🔒 잠그기</button>
          <button type="button" className="om-btn om-btn--primary" onClick={onClose}>닫기</button>
        </div>
      </header>
      <div className="om-res-body">
        <div className="om-cost-keys">
          {sources.map((s) => {
            const k = cost.last[s.id]
            const today = cost.days.find((d) => d.day === cost.today)?.by[s.id]
            return (
              <div key={s.id} className="om-cost-key">
                <b>{s.label}</b>
                <strong>오늘 {krw(today?.usd ?? 0, rate)} <small>{usd(today?.usd ?? 0)}</small></strong>
                <span>{s.keyName}{k?.limit ? ` · 한도 ${usd(k.limit)} 중 남은 ${usd(k.remaining ?? 0)}` : ''}</span>
              </div>
            )
          })}
        </div>
        <table className="om-cost-table">
          <thead>
            <tr><th>날짜</th>{sources.map((s) => <th key={s.id}>{s.label}</th>)}<th>합계</th></tr>
          </thead>
          <tbody>
            {[...months.entries()].map(([m, by]) => (
              <tr key={`m-${m}`} className="om-cost-month">
                <td>{Number(m.slice(5))}월 합계{m === cost.today.slice(0, 7) ? '(지금까지)' : ''}</td>
                {sources.map((s) => <td key={s.id}>{by[s.id] ? <>{krw(by[s.id], rate)}<small>{usd(by[s.id])}</small></> : '—'}</td>)}
                <td>{krw(sumOf(by), rate)}<small>{usd(sumOf(by))}</small></td>
              </tr>
            ))}
            {rows.map((d) => (
              <tr key={d.day}>
                <td>{d.day === cost.today ? '오늘' : `${Number(d.day.slice(5, 7))}/${Number(d.day.slice(8))}`} <small>{DAY_NAMES[new Date(`${d.day}T12:00:00+09:00`).getDay()]}</small></td>
                {sources.map((s) => {
                  const c = d.by[s.id]
                  if (!c || !(c.usd > 0)) return <td key={s.id} className="om-cost-zero">—</td>
                  return <td key={s.id}>{krw(c.usd, rate)}<small>{usd(c.usd)}{c.requests ? ` · ${c.requests.toLocaleString('ko-KR')}회` : ''}{c.from ? ` · ${hm(c.from)}부터` : ''}</small></td>
                })}
                <td>{krw(total(d.by), rate)}<small>{usd(total(d.by))}</small></td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="om-soft om-cost-note">「n회」는 ERP 기록에만 있어요(AI 요청 수). 「hh:mm부터」는 그날 그 시각부터 잰 값이라 그 전 사용액은 빠져 있어요. 사이니지는 AI를 쓰지 않아요.</p>
      </div>
    </div>
  )
}
