'use client'

// 로봇 쇼 원격 조종 — 부스 쪽(2026-12-14). 평소에는 아무것도 안 하고, 한 번 켜 두면 이 기기가 기억해 새로고침해도 다시 붙는다.
//   켜기: 화면 왼쪽 위 구석을 2초 길게 누르거나 F2 → 코드 창 → 노트북에서 /remote 를 열고 코드를 넣는다(또는 QR).
//         주소로 바로 켜기 &remote=<코드 여덟 글자>. 끄기는 코드 창의 「원격 끄기」.
//   노트북이 붙어 있어도 부스 화면에는 아무 표시도 하지 않는다(촬영 화면이라).
import { Check, Laptop, Power, RefreshCw, X } from 'lucide-react'
import QRCode from 'qrcode'
import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { getBoothShell } from '@/lib/photobooth/booth-shell'
import { lockTouches, playInput } from '@/lib/booth/remote/input'
import { openBoothLink, type BoothLink } from '@/lib/booth/remote/link'
import { startMirror, type MirrorSender } from '@/lib/booth/remote/mirror-send'
import { cleanCode, newCode, showCode, type DeskMsg } from '@/lib/booth/remote/protocol'
import { getCtl, onReport, readReport, resetCtl, runShowAction, setCtl, setDeskAlive, subscribeCtl, type ShowCtl, type ShowState } from '@/lib/booth/remote/show-bus'
import './remote-booth.css'

const KEY = 'robot-show-remote'
const HOLD_MS = 2000
/** 왼쪽 위 길게 누르는 칸(px) */
const CORNER = 90
type Saved = { code: string; on: boolean }
function load(): Saved | null {
  const asked = cleanCode(new URLSearchParams(window.location.search).get('remote'))
  try {
    const s = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Saved | null
    const mine = s && cleanCode(s.code) ? { code: s.code, on: !!s.on } : null
    if (asked) { const next = { code: asked, on: true }; window.localStorage.setItem(KEY, JSON.stringify(next)); return next }
    return mine
  } catch { return asked ? { code: asked, on: true } : null }
}
const store = (s: Saved) => { try { window.localStorage.setItem(KEY, JSON.stringify(s)) } catch { /* 저장 못 하는 브라우저 — 이번 화면에서만 */ } }
/** 노트북에서 여는 주소 — 로봇 쇼 전용 주소에서는 짧게 /remote */
const deskUrl = () => `${window.location.origin}${/gwansang/.test(window.location.hostname) ? '/remote' : '/booth/remote'}`

export function RemoteBooth({ onInput }: { onInput: () => void }) {
  const [saved, setSaved] = useState<Saved | null>(load)
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const [desks, setDesks] = useState(0)
  const on = !!saved?.on
  const change = (s: Saved) => { store(s); setSaved(s) }
  const latest = useRef(saved)
  useEffect(() => { latest.current = saved })
  const openPanel = useCallback(() => {
    if (!latest.current?.on) { const next = { code: latest.current?.code ?? newCode(), on: true }; latest.current = next; store(next); setSaved(next) }
    setOpen(true)
  }, [])

  // 여는 손짓 — 왼쪽 위 길게 · F2. 화면을 덮는 칸을 두지 않아 아래 단추를 막지 않는다
  useEffect(() => {
    let t = 0, x0 = 0, y0 = 0
    const off = () => { window.clearTimeout(t); t = 0 }
    const down = (e: PointerEvent) => { if (!e.isTrusted || e.clientX > CORNER || e.clientY > CORNER) return; x0 = e.clientX; y0 = e.clientY; off(); t = window.setTimeout(openPanel, HOLD_MS) }
    const move = (e: PointerEvent) => { if (t && Math.hypot(e.clientX - x0, e.clientY - y0) > 30) off() }
    const key = (e: KeyboardEvent) => { if (e.key === 'F2') { e.preventDefault(); openPanel() } else if (e.key === 'Escape') setOpen(false) }
    window.addEventListener('pointerdown', down, true); window.addEventListener('pointermove', move, true)
    window.addEventListener('pointerup', off, true); window.addEventListener('pointercancel', off, true); window.addEventListener('keydown', key, true)
    return () => {
      off()
      window.removeEventListener('pointerdown', down, true); window.removeEventListener('pointermove', move, true)
      window.removeEventListener('pointerup', off, true); window.removeEventListener('pointercancel', off, true); window.removeEventListener('keydown', key, true)
    }
  }, [openPanel])

  const input = useRef(onInput)
  useEffect(() => { input.current = onInput })
  const code = on ? saved!.code : null
  useEffect(() => {
    if (!code) return
    let link: BoothLink | null = null
    let mirror: MirrorSender | null = null
    let version: string | null = null
    let count = 0, since = Date.now(), where = ''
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
        device: { hidden: document.hidden, online: navigator.onLine, shell: !!getBoothShell(), version, w: window.innerWidth, h: window.innerHeight, desks: count },
      }
    }
    let queued = 0
    const push = () => { if (!queued) queued = window.setTimeout(() => { queued = 0; if (count) link?.send({ k: 'state', s: state() }) }, 60) }
    const command = (name: string, arg: unknown): { ok: boolean; note?: string } => {
      if (name === 'ctl') { setCtl(arg as Partial<ShowCtl>); return { ok: true } }
      if (name === 'reload') { window.setTimeout(() => window.location.reload(), 150); return { ok: true } }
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
          const r = done.get(m.id) ?? command(m.name, m.arg)
          done.set(m.id, r)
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
      join: () => { window.setTimeout(() => { mir.snapshot(); push() }, 0) },
      message,
      peers: (n) => { count = n; setDesks(n); setDeskAlive(n > 0); push() },
      up: setUp,
    })
    const offs = [onReport(push), subscribeCtl(push), lockTouches(() => getCtl().lock)]
    const beat = window.setInterval(push, 2000)
    const fail = (e: ErrorEvent | PromiseRejectionEvent) => {
      const text = 'reason' in e ? String((e.reason as Error)?.message ?? e.reason) : e.message
      if (count && text && !/ResizeObserver/.test(text)) link?.send({ k: 'log', at: Date.now(), text: `화면 오류: ${text.slice(0, 160)}`, tone: 'warn' })
    }
    window.addEventListener('error', fail); window.addEventListener('unhandledrejection', fail)
    return () => {
      window.removeEventListener('error', fail); window.removeEventListener('unhandledrejection', fail)
      offs.forEach((f) => f()); window.clearInterval(beat); window.clearTimeout(queued)
      mir.close(); link?.close(); link = null
      resetCtl(); setDeskAlive(false); setDesks(0); setUp(false)
    }
  }, [code])

  // 노트북이 붙으면 코드 창은 2.5초 뒤 저절로 닫힌다
  useEffect(() => {
    if (!open || !desks) return
    const t = window.setTimeout(() => setOpen(false), 2500)
    return () => window.clearTimeout(t)
  }, [open, desks])

  const [qr, setQr] = useState<{ code: string; url: string } | null>(null)
  useEffect(() => {
    if (!open || !code) return
    let alive = true
    QRCode.toDataURL(`${deskUrl()}#${code}`, { width: 360, margin: 1 }).then((url) => { if (alive) setQr({ code, url }) }).catch(() => {})
    return () => { alive = false }
  }, [open, code])

  if (!open || !saved) return null
  return createPortal(
    <div className="rmb" data-remote-skip="" role="dialog" aria-modal="true" aria-label="원격 조종 연결">
      <div className="rmb-box">
        <button type="button" className="rmb-x" aria-label="닫기" onClick={() => setOpen(false)}><X size={26} /></button>
        <div className="rmb-main">
          <h2><Laptop size={26} />원격 조종 연결</h2>
          <ol>
            <li>노트북에서 <b>{deskUrl().replace(/^https?:\/\//, '')}</b> 을 여세요.</li>
            <li>아래 코드를 넣으세요.</li>
          </ol>
          <p className="rmb-code">{showCode(saved.code)}</p>
          <p className="rmb-state" data-ok={desks > 0 || undefined}>
            {desks > 0 ? <><Check size={20} />노트북이 연결됐어요. 이 창은 곧 닫혀요.</> : up ? '노트북을 기다리고 있어요' : '인터넷에 연결하는 중이에요'}
          </p>
        </div>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {qr?.code === code && <figure><img src={qr.url} alt="원격 화면 주소 QR" /><figcaption>휴대폰 · 태블릿은 QR로</figcaption></figure>}
        <div className="rmb-foot">
          <button type="button" onClick={() => change({ code: newCode(), on: true })}><RefreshCw size={18} />코드 바꾸기</button>
          <button type="button" onClick={() => { change({ code: saved.code, on: false }); setOpen(false) }}><Power size={18} />원격 끄기</button>
          <button type="button" data-go="" onClick={() => setOpen(false)}>닫기</button>
        </div>
      </div>
    </div>,
    document.body,
  )
}
