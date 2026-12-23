'use client'

// 「JIMFFLEX」 통합 관리자(jimfflex.vercel.app/admin, 2026-12-21 사용자 「짐플렉스 포토부스 및 사이니지를 통합적으로 관리하는 관리자 페이지 —
// 모든 기능을 원격으로 제어 및 통계」).
//   기기   — 무대 TV · 터치 화면 · 안내데스크가 5초마다 알리는 상태(src/lib/booth/jimff/ops.ts), 명령(처음 화면 · 운영자 화면 · 설정 · 새로고침 · 업데이트 · 다시 켜기)
//   통계   — 저장소 행사 폴더의 결과(팀 · 사람 · 사주 · 관상, 날짜 · 시간별) · AI 사용료(행사 키)
//   결과   — 최근 인화본 24팀
//   사이니지 — 사이니지 원격 페이지(/signage/#코드)를 그대로 끼운다(사이니지 앱 1.2.2 부터 이 주소)
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { OPS_GONE_MS, OPS_ROLE_LABEL, openOps, type OpsAck, type OpsCmd, type OpsRole, type OpsStatus } from '@/lib/booth/jimff/ops'
import { formatSeconds } from '@/lib/booth/jimff/times'
import './jimff-admin-page.css'

type Tab = 'devices' | 'stats' | 'results' | 'signage'
const TABS: [Tab, string][] = [['devices', '기기'], ['stats', '통계'], ['results', '최근 결과'], ['signage', '사이니지']]

const PHASE: Record<string, string> = { idle: '기다리는 중', shoot: '촬영 중', review: '사진 확인', result: '결과 보는 중', leave: '내려가는 중' }
const VIEW: Record<string, string> = { home: '첫 화면', count: '인원 고르기', births: '생년월일', saju: '사주 생년월일', face: '관상 주제', wait: '앞 팀 기다리는 중', 'wait-stage': '무대 화면 기다림', ready: '무대로 안내 중' }
const CAMERA: Record<string, string> = { ready: '정상', starting: '켜는 중', error: '오류', none: '없음', denied: '권한 없음' }
const PROGRAMS: [string, string][] = [['photo', '레드카펫(사주 · 관상 포함)'], ['saju', '사주만'], ['face', '관상만']]

interface Stats {
  at: number
  today: string
  total: { teams: number; people: number; saju: number; face: number }
  todayRow: { teams: number; people: number; saju: number; face: number; solo: number; group: number }
  days: { day: string; teams: number; people: number; saju: number; face: number; solo: number; group: number }[]
  hours: number[]
  recent: {
    at: number; people: number; saju: number; face: number; thumb: string | null; page: string
    /** 촬영 끝 → 최종 인화본(ms, 부스 기록) — 2026-12-23 이전 팀 · 데모는 없다 */
    /** made = AI 가 실제로 입힌 컷(나머지는 합성된 다른 컷으로 채움 · 하나도 없으면 원본) */
    time: { total: number; qr: number | null; ai: number | null; check: number | null; made: number; cuts: number } | null
  }[]
  ai: { usage: number | null; daily: number | null; weekly: number | null; monthly: number | null; limit: number | null; remaining: number | null } | null
}

const won = (usd: number | null | undefined) => (usd == null ? '—' : `$${usd.toFixed(2)} (약 ${Math.round(usd * 1450).toLocaleString()}원)`)
const ago = (ms: number) => {
  const s = Math.max(0, Math.round((Date.now() - ms) / 1000))
  return s < 60 ? `${s}초 전` : s < 3600 ? `${Math.floor(s / 60)}분 전` : `${Math.floor(s / 3600)}시간 전`
}
const timeOf = (ms: number) => new Date(ms).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })

export function JimffAdmin() {
  const [auth, setAuth] = useState<'checking' | 'out' | 'in' | 'unset'>('checking')
  useEffect(() => {
    fetch('/api/jimff-admin/login', { cache: 'no-store' }).then((r) => r.json()).then((d: { in: boolean; ready: boolean }) => setAuth(d.in ? 'in' : d.ready ? 'out' : 'unset')).catch(() => setAuth('out'))
  }, [])
  if (auth === 'checking') return <div className="ja-page ja-center"><p className="ja-dim">불러오는 중…</p></div>
  if (auth !== 'in') return <Login unset={auth === 'unset'} onIn={() => setAuth('in')} />
  return <Console onOut={() => setAuth('out')} />
}

function Login({ unset, onIn }: { unset: boolean; onIn: () => void }) {
  const [pw, setPw] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const go = async () => {
    setBusy(true); setError('')
    const r = await fetch('/api/jimff-admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password: pw }) }).catch(() => null)
    setBusy(false)
    if (r?.ok) onIn()
    else setError(((await r?.json().catch(() => null)) as { error?: string } | null)?.error ?? '연결하지 못했어요.')
  }
  return (
    <div className="ja-page ja-center">
      <form className="ja-login" onSubmit={(e) => { e.preventDefault(); void go() }}>
        <img src="/assets/booth-programs/jimff/admin-icon.png" alt="" width={72} height={72} />
        <h1>JIMFFLEX <span>관리자</span></h1>
        <p className="ja-dim">포토부스 · 사이니지 원격 제어와 통계</p>
        {unset ? <p className="ja-error">서버에 관리자 비밀번호가 아직 설정되지 않았어요.</p> : (
          <>
            <input type="password" inputMode="numeric" autoFocus autoComplete="current-password" placeholder="비밀번호" value={pw} onChange={(e) => setPw(e.target.value)} />
            <button type="submit" disabled={busy || !pw}>{busy ? '확인 중…' : '들어가기'}</button>
            {error && <p className="ja-error">{error}</p>}
          </>
        )}
      </form>
    </div>
  )
}

interface Note { id: string; text: string; ok: boolean | null; at: number }

/** 앱으로 켜진 현장 기기를 이 브라우저에 적어 둔다 — 관리자 창을 새로 열어도 꺼진 기기가 「꺼짐」으로 남게(5차 점검 K-8). 사흘 지난 것은 버린다 */
const SEEN_KEY = 'jimff-admin-seen'
const SEEN_KEEP_MS = 3 * 24 * 3600_000
function readSeen(): Record<string, OpsStatus> {
  try {
    const all = JSON.parse(localStorage.getItem(SEEN_KEY) ?? '{}') as Record<string, OpsStatus>
    return Object.fromEntries(Object.entries(all).filter(([, s]) => s?.dev && s.app && Date.now() - s.at < SEEN_KEEP_MS))
  } catch {
    return {}
  }
}
function forgetSeen(dev: string) {
  try { const all = readSeen(); delete all[dev]; localStorage.setItem(SEEN_KEY, JSON.stringify(all)) } catch { /* */ }
}
function writeSeen(s: OpsStatus) {
  if (!s.app) return
  try { localStorage.setItem(SEEN_KEY, JSON.stringify({ ...readSeen(), [s.dev]: s })) } catch { /* */ }
}

function Console({ onOut }: { onOut: () => void }) {
  const [tab, setTab] = useState<Tab>('devices')
  // 전에 본 현장 앱 기기 — 아직 신호가 없으면 「꺼짐」으로 보인다(로그인 뒤에만 그려져 서버 그림과 어긋나지 않는다)
  const [devices, setDevices] = useState<Record<string, OpsStatus>>(() => (typeof window === 'undefined' ? {} : readSeen()))
  const [up, setUp] = useState(false)
  const [notes, setNotes] = useState<Note[]>([])
  const [now, setNow] = useState(() => Date.now())
  const opsRef = useRef<ReturnType<typeof openOps> | null>(null)
  const labelRef = useRef(new Map<string, string>())

  useEffect(() => {
    const ops = openOps({
      up: (v) => { setUp(v); if (v) ops.send('ping', {}) },
      st: (s) => { if (s?.dev) { setDevices((d) => ({ ...d, [s.dev]: s })); writeSeen(s) } },
      ack: (a: OpsAck) => {
        const label = labelRef.current.get(a.id)
        if (!label) return
        setNotes((n) => n.map((x) => (x.id === a.id ? { ...x, ok: a.ok, text: `${label} — ${a.ok ? '됐어요' : '안 됐어요'}${a.note ? ` (${a.note})` : ''}` } : x)))
      },
    })
    opsRef.current = ops
    const timer = window.setInterval(() => setNow(Date.now()), 2000)
    return () => { window.clearInterval(timer); ops.close(); opsRef.current = null }
  }, [])

  const send = useCallback(async (dev: string, cmd: OpsCmd, arg: unknown, label: string) => {
    const r = await fetch('/api/jimff-admin/cmd', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ dev, cmd, arg }) }).catch(() => null)
    const d = (await r?.json().catch(() => null)) as { id?: string; error?: string } | null
    if (r?.status === 401) { onOut(); return }
    if (!r?.ok || !d?.id) { setNotes((n) => [{ id: `e${Date.now()}`, text: `${label} — 보내지 못했어요${d?.error ? ` (${d.error})` : ''}`, ok: false, at: Date.now() }, ...n].slice(0, 8)); return }
    labelRef.current.set(d.id, label)
    setNotes((n) => [{ id: d.id!, text: `${label} — 보냈어요, 기기 답을 기다려요`, ok: null, at: Date.now() }, ...n].slice(0, 8))
    opsRef.current?.send('bell', { id: d.id, dev })
    // 답이 없으면 알린다(기기가 꺼졌거나 옛 화면)
    window.setTimeout(() => setNotes((n) => n.map((x) => (x.id === d.id && x.ok === null ? { ...x, ok: false, text: `${label} — 기기에서 답이 없어요(꺼졌거나 옛 화면일 수 있어요)` } : x))), 15_000)
  }, [onOut])

  const logout = async () => { await fetch('/api/jimff-admin/login', { method: 'DELETE' }).catch(() => null); onOut() }

  const list = useMemo(() => Object.values(devices).sort((a, b) => (a.role === b.role ? b.since - a.since : ['stage', 'touch', 'desk'].indexOf(a.role) - ['stage', 'touch', 'desk'].indexOf(b.role))), [devices])
  const online = (s: OpsStatus) => now - s.at < OPS_GONE_MS
  const onCount = list.filter(online).length

  return (
    <div className="ja-page">
      <header className="ja-head">
        <div className="ja-brand">
          <img src="/assets/booth-programs/jimff/admin-icon.png" alt="" width={40} height={40} />
          <div><b>JIMFFLEX</b><span>통합 관리자</span></div>
        </div>
        <nav className="ja-tabs">
          {TABS.map(([id, name]) => <button key={id} type="button" data-on={tab === id || undefined} onClick={() => setTab(id)}>{name}{id === 'devices' && <em>{onCount}</em>}</button>)}
        </nav>
        <div className="ja-head-side">
          <span className="ja-live" data-up={up || undefined}>{up ? '실시간 연결됨' : '연결 중…'}</span>
          <button type="button" className="ja-ghost" onClick={() => void logout()}>로그아웃</button>
        </div>
      </header>

      {notes.length > 0 && (
        <ul className="ja-notes">
          {notes.slice(0, 3).map((n) => <li key={n.id} data-ok={n.ok === null ? 'wait' : n.ok ? 'yes' : 'no'}>{n.text}</li>)}
        </ul>
      )}

      <main className="ja-main">
        {tab === 'devices' && <Devices list={list} online={online} send={send} ping={() => opsRef.current?.send('ping', {})} forget={(dev) => { forgetSeen(dev); setDevices((d) => Object.fromEntries(Object.entries(d).filter(([k]) => k !== dev))) }} />}
        {tab === 'stats' && <StatsView onOut={onOut} />}
        {tab === 'results' && <Results onOut={onOut} />}
        {tab === 'signage' && <Signage />}
      </main>
    </div>
  )
}

type Send = (dev: string, cmd: OpsCmd, arg: unknown, label: string) => Promise<void>

function Devices({ list, online, send, ping, forget }: { list: OpsStatus[]; online: (s: OpsStatus) => boolean; send: Send; ping: () => void; forget: (dev: string) => void }) {
  const [showOff, setShowOff] = useState(false)
  // 현장 앱 기기(앱 판이 있는 것)는 꺼져도 늘 보인다 — 맨 위 빨간 카드로. 꺼진 브라우저 · 시험 화면만 「꺼진 기기도 보기」 뒤에(5차 점검 K-8)
  const gone = list.filter((s) => !online(s) && s.app)
  const shown = [...gone, ...list.filter((s) => online(s) || (showOff && !s.app))]
  const off = list.filter((s) => !online(s) && !s.app).length
  return (
    <section>
      <div className="ja-row-head">
        <h2>현장 기기</h2>
        <div className="ja-row-side">
          {off > 0 && <label className="ja-check"><input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> 꺼진 기기도 보기({off})</label>}
          <button type="button" className="ja-ghost" onClick={ping}>지금 상태 다시 받기</button>
        </div>
      </div>
      {gone.length > 0 && <p className="ja-gone">꺼진 현장 기기 {gone.length}대 — 전원 · 인터넷을 확인해 주세요({gone.map((s) => `${OPS_ROLE_LABEL[s.role as OpsRole] ?? s.role}(마지막 신호 ${ago(s.at)})`).join(' · ')})</p>}
      {!shown.length && (
        <div className="ja-empty">
          <p>켜진 기기가 없어요.</p>
          <p className="ja-dim">무대 TV · 터치 화면 · 안내데스크가 켜져 인터넷에 이어지면 5초 안에 여기 나타나요. 기기 화면이 옛 판이면 한 번 업데이트해야 보여요.</p>
        </div>
      )}
      <div className="ja-devs">
        {shown.map((s) => <Device key={s.dev} s={s} on={online(s)} send={send} forget={forget} />)}
      </div>
    </section>
  )
}

function Device({ s, on, send, forget }: { s: OpsStatus; on: boolean; send: Send; forget: (dev: string) => void }) {
  const name = `${OPS_ROLE_LABEL[s.role as OpsRole] ?? s.role} · ${s.dev.split('-').pop()}`
  const ask = (cmd: OpsCmd, label: string, confirmText?: string, arg?: unknown) => {
    if (confirmText && !window.confirm(confirmText)) return
    void send(s.dev, cmd, arg, `${name} ${label}`)
  }
  const busy = s.app?.guest || (s.making ? 'AI 만드는 중' : s.phase && s.phase !== 'idle' ? PHASE[s.phase] : '')
  return (
    <article className="ja-dev" data-on={on || undefined} data-gone={(!on && Boolean(s.app)) || undefined}>
      <header>
        <span className="ja-dot" />
        <h3>{name}</h3>
        <small>{on ? '켜짐' : `꺼짐 · ${ago(s.at)}`}</small>
      </header>
      <dl className="ja-facts">
        {s.role === 'stage' && (
          <>
            <div><dt>지금</dt><dd>{s.making ? `${PHASE[s.phase ?? ''] ?? s.phase} · AI 만드는 중` : PHASE[s.phase ?? ''] ?? s.phase ?? '—'}</dd></div>
            <div><dt>오늘 촬영</dt><dd>{s.todayShots ?? 0}팀</dd></div>
            <div><dt>카메라</dt><dd data-bad={s.camera && s.camera !== 'ready' ? '' : undefined}>{CAMERA[s.camera ?? ''] ?? s.camera ?? '—'}</dd></div>
            <div><dt>운영자 화면</dt><dd>{s.operator ? '열림' : '닫힘'}</dd></div>
            <div><dt>인화지 남음</dt><dd data-bad={Number(s.settings?.paperLeft ?? 99) < 20 ? '' : undefined}>{String(s.settings?.paperLeft ?? '—')}장</dd></div>
          </>
        )}
        {s.role === 'touch' && (
          <>
            <div><dt>지금 화면</dt><dd>{VIEW[s.view ?? ''] ?? s.view ?? '—'}</dd></div>
            <div><dt>무대와 연결</dt><dd data-bad={s.linked ? undefined : ''}>{s.linked ? '됨' : '안 됨'}</dd></div>
          </>
        )}
        {s.role === 'desk' && (
          <>
            <div><dt>결과 목록</dt><dd>{s.items ?? 0}건</dd></div>
            <div><dt>인화 대기</dt><dd data-bad={(s.waiting ?? 0) > 0 ? '' : undefined}>{s.waiting ?? 0}건</dd></div>
            <div><dt>부스와 연결</dt><dd data-bad={s.linked ? undefined : ''}>{s.linked ? '됨' : '안 됨'}</dd></div>
          </>
        )}
        <div><dt>앱</dt><dd>{s.app ? `${s.app.version} · ${s.app.build || '개발판'}${s.app.staged ? ' · 새 판 받아 둠' : s.app.newer ? ' · 새 판 있음' : ''}` : '브라우저'}</dd></div>
        <div><dt>켠 시각</dt><dd>{timeOf(s.since)}</dd></div>
      </dl>
      {busy && <p className="ja-busy">손님 진행 중: {busy}</p>}
      {s.app?.error && <p className="ja-error">앱: {s.app.error}</p>}
      <div className="ja-btns">
        {s.role === 'stage' && <button type="button" disabled={!on} onClick={() => ask('idle', '처음 화면으로', busy ? `지금 ${busy}이에요. 지금 팀을 끝내고 처음 화면으로 갈까요?` : undefined)}>처음 화면으로</button>}
        {s.role === 'stage' && <button type="button" disabled={!on} onClick={() => ask('operator', '운영자 화면 열기')}>운영자 화면 열기</button>}
        {s.role === 'touch' && <button type="button" disabled={!on} onClick={() => ask('idle', '첫 화면으로')}>첫 화면으로</button>}
        <button type="button" disabled={!on} onClick={() => ask('reload', '새로고침', busy ? `지금 ${busy}이에요. 그래도 화면을 새로 열까요?` : '화면을 새로 열까요?')}>새로고침</button>
        {s.app && <button type="button" disabled={!on} onClick={() => ask('update', '앱 업데이트 받기')}>업데이트 받기</button>}
        {s.app && <button type="button" disabled={!on} className="ja-warn" onClick={() => ask('restart', '앱 다시 켜기', `${busy ? `지금 ${busy}이에요. 손님이 끝나면 ` : ''}앱을 다시 켤까요? 받아 둔 새 판이 있으면 그것으로 켜져요.`)}>앱 다시 켜기</button>}
        {/* 다시 설치 · 시험 PC 로 기기 id 가 바뀌면 옛 카드가 남는다 — 꺼진 것만 목록에서 뺄 수 있다 */}
        {!on && <button type="button" onClick={() => { if (window.confirm('이 기기를 목록에서 뺄까요? 다시 켜지면 다시 나타나요.')) forget(s.dev) }}>목록에서 빼기</button>}
      </div>
      {s.role === 'stage' && s.settings && <StageSettings s={s} on={on} ask={ask} />}
    </article>
  )
}

/** 무대 설정 — 고친 칸만 모아 한 번에 보낸다 */
function StageSettings({ s, on, ask }: { s: OpsStatus; on: boolean; ask: (cmd: OpsCmd, label: string, confirmText?: string, arg?: unknown) => void }) {
  const cur = s.settings ?? {}
  const [draft, setDraft] = useState<Record<string, unknown>>({})
  const v = (k: string) => (k in draft ? draft[k] : cur[k])
  const set = (k: string, val: unknown) => setDraft((d) => (JSON.stringify(cur[k]) === JSON.stringify(val) ? Object.fromEntries(Object.entries(d).filter(([x]) => x !== k)) : { ...d, [k]: val }))
  const n = Object.keys(draft).length
  const programs = (Array.isArray(v('programs')) ? v('programs') : []) as string[]
  const num = (k: string, lo: number, hi: number) => (
    <input type="number" min={lo} max={hi} value={Number(v(k) ?? lo)} onChange={(e) => set(k, Math.max(lo, Math.min(hi, Math.round(Number(e.target.value) || lo))))} />
  )
  return (
    <details className="ja-set">
      <summary>무대 설정 바꾸기{n > 0 && <em>{n}개 고침</em>}</summary>
      <div className="ja-grid">
        <label>AI 레드카펫 사진<select value={String(v('ai'))} onChange={(e) => set('ai', e.target.value === 'true')}><option value="true">켜기</option><option value="false">끄기(찍은 사진 그대로)</option></select></label>
        <label>AI 화질<select value={String(v('aiModel'))} onChange={(e) => set('aiModel', e.target.value)}><option value="best">고급(GPT Image · 느림)</option><option value="mid">중간(기본)</option><option value="fast">빠름</option></select></label>
        <label>시즌<select value={String(v('season'))} onChange={(e) => set('season', e.target.value)}><option value="auto">날짜 따라(12/31까지 겨울)</option><option value="xmas">겨울 시상식</option><option value="newyear">신년 시상식</option></select></label>
        <label>사주 · 관상 AI 초상<select value={String(v('readingAi'))} onChange={(e) => set('readingAi', e.target.value === 'true')}><option value="true">켜기</option><option value="false">끄기</option></select></label>
        <label>인화하는 곳<select value={String(v('printAt'))} onChange={(e) => set('printAt', e.target.value)}><option value="desk">안내데스크</option><option value="booth">부스</option></select></label>
        <label>레드카펫 인화 매수{num('copies', 1, 4)}</label>
        <label>사주 · 관상 인화 매수{num('readingCopies', 1, 4)}</label>
        <label>인화지 남음{num('paperLeft', 0, 9999)}</label>
        <label>사진 방향<select value={String(v('orientation'))} onChange={(e) => set('orientation', e.target.value)}><option value="portrait">세로</option><option value="landscape">가로</option></select></label>
        <label>안내 소리<select value={String(v('sound'))} onChange={(e) => set('sound', e.target.value === 'true')}><option value="true">켜기</option><option value="false">끄기</option></select></label>
        <label>소리 크기(10~100){num('soundVol', 10, 100)}</label>
        <fieldset>
          <legend>터치 화면 프로그램</legend>
          {PROGRAMS.map(([id, label]) => (
            <label key={id} className="ja-check">
              <input type="checkbox" checked={programs.includes(id)} onChange={(e) => {
                const next = e.target.checked ? [...programs, id] : programs.filter((p) => p !== id)
                if (next.length) set('programs', PROGRAMS.map(([p]) => p).filter((p) => next.includes(p)))
              }} /> {label}
            </label>
          ))}
        </fieldset>
      </div>
      <div className="ja-btns">
        <button type="button" disabled={!on || !n} onClick={() => { ask('set', `설정 ${n}개 바꾸기`, undefined, draft); setDraft({}) }}>보내기</button>
        <button type="button" className="ja-ghost" disabled={!n} onClick={() => setDraft({})}>되돌리기</button>
      </div>
    </details>
  )
}

function useStats(onOut: () => void) {
  const [stats, setStats] = useState<Stats | null>(null)
  const [error, setError] = useState('')
  const load = useCallback(async (fresh = false) => {
    const r = await fetch(`/api/jimff-admin/stats${fresh ? '?fresh=1' : ''}`, { cache: 'no-store' }).catch(() => null)
    if (r?.status === 401) { onOut(); return }
    if (!r?.ok) { setError('통계를 불러오지 못했어요.'); return }
    setError(''); setStats((await r.json()) as Stats)
  }, [onOut])
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0)
    const t = window.setInterval(() => void load(), 60_000)
    return () => { window.clearTimeout(first); window.clearInterval(t) }
  }, [load])
  return { stats, error, load }
}

function StatsView({ onOut }: { onOut: () => void }) {
  const { stats, error, load } = useStats(onOut)
  if (error) return <p className="ja-error">{error}</p>
  if (!stats) return <p className="ja-dim">불러오는 중…</p>
  const t = stats.todayRow, maxDay = Math.max(1, ...stats.days.map((d) => d.teams)), maxHour = Math.max(1, ...stats.hours)
  return (
    <section>
      <div className="ja-row-head">
        <h2>통계</h2>
        <div className="ja-row-side"><span className="ja-dim">{timeOf(stats.at)} 기준</span><button type="button" className="ja-ghost" onClick={() => void load(true)}>새로 받기</button></div>
      </div>
      <div className="ja-tiles">
        <Tile label="오늘 촬영 팀" value={t.teams} sub={`혼자 ${t.solo} · 여럿 ${t.group}`} />
        <Tile label="오늘 손님" value={t.people} sub="사진 속 사람 수" />
        <Tile label="오늘 사주 · 관상 결과지" value={t.saju + t.face} sub={`사주 ${t.saju} · 관상 ${t.face}`} />
        <Tile label="누적 팀 · 손님" value={stats.total.teams} sub={`손님 ${stats.total.people}명 · 결과지 ${stats.total.saju + stats.total.face}장`} />
      </div>
      <div className="ja-cols">
        <div className="ja-card">
          <h3>날짜별 촬영 팀</h3>
          {!stats.days.length ? <p className="ja-dim">아직 결과가 없어요.</p> : (
            <table className="ja-table">
              <thead><tr><th>날짜</th><th>팀</th><th /><th>손님</th><th>사주</th><th>관상</th></tr></thead>
              <tbody>
                {[...stats.days].reverse().map((d) => (
                  <tr key={d.day} data-today={d.day === stats.today || undefined}>
                    <td>{d.day.slice(5).replace('-', '/')}</td><td>{d.teams}</td>
                    <td className="ja-barcell"><i style={{ width: `${(d.teams / maxDay) * 100}%` }} /></td>
                    <td>{d.people}</td><td>{d.saju}</td><td>{d.face}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <div className="ja-card">
          <h3>시간대별 촬영 팀(누적)</h3>
          <div className="ja-hours">
            {stats.hours.map((h, i) => (i >= 9 && i <= 22) || h ? (
              <div key={i} title={`${i}시 ${h}팀`}><i style={{ height: `${(h / maxHour) * 100}%` }} /><span>{i}</span></div>
            ) : null)}
          </div>
          <h3>AI 사용료(행사 키)</h3>
          {!stats.ai ? <p className="ja-dim">사용료를 불러오지 못했어요.</p> : (
            <dl className="ja-facts">
              <div><dt>오늘</dt><dd>{won(stats.ai.daily)}</dd></div>
              <div><dt>이번 주</dt><dd>{won(stats.ai.weekly)}</dd></div>
              <div><dt>이번 달</dt><dd>{won(stats.ai.monthly)}</dd></div>
              <div><dt>누적</dt><dd>{won(stats.ai.usage)}</dd></div>
              <div><dt>남은 한도</dt><dd data-bad={stats.ai.remaining != null && stats.ai.remaining < 20 ? '' : undefined}>{stats.ai.limit == null ? '한도 없음' : `${won(stats.ai.remaining)} / $${stats.ai.limit}`}</dd></div>
            </dl>
          )}
          <p className="ja-dim ja-small">팀 · 결과지 수는 QR 로 받을 수 있게 저장된 결과로 셉니다(데모 · 시험 촬영 포함). 인화 매수는 기기 카드의 「인화지 남음」으로 봐 주세요.</p>
        </div>
      </div>
    </section>
  )
}

function Tile({ label, value, sub }: { label: string; value: number; sub: string }) {
  return <div className="ja-tile"><span>{label}</span><b>{value.toLocaleString()}</b><small>{sub}</small></div>
}

function Results({ onOut }: { onOut: () => void }) {
  const { stats, error, load } = useStats(onOut)
  if (error) return <p className="ja-error">{error}</p>
  if (!stats) return <p className="ja-dim">불러오는 중…</p>
  const timed = stats.recent.flatMap((r) => (r.time ? [r.time.total] : [])).sort((a, b) => a - b)
  const mid = timed.length ? timed[Math.floor(timed.length / 2)] : null
  return (
    <section>
      <div className="ja-row-head">
        <h2>최근 결과</h2>
        <div className="ja-row-side"><span className="ja-dim">최근 24팀 · 누르면 손님 휴대폰 화면</span><button type="button" className="ja-ghost" onClick={() => void load(true)}>새로 받기</button></div>
      </div>
      {mid !== null && <p className="ja-dim ja-small">「사진까지」는 촬영이 끝나고 합성된 인화본이 데스크로 가기까지 걸린 시간이에요(데스크 「AI 합성 중」 카드가 사진으로 바뀌는 때). 보이는 {timed.length}팀 가운데값 {formatSeconds(mid)} · 가장 빠름 {formatSeconds(timed[0])} · 가장 느림 {formatSeconds(timed[timed.length - 1])}</p>}
      {!stats.recent.length ? <p className="ja-dim">아직 결과가 없어요.</p> : (
        <div className="ja-shots">
          {stats.recent.map((r) => (
            <a key={r.page} href={r.page} target="_blank" rel="noreferrer" className="ja-shot">
              {r.thumb ? <img src={r.thumb} alt="" loading="lazy" /> : <div className="ja-noimg">사진 없음</div>}
              <span>{timeOf(r.at)} · {r.people}명{r.saju + r.face ? ` · 결과지 ${r.saju + r.face}` : ''}</span>
              {r.time && (
                <span className="ja-shot-time" data-slow={r.time.total > 90_000 ? '' : undefined}>
                  사진까지 {formatSeconds(r.time.total)}{r.time.qr ? ` · QR ${formatSeconds(r.time.qr)}` : ''}
                  {r.time.cuts > r.time.made ? <em> · {r.time.made ? `합성 실패 ${r.time.cuts - r.time.made}컷(다른 컷으로 채움)` : `합성 실패 · 원본 ${r.time.cuts}컷`}</em> : null}
                </span>
              )}
            </a>
          ))}
        </div>
      )}
    </section>
  )
}

const SIGNAGE_CODE_KEY = 'jimff-admin-signage-code'
const JIMFFLEX_HOST = 'jimfflex.vercel.app'

function Signage() {
  // 로그인 뒤에만 그려지는 탭이라(서버에서 그리지 않는다) 처음 값을 바로 읽어도 된다
  const [code, setCode] = useState(() => { try { return window.localStorage.getItem(SIGNAGE_CODE_KEY) ?? '' } catch { return '' } })
  const [input, setInput] = useState(code)
  const save = () => {
    const c = input.trim().toUpperCase()
    setCode(c)
    try { window.localStorage.setItem(SIGNAGE_CODE_KEY, c) } catch { /* 저장 못 해도 된다 */ }
  }
  const src = `${window.location.host === JIMFFLEX_HOST ? '' : `https://${JIMFFLEX_HOST}`}/signage/${code ? `#${code}` : ''}`
  return (
    <section className="ja-signage">
      <div className="ja-row-head">
        <h2>사이니지</h2>
        <form className="ja-row-side" onSubmit={(e) => { e.preventDefault(); save() }}>
          <input className="ja-code" placeholder="원격 코드 XXXX-XXXX" value={input} onChange={(e) => setInput(e.target.value)} />
          <button type="submit">연결</button>
          <a className="ja-ghost" href={src} target="_blank" rel="noreferrer">새 창으로</a>
        </form>
      </div>
      <p className="ja-dim ja-small">원격 코드(8자리)는 사이니지 화면 오른쪽 아래 2초 · 번호 2580 → 「설정」 탭에 있어요.</p>
      {/* 사이니지 원격 페이지는 jimfflex.vercel.app 안에서만 끼울 수 있다(사이니지 쪽 frame-ancestors) — 다른 주소로 열었으면 안내만 */}
      {window.location.host === JIMFFLEX_HOST ? <iframe key={src} src={src} title="사이니지 원격" className="ja-frame" allow="fullscreen" /> : (
        <div className="ja-empty"><p>사이니지 원격은 <a href={`https://${JIMFFLEX_HOST}/admin`}>{JIMFFLEX_HOST}/admin</a> 에서 열면 여기 바로 보여요.</p></div>
      )}
    </section>
  )
}
