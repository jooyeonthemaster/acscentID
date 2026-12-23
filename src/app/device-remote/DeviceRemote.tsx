'use client'

// 매장 기기 원격 관리 화면(2026-12-21) — 휴대폰 한 손으로. 위에서부터: 지금 상태 → 원격 조작 → 통계 → 문제 기록 → 알림 설정.
// 15초마다 새로 읽는다(화면이 보일 때만). 명령은 기기가 1분 안에 받아 가고, 받은 뒤에는 「전하는 중」이 사라진다.

import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useSearchParams } from 'next/navigation'
import {
  AlertTriangle, BellRing, Camera, Check, Clock, LogOut, Megaphone, MonitorSmartphone, Power, Printer, RefreshCw, Rocket, Wifi, WifiOff,
} from 'lucide-react'
import { rangeDays, type StatRange } from '@/lib/booth/stats'
import { FG_STAT_PROGRAMS, summarizeFg, type FgStatsFile } from '@/lib/funground/stats-core'
import { compareVersion } from '@/lib/device-update'
import {
  ago, BEAT_MS, EVENT_LABEL, PRINTER_LABEL, type AlertSettings, type DeviceControl, type DeviceEvent, type StoredStatus,
} from '@/lib/device-remote/shared'
import { FG_AUTO_PRINT_CHOICES, FG_BGM_LEVELS, FG_DEFAULT_SETTINGS, FG_HOME_AFTER_PRINT_S, FG_SHOT_COUNT_S, FG_VOICE_LEVELS, type FgDeviceSettings } from '@/lib/funground/device-settings-core'
import './device-remote.css'

interface RemoteData {
  device: string; label: string; place: string; now: number
  status: StoredStatus | null; stats: FgStatsFile; events: DeviceEvent[]; control: DeviceControl
  alerts: { open: Record<string, number>; sent: Record<string, number> }
  liveWeb: string | null; latestApp: string | null; erp: boolean
  programs: { key: string; tag: string; name: string }[]
}

const NOTICE_PRESETS = [
  { kind: 'break', label: '휴식 중', title: '잠시 쉬어 가요', message: '더 좋은 체험을 위해 잠깐 쉬고 있어요.\n조금 뒤에 다시 만나요.' },
  { kind: 'check', label: '점검 중', title: '기기 점검 중이에요', message: '카메라와 프린터를 살펴보고 있어요.\n잠시만 기다려 주세요.' },
  { kind: 'meal', label: '식사 시간', title: '식사 시간이에요', message: '운영 스태프가 식사 중이에요.\n조금 뒤에 다시 시작해요.' },
  { kind: 'closed', label: '운영 종료', title: '오늘 운영을 마쳤어요', message: '함께해 주셔서 고마워요.\n다음에 또 만나요.' },
] as const
const DAYS = ['일', '월', '화', '수', '목', '금', '토']
const RANGES: { id: StatRange; label: string }[] = [{ id: 'today', label: '오늘' }, { id: 'yesterday', label: '어제' }, { id: '7d', label: '7일' }, { id: '30d', label: '30일' }]
const SCREEN_NAME: Record<string, string> = { start: '시작 화면(손님 기다림)', admin: '관리자 창 열림', color: 'COLOR! 체험 중', next: 'NEXT! 체험 중', fortune: 'FORTUNE! 체험 중', news: 'FUTURE NEWS! 체험 중', dream: 'DREAM! 체험 중', cheese: 'CHEESE! 체험 중' }
const ONLINE_MS = BEAT_MS * 3
const hm = (ts: number) => new Intl.DateTimeFormat('ko', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(ts))

async function call<T>(method: 'GET' | 'POST', device: string, body?: Record<string, unknown>): Promise<T> {
  const res = await fetch(method === 'GET' ? `/api/device/remote?d=${encodeURIComponent(device)}` : '/api/device/remote', {
    method, cache: 'no-store', headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify({ d: device, ...body }) : undefined, signal: AbortSignal.timeout(20_000),
  })
  const json = await res.json().catch(() => ({})) as T & { error?: string; needPin?: boolean; label?: string }
  if (!res.ok) throw Object.assign(new Error(json.error || `오류 ${res.status}`), { status: res.status, needPin: json.needPin, label: json.label })
  return json
}

export function DeviceRemote() {
  const device = useSearchParams().get('d') || 'funground-byeollae'
  const [data, setData] = useState<RemoteData | null>(null)
  const [needPin, setNeedPin] = useState<string | null>(null)
  const [error, setError] = useState('')
  const [loadedAt, setLoadedAt] = useState(0)

  const load = useCallback(async () => {
    try {
      const next = await call<RemoteData>('GET', device)
      setData(next); setNeedPin(null); setError(''); setLoadedAt(Date.now())
    } catch (e) {
      const err = e as Error & { needPin?: boolean; label?: string }
      if (err.needPin) { setNeedPin(err.label ?? device); setData(null) } else setError(err.message)
    }
  }, [device])

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const timer = window.setInterval(() => { if (document.visibilityState === 'visible') void load() }, 15_000)
    const onShow = () => { if (document.visibilityState === 'visible') void load() }
    document.addEventListener('visibilitychange', onShow)
    return () => { window.clearTimeout(first); window.clearInterval(timer); document.removeEventListener('visibilitychange', onShow) }
  }, [load])

  const send = useCallback(async (body: Record<string, unknown>) => {
    const out = await call<{ ok: true }>('POST', device, body)
    await load()
    return out
  }, [device, load])

  if (needPin) return <PinGate label={needPin} device={device} onOk={load} />
  if (!data) return <main className="drm"><p className="drm-loading">{error || '불러오는 중…'}</p></main>

  return (
    <main className="drm">
      <Header data={data} loadedAt={loadedAt} onRefresh={load} onLogout={async () => { await send({ action: 'logout' }).catch(() => undefined); setNeedPin(data.label) }} />
      {error && <p className="drm-error" role="alert">{error} — 15초 뒤 다시 읽어요.</p>}
      <StatusCard data={data} />
      <Controls data={data} send={send} />
      <Stats data={data} />
      <Events data={data} />
      <AlertsCard data={data} send={send} />
      <footer className="drm-foot">기기는 1분마다 신호를 보내요 · 이 화면은 15초마다 새로 읽어요 · 파섹은 이 화면으로 안 될 때만</footer>
    </main>
  )
}

function PinGate({ label, device, onOk }: { label: string; device: string; onOk: () => void }) {
  const [pin, setPin] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!/^\d{6}$/.test(pin)) { setError('숫자 6자리예요.'); return }
    setBusy(true); setError('')
    try { await call('POST', device, { action: 'unlock', pin }); setPin(''); onOk() } catch (err) { setError((err as Error).message) } finally { setBusy(false) }
  }
  return (
    <main className="drm drm--gate">
      <form className="drm-gate" onSubmit={submit}>
        <MonitorSmartphone size={40} aria-hidden="true" />
        <h1>{label}</h1>
        <p>원격 관리 — 이 기기 관리자 비밀번호 6자리</p>
        <input
          inputMode="numeric" autoComplete="one-time-code" type="password" maxLength={6} value={pin} autoFocus aria-label="관리자 비밀번호"
          onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
        />
        {error && <p className="drm-error" role="alert">{error}</p>}
        <button type="submit" className="drm-btn drm-btn--primary" disabled={busy || pin.length !== 6}>{busy ? '확인 중…' : '열기'}</button>
        <small>12시간 동안 다시 묻지 않아요. 기기 관리자 창에서 비밀번호를 바꾸면 그 비밀번호로 열어요.</small>
      </form>
    </main>
  )
}

function Header({ data, loadedAt, onRefresh, onLogout }: { data: RemoteData; loadedAt: number; onRefresh: () => void; onLogout: () => void }) {
  const s = data.status
  const online = !!s && data.now - s.receivedAt < ONLINE_MS
  return (
    <header className="drm-head">
      <div>
        <span className="drm-kicker">{data.place}</span>
        <h1>{data.label}</h1>
      </div>
      <div className="drm-state" data-on={online || undefined}>
        {online ? <Wifi size={18} aria-hidden="true" /> : <WifiOff size={18} aria-hidden="true" />}
        <b>{!s ? '아직 신호 없음' : online ? '켜짐' : s.closing?.admin ? '앱 종료됨 · 관리자 창에서 끔' : s.closing ? '꺼짐 · 앱 닫힘' : '꺼짐 · 신호 끊김'}</b>
        <span>{s ? `마지막 신호 ${ago(s.receivedAt, data.now)}` : '새 화면이 기기에 들어가면 1분마다 와요'}</span>
      </div>
      <div className="drm-head-btns">
        <button type="button" className="drm-btn drm-btn--ghost" onClick={onRefresh}><RefreshCw size={16} aria-hidden="true" /> {loadedAt ? `${ago(loadedAt)} 읽음` : '새로 읽기'}</button>
        <button type="button" className="drm-btn drm-btn--ghost" onClick={onLogout}><LogOut size={16} aria-hidden="true" /> 잠그기</button>
      </div>
    </header>
  )
}

function Row({ icon, label, children, tone }: { icon: ReactNode; label: string; children: ReactNode; tone?: 'ok' | 'bad' | 'warn' }) {
  return (
    <div className="drm-row" data-tone={tone}>
      <span className="drm-row-icon" aria-hidden="true">{icon}</span>
      <span className="drm-row-label">{label}</span>
      <span className="drm-row-value">{children}</span>
    </div>
  )
}

function StatusCard({ data }: { data: RemoteData }) {
  const s = data.status
  if (!s) return <section className="drm-card"><h2>지금 상태</h2><p className="drm-note">아직 기기가 신호를 보낸 적이 없어요. 기기가 새 화면을 받으면(손님이 없을 때 저절로, 늦어도 10분 안) 여기에 나타나요.</p></section>
  const online = data.now - s.receivedAt < ONLINE_MS
  const cam = s.camera
  const appNew = s.app && data.latestApp ? compareVersion(data.latestApp, s.app) > 0 : false
  const webNew = !!(s.web && data.liveWeb && s.web !== data.liveWeb)
  const open = Object.keys(data.alerts.open ?? {})
  return (
    <section className="drm-card">
      <h2>지금 상태 {!online && <em className="drm-tag drm-tag--bad">마지막으로 받은 상태</em>}</h2>
      {open.length > 0 && (
        <p className="drm-banner"><AlertTriangle size={18} aria-hidden="true" /> 알림 보낸 문제: {open.map((k) => ({ offline: '꺼짐', camera: '카메라', printer: '프린터' }[k] ?? k)).join(' · ')}</p>
      )}
      {s.fakeGuest && <p className="drm-banner drm-banner--warn"><AlertTriangle size={18} aria-hidden="true" /> 가상 손님 시험이 켜져 있어요 — 카메라 대신 가상 인물이에요(30분 뒤 저절로 꺼짐)</p>}
      <Row icon={<MonitorSmartphone size={18} />} label="화면">{SCREEN_NAME[s.screen] ?? s.screen}</Row>
      <Row icon={<Clock size={18} />} label="마지막 손님">{s.lastGuestAt ? `${ago(s.lastGuestAt, data.now)} (${hm(s.lastGuestAt)})` : '기록 없음'}</Row>
      <Row icon={<Camera size={18} />} label="카메라" tone={!s.inApp ? undefined : cam?.connected ? 'ok' : 'bad'}>
        {!s.inApp ? '앱 밖(브라우저)' : cam?.connected ? `연결됨 · ${cam.model ?? '캐논'}` : cam?.reachable ? `안 잡힘${cam.error ? ` · ${cam.error}` : ''}` : '카메라 연결 프로그램 응답 없음'}
      </Row>
      <Row icon={<Printer size={18} />} label="프린터" tone={s.printerState === 'ok' ? 'ok' : s.printerState ? 'bad' : undefined}>
        {s.printerState ? `${PRINTER_LABEL[s.printerState]}${s.printerDetail ? ` · ${s.printerDetail}` : ''}` : `${s.printer ?? '윈도우 기본 프린터'}${s.inApp ? ' · 연결 상태는 앱 1.2.8 부터' : ''}`}
        {s.lastPrintAt ? <small>마지막 인쇄 {ago(s.lastPrintAt, data.now)}</small> : null}
      </Row>
      <Row icon={<Megaphone size={18} />} label="운영 안내" tone={s.notice.active ? 'warn' : undefined}>
        {s.notice.active ? `띄우는 중 · 「${s.notice.title}」${s.notice.resumeAt ? ` · ${hm(s.notice.resumeAt)} 재개` : ''}` : '안 띄움(손님 받는 중)'}
      </Row>
      <Row icon={<Power size={18} />} label="켜진 때">{s.bootAt ? `${hm(s.bootAt)} (${ago(s.bootAt, data.now)})` : '—'}</Row>
      <Row icon={<Rocket size={18} />} label="버전" tone={appNew || webNew ? 'warn' : undefined}>
        앱 {s.app ?? '—'}{appNew ? ` → ${data.latestApp} 받을 수 있음` : ''} · 화면 {webNew ? '새 배포 있음(손님 없을 때 저절로)' : '최신'}
      </Row>
    </section>
  )
}

function useAction(send: (b: Record<string, unknown>) => Promise<unknown>) {
  const [busy, setBusy] = useState('')
  const [msg, setMsg] = useState<{ tone: 'ok' | 'bad'; text: string } | null>(null)
  const run = async (id: string, body: Record<string, unknown>, ok: string) => {
    setBusy(id); setMsg(null)
    try { await send(body); setMsg({ tone: 'ok', text: ok }) } catch (e) { setMsg({ tone: 'bad', text: (e as Error).message }) } finally { setBusy('') }
  }
  return { busy, msg, run }
}

function OnOff({ on, disabled, onChange }: { on: boolean; disabled: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="drm-onoff" role="group">
      <button type="button" className="drm-chip" aria-pressed={on} disabled={disabled} onClick={() => !on && onChange(true)}>켬</button>
      <button type="button" className="drm-chip" aria-pressed={!on} disabled={disabled} onClick={() => on && onChange(false)}>끔</button>
    </div>
  )
}

function Controls({ data, send }: { data: RemoteData; send: (b: Record<string, unknown>) => Promise<unknown> }) {
  const s = data.status
  const c = data.control
  const applied = s?.applied ?? {}
  const pending = (kind: 'programs' | 'notice' | 'reload' | 'update' | 'settings') => !!c[kind] && (c[kind]!.id > (applied[kind] ?? 0))
  // 촬영 · 인쇄 자동 — 기기가 아직 안 받은 것이 있으면 그 값, 아니면 기기가 알린 값(예전 화면은 기본값)
  const auto = pending('settings') ? c.settings!.value : s?.settings ?? FG_DEFAULT_SETTINGS
  const setAuto = (patch: Partial<FgDeviceSettings>) => void run('settings', { action: 'settings', settings: { ...auto, ...patch } }, '기기에 전했어요(1분 안에 바뀌어요).')
  const hidden = pending('programs') ? c.programs!.hidden : s?.hidden ?? []
  const { busy, msg, run } = useAction(send)
  const [kind, setKind] = useState<string>('break')
  const [minutes, setMinutes] = useState(20)
  const preset = NOTICE_PRESETS.find((p) => p.kind === kind) ?? NOTICE_PRESETS[0]
  const noticeOn = pending('notice') ? c.notice!.notice.active : !!s?.notice.active

  const toggle = (key: string) => {
    const next = hidden.includes(key) ? hidden.filter((k) => k !== key) : [...hidden, key]
    void run(`p-${key}`, { action: 'programs', hidden: next }, '기기에 전했어요(1분 안에 바뀌어요).')
  }
  return (
    <section className="drm-card">
      <h2>원격 조작</h2>
      {!s && <p className="drm-note">기기가 신호를 보내기 시작하면 바로 전해져요.</p>}

      <h3>체험 켜고 끄기 {pending('programs') && <em className="drm-tag">기기에 전하는 중</em>}</h3>
      <div className="drm-programs">
        {data.programs.map((p) => {
          const on = !hidden.includes(p.key)
          return (
            <button key={p.key} type="button" className="drm-program" aria-pressed={on} disabled={busy !== ''} onClick={() => toggle(p.key)}>
              <b>{p.tag}</b><span>{p.name}</span><i>{on ? <><Check size={14} aria-hidden="true" /> 켜짐</> : '꺼짐'}</i>
            </button>
          )
        })}
      </div>

      <h3>촬영 · 인쇄 자동 {pending('settings') && <em className="drm-tag">기기에 전하는 중</em>}</h3>
      <div className="drm-auto">
        <div className="drm-auto-row">
          <span>자동 촬영<small>정면을 보면 {FG_SHOT_COUNT_S}초 세고 찍기</small></span>
          <OnOff on={auto.autoShot} disabled={busy !== ''} onChange={(autoShot) => setAuto({ autoShot })} />
        </div>
        <div className="drm-auto-row">
          <span>자동 인쇄<small>결과가 나오고 손대지 않으면</small></span>
          <OnOff on={auto.autoPrint} disabled={busy !== ''} onChange={(autoPrint) => setAuto({ autoPrint })} />
        </div>
        {auto.autoPrint && (
          <div className="drm-chips drm-auto-sec" role="group" aria-label="자동 인쇄까지">
            {FG_AUTO_PRINT_CHOICES.map((sec) => (
              <button key={sec} type="button" className="drm-chip" aria-pressed={auto.autoPrintSec === sec} disabled={busy !== ''} onClick={() => setAuto({ autoPrintSec: sec })}>{sec}초</button>
            ))}
          </div>
        )}
        <div className="drm-auto-row">
          <span>인쇄 뒤 처음으로<small>보내고 {FG_HOME_AFTER_PRINT_S}초 뒤 시작 화면</small></span>
          <OnOff on={auto.autoHome} disabled={busy !== ''} onChange={(autoHome) => setAuto({ autoHome })} />
        </div>
        <div className="drm-auto-row">
          <span>시작 화면 음악<small>체험 고르는 화면의 배경음악</small></span>
          <OnOff on={auto.lobbyBgm !== false} disabled={busy !== ''} onChange={(lobbyBgm) => setAuto({ lobbyBgm })} />
        </div>
        <div className="drm-auto-row"><span>배경음악 크기<small>시작 화면 · 6종 체험</small></span></div>
        <div className="drm-chips drm-auto-sec" role="group" aria-label="배경음악 크기">
          {FG_BGM_LEVELS.map((lv) => (
            <button key={lv} type="button" className="drm-chip" aria-pressed={(auto.bgmLevel ?? 1) === lv} disabled={busy !== ''} onClick={() => setAuto({ bgmLevel: lv })}>{lv === 0 ? '끔' : `${Math.round(lv * 100)}%`}</button>
          ))}
        </div>
        <div className="drm-auto-row"><span>목소리 크기<small>6종 길잡이 목소리</small></span></div>
        <div className="drm-chips drm-auto-sec" role="group" aria-label="목소리 크기">
          {FG_VOICE_LEVELS.map((lv) => (
            <button key={lv} type="button" className="drm-chip" aria-pressed={(auto.voiceLevel ?? 1) === lv} disabled={busy !== ''} onClick={() => setAuto({ voiceLevel: lv })}>{lv === 0 ? '끔' : `${Math.round(lv * 100)}%`}</button>
          ))}
        </div>
        {s && !s.settings && <p className="drm-note">기기 화면이 예전 판이라 지금 값을 모르고 기본값을 보여 드려요. 화면을 다시 불러오면 보여요.</p>}
      </div>

      <h3>운영 안내 화면 {pending('notice') && <em className="drm-tag">{c.notice!.notice.active && s?.screen !== 'start' ? '손님이 체험을 마치면 띄워요' : '기기에 전하는 중'}</em>}</h3>
      {noticeOn ? (
        <div className="drm-notice-on">
          <p>손님 화면에 「{pending('notice') ? c.notice!.notice.title : s?.notice.title}」 안내를 띄우는 중이에요.</p>
          <button type="button" className="drm-btn drm-btn--primary" disabled={busy !== ''} onClick={() => void run('notice', { action: 'notice', notice: { active: false } }, '안내를 내렸어요(1분 안에).')}>안내 내리고 손님 받기</button>
        </div>
      ) : (
        <div className="drm-notice">
          <div className="drm-chips">
            {NOTICE_PRESETS.map((p) => <button key={p.kind} type="button" className="drm-chip" aria-pressed={kind === p.kind} onClick={() => setKind(p.kind)}>{p.label}</button>)}
          </div>
          {kind !== 'closed' && (
            <label className="drm-select">다시 시작
              <select value={minutes} onChange={(e) => setMinutes(Number(e.target.value))}>
                <option value={0}>시간 안 보임</option>
                {[10, 20, 30, 60, 90].map((m) => <option key={m} value={m}>{m}분 뒤(저절로 내림)</option>)}
              </select>
            </label>
          )}
          <button
            type="button" className="drm-btn drm-btn--primary" disabled={busy !== ''}
            onClick={() => void run('notice', {
              action: 'notice',
              notice: { active: true, kind: preset.kind, title: preset.title, message: preset.message, resumeAt: kind !== 'closed' && minutes ? Date.now() + minutes * 60_000 : null, autoResume: true },
            }, '안내를 띄웠어요(1분 안에).')}
          >「{preset.label}」 안내 띄우기</button>
        </div>
      )}

      <h3>화면 · 앱</h3>
      <div className="drm-actions">
        <button type="button" className="drm-btn" disabled={busy !== ''} onClick={() => void run('reload', { action: 'reload' }, '손님이 없을 때 다시 불러와요.')}>
          <RefreshCw size={16} aria-hidden="true" /> 화면 다시 불러오기 {pending('reload') && <em className="drm-tag">기다리는 중</em>}
        </button>
        <button type="button" className="drm-btn" disabled={busy !== ''} onClick={() => void run('update', { action: 'update' }, '손님이 없을 때 업데이트하고 다시 켜요.')}>
          <Rocket size={16} aria-hidden="true" /> 앱 업데이트 · 다시 켜기 {pending('update') && <em className="drm-tag">기다리는 중</em>}
        </button>
      </div>
      <p className="drm-note">다시 불러오기 · 업데이트는 손님이 없을 때(시작 화면에서 30초 동안 손대지 않음) 해요. 화면이 멈췄으면 다시 불러오기를 눌러 보세요.</p>
      {msg && <p className={msg.tone === 'ok' ? 'drm-ok' : 'drm-error'} role={msg.tone === 'bad' ? 'alert' : 'status'}>{msg.text}</p>}
    </section>
  )
}

function Stats({ data }: { data: RemoteData }) {
  const [range, setRange] = useState<StatRange>('today')
  const days = useMemo(() => rangeDays(range, data.now), [range, data.now])
  const sum = useMemo(() => summarizeFg(data.stats, days), [data.stats, days])
  const t = sum.total
  const oneDay = range === 'today' || range === 'yesterday'
  // 시간대 — 9~21시, 그 밖에 손님이 있으면 넓힌다
  const used = t.hours.map((v, h) => (v > 0 ? h : -1)).filter((h) => h >= 0)
  const from = Math.min(9, ...used), to = Math.max(21, ...used)
  const bars = oneDay
    ? Array.from({ length: to - from + 1 }, (_, i) => ({ label: `${i + from}`, tip: `${i + from}시`, value: t.hours[i + from] }))
    : [...sum.byDay].reverse().map((d) => ({ label: `${Number(d.day.slice(8))}`, tip: d.day.slice(5).replace('-', '/'), value: d.cell.start }))
  const max = Math.max(1, ...bars.map((b) => b.value))
  const names = new Map(data.programs.map((p) => [p.key.split('-')[1], p]))
  return (
    <section className="drm-card">
      <h2>통계</h2>
      <div className="drm-chips">
        {RANGES.map((r) => <button key={r.id} type="button" className="drm-chip" aria-pressed={range === r.id} onClick={() => setRange(r.id)}>{r.label}</button>)}
      </div>
      <div className="drm-tiles">
        <div><span>손님</span><b>{t.start}</b></div>
        <div><span>결과 완성</span><b>{t.done}</b></div>
        <div><span>인화</span><b>{t.print}</b></div>
        <div><span>QR</span><b>{t.qr}</b></div>
      </div>
      <div className="drm-chart" role="img" aria-label={`${oneDay ? '시간대별' : '날짜별'} 손님`}>
        {bars.map((b, i) => (
          <div key={i} className="drm-bar" title={`${b.tip} ${b.value}명`}>
            <i style={{ height: `${(b.value / max) * 100}%` }}>{b.value > 0 && <em>{b.value}</em>}</i>
            <span>{oneDay ? ((i + from) % 3 === 0 ? b.label : '') : bars.length <= 7 || i % 5 === 0 ? b.label : ''}</span>
          </div>
        ))}
      </div>
      <table className="drm-table">
        <thead><tr><th scope="col">체험</th><th scope="col">손님</th><th scope="col">완성</th><th scope="col">인화</th><th scope="col">QR</th></tr></thead>
        <tbody>
          {FG_STAT_PROGRAMS.map((key) => {
            const cell = sum.byProgram[key]
            return <tr key={key}><th scope="row">{names.get(key)?.tag ?? key}</th><td>{cell?.start ?? 0}</td><td>{cell?.done ?? 0}</td><td>{cell?.print ?? 0}</td><td>{cell?.qr ?? 0}</td></tr>
          })}
        </tbody>
      </table>
      <p className="drm-note">기기에서 센 수를 서버에 모아 둬요(앱을 다시 깔아도 남아요). 가상 손님 시험 · 데모 링크는 세지 않아요.</p>
    </section>
  )
}

function Events({ data }: { data: RemoteData }) {
  const [all, setAll] = useState(false)
  const list = data.events.filter((e) => all || e.kind !== 'boot')
  const shown = list.slice(0, all ? 120 : 20)
  return (
    <section className="drm-card">
      <h2>문제 · 기록</h2>
      <label className="drm-check"><input type="checkbox" checked={all} onChange={(e) => setAll(e.target.checked)} /> 켜짐 기록도 보기</label>
      {shown.length === 0 ? <p className="drm-note">최근 14일 동안 기록된 문제가 없어요.</p> : (
        <ul className="drm-events">
          {shown.map((e, i) => (
            <li key={`${e.at}-${i}`} data-kind={e.kind}>
              <time>{hm(e.at)}</time>
              <b>{EVENT_LABEL[e.kind]}{e.program ? ` · ${e.program.toUpperCase()}` : ''}</b>
              <span>{e.detail}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function AlertsCard({ data, send }: { data: RemoteData; send: (b: Record<string, unknown>) => Promise<unknown> }) {
  const [form, setForm] = useState<AlertSettings>(data.control.alerts)
  const { busy, msg, run } = useAction(send)
  const dirty = JSON.stringify(form) !== JSON.stringify(data.control.alerts)
  return (
    <section className="drm-card">
      <h2><BellRing size={20} aria-hidden="true" /> 알림(노션)</h2>
      {!data.erp && <p className="drm-error">서버에 ERP 알림 설정이 아직 없어요 — 알림이 가지 않아요.</p>}
      <p className="drm-note">문제가 생기면 ERP 가 노션 「기기알림」 표에 한 줄을 쓰고 받는 사람을 @멘션해요(노션 앱 알림). 꺼짐 · 카메라 · 프린터 · 인쇄 실패(20분 두 번) · 결과 만들기 실패(15분 세 번) — 같은 문제는 30분에 한 번.</p>
      <label className="drm-check"><input type="checkbox" checked={form.enabled} onChange={(e) => setForm({ ...form, enabled: e.target.checked })} /> 알림 켜기</label>
      <div className="drm-form">
        <label>영업 시작<input type="time" value={form.open} onChange={(e) => setForm({ ...form, open: e.target.value })} /></label>
        <label>영업 끝<input type="time" value={form.close} onChange={(e) => setForm({ ...form, close: e.target.value })} /></label>
        <label>꺼짐 알림<select value={form.offlineMin} onChange={(e) => setForm({ ...form, offlineMin: Number(e.target.value) })}>
          {[10, 15, 20, 30, 60].map((m) => <option key={m} value={m}>{m}분 끊기면</option>)}
        </select></label>
      </div>
      <div className="drm-days" role="group" aria-label="쉬는 요일">
        <span>쉬는 날</span>
        {DAYS.map((d, i) => (
          <button key={d} type="button" className="drm-chip" aria-pressed={form.closedDays.includes(i)} onClick={() => setForm({ ...form, closedDays: form.closedDays.includes(i) ? form.closedDays.filter((x) => x !== i) : [...form.closedDays, i].sort() })}>{d}</button>
        ))}
      </div>
      <p className="drm-note">영업 시간 · 쉬는 날에만 알려요(밤에 기기를 꺼 두어도 알림이 오지 않게).</p>
      <div className="drm-actions">
        <button type="button" className="drm-btn drm-btn--primary" disabled={!dirty || busy !== ''} onClick={() => void run('alerts', { action: 'alerts', alerts: form }, '알림 설정을 저장했어요.')}>저장</button>
        <button type="button" className="drm-btn" disabled={busy !== '' || !data.erp} onClick={() => void run('test', { action: 'test-alert' }, '시험 알림을 보냈어요. 노션 앱을 확인해 주세요.')}>시험 알림 보내기</button>
      </div>
      {msg && <p className={msg.tone === 'ok' ? 'drm-ok' : 'drm-error'} role={msg.tone === 'bad' ? 'alert' : 'status'}>{msg.text}</p>}
    </section>
  )
}
