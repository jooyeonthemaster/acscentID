'use client'

// 로봇 쇼 원격 조종 — 부스 쪽(2026-12-14). 평소에는 아무것도 안 하고, 한 번 켜 두면 이 기기가 기억해 새로고침해도 다시 붙는다.
//   켜기: 부스 키보드 F2, 또는 화면 왼쪽 위 구석을 4초 길게 누르기 → 「원격 켜기」 → 코드 창 → 노트북에서 /remote 를 열고 코드를 넣는다(또는 QR).
//         주소로 바로 켜기 &remote=<코드 여덟 글자>. 끄기는 코드 창의 「원격 끄기」(두 번).
//   출연자 · 손님이 화면을 만지다 코드가 촬영되지 않게(검토 S5-05 · 06 · 07): 길게 누르기는 노트북이 붙어 있거나 잠가 두면 먹지 않고,
//   처음 켤 때는 코드 없이 먼저 묻고, 창은 저절로 닫히며, 노트북이 붙은 뒤에는 코드를 가린다. 코드는 하루짜리다.
//   노트북이 붙어 있어도 부스 화면에는 아무 표시도 하지 않는다(촬영 화면이라).
//   2026-12-15 사용자 「왼쪽 위 눌러서 코드 보는 게 작동 안 하는 것 같다 — 관리자 창에 코드가 뜨게」 → 관리자 창 홈의 「원격 조종」 칸(RemoteAdminPanel)에서도
//   켜기 · 코드 · QR · 코드 바꾸기 · 끄기. 관리자 창은 비밀번호를 거치니 코드를 가리지 않는다.
import { Check, Laptop, Power, RefreshCw, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { createPortal } from 'react-dom'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { lockTouches, playInput } from '@/lib/booth/remote/input'
import { openBoothLink, type BoothLink, type ByeWhy } from '@/lib/booth/remote/link'
import { startMirror, type MirrorSender } from '@/lib/booth/remote/mirror-send'
import { onScreen, screenState, screenStream, startScreen, stopScreen } from '@/lib/booth/remote/screen-send'
import { useHoldAutoUpdate } from '@/lib/photobooth/use-auto-update'
import { cleanCode, newCode, showCode, type DeskMsg } from '@/lib/booth/remote/protocol'
import { beatCtl, getCtl, getDropped, onReport, pushEvent, readEvents, readReport, restoreCtl, runShowAction, setCtl, setDeskAlive, startCtl, stopCtl, subscribeCtl, thumbs, useShowActions, useShowReport, type ShowCtl, type ShowState } from '@/lib/booth/remote/show-bus'
import './remote-booth.css'

const KEY = 'robot-show-remote'
const HOLD_MS = 4000
/** 왼쪽 위 길게 누르는 칸(px) */
const CORNER = 90
/** 코드가 사는 시간 — 촬영 하루. 부스 화면을 새로 열 때 본다 */
const CODE_MS = 20 * 3600_000
const BORN = Date.now()
/** made — 코드를 만든 때 */
type Saved = { code: string; on: boolean; made: number }
const fresh = (): Saved => ({ code: newCode(), on: true, made: Date.now() })
function load(): Saved | null {
  const url = new URL(window.location.href)
  const asked = cleanCode(url.searchParams.get('remote'))
  if (asked) {
    const next = { code: asked, on: true, made: Date.now() }
    store(next)
    // 주소에서 지운다 — 남겨 두면 「코드 바꾸기」 뒤 새로고침할 때 옛 코드로 돌아간다
    url.searchParams.delete('remote')
    window.history.replaceState(window.history.state, '', url)
    return next
  }
  try {
    const s = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Saved> | null
    if (!s || !cleanCode(s.code)) return null
    if (Date.now() - (s.made ?? 0) < CODE_MS) return { code: s.code!, on: !!s.on, made: s.made! }
    const next = { ...fresh(), on: !!s.on }
    store(next)
    return next
  } catch { return null }
}
const store = (s: Saved) => { try { window.localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* 저장 못 하는 브라우저 — 이번 화면에서만 */ } }
/** 노트북에서 여는 주소 — 로봇 쇼 전용 주소에서는 짧게 /remote */
const deskUrl = () => `${window.location.origin}${/gwansang/.test(window.location.hostname) ? '/remote' : '/booth/remote'}`

/** 관리자 창이 읽는 지금 상태 — RemoteBooth 가 걸어 둔다 */
type RemoteSnap = { saved: Saved | null; desks: number; up: boolean; change: ((s: Saved, why?: ByeWhy) => void) | null }
let remoteSnap: RemoteSnap = { saved: null, desks: 0, up: false, change: null }
const remoteSubs = new Set<() => void>()
const publishRemote = (s: RemoteSnap) => { remoteSnap = s; remoteSubs.forEach((f) => f()) }
const useRemoteSnap = () => useSyncExternalStore((f) => { remoteSubs.add(f); return () => { remoteSubs.delete(f) } }, () => remoteSnap, () => remoteSnap)
/** 관리자 창 홈 칸의 한 줄 요약 */
export function useRemoteSummary(): { sub: string; on: boolean } {
  const { saved, desks, up } = useRemoteSnap()
  if (!saved?.on) return { sub: '꺼져 있어요 · 누르면 켜고 코드를 보여 줘요', on: false }
  return { sub: `코드 ${showCode(saved.code)} · ${desks ? `노트북 ${desks}대 연결됨` : up ? '노트북을 기다리는 중' : '인터넷에 연결하는 중'}`, on: true }
}

/** 관리자 창 「원격 조종」 화면 — 켜기 · 코드 · 주소 · QR · 코드 바꾸기 · 끄기 */
export function RemoteAdminPanel() {
  const { saved, desks, up, change } = useRemoteSnap()
  const on = !!saved?.on
  const [armed, setArmed] = useState<'code' | 'off' | null>(null)
  useEffect(() => { if (!armed) return; const t = window.setTimeout(() => setArmed(null), 3000); return () => window.clearTimeout(t) }, [armed])
  const twice = (key: 'code' | 'off', run: () => void) => { if (armed !== key) { setArmed(key); return } setArmed(null); run() }
  const [qr, setQr] = useState<{ code: string; url: string } | null>(null)
  const code = on ? saved!.code : null
  useEffect(() => {
    if (!code) return
    let alive = true
    QRCode.toDataURL(`${deskUrl()}#${code}`, { width: 360, margin: 1 }).then((url) => { if (alive) setQr({ code, url }) }).catch(() => {})
    return () => { alive = false }
  }, [code])
  if (!change) return <p className="bad-error" role="alert">원격 조종을 쓸 수 없는 화면이에요. 손님 화면으로 돌아가 다시 열어 주세요.</p>
  if (!on || !saved) {
    return (
      <div className="rma">
        <p className="rma-lead">노트북으로 이 부스 화면을 보면서 진행할 수 있어요. 켜면 코드가 나와요.</p>
        <button type="button" className="rt-btn rt-btn--primary rma-on" onClick={() => change(saved ? { ...saved, on: true } : fresh())}><Power size={20} aria-hidden="true" /> 원격 켜기</button>
      </div>
    )
  }
  return (
    <div className="rma">
      <div className="rma-main">
        <ol className="rma-steps">
          <li>노트북에서 <b>{deskUrl().replace(/^https?:\/\//, '')}</b> 을 여세요.</li>
          <li>아래 코드를 넣으세요.</li>
        </ol>
        <p className="rma-code" aria-label="부스 코드">{showCode(saved.code)}</p>
        <p className="rma-state" data-on={desks > 0 || undefined}>{desks ? <><Check size={20} aria-hidden="true" /> 노트북 {desks}대가 연결돼 있어요</> : up ? '노트북을 기다리고 있어요' : '인터넷에 연결하는 중이에요'}</p>
        <div className="rma-foot">
          <button type="button" className="rt-btn" data-armed={armed === 'code' || undefined} onClick={() => twice('code', () => change(fresh(), 'code'))}><RefreshCw size={18} aria-hidden="true" /> {armed === 'code' ? '한 번 더 누르면 바꿔요' : '코드 바꾸기'}</button>
          <button type="button" className="rt-btn rt-btn--danger" data-armed={armed === 'off' || undefined} onClick={() => twice('off', () => change({ ...saved, on: false }, 'off'))}><Power size={18} aria-hidden="true" /> {armed === 'off' ? '한 번 더 누르면 꺼요' : '원격 끄기'}</button>
        </div>
        <p className="rma-note">코드는 하루가 지나면 바뀌어요. 이 기기가 기억해서, 앱을 다시 켜도 같은 코드로 다시 붙어요.</p>
      </div>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {qr?.code === code && <figure className="rma-qr"><img src={qr.url} alt="원격 화면 주소 QR" /><figcaption>휴대폰 · 태블릿은 QR로</figcaption></figure>}
    </div>
  )
}

export function RemoteBooth({ onInput }: { onInput: () => void }) {
  const [saved, setSaved] = useState<Saved | null>(load)
  /** 코드 창 — ask: 원격을 켤지 묻기 · code: 코드 */
  const [open, setOpen] = useState<null | 'ask' | 'code'>(null)
  /** 두 번 눌러야 하는 단추 · 노트북이 붙어 있을 때 코드 보이기 */
  const [armed, setArmed] = useState<'code' | 'off' | null>(null)
  const [bare, setBare] = useState(false)
  const [up, setUp] = useState(false)
  const [desks, setDesks] = useState(0)
  const on = !!saved?.on
  const change = (s: Saved) => { store(s); setSaved(s) }
  const latest = useRef({ saved, desks })
  useEffect(() => { latest.current = { saved, desks } })
  const show = useCallback((on: boolean) => {
    setArmed(null); setBare(false)
    setOpen(on ? (latest.current.saved?.on ? 'code' : 'ask') : null)
  }, [])

  // 여는 손짓 — 왼쪽 위 길게 · F2. 화면을 덮는 칸을 두지 않아 아래 단추를 막지 않는다
  useEffect(() => {
    let t = 0, x0 = 0, y0 = 0
    const off = () => { window.clearTimeout(t); t = 0 }
    const down = (e: PointerEvent) => {
      if (!e.isTrusted || e.clientX > CORNER || e.clientY > CORNER || latest.current.desks || getCtl().lock) return
      x0 = e.clientX; y0 = e.clientY; off(); t = window.setTimeout(() => { if (!latest.current.desks && !getCtl().lock) show(true) }, HOLD_MS)
    }
    const move = (e: PointerEvent) => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 30) off() }
    const key = (e: KeyboardEvent) => { if (e.key === 'F2') { e.preventDefault(); show(true) } else if (e.key === 'Escape') show(false) }
    window.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', off, true); window.addEventListener('pointercancel', off, true); window.addEventListener('keydown', key, true)
    return () => {
      off()
      window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', off, true); window.removeEventListener('pointercancel', off, true); window.removeEventListener('keydown', key, true)
    }
  }, [show])

  useShowReport('panel', open === 'code')
  // 노트북에 실제 화면을 보내는 동안(녹화 중일 수 있다)은 새 배포 새로고침을 미룬다 — 새로고침하면 화면 보내기가 끊긴다
  useHoldAutoUpdate(useSyncExternalStore(onScreen, () => screenState().on, () => false))
  useShowActions({ closePanel: () => show(false) })

  const input = useRef(onInput)
  useEffect(() => { input.current = onInput })
  const code = on ? saved!.code : null
  const why = useRef<ByeWhy | undefined>(undefined)
  // 관리자 창(RemoteAdminPanel)에 지금 상태와 바꾸는 길을 건다
  useEffect(() => {
    publishRemote({ saved, desks, up, change: (s, w) => { if (w) why.current = w; change(s) } })
    // change 는 렌더마다 새로 만들지만 하는 일은 같다(저장 + 상태)
  }, [saved, desks, up])
  useEffect(() => () => publishRemote({ saved: null, desks: 0, up: false, change: null }), [])
  useEffect(() => {
    if (!code) return
    let link: BoothLink | null = null
    let mirror: MirrorSender | null = null
    let version: string | null = null
    let count = 0, since = Date.now(), where = ''
    const sentThumbs = new Set<number>()
    startCtl()
    const done = new Map<string, { ok: boolean; note?: string }>()
    fetch('/api/photobooth/version', { cache: 'no-store' }).then((r) => r.json()).then((v) => { version = v.version ?? null }).catch(() => {})

    const state = (): ShowState => {
      const r = readReport()
      const at = `${r.step}${r.kind}${r.standby}`
      if (at !== where) { where = at; since = Date.now() }
      return {
        step: r.step ?? 'lobby', kind: r.kind ?? null, standby: !!r.standby, admin: !!r.admin, since, now: Date.now(),
        voice: r.voice ?? { key: null, text: null, talking: false, paused: false, blocked: false },
        capture: r.capture ?? null, making: r.making ?? null, result: r.result ?? null, history: r.history ?? [], ctl: getCtl(),
        dropped: getDropped(), panel: !!r.panel, events: readEvents(),
        device: { born: BORN, hidden: document.hidden, online: navigator.onLine, shell: !!getBoothShell(), version, w: window.innerWidth, h: window.innerHeight, desks: count },
        screen: screenState(),
      }
    }
    let queued = 0
    const push = () => { if (!queued) queued = window.setTimeout(() => { queued = 0; if (count) { link?.send({ k: 'state', s: state() }); pictures() } }, 60) }
    /** 지난 결과의 작은 사진 — 새것만 */
    const pictures = (all = false) => { for (const [id, data] of thumbs) if (all || !sentThumbs.has(id)) { sentThumbs.add(id); link?.send({ k: 'thumb', id, data }) } }
    const command = (name: string, arg: unknown): { ok: boolean; note?: string } => {
      if (name === 'ctl') { setCtl(arg as Partial<ShowCtl>); return { ok: true } }
      if (name === 'restore') { restoreCtl(arg === true); return { ok: true } }
      if (name === 'reload') { window.setTimeout(() => window.location.reload(), 150); return { ok: true } }
      // 실제 화면 보내기(노트북 녹화) — 켜는 데 실패하면 상태의 screen.error 로 알린다
      if (name === 'screen') { if (arg === true) void startScreen(); else stopScreen(); return { ok: true } }
      return runShowAction(name, arg)
    }
    const message = (m: DeskMsg, from: string) => {
      try {
        if (m.k === 'ping') { link?.send({ k: 'pong', t: m.t, desks: count }, from); return }
        if (m.k === 'snap?') { mirror?.snapshot(); push(); return }
        if (m.k === 'css?') { mirror?.css(from); return }
        input.current()
        if (m.k === 'cmd') {
          // 답이 늦으면 노트북이 같은 번호로 다시 보낸다 — 두 번 하지 않는다
          const before = done.get(m.id), r = before ?? command(m.name, m.arg)
          done.set(m.id, r)
          // 노트북이 여럿이면 남이 한 일을 나머지 노트북 기록에(검토 S5-14)
          if (!before && r.ok && count > 1) link?.send({ k: 'log', at: Date.now(), text: `다른 노트북: ${doing(m.name, m.arg)}` }, undefined, from)
          if (done.size > 60) done.delete(done.keys().next().value!)
          link?.send({ k: 'ack', id: m.id, ...r }, from)
          push()
          return
        }
        playInput(m)
      } catch (e) {
        // 원격 쪽 잘못이 부스 화면을 멈추지 않게
        console.warn('[remote]', e instanceof Error ? e.message : e)
      }
    }
    // 화면 복제기가 먼저 — 첫 노트북이 붙는 순간 카메라 흐름과 사진첩이 있어야 한다
    const mir = mirror = startMirror({ send: (msg, to) => link?.send(msg, to), active: () => count > 0, relayed: () => link?.relayed() ?? false, busy: () => link?.busy() ?? false })
    link = openBoothLink(code, {
      stream: () => mir.stream(),
      screen: screenStream,
      join: () => { window.setTimeout(() => { mir.snapshot(); push(); pictures(true) }, 0) },
      message,
      peers: (n, seen) => { if (n > count && n > 1) pushEvent(`노트북이 하나 더 연결됐어요 · ${n}대`, true); count = n; setDesks(n); setDeskAlive(n > 0, seen); push() },
      up: setUp,
    })
    // 화면 보내기를 켜고 끄면 실을 흐름이 바뀌니 노트북마다 연결을 새로 건다
    let sentScreen: string | null = null
    const screenChanged = () => { const id = screenState().id; if (id !== sentScreen) { sentScreen = id; link?.recall() } push() }
    // 노트북이 모두 떠나고 1분이면 화면 보내기를 끈다(아무도 안 받는데 부스가 계속 화면을 줄이지 않게)
    let alone = 0
    const offs = [onReport(push), subscribeCtl(push), lockTouches(() => getCtl().lock), onScreen(screenChanged)]
    const beat = window.setInterval(() => {
      push(); beatCtl()
      alone = count ? 0 : alone || Date.now()
      if (alone && Date.now() - alone > 60_000 && screenState().on) stopScreen()
    }, 2000)
    const fail = (e: ErrorEvent | PromiseRejectionEvent) => {
      const text = 'reason' in e ? String((e.reason as Error)?.message ?? e.reason) : e.message
      if (count && text && !/ResizeObserver/.test(text)) link?.send({ k: 'log', at: Date.now(), text: `화면 오류: ${text.slice(0, 160)}`, tone: 'warn' })
    }
    window.addEventListener('error', fail); window.addEventListener('unhandledrejection', fail)
    return () => {
      window.removeEventListener('error', fail); window.removeEventListener('unhandledrejection', fail)
      offs.forEach((f) => f()); window.clearInterval(beat); window.clearTimeout(queued)
      stopScreen()
      mir.close(); link?.close(why.current); link = null; why.current = undefined
      stopCtl(); setDesks(0); setUp(false)
    }
  }, [code])

  // 저절로 닫기 — 노트북이 막 붙었으면 2.5초, 묻는 창은 10초, 그 밖은 30초(코드가 촬영 화면에 남지 않게)
  const paired = desks > 0
  useEffect(() => {
    if (!open) return
    const t = window.setTimeout(() => show(false), open === 'ask' ? 10_000 : 30_000)
    return () => window.clearTimeout(t)
  }, [open, show, armed, bare])
  const wasPaired = useRef(false)
  useEffect(() => {
    const just = paired && !wasPaired.current
    wasPaired.current = paired
    if (!just || !open) return
    const t = window.setTimeout(() => show(false), 2500)
    return () => window.clearTimeout(t)
    // 창을 연 때가 아니라 노트북이 붙은 때에만
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paired])
  useEffect(() => { if (!armed) return; const t = window.setTimeout(() => setArmed(null), 3000); return () => window.clearTimeout(t) }, [armed])
  const twice = (key: 'code' | 'off', run: () => void) => { if (armed !== key) { setArmed(key); return } setArmed(null); why.current = key; run() }

  const [qr, setQr] = useState<{ code: string; url: string } | null>(null)
  useEffect(() => {
    if (!open || !code) return
    let alive = true
    QRCode.toDataURL(`${deskUrl()}#${code}`, { width: 360, margin: 1 }).then((url) => { if (alive) setQr({ code, url }) }).catch(() => {})
    return () => { alive = false }
  }, [open, code])

  if (!open) return null
  const hidden = paired && !bare
  return createPortal(
    <div className="rmb" data-remote-own="" role="dialog" aria-modal="true" aria-label="원격 조종 연결">
      {open === 'ask' || !saved ? (
        <div className="rmb-box rmb-ask">
          <h2><Laptop size={26} />원격 조종을 켤까요?</h2>
          <p>노트북으로 이 화면을 보면서 진행할 수 있어요. 진행 요원만 켜 주세요.</p>
          <div className="rmb-foot">
            <button type="button" onClick={() => { change(saved ? { ...saved, on: true } : fresh()); setOpen('code') }}>원격 켜기</button>
            <button type="button" data-go="" onClick={() => show(false)}>닫기</button>
          </div>
        </div>
      ) : (
        <div className="rmb-box">
          <button type="button" className="rmb-x" aria-label="닫기" onClick={() => show(false)}><X size={26} /></button>
          <div className="rmb-main">
            <h2><Laptop size={26} />원격 조종 연결</h2>
            {hidden ? <p className="rmb-on"><Check size={24} />노트북 {desks}대가 연결돼 있어요</p> : (
              <>
                <ol>
                  <li>노트북에서 <b>{deskUrl().replace(/^https?:\/\//, '')}</b> 을 여세요.</li>
                  <li>아래 코드를 넣으세요.</li>
                </ol>
                <p className="rmb-code">{showCode(saved.code)}</p>
                <p className="rmb-state">{up ? '노트북을 기다리고 있어요' : '인터넷에 연결하는 중이에요'}</p>
              </>
            )}
          </div>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {!hidden && qr?.code === code && <figure><img src={qr.url} alt="원격 화면 주소 QR" /><figcaption>휴대폰 · 태블릿은 QR로</figcaption></figure>}
          <div className="rmb-foot">
            {hidden && <button type="button" onClick={() => setBare(true)}>코드 보기</button>}
            <button type="button" data-armed={armed === 'code' || undefined} onClick={() => twice('code', () => change(fresh()))}><RefreshCw size={18} />{armed === 'code' ? '한 번 더 누르면 바꿔요' : '코드 바꾸기'}</button>
            <button type="button" data-armed={armed === 'off' || undefined} onClick={() => twice('off', () => { change({ ...saved, on: false }); show(false) })}><Power size={18} />{armed === 'off' ? '한 번 더 누르면 꺼요' : '원격 끄기'}</button>
            <button type="button" data-go="" onClick={() => show(false)}>닫기</button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  )
}

/** 다른 노트북 기록에 남길 말 */
const KIND_NAME: Record<string, string> = { face: '관상', palm: '손금', idol: '아이돌', later: '시대여행' }
const DOING: Record<string, string> = { shoot: '찍기', halt: '세기 멈추기', reveal: '결과 공개', toggle: '멈춤 · 재생', next: '다음 장', prev: '앞 장', slide: '장 고르기', replay: '처음부터 읽기', print: '인쇄', lobby: '첫 화면으로', standby: '대기화면으로', wake: '대기화면 깨우기', retake: '다시 찍기', retry: '다시 만들기', skipAi: 'AI 사진 없이 결과', say: '로봇 말', past: '지난 결과 보기', born: '태어난 해', reload: '부스 새로고침', restore: '풀린 설정 고르기', closePanel: '코드 창 닫기', screen: '화면 녹화' }
const CTL_NAME: Record<keyof ShowCtl, string> = { autoShoot: '바로 찍기', autoReveal: '바로 공개', autoPrint: '바로 인쇄', autoStandby: '저절로 대기화면', lock: '터치 잠금', cover: '화면 가리기', mute: '모든 소리 끄기', voice: '로봇 목소리 크기', bgm: '배경음악 크기', note: '글 띄우기' }
function doing(name: string, arg: unknown): string {
  if (name === 'start') return `${KIND_NAME[(arg as { kind: string }).kind] ?? ''} 시작`
  if (name === 'ctl') return Object.entries(arg as Partial<ShowCtl>).map(([k, v]) => `${CTL_NAME[k as keyof ShowCtl]}${typeof v === 'boolean' ? (v ? ' 켬' : ' 끔') : v === '' ? ' 내림' : ''}`).join(' · ')
  return DOING[name] ?? name
}
