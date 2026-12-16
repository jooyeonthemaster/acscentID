'use client'

// 로봇 쇼 원격 조종 — 노트북 화면(2026-12-14 사용자: 「방송 중에 노트북에 띄워 놓고 조작, 원격 화면으로 직접 조정도, 진행이 매끄럽게 되는 기능들」).
//   왼쪽: 부스 화면 그대로(누르면 부스에서도 눌린다) + 지금 할 일 단추. 오른쪽: 체험 시작 · 진행 방식 · 소리 · 로봇 말 · 지난 결과 · 기록.
//   부스 쪽은 src/app/booth/robot-show/RemoteBooth.tsx, 통신은 src/lib/booth/remote/link.ts
import { Camera, ChevronLeft, ChevronRight, Eye, EyeOff, Hand, Headphones, Home, ImageOff, Keyboard, Loader2, Lock, LockOpen, LogOut, MessageSquareText, Moon, Music, Pause, Play, Printer, RefreshCw, Square, UserRoundPlus, RotateCcw, SkipBack, Sun, Volume2, VolumeX, Wifi, WifiOff, X } from 'lucide-react'
import { useCallback, useEffect, useMemo, useRef, useState, type PointerEvent as RPointer, type ReactNode } from 'react'
import { FLOW_LINES } from '@/lib/booth/robot-show/lines'
import { openDeskLink, type DeskLink, type DeskStatus } from '@/lib/booth/remote/link'
import { createMirrorView, type MirrorView } from '@/lib/booth/remote/mirror-view'
import { cleanCode, showCode, type BoothMsg, type DeskMsg } from '@/lib/booth/remote/protocol'
import type { ShowCtl, ShowState } from '@/lib/booth/remote/show-bus'
import { ScreenRecordBlock } from './ScreenRecordBlock'
import './remote.css'

type Kind = NonNullable<ShowState['kind']>
const KINDS: { id: Kind; name: string }[] = [{ id: 'face', name: '관상' }, { id: 'palm', name: '손금' }, { id: 'idol', name: '아이돌' }, { id: 'later', name: '시대여행' }]
const nameOf = (k: Kind | null) => KINDS.find((x) => x.id === k)?.name ?? ''
const STEP = { lobby: '첫 화면', born: '태어난 해 고르기', capture: '촬영', making: '만드는 중', result: '결과' } as const
const VOICE = '/assets/booth-programs/robot-show/voice'
/** 로봇이 바로 할 수 있는 말 — 이미 녹음된 것만. 단추에는 짧은 이름, 누르기 전에 글 전체가 보인다 */
const SAY: { key: keyof typeof FLOW_LINES; label: string }[] = [
  { key: 'standby-hello', label: '첫인사' }, { key: 'lobby-again', label: '또 무엇을 볼까요' },
  { key: 'face-call-1', label: '손님 부르기 · 관상' }, { key: 'palm-call-1', label: '손님 부르기 · 손금' },
  { key: 'face-call-2', label: '눈이 마주쳤네요' }, { key: 'standby-2', label: '체험 안내' },
  { key: 'common-auto', label: '그대로 계세요' }, { key: 'face-smile', label: '웃음 참기' },
  { key: 'face-warn', label: '정면을 봐 주세요' }, { key: 'common-slow', label: '오래 걸리네요' },
]
const CODE_KEY = 'robot-show-remote-desk'
const clock = (ms: number) => { const s = Math.max(0, Math.floor(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` }
const hhmmss = (t: number) => new Date(t).toLocaleTimeString('ko-KR', { hour12: false })

export function RemoteDesk() {
  const [code, setCode] = useState<string | null>(null)
  const [ready, setReady] = useState(false)
  const [last, setLast] = useState('')
  useEffect(() => {
    const read = () => setCode(cleanCode(window.location.hash.slice(1)))
    // 주소 조각 · 지난 코드는 브라우저에서만 안다 — 첫 그림 뒤에 한 번 읽는다
    // eslint-disable-next-line react-hooks/set-state-in-effect
    read(); setReady(true)
    try { setLast(window.localStorage.getItem(CODE_KEY) ?? '') } catch { /* 저장 못 하는 브라우저 */ }
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [])
  const go = (c: string) => { try { window.localStorage.setItem(CODE_KEY, c) } catch { /* 저장 못 하는 브라우저 */ } setLast(c); window.location.hash = c }
  if (!ready) return <div className="rd rd-gate" aria-busy="true" />
  return code ? <Desk key={code} code={code} onLeave={() => { window.history.replaceState(null, '', window.location.pathname); setCode(null) }} /> : <Gate last={last} onGo={go} />
}

function Gate({ last, onGo }: { last: string; onGo: (code: string) => void }) {
  const [text, setText] = useState(last ? showCode(last) : '')
  const [bad, setBad] = useState(false)
  return (
    <main className="rd rd-gate">
      <form onSubmit={(e) => { e.preventDefault(); const c = cleanCode(text); if (c) onGo(c); else setBad(true) }}>
        <h1>로봇 쇼 원격 조종</h1>
        <p>부스 키보드의 F2를 누르거나 부스 화면 왼쪽 위 구석을 4초 동안 누르면 코드가 나옵니다. 코드는 하루가 지나면 바뀝니다.</p>
        <label htmlFor="rd-code">부스 코드 여덟 글자</label>
        <input id="rd-code" value={text} autoFocus autoComplete="off" spellCheck={false} placeholder="ABCD-2345" maxLength={12} aria-invalid={bad} onFocus={(e) => e.target.select()} onChange={(e) => { setText(e.target.value.toUpperCase()); setBad(false) }} />
        {bad && <p className="rd-bad" role="alert">코드는 영문과 숫자 여덟 글자예요. 0 · O · 1 · I · L은 쓰지 않아요.</p>}
        <button type="submit" className="rd-btn" data-tone="main">연결하기</button>
      </form>
    </main>
  )
}

interface Log { id: number; at: number; text: string; warn?: boolean }

function Desk({ code, onLeave }: { code: string; onLeave: () => void }) {
  const [status, setStatus] = useState<DeskStatus>('joining')
  const [rtt, setRtt] = useState<number | null>(null)
  const [twin, setTwin] = useState(false)
  const [s, setS] = useState<ShowState | null>(null)
  const [skew, setSkew] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const [toast, setToast] = useState<{ id: number; text: string } | null>(null)
  const [logs, setLogs] = useState<Log[]>([])
  const [drive, setDrive] = useState(true)
  const [help, setHelp] = useState(false)
  const [listen, setListen] = useState(false)
  const [size, setSize] = useState({ w: 1920, h: 1080 })
  const [drawn, setDrawn] = useState(false)
  const [thumbs, setThumbs] = useState<Record<number, string>>({})
  /** 「다시 연결」을 누른 수 — 바뀌면 연결을 통째로 새로 만든다 */
  const [again, setAgain] = useState(0)
  const seenEvents = useRef(new Set<string>())
  const link = useRef<DeskLink | null>(null)
  const view = useRef<MirrorView | null>(null)
  const frame = useRef<HTMLIFrameElement>(null)
  const prev = useRef<ShowState | null>(null)
  const logId = useRef(0)
  const note = useCallback((text: string, warn?: boolean, at = Date.now()) => setLogs((l) => [{ id: ++logId.current, at, text, warn }, ...l].slice(0, 80)), [])
  const say = useCallback((text: string) => setToast({ id: Date.now(), text }), [])
  useEffect(() => { if (!toast) return; const t = window.setTimeout(() => setToast(null), 3200); return () => window.clearTimeout(t) }, [toast])
  useEffect(() => { const t = window.setInterval(() => setNow(Date.now()), 250); return () => window.clearInterval(t) }, [])

  // ── 명령 — 답(ack)이 올 때까지 최대 세 번, 번호가 같으면 부스는 한 번만 한다
  const waiting = useRef(new Map<string, { tries: number; timer: number; name: string }>())
  // 부스가 보내는 영상 흐름 — 카메라(화면 복제 아래 깔림)와 실제 화면(녹화용)을 흐름 번호로 가른다. 실제 화면에만 소리가 있다
  const incoming = useRef(new Map<string, MediaStream>())
  const screenId = useRef<string | null>(null)
  const [screen, setScreen] = useState<MediaStream | null>(null)
  const camNow = useRef<MediaStream | null>(null)
  const route = useCallback(() => {
    let cam: MediaStream | null = null, scr: MediaStream | null = null
    for (const st of incoming.current.values()) { if (st.id === screenId.current || st.getAudioTracks().length) scr = st; else cam = st }
    // 같은 카메라 흐름을 다시 넣으면 영상이 처음부터 다시 걸린다 — 바뀔 때만
    if (cam !== camNow.current) { camNow.current = cam; view.current?.stream(cam) }
    setScreen(scr)
  }, [])
  const send = useCallback((m: DeskMsg) => link.current?.send(m), [])
  const cmd = useCallback((name: string, arg?: unknown) => {
    const id = Math.random().toString(36).slice(2, 10)
    const fire = () => {
      const w = waiting.current.get(id)
      if (!w) return
      if (w.tries++ >= 3) { waiting.current.delete(id); say('부스가 답하지 않아요. 연결을 확인해 주세요.'); return }
      send({ k: 'cmd', id, name, arg, at: Date.now() })
      w.timer = window.setTimeout(fire, 1300)
    }
    waiting.current.set(id, { tries: 0, timer: 0, name })
    fire()
  }, [send, say])
  const ctl = useCallback((patch: Partial<ShowCtl>) => { setS((x) => (x ? { ...x, ctl: { ...x.ctl, ...patch } } : x)); cmd('ctl', patch) }, [cmd])

  useEffect(() => {
    const pending = waiting.current, inc = incoming.current
    const v = view.current = createMirrorView(frame.current!, {
      size: (w, h) => setSize({ w, h }), ready: () => setDrawn(true),
      resync: () => link.current?.send({ k: 'snap?' }), css: () => link.current?.send({ k: 'css?' }),
    })
    let was: DeskStatus | null = null
    const message = (m: BoothMsg) => {
      if (m.k === 'state') {
        const next = m.s as ShowState, old = prev.current
        prev.current = next
        setS(next); setSkew(Date.now() - next.now)
        const sid = next.screen?.on ? next.screen.id : null
        if (sid !== screenId.current) { screenId.current = sid; route() }
        for (const [t, warn] of changes(old, next)) note(t, warn)
        for (const e of next.events ?? []) if (!seenEvents.current.has(e.id)) { seenEvents.current.add(e.id); if (old || Date.now() - next.now + e.at > Date.now() - 180_000) note(e.text, e.warn, e.at + Date.now() - next.now) }
      } else if (m.k === 'ack') {
        const w = pending.get(m.id)
        if (w) { window.clearTimeout(w.timer); pending.delete(m.id) }
        if (!m.ok && m.note) say(m.note)
      } else if (m.k === 'thumb') setThumbs((x) => ({ ...x, [m.id]: m.data }))
      else if (m.k === 'log') note(m.text, m.tone === 'warn')
      else v.message(m)
    }
    const l = link.current = openDeskLink(code, {
      message, twin: setTwin,
      stream: (st) => { if (st) inc.set(st.id, st); else inc.clear(); route() },
      status: (st, r) => {
        setStatus(st); setRtt(r)
        if (st !== was) { if (st === 'lost') note('부스와 연결이 끊겼어요', true); else if (st === 'off') note('부스에서 원격을 껐어요', true); else if (st === 'code') note('부스에서 코드를 바꿨어요', true); else if ((st === 'direct' || st === 'relay') && was !== 'direct' && was !== 'relay') note('부스에 연결됐어요'); was = st }
      },
    })
    return () => { l.close(); v.close(); link.current = null; pending.forEach((w) => window.clearTimeout(w.timer)); pending.clear(); inc.clear(); camNow.current = null; setScreen(null) }
  }, [code, note, say, again, route])

  const live = status === 'direct' || status === 'relay'
  const busy = !!s && !s.standby && (s.step === 'making' || s.step === 'result' || s.step === 'capture')

  // ── 두 번 눌러야 하는 단추 — 체험 중에 화면을 바꾸는 것
  const [armed, setArmed] = useState<string | null>(null)
  useEffect(() => { if (!armed) return; const t = window.setTimeout(() => setArmed(null), 2500); return () => window.clearTimeout(t) }, [armed])
  const guard = useCallback((key: string, need: boolean, run: () => void) => { if (need && armed !== key) { setArmed(key); return } setArmed(null); run() }, [armed])

  const [born, setBorn] = useState('')
  const bornYear = /^(19[4-9]\d|20[0-2]\d)$/.test(born) ? Number(born) : null
  const start = useCallback((k: Kind) => guard(`start-${k}`, busy, () => cmd('start', { kind: k })), [guard, busy, cmd])
  const main = useCallback(() => {
    if (!s) return
    const r = s.result
    if (s.ctl.cover) ctl({ cover: false })
    else if (s.standby) cmd('wake')
    else if (s.step === 'capture') cmd('shoot')
    else if (s.step === 'making' && s.making?.waiting) cmd('reveal')
    else if (s.step === 'result' && r) { const t = resultTurn(r); if (t === 'read') cmd('toggle'); else if (t === 'print') cmd('print'); else if (t === 'next') guard('next', true, () => cmd('lobby')) }
  }, [s, cmd, ctl, guard])

  // ── 단축키 — 글 칸에 있을 때는 쉬고, 부스에 관리자 창이 떠 있으면 부스로 넘긴다
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName) || e.metaKey || e.ctrlKey || e.altKey) return
      if (s?.admin && drive) { if (e.key.length === 1 || /^(Enter|Backspace|Tab|Escape|Arrow)/.test(e.key)) { e.preventDefault(); send({ k: 'key', key: e.key, code: e.code, shift: e.shiftKey }) } return }
      const k = e.code
      if (e.repeat) return
      if (k === 'Escape' && help) { setHelp(false); return }
      if (!live) { if (k === 'Space') e.preventDefault(); return }
      if (k === 'Space') { e.preventDefault(); main() }
      else if (k === 'ArrowRight') { e.preventDefault(); cmd('next') }
      else if (k === 'ArrowLeft') { e.preventDefault(); cmd('prev') }
      else if (/^Digit[1-4]$/.test(k)) start(KINDS[Number(k[5]) - 1].id)
      else if (k === 'KeyH') guard('lobby', busy, () => cmd('lobby'))
      else if (k === 'KeyB' && s) ctl({ cover: !s.ctl.cover })
      else if (k === 'KeyM' && s) ctl({ mute: !s.ctl.mute })
      else if (k === 'KeyL' && s) ctl({ lock: !s.ctl.lock })
      else if (k === 'Slash') setHelp((v) => !v)
      else if (k === 'Escape' && s?.capture?.count != null) cmd('halt')
    }
    window.addEventListener('keydown', key)
    return () => window.removeEventListener('keydown', key)
  }, [s, drive, live, help, send, main, cmd, start, guard, busy, ctl])

  useMonitor(listen && live, s)

  const where = !s ? '' : s.standby ? '대기화면' : `${s.kind ? `${nameOf(s.kind)} · ` : ''}${STEP[s.step]}${s.result?.again ? '(다시 보기)' : ''}`
  /** 기본값이 아닌 것 — 위쪽 줄에 늘 보이고, 누르면 바로 되돌린다(검토 S5-09) */
  const c = s?.ctl
  const pills: [string, Partial<ShowCtl>, boolean?][] = !c ? [] : [
    ...(c.cover ? [['화면 가림', { cover: false }, true] as [string, Partial<ShowCtl>, boolean]] : []),
    ...(c.lock ? [['터치 잠김', { lock: false }, true] as [string, Partial<ShowCtl>, boolean]] : []),
    ...(c.mute ? [['음소거', { mute: false }, true] as [string, Partial<ShowCtl>, boolean]] : []),
    ...(c.note ? [['글 띄움', { note: '' }, true] as [string, Partial<ShowCtl>, boolean]] : []),
    ...(!c.autoShoot ? [['찍기 기다림', { autoShoot: true }] as [string, Partial<ShowCtl>]] : []),
    ...(!c.autoReveal ? [['공개 기다림', { autoReveal: true }] as [string, Partial<ShowCtl>]] : []),
    ...(!c.autoPrint ? [['인쇄 기다림', { autoPrint: true }] as [string, Partial<ShowCtl>]] : []),
    ...(!c.autoStandby ? [['대기화면 안 감', { autoStandby: true }] as [string, Partial<ShowCtl>]] : []),
  ]
  const dropped = s?.dropped ? Object.keys(s.dropped).map((k) => DROP_NAME[k as keyof ShowCtl] ?? k) : []
  const shooting = !!s?.capture && (s.capture.count !== null || s.capture.checking)
  const problems = !s || !live ? [] : [
    twin && '같은 코드로 열린 부스 화면이 둘이에요. 하나를 닫아 주세요.',
    s.voice.blocked && '부스 소리가 막혀 있어요. 부스 화면을 손으로 한 번 눌러야 풀려요.',
    s.capture?.camera === 'error' && `카메라: ${s.capture.error ?? '켜지지 않아요'}`,
    s.device.hidden && '부스 화면이 다른 창에 가려져 있어요.',
    s.admin && '부스에 관리자 창이 열려 있어요. 닫아야 진행할 수 있어요.',
    s.result?.printing === 'failed' && `인쇄 실패: ${s.result.printErr ?? ''}`,
  ].filter((x): x is string => !!x)

  return (
    <div className="rd" data-live={live || undefined}>
      <header className="rd-top">
        <span className="rd-link" data-state={status}>
          {live ? <Wifi size={18} /> : status === 'lost' || status === 'off' || status === 'code' ? <WifiOff size={18} /> : <Loader2 size={18} className="rd-spin" />}
          {status === 'direct' ? '연결됨' : status === 'relay' ? '연결됨(중계)' : status === 'lost' ? '끊김 · 다시 찾는 중' : status === 'off' ? '부스에서 원격을 껐어요' : status === 'code' ? '부스 코드가 바뀌었어요' : status === 'searching' ? '부스를 찾는 중' : '접속 중'}
          {live && rtt !== null && <small>{rtt}ms</small>}
        </span>
        <b className="rd-where">{where}</b>
        {s && <span className="rd-time">{clock(now - skew - s.since)}</span>}
        {live && pills.length > 0 && <div className="rd-pills">{pills.map(([t, back, hot]) => <button key={t} type="button" data-hot={hot || undefined} title="누르면 처음대로 되돌려요" aria-label={`${t} — 누르면 되돌려요`} onClick={() => ctl(back)}>{t}<X size={14} /></button>)}</div>}
        <span className="rd-grow" />
        {s && s.device.desks > 1 && <small>노트북 {s.device.desks}대</small>}
        <button type="button" className="rd-ghost" onClick={() => setHelp(true)}><Keyboard size={18} />단축키</button>
        <button type="button" className="rd-ghost" onClick={onLeave}><LogOut size={18} />나가기</button>
      </header>

      <div className="rd-left">
        <Screen frame={frame} size={size} drive={drive && live} send={send} mark={live && (c?.cover || c?.lock) ? `${[c.cover && '화면 가림', c.lock && '터치 잠김'].filter(Boolean).join(' · ')}` : null}>
          {!drawn && <p className="rd-wait">{status === 'searching' || status === 'joining' ? <>코드 {showCode(code)} 부스를 찾고 있어요<small>부스에서 로봇 쇼가 열려 있고 원격이 켜져 있어야 해요.</small></> : '화면을 받는 중이에요'}</p>}
          {drawn && !live && <p className="rd-wait" data-over="">{status === 'off' ? '부스에서 원격을 껐어요' : status === 'code' ? '부스 코드가 바뀌었어요' : '부스와 연결이 끊겼어요'}<small>이 화면은 끊기기 직전 모습이에요.</small></p>}
        </Screen>
        <div className="rd-bar">
          <button type="button" className="rd-ghost" aria-pressed={drive} onClick={() => setDrive(!drive)}><Hand size={18} />화면 직접 누르기 {drive ? '켬' : '끔'}</button>
          <button type="button" className="rd-ghost" aria-pressed={listen} onClick={() => setListen(!listen)}><Headphones size={18} />노트북에서도 듣기 {listen ? '켬' : '끔'}</button>
          <span className="rd-grow" />
          <span className="rd-said" title={s?.voice.text ?? ''}>{s?.voice.talking ? s.voice.text : ''}</span>
        </div>
        {live && s?.panel && <div className="rd-dropped" role="alert"><p>부스 화면에 코드 창이 열려 있어요. 촬영에 잡힐 수 있어요.</p><button type="button" className="rd-btn" onClick={() => cmd('closePanel')}>창 닫기</button></div>}
        {problems.length > 0 && <ul className="rd-problems" role="alert">{problems.map((p) => <li key={p}>{p}</li>)}</ul>}
        {live && dropped.length > 0 && (
          <div className="rd-dropped" role="alert">
            <p>끊긴 동안 풀었어요: <b>{dropped.join(' · ')}</b></p>
            <button type="button" className="rd-btn" onClick={() => cmd('restore', true)}>다시 켜기</button>
            <button type="button" className="rd-btn" onClick={() => cmd('restore', false)}>그대로 두기</button>
          </div>
        )}
        <section className="rd-now" aria-label="지금 할 일">{!live && s ? (
          <div className="rd-acts">
            <button type="button" className="rd-btn rd-big" data-tone="main" onClick={() => { setAgain((n) => n + 1); say('연결을 새로 만들고 있어요') }}><RefreshCw size={22} />다시 연결</button>
            {status === 'code' ? <><p>부스에서 F2를 눌러 새 코드를 보고 다시 넣어 주세요.</p><button type="button" className="rd-btn" onClick={onLeave}>새 코드 넣기</button></>
              : <p>{status === 'off' ? '부스에서 F2를 눌러 원격을 켜면 저절로 다시 붙어요.' : '저절로 다시 찾고 있어요. 20초가 지나도 그대로면 「다시 연결」을 눌러 주세요. 부스는 75초까지 공개 신호를 기다리고, 그 뒤에는 혼자 진행해요.'}</p>}
          </div>
        ) : s ? <Now s={s} cmd={cmd} main={main} ctl={ctl} armed={armed} guard={guard} /> : <p className="rd-idle">연결되면 여기에 지금 할 일이 나와요.</p>}</section>
      </div>

      <aside className="rd-right" data-off={!live || !s || undefined}>
        <Block title="체험 시작">
          <div className="rd-grid4">
            {KINDS.map((k, i) => <button key={k.id} type="button" className="rd-btn" data-on={(s?.kind === k.id && !s.standby) || undefined} data-armed={armed === `start-${k.id}` || undefined} onClick={() => start(k.id)}>{armed === `start-${k.id}` ? '한 번 더' : k.name}<kbd>{i + 1}</kbd></button>)}
          </div>
          <div className="rd-row">
            <label htmlFor="rd-born">태어난 해</label>
            <input id="rd-born" inputMode="numeric" maxLength={4} placeholder="1980" value={born} onChange={(e) => setBorn(e.target.value.replace(/\D/g, ''))} />
            <button type="button" className="rd-btn" data-armed={armed === 'born' || undefined} disabled={!bornYear} onClick={() => guard('born', busy, () => { if (s?.step === 'born' && !s.standby) cmd('born', bornYear); else cmd('start', { kind: 'later', born: bornYear }); setBorn('') })}>{armed === 'born' ? '한 번 더' : s?.step === 'born' && !s.standby ? '이 해로 찍기' : '시대여행 바로 시작'}</button>
          </div>
        </Block>

        <Block title="화면 · 소리">
          <div className="rd-grid2">
            <button type="button" className="rd-btn" data-armed={armed === 'lobby' || undefined} onClick={() => guard('lobby', busy, () => cmd('lobby'))}><Home size={18} />{armed === 'lobby' ? '한 번 더' : '첫 화면으로'}<kbd>H</kbd></button>
            {s?.standby
              ? <button type="button" className="rd-btn" onClick={() => cmd('wake')}><Sun size={18} />대기화면 깨우기</button>
              : <button type="button" className="rd-btn" data-armed={armed === 'standby' || undefined} onClick={() => guard('standby', busy, () => cmd('standby'))}><Moon size={18} />{armed === 'standby' ? '한 번 더' : '대기화면으로'}</button>}
            <button type="button" className="rd-btn" data-tone={s?.ctl.cover ? 'warn' : undefined} aria-pressed={!!s?.ctl.cover} onClick={() => ctl({ cover: !s?.ctl.cover })}>{s?.ctl.cover ? <Eye size={18} /> : <EyeOff size={18} />}{s?.ctl.cover ? '가림 걷기' : '화면 가리기'}<kbd>B</kbd></button>
            <button type="button" className="rd-btn" data-tone={s?.ctl.lock ? 'warn' : undefined} aria-pressed={!!s?.ctl.lock} onClick={() => ctl({ lock: !s?.ctl.lock })}>{s?.ctl.lock ? <Lock size={18} /> : <LockOpen size={18} />}{s?.ctl.lock ? '부스 터치 잠김' : '부스 터치 잠그기'}<kbd>L</kbd></button>
          </div>
          <button type="button" className="rd-btn rd-wide" data-tone={s?.ctl.mute ? 'warn' : undefined} aria-pressed={!!s?.ctl.mute} onClick={() => ctl({ mute: !s?.ctl.mute })}>{s?.ctl.mute ? <VolumeX size={18} /> : <Volume2 size={18} />}{s?.ctl.mute ? '소리 다시 켜기' : '모든 소리 끄기'}<kbd>M</kbd></button>
        </Block>

        <Block title="저절로 진행하기" hint="끄면 노트북에서 누를 때까지 기다려요">
          <Switch label="얼굴 · 손이 잡히면 바로 찍기" on={s?.ctl.autoShoot ?? true} set={(v) => ctl({ autoShoot: v })} />
          <Switch label="풀이가 다 되면 바로 공개" on={s?.ctl.autoReveal ?? true} set={(v) => ctl({ autoReveal: v })} />
          <Switch label="다 읽으면 바로 인쇄" on={s?.ctl.autoPrint ?? true} set={(v) => ctl({ autoPrint: v })} />
          <Switch label="손님이 없으면 대기화면" on={s?.ctl.autoStandby ?? true} set={(v) => ctl({ autoStandby: v })} />
        </Block>

        <Block title="소리 크기" hint={s?.ctl.mute ? '지금은 음소거 중이에요' : undefined}>
          <Level icon={<Volume2 size={18} />} label="로봇 목소리" value={s?.ctl.voice ?? 1} off={s?.ctl.mute} set={(v) => ctl({ voice: v })} />
          <Level icon={<Music size={18} />} label="배경음악" value={s?.ctl.bgm ?? 1} off={s?.ctl.mute} set={(v) => ctl({ bgm: v })} />
        </Block>

        <Block title="로봇이 말하기" hint={shooting ? '찍는 중에는 쉬어요' : '읽던 중이면 그 말을 끊고 이 말을 해요'} fold>
          <div className="rd-says">{SAY.map((x) => <button key={x.key} type="button" data-on={s?.voice.key === x.key || undefined} title={FLOW_LINES[x.key]} disabled={shooting} onClick={() => cmd('say', x.key)}>{x.label}</button>)}</div>
        </Block>

        <NoteBlock on={s?.ctl.note ?? ''} set={(note) => ctl({ note })} />

        <Block title="지난 결과 다시 보기" hint="부스 화면을 새로 열면 지워져요">
          {s?.history.length ? <ul className="rd-past">{s.history.map((h) => <li key={h.id}>{/* eslint-disable-next-line @next/next/no-img-element */}
            {thumbs[h.id] && <img src={thumbs[h.id]} alt="" />}<span><b>{nameOf(h.kind)}</b> {h.title}<small>{hhmmss(h.at + skew)}</small></span><button type="button" className="rd-btn" data-armed={armed === `past-${h.id}` || undefined} onClick={() => guard(`past-${h.id}`, busy, () => cmd('past', h.id))}>{armed === `past-${h.id}` ? '한 번 더' : '다시 보기'}</button></li>)}</ul> : <p className="rd-idle">아직 결과가 없어요.</p>}
        </Block>

        <Block title="화면 녹화" hint="부스 실제 화면 · 소리를 이 노트북에 녹화해요">
          <ScreenRecordBlock s={s} live={live} direct={status === 'direct'} stream={screen} cmd={cmd} />
        </Block>

        <Block title="기록">
          <ol className="rd-log">{logs.map((l) => <li key={l.id} data-warn={l.warn || undefined}><time>{hhmmss(l.at)}</time>{l.text}</li>)}</ol>
          <button type="button" className="rd-btn rd-wide" data-armed={armed === 'reload' || undefined} onClick={() => guard('reload', true, () => cmd('reload'))}><RefreshCw size={18} />{armed === 'reload' ? '한 번 더 누르면 새로고침' : '부스 화면 새로고침'}</button>
        </Block>
      </aside>

      {toast && <p key={toast.id} className="rd-toast" role="status">{toast.text}</p>}
      {help && (
        <div className="rd-help" role="dialog" aria-modal="true" aria-label="단축키" onClick={() => setHelp(false)}>
          <dl onClick={(e) => e.stopPropagation()}>
            <h2>단축키</h2>
            {[['Space', '지금 할 일(주홍 단추)'], ['Esc', '셋 둘 하나 멈추기'], ['← →', '결과 앞 장 · 다음 장'], ['1 ~ 4', '관상 · 손금 · 아이돌 · 시대여행 시작'], ['H', '첫 화면으로'], ['B', '화면 가리기 · 걷기'], ['M', '모든 소리 끄기 · 켜기'], ['L', '부스 터치 잠그기 · 풀기'], ['?', '이 창']].map(([k, t]) => <div key={k}><dt><kbd>{k}</kbd></dt><dd>{t}</dd></div>)}
            <p>체험 중에 화면을 바꾸는 단추와 단축키는 두 번 눌러야 움직여요.</p>
            <button type="button" className="rd-btn" data-tone="main" autoFocus onClick={() => setHelp(false)}>닫기</button>
          </dl>
        </div>
      )}
    </div>
  )
}

/** 상태가 바뀐 것을 기록 글로 */
function changes(a: ShowState | null, b: ShowState): [string, boolean?][] {
  if (!a) return []
  const out: [string, boolean?][] = []
  if (a.device.born !== b.device.born) return [['부스 화면이 새로 열렸어요. 진행 방식은 고른 대로예요', true]]
  if (b.panel && !a.panel) out.push(['부스에 코드 창이 열렸어요', true])
  if (a.standby !== b.standby) out.push([b.standby ? '대기화면으로 넘어갔어요' : '대기화면에서 깨어났어요'])
  if (!b.standby && (a.step !== b.step || a.kind !== b.kind)) out.push([b.step === 'lobby' ? '첫 화면' : `${nameOf(b.kind)} · ${STEP[b.step]}`])
  if (b.making?.error && a.making?.error !== b.making.error) out.push([`오류: ${b.making.error}`, true])
  if (b.making?.waiting && !a.making?.waiting) out.push(['풀이가 다 됐어요. 공개를 기다려요'])
  if (b.result?.played && a.result && !a.result.played) out.push(['결과를 끝까지 읽었어요'])
  if (b.result && a.result && a.result.printing !== b.result.printing) { if (b.result.printing === 'sent') out.push([`인쇄를 보냈어요 · ${b.result.prints}장째`]); if (b.result.printing === 'failed') out.push([`인쇄 실패: ${b.result.printErr ?? ''}`, true]) }
  if (b.capture?.camera === 'error' && a.capture?.camera !== 'error') out.push([`카메라 오류: ${b.capture.error ?? ''}`, true])
  if (b.voice.blocked && !a.voice.blocked) out.push(['부스 소리가 막혔어요', true])
  return out
}

/** 노트북에서도 듣기 — 부스 소리를 옮겨 오는 대신 같은 녹음을 같이 튼다 */
function useMonitor(on: boolean, s: ShowState | null) {
  const audio = useRef<HTMLAudioElement | null>(null)
  const key = on ? s?.voice.key ?? null : null
  const paused = !!s?.voice.paused
  useEffect(() => {
    const a = (audio.current ??= new Audio())
    if (!key) { a.pause(); return }
    a.src = `${VOICE}/${key}.mp3`
    void a.play().catch(() => {})
    return () => a.pause()
  }, [key])
  useEffect(() => { const a = audio.current; if (!a || !key) return; if (paused) a.pause(); else if (a.paused && a.currentTime > 0 && !a.ended) void a.play().catch(() => {}) }, [paused, key])
}

const DROP_NAME: Partial<Record<keyof ShowCtl, string>> = { cover: '화면 가리기', lock: '터치 잠금', mute: '모든 소리 끄기', note: '띄운 글' }

/** 결과 화면에서 다음에 할 일 — 읽기 → 인쇄 → 다음 손님(검토 S5-10) */
type Result = NonNullable<ShowState['result']>
const resultTurn = (r: Result): 'read' | 'printing' | 'print' | 'next' => !r.played ? 'read' : r.printing === 'making' || r.printing === 'sending' ? 'printing' : !r.prints && !r.again ? 'print' : 'next'

type Guard = (key: string, need: boolean, run: () => void) => void
/** 지금 할 일 — 부스가 어느 단계냐에 따라 큰 단추가 바뀐다 */
function Now({ s, cmd, main, ctl, armed, guard }: { s: ShowState; cmd: (name: string, arg?: unknown) => void; main: () => void; ctl: (patch: Partial<ShowCtl>) => void; armed: string | null; guard: Guard }) {
  const retake = <button type="button" className="rd-btn" data-armed={armed === 'retake' || undefined} onClick={() => guard('retake', true, () => cmd('retake'))}><RotateCcw size={18} />{armed === 'retake' ? '한 번 더' : '다시 찍기'}</button>
  if (s.ctl.cover) return <div className="rd-acts"><button type="button" className="rd-btn rd-big" data-tone="main" onClick={() => ctl({ cover: false })}><Eye size={22} />가림 걷기<kbd>Space</kbd></button><p>손님에게는 로봇 얼굴만 보여요. 말 · 촬영 · 공개가 멈춰 있고, 걷으면 이어져요.{s.making?.waiting ? ' 풀이는 다 됐어요.' : ''}</p></div>
  if (s.standby) return <div className="rd-acts"><button type="button" className="rd-btn rd-big" data-tone="main" onClick={main}><Sun size={22} />대기화면 깨우기<kbd>Space</kbd></button><p>새로 온 사람이 카메라를 보면 로봇이 한 번 인사해요.</p></div>
  if (s.step === 'lobby') return <div className="rd-acts"><p>손님이 부스에서 고르거나, 오른쪽에서 체험을 시작하세요.</p></div>
  if (s.step === 'born') return <div className="rd-acts"><p>손님이 태어난 해를 고르고 있어요. 오른쪽 「태어난 해」에 넣어 대신 정할 수도 있어요.</p><button type="button" className="rd-btn" onClick={() => cmd('born', null)}>건너뛰고 찍기</button></div>
  if (s.step === 'capture') {
    const c = s.capture
    const off = !c || c.camera !== 'ready' || c.count !== null || c.checking
    return (
      <div className="rd-acts">
        <button type="button" className="rd-btn rd-big" data-tone="main" disabled={off} onClick={main}><Camera size={22} />{c?.checking ? '확인하는 중' : c?.count != null ? `${c.count || '찰칵'}` : '지금 찍기'}<kbd>Space</kbd></button>
        {c?.count != null && <button type="button" className="rd-btn" onClick={() => cmd('halt')}><Square size={18} />세기 멈추기<kbd>Esc</kbd></button>}
        <p data-good={c?.good || undefined}>{c?.camera === 'starting' ? '카메라를 켜는 중이에요' : c?.error ?? (c?.halted && c.count === null ? '세기를 멈췄어요 · 누르면 처음부터 다시 세요' : c?.good && !s.ctl.autoShoot ? `${s.kind === 'palm' ? '손바닥이' : '얼굴이'} 잘 잡혔어요 · 누를 때까지 기다려요` : c?.face ?? `${s.kind === 'palm' ? '손바닥을' : '얼굴을'} 찾는 중이에요`)}</p>
      </div>
    )
  }
  if (s.step === 'making') {
    const m = s.making
    return (
      <div className="rd-acts">
        {m?.waiting
          ? <button type="button" className="rd-btn rd-big" data-tone="main" data-pulse="" onClick={main}><Eye size={22} />결과 공개<kbd>Space</kbd></button>
          : <p className="rd-making">{m?.error ? <b>{m.error}</b> : <><Loader2 size={20} className="rd-spin" />풀이를 만드는 중 · {m?.sec ?? 0}초</>}</p>}
        {!m?.waiting && (m?.error || (m?.sec ?? 0) >= 30) && <button type="button" className="rd-btn" onClick={() => cmd('retry')}><RefreshCw size={18} />다시 만들기</button>}
        {!m?.waiting && s.kind !== 'palm' && <button type="button" className="rd-btn" data-armed={armed === 'skip' || undefined} onClick={() => guard('skip', true, () => cmd('skipAi'))}><ImageOff size={18} />{armed === 'skip' ? '한 번 더' : 'AI 사진 없이 결과 보기'}</button>}
        {retake}
      </div>
    )
  }
  const r = s.result
  if (!r) return null
  const turn = resultTurn(r), busyPrint = r.printing === 'making' || r.printing === 'sending'
  return (
    <>
      <ol className="rd-slides">{r.slides.map((t, i) => <li key={`${t}-${i}`}><button type="button" aria-current={i === r.shown || undefined} onClick={() => cmd('slide', i)}>{t}</button></li>)}</ol>
      <div className="rd-acts">
        <button type="button" className="rd-btn" aria-label="앞 장" disabled={r.shown === 0} onClick={() => cmd('prev')}><ChevronLeft size={22} /></button>
        {turn === 'read'
          ? <button type="button" className="rd-btn rd-big" data-tone="main" onClick={main}>{s.voice.talking ? <Pause size={22} /> : <Play size={22} />}{s.voice.talking ? '잠깐 멈추기' : s.voice.paused ? '이어서 읽기' : '읽기'}<kbd>Space</kbd></button>
          : turn === 'next'
            ? <button type="button" className="rd-btn rd-big" data-tone="main" data-armed={armed === 'next' || undefined} onClick={main}><UserRoundPlus size={22} />{armed === 'next' ? '한 번 더' : '다음 손님 · 첫 화면'}<kbd>Space</kbd></button>
            : <button type="button" className="rd-btn rd-big" data-tone="main" disabled={turn === 'printing'} onClick={main}><Printer size={22} />{turn === 'printing' ? '인쇄 중' : r.printing === 'failed' ? '다시 인쇄' : '인쇄'}<kbd>Space</kbd></button>}
        <button type="button" className="rd-btn" aria-label="다음 장" disabled={r.shown >= r.slides.length - 1} onClick={() => cmd('next')}><ChevronRight size={22} /></button>
        {turn !== 'read' && <button type="button" className="rd-btn" onClick={() => cmd('toggle')}>{s.voice.talking ? <Pause size={18} /> : <Play size={18} />}{s.voice.talking ? '멈추기' : s.voice.paused ? '이어서' : '이 장 읽기'}</button>}
        <button type="button" className="rd-btn" onClick={() => cmd('replay')}><SkipBack size={18} />처음부터</button>
        {turn !== 'print' && turn !== 'printing' && <button type="button" className="rd-btn" disabled={busyPrint || r.printing === 'sent'} title={r.prints ? `지금까지 ${r.prints}장 나갔어요` : undefined} onClick={() => cmd('print')}><Printer size={18} />{busyPrint ? '인쇄 중' : r.prints ? `한 장 더(지금 ${r.prints}장)` : '인쇄'}</button>}
        {!r.again && retake}
        {turn === 'read' && !r.again && s.ctl.autoPrint && !r.prints && <p>다 읽으면 저절로 한 장 인쇄돼요.</p>}
      </div>
    </>
  )
}

/** 부스 화면 — 부스 크기 그대로 짓고 칸에 맞춰 줄인다. 위를 덮은 칸이 누름을 받아 부스 좌표로 보낸다 */
function Screen({ frame, size, drive, send, mark, children }: { /** 가림 · 잠금 중 — 테두리와 함께 알린다 */ mark: string | null; frame: React.RefObject<HTMLIFrameElement | null>; size: { w: number; h: number }; drive: boolean; send: (m: DeskMsg) => void; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null)
  const [scale, setScale] = useState(0.5)
  const [dots, setDots] = useState<{ id: number; x: number; y: number }[]>([])
  useEffect(() => {
    const el = box.current!
    const ro = new ResizeObserver(() => setScale(el.clientWidth / size.w))
    ro.observe(el)
    return () => ro.disconnect()
  }, [size.w])
  const held = useRef(false)
  const moved = useRef(0)
  const dot = useRef(0)
  const at = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: Math.round((e.clientX - r.left) / scale), y: Math.round((e.clientY - r.top) / scale) } }
  const down = (e: RPointer<HTMLDivElement>) => {
    if (!drive || e.button > 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    held.current = true
    const p = at(e)
    send({ k: 'ptr', type: 'down', ...p })
    const id = ++dot.current
    setDots((d) => [...d.slice(-3), { id, x: p.x * scale, y: p.y * scale }])
    window.setTimeout(() => setDots((d) => d.filter((x) => x.id !== id)), 500)
  }
  const move = (e: RPointer<HTMLDivElement>) => { if (!held.current || e.timeStamp - moved.current < 30) return; moved.current = e.timeStamp; send({ k: 'ptr', type: 'move', ...at(e) }) }
  const up = (e: RPointer<HTMLDivElement>, type: 'up' | 'cancel') => { if (!held.current) return; held.current = false; send({ k: 'ptr', type, ...at(e) }) }
  // 휠은 React 가 붙이면 막을 수 없는(passive) 것이라 직접
  const wheel = useRef({ drive, scale, send })
  useEffect(() => { wheel.current = { drive, scale, send } })
  useEffect(() => {
    const el = box.current!
    const on = (e: WheelEvent) => { const w = wheel.current; if (!w.drive) return; e.preventDefault(); const r = el.getBoundingClientRect(); w.send({ k: 'wheel', x: Math.round((e.clientX - r.left) / w.scale), y: Math.round((e.clientY - r.top) / w.scale), dx: e.deltaX, dy: e.deltaY }) }
    el.addEventListener('wheel', on, { passive: false })
    return () => el.removeEventListener('wheel', on)
  }, [])
  const ratio = useMemo(() => `${size.w} / ${size.h}`, [size])
  return (
    <div className="rd-screen" style={{ '--ratio': size.w / size.h } as React.CSSProperties}>
      <div ref={box} className="rd-screen-box" data-mark={mark ? '' : undefined} style={{ aspectRatio: ratio }}>
        <iframe ref={frame} title="부스 화면" tabIndex={-1} style={{ width: size.w, height: size.h, transform: `scale(${scale})` }} />
        <div className="rd-touch" data-drive={drive || undefined} onPointerDown={down} onPointerMove={move} onPointerUp={(e) => up(e, 'up')} onPointerCancel={(e) => up(e, 'cancel')} onContextMenu={(e) => e.preventDefault()}>
          {dots.map((d) => <i key={d.id} style={{ left: d.x, top: d.y }} />)}
        </div>
        {mark && <b className="rd-mark">{mark}</b>}
        {children}
      </div>
    </div>
  )
}

/** fold — 접을 수 있는 묶음. 낮은 화면에서는 접힌 채로 시작한다 */
function Block({ title, hint, fold, children }: { title: string; hint?: string; fold?: boolean; children: ReactNode }) {
  const [tall] = useState(() => window.innerHeight >= 860)
  if (fold) return <details className="rd-block" open={tall}><summary><h2>{title}{hint && <small>{hint}</small>}</h2></summary>{children}</details>
  return <section className="rd-block"><h2>{title}{hint && <small>{hint}</small>}</h2>{children}</section>
}
function Switch({ label, on, set }: { label: string; on: boolean; set: (v: boolean) => void }) {
  return <button type="button" role="switch" aria-checked={on} className="rd-switch" onClick={() => set(!on)}><span>{label}</span><i /></button>
}
/** 크기 — 끄는 동안은 여기서만 움직이고 0.1초마다 부스로 */
function Level({ icon, label, value, off, set }: { icon: ReactNode; label: string; value: number; off?: boolean; set: (v: number) => void }) {
  const [mine, setMine] = useState<number | null>(null)
  const t = useRef(0)
  const v = mine ?? value
  return (
    <label className="rd-level" data-off={off || undefined}>{icon}<span>{label}</span>
      <input type="range" min={0} max={1} step={0.05} value={v} onChange={(e) => { const x = Number(e.target.value); setMine(x); window.clearTimeout(t.current); t.current = window.setTimeout(() => { set(x); t.current = window.setTimeout(() => setMine(null), 800) }, 100) }} />
      <output>{Math.round(v * 100)}%</output>
    </label>
  )
}
function NoteBlock({ on, set }: { on: string; set: (v: string) => void }) {
  const [text, setText] = useState('')
  return (
    <Block title="화면에 글 띄우기" hint="로봇 화면에 크게 나와요" fold>
      <form className="rd-note" onSubmit={(e) => { e.preventDefault(); if (text.trim()) set(text.trim()) }}>
        <label className="rd-sr" htmlFor="rd-note">띄울 글</label>
        <input id="rd-note" value={text} maxLength={60} placeholder="예: 잠시 후 시작합니다" onChange={(e) => setText(e.target.value)} />
        <button type="submit" className="rd-btn" disabled={!text.trim() || text.trim() === on}><MessageSquareText size={18} />띄우기</button>
      </form>
      {on && <p className="rd-noteon"><span>{on}</span><button type="button" className="rd-btn" data-tone="warn" onClick={() => set('')}>내리기</button></p>}
    </Block>
  )
}
