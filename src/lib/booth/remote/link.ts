'use client'

// 원격 조종 통신 — 짝 맞추기 · 신호는 Supabase Realtime 방송(채널 이름에 코드), 화면 · 카메라 · 단추는 WebRTC 로 기기끼리 바로.
//   현장 망이 기기끼리 막으면 직접 연결이 열릴 때까지(또는 끝내) Supabase 로 중계한다 — 조금 느리고 카메라가 띄엄띄엄일 뿐 똑같이 쓴다.
//   부스가 늘 먼저 연결을 건다(카메라 화면을 보내는 쪽). 노트북은 여러 대 붙을 수 있다.
import { RealtimeClient, type RealtimeChannel } from '@supabase/supabase-js'
import { DESK_GONE_MS, type BoothMsg, type DeskMsg } from './protocol'

/** 부스 화면(녹화용) 보내는 영상 형식 */
const SCREEN_CODEC = (typeof location !== 'undefined' && new URLSearchParams(location.search).get('screenCodec')) || 'VP8'

const ICE: RTCIceServer[] = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun.cloudflare.com:3478'] }]
/** 한 번에 보내는 글 길이 — 직접 연결 60KB, 중계 150KB(실측 30만 자까지 통과) */
const DC_PART = 60_000
const RELAY_PART = 150_000
const rid = () => Math.random().toString(36).slice(2, 10)

type Wire = { to: string; from: string; t: 'hi' | 'boot' | 'bye' | 'sdp' | 'ice' | 'm' | 'p'; d?: unknown; g?: number }

/** 연결마다 따로 — 한 클라이언트는 같은 이름의 채널을 하나만 들고 있어, 닫는 중인 채널을 다시 받아 조용히 먹통이 된다.
 *  5초마다 살아 있나 묻는다 — 망이 바뀌면 소켓이 열린 척 남아 기본 25초로는 1분 가까이 모른다.
 *  로그인 쿠키와 무관한 손님 연결이라 사이트 로그인 상태를 건드리지 않는다 */
function supa() {
  return new RealtimeClient(`${process.env.NEXT_PUBLIC_SUPABASE_URL!.replace(/^http/, 'ws')}/realtime/v1`, { heartbeatIntervalMs: 5000, params: { apikey: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY! } })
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

/** 채널 하나 — 끊기면 클라이언트째 새로 만들어 다시 붙는다.
 *  같은 클라이언트로 채널만 갈아 끼우면 안 된다: 채널이 0개가 되는 순간 라이브러리가 스스로 접속을 끊고,
 *  끊는 0.1초 동안 온 접속 요청은 말없이 버려 망이 몇 번 흔들리면 영영 못 돌아왔다(검토 S5-02) */
function openChannel(code: string, me: string, onWire: (w: Wire) => void, onUp: (up: boolean) => void) {
  const role = me.startsWith('booth') ? 'booth' : 'desk'
  let now: { sb: RealtimeClient; ch: RealtimeChannel } | null = null
  let closed = false, timer = 0, up = false, tries = 0
  const set = (v: boolean) => { if (v !== up) { up = v; onUp(v) } }
  const drop = () => {
    const old = now
    now = null
    if (!old) return
    void old.ch.unsubscribe().catch(() => {})
    window.setTimeout(() => old.sb.disconnect(), 300)
  }
  const again = (ms: number) => { window.clearTimeout(timer); timer = window.setTimeout(join, ms) }
  const join = () => {
    if (closed) return
    drop(); set(false)
    const sb = supa()
    const ch = sb.channel(`booth-remote-${code}`, { config: { broadcast: { self: false, ack: false } } })
    now = { sb, ch }
    ch.on('broadcast', { event: 'w' }, ({ payload }) => { const w = payload as Wire; if (now?.ch === ch && w && w.from !== me && (w.to === me || w.to === '*' || w.to === role)) onWire(w) })
    ch.subscribe((status) => {
      if (closed || now?.ch !== ch) return
      if (status === 'SUBSCRIBED') { window.clearTimeout(timer); tries = 0; set(true); return }
      set(false); again(1500)
    })
    // 붙었다는 답도 실패했다는 답도 없이 조용하면 처음부터 다시 — 나쁜 망에서는 멈춘 접속을 기다리느니 새로 거는 편이 빠르다.
    // 정말 느린 망에서 붙기 직전에 자꾸 끊지 않게 점점 길게
    again([5000, 8000][tries++] ?? 14_000)
  }
  // 망이 돌아왔다는 신호 — 열린 척하는 옛 소켓을 기다리지 않는다
  const online = () => join()
  window.addEventListener('online', online)
  join()
  return {
    // 끊긴 소켓으로 보내면 라이브러리가 REST 로 돌려 늦게 도착한다 — 열려 있을 때만
    send(w: Omit<Wire, 'from'>) { if (up && now?.sb.isConnected()) void now.ch.send({ type: 'broadcast', event: 'w', payload: { ...w, from: me } }) },
    renew: join,
    close() { closed = true; window.clearTimeout(timer); window.removeEventListener('online', online); drop() },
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
interface Peer { id: string; seen: number; gen: number; pc: RTCPeerConnection | null; dc: RTCDataChannel | null; direct: boolean; retryAt: number; fails: number; wait: RTCIceCandidateInit[]; out: (text: string) => void; relay: (text: string) => void; in: (text: string) => void }
export interface BoothLink {
  /** to — 그 노트북에만, but — 그 노트북만 빼고 */
  send: (msg: BoothMsg, to?: string, but?: string) => void
  /** 직접 연결이 안 된 노트북이 있나 — 카메라를 낱장으로 보내야 한다 */
  relayed: () => boolean
  count: () => number
  /** 밀린 글이 너무 많나(느린 망) — 화면 복제를 한 박자 쉰다 */
  busy: () => boolean
  /** why — 부스에서 일부러 끊은 까닭(노트북에 알려 준다) */
  close: (why?: ByeWhy) => void
  /** 실을 흐름이 바뀌었다(화면 보내기 켬 · 끔) — 노트북마다 연결을 새로 건다. 그동안 1~2초는 중계로 */
  recall: () => void
}
export type ByeWhy = 'off' | 'code'
export function openBoothLink(code: string, on: {
  stream: () => MediaStream | null
  /** 실제 화면 영상 · 소리(screen-send.ts) — 노트북 녹화용, 켰을 때만 */
  screen?: () => MediaStream | null
  join: (id: string) => void
  message: (msg: DeskMsg, from: string) => void
  /** 붙어 있는 노트북 수가 바뀔 때. seen = 방금 떠난 노트북을 마지막으로 본 때 */
  peers: (n: number, seen: number) => void
  up: (up: boolean) => void
}): BoothLink {
  const me = `booth-${rid()}`
  const peers = new Map<string, Peer>()
  const wire = openChannel(code, me, (w) => {
    if (w.t === 'hi') { touch(w.from, w.d === 'deaf'); return }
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

  const touch = (id: string, deaf = false) => {
    const old = peers.get(id)
    if (old) {
      old.seen = Date.now(); wire.send({ to: id, t: 'hi' })
      // 노트북이 「안 들린다」고 한다 — 열린 척하는 직접 연결을 버리고 중계로
      if (deaf && old.direct) undirect(old)
      return
    }
    const relay = splitter(RELAY_PART, (d) => wire.send({ to: id, t: 'm', d }))
    const p: Peer = { id, seen: Date.now(), gen: 0, pc: null, dc: null, direct: false, retryAt: 0, fails: 0, wait: [], relay, out: relay, in: joiner((m) => { p.seen = Date.now(); on.message(m as DeskMsg, id) }) }
    peers.set(id, p)
    wire.send({ to: id, t: 'hi' })
    on.peers(peers.size, p.seen)
    on.join(id)
    call(p)
  }
  const hang = (p: Peer) => { const pc = p.pc; p.pc = null; p.dc = null; p.direct = false; p.out = p.relay; p.wait = []; pc?.close() }
  const drop = (p: Peer) => { hang(p); peers.delete(p.id); on.peers(peers.size, p.seen) }
  const undirect = (p: Peer) => { hang(p); p.fails = 0; p.retryAt = Date.now() + 3000; on.join(p.id) }
  /** 직접 연결 걸기 — 안 열리면 5 · 8 · 15초 뒤 다시(그동안은 중계). 첫 시도는 자주 어긋난다(검토 S5-11) */
  const call = (p: Peer) => {
    hang(p)
    p.retryAt = Date.now() + ([5000, 8000][p.fails++] ?? 15_000)
    if (typeof RTCPeerConnection === 'undefined') { p.retryAt = Infinity; return }
    const g = ++p.gen
    const pc = new RTCPeerConnection({ iceServers: ICE })
    p.pc = pc
    const stream = on.stream()
    stream?.getVideoTracks().forEach((t) => pc.addTrack(t, stream))
    const screen = on.screen?.()
    if (screen) {
      // 녹화할 화면 — 1080p 30장, 5Mbps 까지(8Mbps 는 와이파이에서 연결이 자주 다시 걸렸다 · 12/16). VP8 을 먼저: H.264 로 받으면 노트북 크롬이 mp4 녹화 때 다시 줄이지 않고 받은 그대로 담아
      //   해상도가 바뀌는 순간부터 파일이 깨진다(2026-12-16 실측 — 재생 오류 · 화면 깨짐). VP8 은 받아서 H.264 로 새로 줄여 담는다
      for (const t of screen.getVideoTracks()) {
        const tr = pc.addTransceiver(t, { direction: 'sendonly', streams: [screen], sendEncodings: [{ maxBitrate: 5_000_000, maxFramerate: 30 }] })
        try {
          const codecs = RTCRtpSender.getCapabilities?.('video')?.codecs ?? []
          const first = codecs.filter((c) => new RegExp(`video/${SCREEN_CODEC}$`, 'i').test(c.mimeType))
          if (first.length) tr.setCodecPreferences([...first, ...codecs.filter((c) => !first.includes(c))])
        } catch { /* 고를 수 없으면 기본 */ }
        // 크기는 끝까지 그대로 — 망이 좁아 처음에 작게(280×152) 보내다 키우면 노트북 mp4 녹화가 크기 바뀐 데서부터 깨진다. 좁으면 장수 · 화질을 낮춘다
        try { void tr.sender.setParameters({ ...tr.sender.getParameters(), degradationPreference: 'maintain-resolution' } as RTCRtpSendParameters).catch(() => {}) } catch { /* 옛 브라우저 */ }
      }
      for (const t of screen.getAudioTracks()) pc.addTransceiver(t, { direction: 'sendonly', streams: [screen], sendEncodings: [{ maxBitrate: 128_000 }] })
    }
    const dc = pc.createDataChannel('m', { ordered: true })
    p.dc = dc
    dc.onopen = () => {
      if (p.pc !== pc) return
      p.direct = true; p.fails = 0; p.out = splitter(DC_PART, (d) => { if (dc.readyState === 'open') dc.send(d) })
      on.join(p.id)
    }
    dc.onmessage = (e) => p.in(e.data as string)
    const lost = () => { if (p.pc === pc && p.direct) undirect(p) }
    dc.onclose = lost
    pc.onicecandidate = (e) => { if (e.candidate) wire.send({ to: p.id, t: 'ice', g, d: e.candidate.toJSON() }) }
    pc.onconnectionstatechange = () => { if (pc.connectionState === 'failed') lost() }
    pc.createOffer().then((o) => pc.setLocalDescription(o)).then(() => { if (p.pc === pc) wire.send({ to: p.id, t: 'sdp', g, d: pc.localDescription!.toJSON() }) }).catch(() => {})
  }
  const stop = steadyTimer(1000, () => {
    for (const p of [...peers.values()]) {
      if (Date.now() - p.seen > DESK_GONE_MS) drop(p)
      // 노트북은 1초마다 말을 건다 — 5초 조용하면 직접 연결이 죽은 것
      else if (p.direct && Date.now() - p.seen > 5000) undirect(p)
      else if (!p.direct && Date.now() > p.retryAt) call(p)
    }
  })
  const bye = (why?: ByeWhy) => wire.send({ to: 'desk', t: 'bye', d: why })
  const leave = () => bye()
  window.addEventListener('pagehide', leave)
  return {
    send(msg, to, but) {
      const text = JSON.stringify(msg)
      for (const p of peers.values()) if ((!to || p.id === to) && p.id !== but) p.out(text)
    },
    relayed: () => [...peers.values()].some((p) => !p.direct),
    count: () => peers.size,
    busy: () => [...peers.values()].some((p) => p.direct && (p.dc?.bufferedAmount ?? 0) > 4_000_000),
    recall() { for (const p of peers.values()) { p.fails = 0; call(p) } },
    close(why) { stop(); window.removeEventListener('pagehide', leave); bye(why); for (const p of [...peers.values()]) hang(p); peers.clear(); window.setTimeout(() => wire.close(), 200) },
  }
}

// ───────── 노트북 쪽 ─────────
/** off · code — 부스에서 원격을 끄거나 코드를 바꿨다 */
export type DeskStatus = 'joining' | 'searching' | 'relay' | 'direct' | 'lost' | ByeWhy
export interface DeskLink { send: (msg: DeskMsg) => void; close: () => void }
export function openDeskLink(code: string, on: {
  message: (msg: BoothMsg) => void
  stream: (s: MediaStream | null) => void
  status: (s: DeskStatus, rtt: number | null) => void
  /** 같은 코드로 열린 부스 화면이 둘 이상 */
  twin: (on: boolean) => void
}): DeskLink {
  const me = `desk-${rid()}`
  let booth: string | null = null, heard = 0, everHeard = false, gone: ByeWhy | null = null, renewed = Date.now()
  let pc: RTCPeerConnection | null = null, dc: RTCDataChannel | null = null, gen = 0, wait: RTCIceCandidateInit[] = []
  let up = false, rtt: number | null = null, twinAt = 0
  const direct = () => dc?.readyState === 'open'
  const tell = () => on.status(gone ?? (!up ? (everHeard ? 'lost' : 'joining') : !booth || Date.now() - heard > 5000 ? (everHeard ? 'lost' : 'searching') : direct() ? 'direct' : 'relay'), rtt)
  const take = joiner((m) => {
    heard = Date.now(); everHeard = true; gone = null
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
      booth = w.from; hang(); heard = Date.now(); everHeard = true; gone = null
      if (w.t === 'boot') wire.send({ to: booth, t: 'hi' })
      tell()
      return
    }
    if (w.t === 'bye') { heard = 0; booth = null; gone = (w.d as ByeWhy | undefined) ?? null; hang(); tell(); return }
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
    const quiet = Date.now() - heard
    if (!booth || quiet > 4000) { if (booth && quiet > 8000) { booth = null; hang() } wire.send({ to: 'booth', t: 'hi', d: 'deaf' }) }
    // 채널은 붙었다는데 10초 넘게 부스가 안 들리면 접속을 통째로 새로(검토 S5-02). 붙는 중이면 openChannel 이 알아서 다시 한다
    if (up && quiet > 10_000 && Date.now() - renewed > 12_000) { renewed = Date.now(); wire.renew() }
    if (booth) send({ k: 'ping', t: Date.now() })
    if (twinAt && Date.now() - twinAt > 6000) { twinAt = 0; on.twin(false) }
    tell()
  })
  const bye = () => { if (booth) wire.send({ to: booth, t: 'bye' }) }
  window.addEventListener('pagehide', bye)
  tell()
  return { send, close() { stop(); window.removeEventListener('pagehide', bye); bye(); hang(); window.setTimeout(() => wire.close(), 200) } }
}
