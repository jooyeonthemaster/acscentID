'use client'

// 짐플렉스 두 앱(부스 · 데스크)의 「앱 관리」 창(2026-12-18 사용자 「업데이트하면 화면 오른쪽 아래를 길게 눌러 관리자 창 — 앱 버전 확인 · 최신으로 업데이트」).
//   화면 오른쪽 아래 모서리를 2초 → 번호 네 자리(부스는 운영자 번호, 데스크는 2580) → 앱 버전 · 화면 빌드 · 업데이트 확인 · 지금 업데이트 · 새로고침 · 다시 시작 · 끄기.
//   업데이트는 짐플렉스 전용 채널(tools/booth-app/app/jimff-update.js) — 다른 부스 · 키오스크에는 가지 않는다. 받아 두면 손님이 끝난 뒤 앱이 저절로 다시 켜진다(밤에는 누르지 않아도).
//   부스의 운영자 화면(오른쪽 위 2초)과 다른 것 — 이 창은 앱 자체를 다룬다.

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { CircleCheck, Clock, Download, KeyRound, MonitorCog, Power, RefreshCw, RotateCcw, Search, Settings2, TriangleAlert, X } from 'lucide-react'
import { getBoothShell, type JimffAppInfo } from '@/lib/photobooth/booth-shell'
import { pinLockLeft, pinRight, pinWrong } from './pin-lock'
import './jimff-admin.css'

const HOLD_MS = 2000
/** 오른쪽 아래 모서리 크기(화면 px) */
const CORNER = 120
const IDLE_MS = 120_000
const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'back'] as const

/** 20261218-183005 → 12/18 18:30 */
export function buildLabel(build: string): string {
  const m = /^(\d{4})(\d{2})(\d{2})-(\d{2})(\d{2})/.exec(build)
  return m ? `${Number(m[2])}/${Number(m[3])} ${m[4]}:${m[5]}` : build || '—'
}

/** settings: 부스(무대 · 터치)만 — 창에 「설정」 단추를 두고 누르면 운영자 화면 설정 장 전부를 팝업으로(2026-12-23 사용자). 데스크는 없음 */
export function JimffAppAdmin({ pin, label, settings }: { pin: () => string; label: string; settings?: (close: () => void) => ReactNode }) {
  const [step, setStep] = useState<'none' | 'pin' | 'open' | 'settings'>('none')
  // 누르는 동안 손가락 둘레에 원이 차오른다(2026-12-22 사용자 「별내 포토부스처럼 원에 로딩이 차듯이」)
  const [hold, setHold] = useState<{ x: number; y: number; n: number } | null>(null)
  // 덮개 단추 없이 창 전체에서 오른쪽 아래 모서리 길게 누르기만 알아챈다 — 그 자리의 「인화」 같은 단추를 짧게 누르는 것은 그대로 된다.
  useEffect(() => {
    let timer: number | undefined
    let id = -1
    let fired = false
    const corner = (e: PointerEvent) => e.clientX >= window.innerWidth - CORNER && e.clientY >= window.innerHeight - CORNER
    let n = 0
    const stop = () => { window.clearTimeout(timer); timer = undefined; id = -1; setHold(null) }
    const down = (e: PointerEvent) => {
      stop(); fired = false
      if (!corner(e)) return
      id = e.pointerId
      setHold({ x: e.clientX, y: e.clientY, n: ++n })
      timer = window.setTimeout(() => { fired = true; timer = undefined; setHold(null); setStep((s) => (s === 'none' ? 'pin' : s)) }, HOLD_MS)
    }
    const move = (e: PointerEvent) => { if (e.pointerId === id && !corner(e)) stop() }
    const up = (e: PointerEvent) => { if (e.pointerId === id || fired) stop() }
    // 길게 눌러 창이 열린 뒤 손을 떼면 밑의 단추가 눌리지 않게 그 클릭 한 번은 삼킨다
    const click = (e: MouseEvent) => { if (fired) { fired = false; e.preventDefault(); e.stopPropagation() } }
    const menu = (e: MouseEvent) => { if (corner(e as unknown as PointerEvent)) e.preventDefault() }
    window.addEventListener('pointerdown', down, true)
    window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', up, true)
    window.addEventListener('pointercancel', stop, true)
    window.addEventListener('click', click, true)
    window.addEventListener('contextmenu', menu, true)
    return () => {
      stop()
      window.removeEventListener('pointerdown', down, true)
      window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', up, true)
      window.removeEventListener('pointercancel', stop, true)
      window.removeEventListener('click', click, true)
      window.removeEventListener('contextmenu', menu, true)
    }
  }, [])
  return (
    <>
      {hold && step === 'none' && <HoldRing key={hold.n} x={hold.x} y={hold.y} ms={HOLD_MS} />}
      {step === 'pin' && <AdminPin title="앱 관리 번호" pin={pin} onClose={() => setStep('none')} onOk={() => setStep('open')} />}
      {step === 'open' && <AppPanel label={label} onClose={() => setStep('none')} onSettings={settings ? () => setStep('settings') : undefined} />}
      {step === 'settings' && settings?.(() => setStep('none'))}
    </>
  )
}

/** 길게 누르는 동안 손가락 둘레에 금색 원이 ms 동안 차오른다. 짧게 누르는 단추에서 깜빡이지 않게 0.2초 뒤에 나타난다 */
export function HoldRing({ x, y, ms }: { x: number; y: number; ms: number }) {
  return (
    <span className="ja-hold-ring" style={{ '--x': `${x}px`, '--y': `${y}px`, '--hold-ms': `${ms}ms` } as CSSProperties} aria-hidden="true">
      <svg viewBox="0 0 100 100"><circle cx="50" cy="50" r="44" /><circle cx="50" cy="50" r="44" pathLength={100} /></svg>
    </span>
  )
}

/** 번호 네 자리 — 세 번 틀리면 닫힌다 · 30초 손 안 대면 닫힌다 */
export function AdminPin({ title, pin, onClose, onOk }: { title: string; pin: () => string; onClose: () => void; onOk: () => void }) {
  const [digits, setDigits] = useState('')
  const [wrong, setWrong] = useState(0)
  const [touched, setTouched] = useState(0)
  const [lockLeft, lockRefresh] = usePinLock()
  // onClose 는 부모가 그릴 때마다 새로 온다 — ref 로(30초가 처음부터 다시 세지 않게)
  const closeRef = useRef(onClose)
  useEffect(() => { closeRef.current = onClose }, [onClose])
  useEffect(() => {
    const t = window.setTimeout(() => closeRef.current(), 30_000)
    return () => window.clearTimeout(t)
  }, [touched])
  const press = (key: (typeof KEYS)[number]) => {
    setTouched((n) => n + 1)
    if (pinLockLeft()) return
    if (key === 'clear') return setDigits('')
    if (key === 'back') return setDigits((d) => d.slice(0, -1))
    const next = (digits + key).slice(0, 4)
    setDigits(next)
    if (next.length < 4) return
    if (next === pin()) { pinRight(); onOk(); return }
    // 세 번 틀리면 1분 막는다(5차 점검 O-2 — 예전엔 창만 닫혀 바로 다시 넣을 수 있었다)
    if (pinWrong()) lockRefresh()
    setWrong((n) => n + 1)
    window.setTimeout(() => setDigits(''), 350)
  }
  return (
    <div className="ja-veil" role="dialog" aria-label={title} onClick={onClose}>
      <div className="ja-pin" onClick={(e) => e.stopPropagation()} data-wrong={wrong || undefined}>
        <h2><KeyRound aria-hidden="true" />{title}</h2>
        <p className="ja-dots" aria-live="polite">{[0, 1, 2, 3].map((i) => <i key={i} data-on={i < digits.length || undefined} />)}</p>
        <p className="ja-note">{lockLeft ? `여러 번 틀려 막았어요 · ${Math.ceil(lockLeft / 1000)}초 뒤 다시` : wrong ? '번호가 달라요' : '직원만 눌러 주세요'}</p>
        <div className="ja-keys">
          {KEYS.map((k) => <button key={k} type="button" data-key={k} onClick={() => press(k)} aria-label={k === 'back' ? '한 글자 지우기' : k === 'clear' ? '모두 지우기' : k}>{k === 'back' ? '←' : k === 'clear' ? '지움' : k}</button>)}
        </div>
        <button type="button" className="ja-btn" onClick={onClose}>닫기</button>
      </div>
    </div>
  )
}

/** 직원 번호 잠금 남은 시간 — 1초마다 다시 그린다. refresh: 방금 잠갔을 때 바로 다시 읽기(「번호가 달라요」가 1초 남지 않게) */
export function usePinLock(): [number, () => void] {
  const [left, setLeft] = useState(() => (typeof window === 'undefined' ? 0 : pinLockLeft()))
  useEffect(() => {
    const timer = window.setInterval(() => setLeft(pinLockLeft()), 1000)
    return () => window.clearInterval(timer)
  }, [])
  return [left, () => setLeft(pinLockLeft())]
}

/** 업데이트 상태 · 동작 — 앱 관리 창과 운영자 화면이 같이 쓴다. 설치한 앱이 아니면 jimff 가 null */
export function useJimffUpdate() {
  const jimff = getBoothShell()?.jimff ?? null
  const [info, setInfo] = useState<JimffAppInfo | null>(null)
  const [busy, setBusy] = useState<'' | 'check' | 'update'>('')
  const [note, setNote] = useState<string | null>(null)
  const [asked, setAsked] = useState(false)
  const updating = Boolean(info?.progress && !['done', 'failed'].includes(info.progress.phase)) || busy === 'update'
  const refresh = useCallback(async () => { if (jimff) setInfo(await jimff.info().catch(() => null)) }, [jimff])
  const check = useCallback(async () => {
    if (!jimff) return
    setBusy('check'); setNote(null)
    const r = await jimff.check().catch((e) => ({ error: e instanceof Error ? e.message : '확인하지 못했어요' }) as Partial<JimffAppInfo>)
    if ('app' in r) setInfo(r as JimffAppInfo)
    setNote(r.error ? r.error : null)
    setBusy('')
  }, [jimff])
  // 열면 바로 새 버전을 물어본다 — 직원이 「업데이트 확인」을 찾지 않아도 되게(2026-12-18 밤 사용자 「지금 업데이트 버튼이 잘 안 보여」)
  useEffect(() => {
    const t = window.setTimeout(async () => {
      await refresh()
      if (!jimff) return
      const now = await jimff.info().catch(() => null)
      if (now?.canUpdate && !(now.progress && !['done', 'failed'].includes(now.progress.phase))) await check()
      setAsked(true)
    }, 0)
    return () => window.clearTimeout(t)
    // eslint-disable-next-line react-hooks/exhaustive-deps -- 열 때 한 번
  }, [])
  // 업데이트 중(저절로 업데이트 포함)에는 1초마다 진행을 본다
  useEffect(() => {
    if (!updating) return
    const t = window.setInterval(() => void refresh(), 1000)
    return () => window.clearInterval(t)
  }, [updating, refresh])
  // 누르면 받아 두기만 — 다시 켜기는 손님이 끝나고 1분 조용할 때(앱이 저절로). 지금 바로는 restartNow(2026-12-20 4차 점검 U-1)
  const update = useCallback(async () => {
    if (!jimff || !window.confirm('최신 버전을 받아 둘까요?\n다 받으면 손님이 끝나고 1분쯤 조용할 때 앱이 저절로 다시 켜져요.')) return
    setBusy('update'); setNote(null)
    const r = await jimff.update().catch((e) => ({ ok: false, error: e instanceof Error ? e.message : '업데이트하지 못했어요' }))
    setBusy('')
    if (!r.ok) { setNote(`업데이트 실패 — ${r.error ?? ''}`); void refresh(); return }
    if ('already' in r && r.already) { setNote('이미 최신이에요'); void refresh(); return }
    void refresh()
  }, [jimff, refresh])
  const restartNow = useCallback(() => {
    if (!jimff || !window.confirm('지금 바로 앱을 다시 켤까요?\n받아 둔 새 버전으로 바뀌어요. 손님이 쓰는 중이면 끊겨요(20~40초).')) return
    setNote('다시 켜는 중이에요(20~40초)')
    void jimff.restart()
  }, [jimff])
  return { jimff, info, busy, note, asked, updating, check, update, restartNow, refresh }
}
type JimffUpdate = ReturnType<typeof useJimffUpdate>

/** '22-8' → '밤 22시~8시' · 'always' → '언제든' */
function hoursLabel(hours?: string): string {
  if (!hours) return '밤'
  if (/^(always|항상)$/i.test(hours)) return '언제든'
  const m = /^(\d{1,2})\s*[-~]\s*(\d{1,2})$/.exec(hours)
  return m ? `밤 ${Number(m[1])}시~${Number(m[2])}시` : hours
}

/** 업데이트 칸 — 맨 위에 크게. 새 버전이 있으면 너비만 한 금색 단추가 깜빡인다.
 *  2026-12-20(4차 점검 O-1): 받아 둔 판이 있으면 「다 받아 두었어요 · 손님이 끝나면 다시 켜요」 + 「지금 바로 다시 켜기」 — 그때는 「지금 업데이트」를 다시 띄우지 않는다 */
export function UpdateCard({ u }: { u: JimffUpdate }) {
  const { info, busy, note, asked, updating, check, update, restartNow } = u
  const p = info?.progress
  const pct = p && p.total ? Math.round((p.done / p.total) * 100) : 0
  const bad = (t?: string | null) => Boolean(t && /실패|못|않|달라요|없어요/.test(t))
  const failed = bad(note) || p?.phase === 'failed' || Boolean(info?.checkError)
  const staged = !updating && info?.staged ? info.staged : null
  const state = updating ? 'updating' : !info ? 'loading' : !info.canUpdate ? 'cannot' : staged ? 'staged' : busy === 'check' || !asked ? 'checking' : failed ? 'failed' : info.newer ? 'newer' : 'latest'
  const when = hoursLabel(info?.auto?.hours)
  return (
    <section className="ja-update" data-state={state}>
      <p className="ja-update-head">
        {state === 'newer' ? <Download aria-hidden="true" /> : state === 'latest' || state === 'staged' ? <CircleCheck aria-hidden="true" /> : state === 'failed' || state === 'cannot' ? <TriangleAlert aria-hidden="true" /> : <RefreshCw aria-hidden="true" className="ja-spin" />}
        <b>{state === 'newer' ? '새 버전이 있어요' : state === 'staged' ? '다 받아 두었어요 · 손님이 끝나면 다시 켜요' : state === 'latest' ? '지금이 최신이에요' : state === 'updating' ? (p?.auto ? '손님이 없어 저절로 받는 중이에요' : '새 버전을 받는 중이에요') : state === 'checking' || state === 'loading' ? '새 버전을 확인하는 중…' : state === 'cannot' ? '이 설치본은 업데이트할 수 없어요' : '확인하지 못했어요'}</b>
        {state === 'newer' && info?.latest && <small>새 버전 {info.latest.appVersion || buildLabel(info.latest.build)} · 지금 {info.appVersion}</small>}
        {state === 'staged' && staged && <small>{buildLabel(staged.build)} 판</small>}
        {state === 'latest' && info && <small>버전 {info.appVersion} · {buildLabel(info.build)} 판</small>}
      </p>
      {updating && (
        <div className="ja-progress">
          <p>{p?.phase === 'install' ? '모으는 중…' : p?.phase === 'done' ? '다 받았어요' : p?.phase === 'check' ? '확인하는 중…' : `받는 중 ${p?.done ?? 0} / ${p?.total ?? 0}`}{p?.fetched ? ` · 새 파일 ${p.fetched}개 ${(p.bytes / 1048576).toFixed(1)}MB` : ''}</p>
          <span><i style={{ width: `${p?.phase === 'done' ? 100 : pct}%` }} /></span>
        </div>
      )}
      {state === 'staged' && staged && (
        <p className="ja-line">{staged.auto ? `${when}에 손님이 없을 때 다시 켜요` : '손님이 끝나고 1분쯤 아무도 안 만지면 저절로 다시 켜요'}{info?.guest ? ` · 지금: ${info.guest}` : ''}</p>
      )}
      {note && !bad(note) && <p className="ja-line">{note}</p>}
      {state === 'failed' && <p className="ja-line" data-bad="">{bad(note) ? note : p?.phase === 'failed' ? `업데이트 실패 — ${p.error}` : info?.checkError}</p>}
      {state === 'cannot' && <p className="ja-line">새 설치 파일(ACSCENT-Jimfflex-…-Setup.cmd)로 한 번 다시 깔아 주세요. 그다음부터는 여기서 업데이트돼요.</p>}
      {state === 'newer' && (
        <>
          <button type="button" className="ja-big" onClick={() => void update()}><Download aria-hidden="true" />지금 업데이트</button>
          <p className="ja-line">누르면 받아 두기만 해요 — 손님이 끝나면 앱이 저절로 다시 켜져요</p>
        </>
      )}
      {state === 'staged' && (
        <button type="button" className="ja-big ja-big--now" onClick={restartNow}><RotateCcw aria-hidden="true" />지금 바로 다시 켜기</button>
      )}
      {(state === 'latest' || state === 'failed') && (
        <div className="ja-actions">
          <button type="button" className="ja-btn" onClick={() => void check()}><Search aria-hidden="true" />다시 확인</button>
        </div>
      )}
      {info?.auto?.stopped && state !== 'cannot' && <p className="ja-line" data-bad="">{info.auto.stopped}</p>}
      {info?.auto?.on && state !== 'cannot' && (
        <p className="ja-auto"><Clock aria-hidden="true" />{when}에 손님이 {info.auto.idleMin}분 넘게 없으면 저절로 업데이트해요{info.auto.inHours === false && info.newer && !staged ? ' · 낮에는 직원이 누를 때만' : ''}</p>
      )}
    </section>
  )
}

/**
 * 창이 화면보다 크면 통째로 줄인다 — 스크롤 없이(2026-12-24 사용자 「팝업으로 뜨면 스크롤 없이」). 가로로 눕힌 터치 화면처럼 낮은 화면에서 넘치던 것.
 * transform 은 자리(레이아웃)를 바꾸지 않으므로 offsetHeight 는 원래 크기 — 내용이 바뀌어도(업데이트 진행 등) 다시 잰다
 */
function useFitScale() {
  const [el, setEl] = useState<HTMLDivElement | null>(null)
  const [scale, setScale] = useState(1)
  useEffect(() => {
    if (!el) return
    const measure = () => {
      const next = Math.min(1, (window.innerHeight * 0.95) / el.offsetHeight, (window.innerWidth * 0.96) / el.offsetWidth)
      setScale((prev) => (Math.abs(prev - next) < 0.003 ? prev : next))
    }
    measure()
    const ro = new ResizeObserver(measure)
    ro.observe(el)
    window.addEventListener('resize', measure)
    return () => { ro.disconnect(); window.removeEventListener('resize', measure) }
  }, [el])
  return { ref: setEl, scale }
}

function AppPanel({ label, onClose, onSettings }: { label: string; onClose: () => void; onSettings?: () => void }) {
  const shell = getBoothShell()
  const u = useJimffUpdate()
  const { jimff, info, updating } = u
  const [touched, setTouched] = useState(0)
  // 손 안 대면 닫힌다(업데이트 중은 빼고)
  useEffect(() => {
    if (updating) return
    const t = window.setTimeout(onClose, IDLE_MS)
    return () => window.clearTimeout(t)
  }, [touched, updating, onClose])

  const { ref: fitRef, scale: fitScale } = useFitScale()
  return (
    <div className="ja-veil" role="dialog" aria-label="앱 관리" onPointerDown={() => setTouched((n) => n + 1)}>
      <div className="ja-panel" ref={fitRef} style={{ transform: `scale(${fitScale})` }}>
        <header>
          <h2><MonitorCog aria-hidden="true" />앱 관리 <small>{label}</small></h2>
          {!updating && <button type="button" className="ja-btn ja-btn--quiet" onClick={onClose}><X aria-hidden="true" />닫기</button>}
        </header>
        {!jimff ? (
          <p className="ja-line">브라우저에서 보는 중이에요 — 버전 확인 · 업데이트는 설치한 앱에서만 돼요.</p>
        ) : (
          <>
            <UpdateCard u={u} />
            <dl className="ja-facts">
              <div><dt>앱 버전</dt><dd>{info?.appVersion ?? '…'}</dd></div>
              <div><dt>화면 버전</dt><dd>{info ? buildLabel(info.build) : '…'}<small>{info?.build}</small></dd></div>
              <div><dt>최신</dt><dd>{info?.latest ? `${info.latest.appVersion ? `${info.latest.appVersion} · ` : ''}${buildLabel(info.latest.build)}` : info?.checkedAt ? '—' : '아직 확인 안 함'}{info?.latest && <small>{info.newer ? '새 버전 있음' : '지금이 최신'}</small>}</dd></div>
            </dl>
          </>
        )}
        {onSettings && (
          <button type="button" className="ja-btn ja-btn--gold ja-settings" disabled={updating} onClick={onSettings}>
            <Settings2 aria-hidden="true" /><span><b>설정</b><small>컷 수 · 시간 · 포즈 · 인화 · 카메라 · AI · 리모컨 · 소리 · 번호</small></span>
          </button>
        )}
        <div className="ja-actions ja-actions--quiet">
          <button type="button" className="ja-btn ja-btn--quiet" disabled={updating} onClick={() => { if (jimff) void jimff.reload(); else window.location.reload() }}><RefreshCw aria-hidden="true" />화면 새로고침</button>
          {jimff && <button type="button" className="ja-btn ja-btn--quiet" disabled={updating} onClick={() => { if (window.confirm('앱을 다시 켤까요?')) void jimff.restart() }}><RotateCcw aria-hidden="true" />앱 다시 시작</button>}
          {shell && <button type="button" className="ja-btn ja-btn--quiet" disabled={updating} onClick={() => { if (window.confirm('앱을 끌까요?')) void shell.quit() }}><Power aria-hidden="true" />앱 끄기</button>}
        </div>
        <p className="ja-foot">업데이트는 인터넷이 필요해요 · 바뀐 파일만 받아요 · 다 받으면 손님이 끝난 뒤 앱이 저절로 다시 켜져요</p>
      </div>
    </div>
  )
}
