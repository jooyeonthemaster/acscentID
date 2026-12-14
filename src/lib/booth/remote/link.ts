'use client'

// 원격 조종 통신 — 짝 맞추기 · 신호는 Supabase Realtime 방송(채널 이름에 코드), 화면 · 카메라 · 단추는 WebRTC 로 기기끼리 바로.
//   현장 망이 기기끼리 막으면 직접 연결이 열릴 때까지(또는 끝내) Supabase 로 중계한다 — 조금 느리고 카메라가 띄엄띄엄일 뿐 똑같이 쓴다.
//   부스가 늘 먼저 연결을 건다(카메라 화면을 보내는 쪽). 노트북은 여러 대 붙을 수 있다.
import { RealtimeClient, type RealtimeChannel } from '@supabase/supabase-js'
import { DESK_GONE_MS, type BoothMsg, type DeskMsg } from './protocol'

const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]
/** 한 번에 보내는 글 길이 — 직접 연결 60KB, 중계 150KB(실측 30만 자까지 통과) */
const DC_PART = 60_000
const RELAY_PART = 150_000
const rid = () => Math.random().toString(36).slice(2, 10)

type Wire = { to: string; from: string; t: 'hi' | 'boot' | 'bye' | 'sdp' | 'ice' | 'm' | 'p'; d?: unknown; g?: number }

/** 연결마다 따로 — 한 클라이언트는 같은 이름의 채널을 하나만 들고 있어, 닫는 중인 채널을 다시 받아 조용히 먹통이 된다.
 *  로그인 쿠키와 무관한 손님 연결이라 사이트 로그인 상태를 건드리지 않는다 */
function supa() {
  return new RealtimeClient(`${process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/^http/, 'ws')}/realtime/v1`, { params: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
}

/** 긴 글을 나눠 보내고 다시 잇는다 */
function splitter(max: number, send: (text: string) => void) {
  return (text: string) => {
    if (text.length <= max) { send(text); return }
    const id = rid(), n = Math.ceil(text.length / max)
    for (let i = 0; i < n; i++) send(JSON.stringify({ $: id, i, n, d: text.slice(i * max, (i + 1) * max) }))
  }
}
function joiner(done: (msg: unknown) => void) {
  const parts = new Map<string, { got: number; list: string[] }>()
  return (text: string) => {
    let msg: unknown
    try { msg = JSON.parse(text) } catch { return }
    const p = msg as { $?: string; i: number; n: number; d: string }
    if (!p || typeof p !== 'object' || !p.$) { done(msg); return }
    const box = parts.get(p.$) ?? { got: 0, list: [] }
    if (box.list[p.i] === undefined) { box.list[p.i] = p.d; box.got++ }
    parts.set(p.$, box)
    if (box.got < p.n) { if (parts.size > 40) parts.delete(parts.keys().next().value!); return }
    parts.delete(p.$)
    try { done(JSON.parse(box.list.join(''))) } catch { /* 깨진 글 */ }
  }
}

/** 채널 하나 — 끊기면 저절로 다시 붙는다 */
function openChannel(code: string, me: string, onWire: (w: Wire) => void, onUp: (up: boolean) => void) {
  const sb = supa()
  let ch: RealtimeChannel | null = null
  let closed = false, timer = 0, up = false
  const set = (v: boolean) => { if (v !== up) { up = v; onUp(v) } }
  const join = () => {
    if (closed) return
    const mine = sb.channel(`booth-remote-${code}`, { config: { broadcast: { self: false, ack: false } } })
    ch = mine
    mine.on('broadcast', { event: 'w' }, ({ payload }) => { const w = payload as Wire; if (w && w.from !== me && (w.to === me || w.to === '*' || w.to === role)) onWire(w) })
    mine.subscribe((status) => {
      if (closed || ch !== mine) return
      if (status === 'SUBSCRIBED') { set(true); return }
      set(false)
      window.clearTimeout(timer)
      timer = window.setTimeout(() => { void sb.removeChannel(mine).finally(join) }, 2000)
    })
  }
  const role = me.startsWith('booth') ? 'booth' : 'desk'
  join()
  return {
    send(w: Omit<Wire, 'from'>) { if (up && ch) void ch.send({ type: 'broadcast', event: 'w', payload: { ...w, from: me } }) },
    close() { closed = true; window.clearTimeout(timer); ch = null; void sb.removeAllChannels().finally(() => sb.disconnect()) },
  }
}

/** 화면이 가려져도 느려지지 않는 1초 시계 — 노트북에서 다른 탭을 봐도 연결이 안 끊기게 */
export function steadyTimer(ms: number, tick: () => void): () => void {
  try {
    const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${ms})`], { type: 'text/javascript' }))
    const w = new Worker(url)
    w.onmessage = tick
    return () => { w.terminate(); URL.revokeObjectURL(url) }
  } catch { const id = window.setInterval(tick, ms); return () => window.clearInterval(id) }
}

// ───────── 부스 쪽 ─────────
interface Peer { id: string; seen: number; gen: number; pc: RTCPeerConnection | null; dc: RTCDataChannel | null; direct: boolean; retryAt: number; wait: RTCIceCandidateInit[]; out: (text: string) => void; relay: (text: string) => void; in: (text: string) => void }
export interface BoothLink {
  send: (msg: BoothMsg, to?: string) => void
  /** 직접 연결이 안 된 노트북이 있나 — 카메라를 낱장으로 보내야 한다 */
  relayed: () => boolean
  count: () => number
  /** 밀린 글이 너무 많나(느린 망) — 화면 복제를 한 박자 쉰다 */
  busy: () => boolean
  close: () => void
}
export function openBoothLink(code: string, on: {
  stream: () => MediaStream | null
  join: (id: string) => void
  message: (msg: DeskMsg, from: string) => void
  /** 붙어 있는 노트북 수가 바뀔 때 */
  peers: (n: number) => void
  up: (up: boolean) => void
}): BoothLink {
  const me = `booth-${rid()}`
  const peers = new Map<string, Peer>()
  const wire = openChannel(code, me, (w) => {
    if (w.t === 'hi') { touch(w.from); return }
    const p = peers.get(w.from)
    if (w.t === 'bye') { if (p) drop(p); return }
    if (!p) { if (w.t === 'm' || w.t === 'p') touch(w.from); return }
    p.seen = Date.now()
    if (w.t === 'm') p.in(w.d as string)
    else if (w.t === 'sdp' && w.g === p.gen && p.pc) {
      const pc = p.pc
      pc.setRemoteDescription(w.d as RTCSessionDescriptionInit).then(() => { for (const c of p.wait.splice(0)) pc.addIceCandidate(c).catch(() => {}) }).catch(() => {})
    } else if (w.t === 'ice' && w.g === p.gen && p.pc) {
      if (p.pc.remoteDescription) p.pc.addIceCandidate(w.d as RTCIceCandidateInit).catch(() => {}); else p.wait.push(w.d as RTCIceCandidateInit)
    }
  }, (up) => { on.up(up); if (up) wire.send({ to: 'desk', t: 'boot' }) })

  const touch = (id: string) => {
    const old = peers.get(id)
    if (old) { old.seen = Date.now(); wire.send({ to: id, t: 'hi' }); return }
    const relay = splitter(RELAY_PART, (d) => wire.send({ to: id, t: 'm', d }))
    const p: Peer = { id, seen: Date.now(), gen: 0, pc: null, dc: null, direct: false, retryAt: 0, wait: [], relay, out: relay, in: joiner((m) => { p.seen = Date.now(); on.message(m as DeskMsg, id) }) }
    peers.set(id, p)
    wire.send({ to: id, t: 'hi' })
    on.peers(peers.size)
    on.join(id)
    call(p)
  }
  const hang = (p: Peer) => { const pc = p.pc; p.pc = null; p.dc = null; p.direct = false; p.out = p.relay; p.wait = []; pc?.close() }
  const drop = (p: Peer) => { hang(p); peers.delete(p.id); on.peers(peers.size) }
  /** 직접 연결 걸기 — 안 열리면 15초 뒤 다시(그동안은 중계) */
  const call = (p: Peer) => {
    hang(p)
    p.retryAt = Date.now() + 15_000
    if (typeof RTCPeerConnection === 'undefined') { p.retryAt = Infinity; return }
    const g = ++p.gen
    const pc = new RTCPeerConnection({ iceServers: ICE })
    p.pc = pc
    const stream = on.stream()
    stream?.getVideoTracks().forEach((t) => pc.addTrack(t, stream))
    const dc = pc.createDataChannel('m', { ordered: true })
    p.dc = dc
    dc.onopen = () => {
      if (p.pc !== pc) return
      p.direct = true; p.out = splitter(DC_PART, (d) => { if (dc.readyState === 'open') dc.send(d) })
      on.join(p.id)
    }
    dc.onmessage = (e) => p.in(e.data as string)
    const lost = () => { if (p.pc === pc && p.direct) { hang(p); p.retryAt = Date.now() + 3000; on.join(p.id) } }
    dc.onclose = lost
    pc.onicecandidate = (e) => { if (e.candidate) wire.send({ to: p.id, t: 'ice', g, d: e.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') lost() }
    pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => { if (p.pc === pc) wire.send({ to: p.id, t: 'sdp', g, d: pc.localDescription!.toJSON() }) }).catch(() => {})
  }
  const stop = steadyTimer(1000, () => {
    for (const p of [...peers.values()]) {
      if (Date.now() - p.seen > DESK_GONE_MS) drop(p)
      else if (!p.direct && Date.now() > p.retryAt) call(p)
    }
  })
  const bye = () => wire.send({ to: 'desk', t: 'bye' })
  window.addEventListener('pagehide', bye)
  return {
    send(msg, to) {
      const text = JSON.stringify(msg)
      for (const p of peers.values()) if (!to || p.id === to) p.out(text)
    },
    relayed: () => [...peers.values()].some((p) => !p.direct),
    count: () => peers.size,
    busy: () => [...peers.values()].some((p) => p.direct && (p.dc?.bufferedAmount ?? 0) > 4_000_000),
    close() { stop(); window.removeEventListener('pagehide', bye); bye(); for (const p of [...peers.values()]) hang(p); peers.clear(); window.setTimeout(() => wire.close(), 200) },
  }
}

// ───────── 노트북 쪽 ─────────
export type DeskStatus = 'joining' | 'searching' | 'relay' | 'direct' | 'lost'
export interface DeskLink { send: (msg: DeskMsg) => void; close: () => void }
export function openDeskLink(code: string, on: {
  message: (msg: BoothMsg) => void
  stream: (s: MediaStream | null) => void
  status: (s: DeskStatus, rtt: number | null) => void
  /** 같은 코드로 열린 부스 화면이 둘 이상 */
  twin: (on: boolean) => void
}): DeskLink {
  const me = `desk-${rid()}`
  let booth: string | null = null, heard = 0, everHeard = false
  let pc: RTCPeerConnection | null = null, dc: RTCDataChannel | null = null, gen = 0, wait: RTCIceCandidateInit[] = []
  let up = false, rtt: number | null = null, twinAt = 0
  const direct = () => dc?.readyState === 'open'
  const tell = () => on.status(!up ? (everHeard ? 'lost' : 'joining') : !booth || Date.now() - heard > 5000 ? (everHeard ? 'lost' : 'searching') : direct() ? 'direct' : 'relay', rtt)
  const take = joiner((m) => {
    heard = Date.now(); everHeard = true
    const msg = m as BoothMsg
    if (msg.k === 'pong') { rtt = Date.now() - msg.t; tell(); return }
    on.message(msg)
  })
  const relay = splitter(RELAY_PART, (d) => wire.send({ to: booth ?? 'booth', t: 'm', d }))
  const hang = () => { const old = pc; pc = null; dc = null; wait = []; old?.close(); on.stream(null) }
  const wire = openChannel(code, me, (w) => {
    if (w.from !== booth) {
      // 처음 만난 부스 · 새로고침한 부스(새 번호)로 옮긴다. 지금 부스가 살아 있는데 다른 화면이 또 답하면 알려만 준다
      if (w.t !== 'hi' && w.t !== 'boot') return
      if (booth && Date.now() - heard < 4000) { twinAt = Date.now(); on.twin(true); return }
      booth = w.from; hang(); heard = Date.now(); everHeard = true
      if (w.t === 'boot') wire.send({ to: booth, t: 'hi' })
      tell()
      return
    }
    if (w.t === 'bye') { heard = 0; booth = null; hang(); tell(); return }
    heard = Date.now()
    if (w.t === 'm') take(w.d as string)
    else if (w.t === 'sdp') {
      hang()
      if (typeof RTCPeerConnection === 'undefined') return
      const g = (gen = w.g ?? 0), mine = new RTCPeerConnection({ iceServers: ICE })
      pc = mine
      mine.ontrack = (e) => on.stream(e.streams[0] ?? new MediaStream([e.track]))
      mine.ondatachannel = (e) => { dc = e.channel; dc.onmessage = (ev) => take(ev.data as string); dc.onopen = tell; dc.onclose = tell; tell() }
      mine.onicecandidate = (e) => { if (e.candidate && booth) wire.send({ to: booth, t: 'ice', g, d: e.candidate.toJSON() }) }
      mine.onconnectionstatechange = tell
      mine.setRemoteDescription(w.d as RTCSessionDescriptionInit)
        .then(() => mine.createAnswer()).then((a) => mine.setLocalDescription(a))
        .then(() => { if (pc !== mine || !booth) return; wire.send({ to: booth, t: 'sdp', g, d: mine.localDescription!.toJSON() }); for (const c of wait.splice(0)) mine.addIceCandidate(c).catch(() => {}) })
        .catch(() => {})
    } else if (w.t === 'ice' && w.g === gen && pc) {
      if (pc.remoteDescription) pc.addIceCandidate(w.d as RTCIceCandidateInit).catch(() => {}); else wait.push(w.d as RTCIceCandidateInit)
    }
  }, (v) => { up = v; if (v) wire.send({ to: 'booth', t: 'hi' }); tell() })
  const send = (msg: DeskMsg) => { const text = JSON.stringify(msg); if (direct()) dc!.send(text); else if (booth) relay(text) }
  const stop = steadyTimer(1000, () => {
    if (!booth || Date.now() - heard > 4000) { if (booth && Date.now() - heard > 8000) { booth = null; hang() } wire.send({ to: 'booth', t: 'hi' }) }
    if (booth) send({ k: 'ping', t: Date.now() })
    if (twinAt && Date.now() - twinAt > 6000) { twinAt = 0; on.twin(false) }
    tell()
  })
  const bye = () => { if (booth) wire.send({ to: booth, t: 'bye' }) }
  window.addEventListener('pagehide', bye)
  tell()
  return { send, close() { stop(); window.removeEventListener('pagehide', bye); bye(); hang(); window.setTimeout(() => wire.close(), 200) } }
}
