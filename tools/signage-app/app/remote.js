// 다른 와이파이(인터넷)에서 다루기 — Supabase 실시간 채널 다리 (2026-12-20, 우회 연결 2026-12-23)
//   PC 는 밖으로만 붙는다(공유기 · 방화벽 설정 없음). 원격 페이지(jimfflex.vercel.app/signage)가 같은 채널에 붙어
//   { req: 경로 · 본문 } 을 보내면 server.rpc 로 와이파이와 똑같이 처리해 { res } 로 돌려준다.
//   채널 이름 = sha256('acscent-signage:' + 원격 코드) — 코드를 모르면 채널을 찾을 수 없다.
//   원격에서 올린 파일은 Supabase 저장소(signage-relay, 비공개)에 45MB 조각으로 올라오고, PC 가 받아 붙인 뒤 지운다.
//   저장소 서명은 원격 페이지의 /api/relay(서비스 키는 거기에만)가 한다.
//
// 길이 막힐 때(12/23 현장: 애니데스크는 되는데 「인터넷 연결을 다시 잡는 중」)
//   1) 실시간 연결은 숨은 크롬 창(bridge)이 한다 — 윈도우 프록시 · 회사 보안 인증서를 브라우저와 똑같이 탄다. 못 띄우면 Node 로
//   2) 20초 넘게 안 붙으면 우회 연결 — 보통 HTTPS 만 쓴다: 원격 → PC 는 relay 쪽지함(mb-take 로 기다렸다 가져감),
//      PC → 원격은 실시간 REST 방송, 「살아 있음(alive)」을 5초마다 방송해 원격 페이지가 PC 를 본다
//   3) 연결 상태를 relay diag 에 남긴다 — 현장에 못 가도 원인을 본다
//   주소 받기(relay · 조각 · REST)는 main 이 준 netFetch(크롬 네트워크)로
'use strict'
const crypto = require('crypto')
const fs = require('fs')
const { Readable } = require('stream')
const { pipeline } = require('stream/promises')
const { createClient } = require('@supabase/supabase-js')

const roomOf = (code) => crypto.createHash('sha256').update('acscent-signage:' + String(code).toUpperCase()).digest('hex')
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const FALLBACK_AFTER = 20e3 // 실시간이 이만큼 안 붙으면 우회 연결도 켠다
const ALIVE_EVERY = 5e3

// 크롬 창을 못 띄울 때(시험 · 오류) — 같은 약속으로 Node 에서
function nodeBridge() {
  let client = null
  let ch = null
  let cb = () => {}
  const post = (m) => setImmediate(() => cb(m))
  async function close() {
    if (ch && client) client.removeChannel(ch)
    ch = null
  }
  return {
    kind: 'node',
    on: (f) => (cb = f),
    post: async (m) => {
      if (m.op === 'close') return close()
      if (m.op === 'send') return ch && ch.send({ type: 'broadcast', event: 'm', payload: m.payload }).catch(() => {})
      if (m.op !== 'connect') return
      await close()
      if (!client) client = createClient(m.url, m.anon, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 20 } } })
      const my = client.channel(m.topic, { config: { broadcast: { self: false, ack: false }, presence: { key: 'pc' } } })
      ch = my
      my.on('presence', { event: 'sync' }, () => {
        if (ch !== my) return
        const st = my.presenceState()
        post({ ev: 'presence', remotes: Object.keys(st).filter((k) => k !== 'pc').reduce((n, k) => n + st[k].length, 0) })
      })
      my.on('broadcast', { event: 'm' }, ({ payload }) => ch === my && post({ ev: 'm', payload }))
      my.subscribe((s, err) => {
        if (ch !== my) return
        if (s === 'SUBSCRIBED') my.track({ role: 'pc', at: Date.now() }).catch(() => {})
        post({ ev: 'status', s, err: err ? String(err.message || err) : '' })
      })
    },
    destroy: () => close(),
  }
}

function startRemote({ srv, conf, makeBridge, netFetch, version = '' }) {
  const get = netFetch || fetch
  let bridge = null
  let room = ''
  let stopped = false
  let wsUp = false
  let wsStatus = ''
  let wsErr = ''
  let downSince = Date.now()
  let presRemotes = 0
  let httpOn = false
  let httpOk = false
  let httpErr = ''
  let drainUntil = 0
  let polling = false
  let mbAt = 0 // 우회로 마지막 쪽지 받은 때 — 이때부터 2분은 원격이 있다고 보고 소식을 보낸다
  const startedAt = Date.now()

  const remotes = () => presRemotes + (Date.now() - mbAt < 120e3 ? 1 : 0)

  async function relay(action, body) {
    const r = await get(conf.relay, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || `relay ${r.status}`)
    return j
  }

  // PC → 원격: 실시간이 붙어 있으면 그 길로, 아니면 REST 방송(보통 HTTPS)
  async function send(payload) {
    if (!room) return
    if (wsUp && bridge) return bridge.post({ op: 'send', payload })
    try {
      await get(`${conf.url}/realtime/v1/api/broadcast`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', apikey: conf.anon, Authorization: `Bearer ${conf.anon}` },
        body: JSON.stringify({ messages: [{ topic: 'sg-' + room, event: 'm', payload }] }),
      })
    } catch {}
  }

  // 원격에서 올린 조각들을 받아 하나로 — 다 받으면 보관함에, 저장소에서는 지운다
  async function importParts(body, rm, progress) {
    const parts = [].concat(body.parts || []).map(String)
    if (!parts.length || parts.some((p) => !p.startsWith(`in/${rm}/`))) throw Object.assign(new Error('조각 경로가 맞지 않습니다'), { code: 400 })
    const tmp = srv.tmpPath()
    const out = fs.createWriteStream(tmp)
    try {
      let done = 0
      for (let i = 0; i < parts.length; i++) {
        const { url } = await relay('sign-get', { room: rm, path: parts[i] })
        const r = await get(url)
        if (!r.ok) throw new Error(`조각 ${i + 1} 받기 실패 (${r.status})`)
        const body = Readable.fromWeb(r.body)
        body.on('data', (c) => {
          done += c.length
        })
        await pipeline(body, out, { end: false })
        progress(done)
      }
      await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())))
      return srv.addMediaFile(tmp, body.name, true)
    } catch (e) {
      out.destroy()
      fs.rmSync(tmp, { force: true })
      throw e
    } finally {
      relay('remove', { room: rm, paths: parts }).catch(() => {})
    }
  }

  async function handle(msg) {
    if (!msg || msg.type !== 'req') return
    const rm = room
    const reply = (code, body) => send({ type: 'res', id: msg.id, code, body })
    try {
      if (msg.path === '/api/import') {
        const m = await importParts(msg.body || {}, rm, (done) => send({ type: 'progress', id: msg.id, done }))
        return reply(200, { media: m })
      }
      if (msg.path === '/api/hello') return reply(200, srv.actions['/api/state']())
      const r = await srv.rpc(msg.path, msg.body, { remote: true })
      reply(r.code, r.body)
    } catch (e) {
      reply(e.code || 500, { error: e.message })
    }
  }

  // ── 상태 · 진단
  let lastShown = ''
  function showStatus() {
    const on = srv.st.remoteOn && !stopped
    const connected = on && (wsUp || (httpOn && httpOk))
    const via = wsUp ? 'ws' : connected ? 'http' : ''
    const error = !on || connected ? '' : httpOn && httpErr ? '인터넷 연결을 다시 잡는 중 — 실시간 · 우회 연결 둘 다 안 됨' : '인터넷 연결을 다시 잡는 중'
    const s = JSON.stringify([connected, via, error, remotes()])
    if (s === lastShown) return
    lastShown = s
    srv.setRemoteStatus({ connected, via, error, remotes: remotes() })
    diag(false)
  }
  let diagAt = Date.now() - 35e3 // 첫 기록은 켜고 25초쯤 뒤(실시간 · 우회 결과가 나온 다음)
  let diagTimer = null
  function diag(force) {
    if (!room || stopped) return
    const wait = force ? 0 : Math.max(0, diagAt + 60e3 - Date.now())
    if (diagTimer) return
    diagTimer = setTimeout(() => {
      diagTimer = null
      diagAt = Date.now()
      let tz = ''
      try {
        tz = Intl.DateTimeFormat().resolvedOptions().timeZone
      } catch {}
      relay('diag', {
        room,
        diag: {
          version, platform: process.platform, bridge: bridge ? bridge.kind : '', wsUp, wsStatus, wsErr: wsErr.slice(0, 300),
          downFor: wsUp ? 0 : Math.round((Date.now() - downSince) / 1000), httpOn, httpOk, httpErr: httpErr.slice(0, 300),
          remotes: remotes(), tz, localTime: new Date().toString(), uptime: Math.round((Date.now() - startedAt) / 1000),
        },
      }).catch(() => {})
    }, wait)
  }

  // ── 우회 연결
  async function pollLoop() {
    if (polling) return
    polling = true
    try {
      while (!stopped && srv.st.remoteOn && room && (httpOn || Date.now() < drainUntil)) {
        try {
          const j = await relay('mb-take', { room, wait: httpOk ? 20 : 0 }) // 처음은 바로 — 길이 열렸는지부터
          httpOk = true
          httpErr = ''
          for (const m of j.msgs || []) {
            mbAt = Date.now()
            handle(m)
          }
        } catch (e) {
          httpOk = false
          httpErr = String(e.message || e)
          showStatus()
          await sleep(3000)
        }
        showStatus()
      }
    } finally {
      polling = false
    }
  }
  setInterval(() => {
    if (httpOn && !wsUp && room && !stopped) send({ type: 'alive', via: 'http' })
  }, ALIVE_EVERY).unref()
  setInterval(() => {
    if (stopped || !srv.st.remoteOn || !room) return
    if (!wsUp && !httpOn && Date.now() - downSince > FALLBACK_AFTER) {
      httpOn = true
      httpOk = false
      send({ type: 'alive', via: 'http' })
      pollLoop()
    }
    if (wsUp && httpOn) {
      httpOn = false
      drainUntil = Date.now() + 30e3 // 우회로 들어와 있던 원격이 실시간으로 옮겨 올 동안 쪽지함도 조금 더 본다
    }
    showStatus()
  }, 2000).unref()
  setTimeout(() => diag(false), 26e3).unref()
  setInterval(() => !wsUp && diag(true), 10 * 60e3).unref()

  // ── 실시간(크롬 창 → 안 되면 Node)
  function onBridge(m) {
    if (m.ev === 'ready' && !m.ok) {
      useNode('크롬 창에서 sb.js 를 못 읽음')
      return
    }
    if (m.ev === 'status') {
      wsStatus = m.s
      if (m.s === 'SUBSCRIBED') {
        wsUp = true
        wsErr = ''
      } else if (m.s === 'CHANNEL_ERROR' || m.s === 'TIMED_OUT' || m.s === 'CLOSED') {
        if (wsUp) downSince = Date.now()
        wsUp = false
        if (m.s !== 'CLOSED') {
          wsErr = `${m.s}${m.err ? ': ' + m.err : ''}`
          console.error('remote', wsErr)
        }
      }
      showStatus()
    } else if (m.ev === 'presence') {
      presRemotes = m.remotes || 0
      showStatus()
    } else if (m.ev === 'm') handle(m.payload)
  }
  function useNode(why) {
    console.error('remote bridge', why)
    try {
      bridge && bridge.destroy()
    } catch {}
    bridge = nodeBridge()
    bridge.on(onBridge)
    connect().catch(() => {})
  }
  function ensureBridge() {
    if (bridge) return
    try {
      bridge = makeBridge ? makeBridge() : null
    } catch (e) {
      console.error('remote bridge', e)
      bridge = null
    }
    if (!bridge) bridge = nodeBridge()
    bridge.on(onBridge)
  }

  // reason: 'off'(원격 끔) · 'code'(코드 새로) — 붙어 있던 원격 화면에 왜 끊기는지 먼저 알린다
  async function connect(reason) {
    ensureBridge()
    if (reason && room && remotes()) {
      await send({ type: 'bye', reason })
      await sleep(400)
    }
    await bridge.post({ op: 'close' })
    wsUp = false
    presRemotes = 0
    mbAt = 0
    downSince = Date.now()
    const st = srv.st
    if (!st.remoteOn || stopped) {
      httpOn = false
      drainUntil = 0
      room = ''
      lastShown = ''
      srv.setRemoteStatus({ connected: false, via: '', remotes: 0, error: '' })
      return
    }
    room = roomOf(st.remoteCode)
    bridge.post({ op: 'connect', url: conf.url, anon: conf.anon, topic: 'sg-' + room })
    showStatus()
  }

  // 와이파이 제어판과 같은 소식을 원격에도 — 원격이 붙어 있을 때만(메시지 아끼기)
  srv.onBroadcast((msg) => {
    if (!remotes() || !room) return
    if (msg.type === 'cmd' && msg.cmd !== 'identify') return
    if (msg.type === 'state' || msg.type === 'status' || msg.type === 'displays' || msg.type === 'info') send(msg)
  })

  connect().catch(() => {})
  return {
    reconnect: connect,
    // 크롬 창이 죽었을 때 main 이 새 창으로 다시 잇는다
    bridgeGone: () => {
      bridge = null
      wsUp = false
      downSince = Date.now()
      connect().catch(() => {})
    },
    stop: () => {
      stopped = true
      connect().catch(() => {})
    },
  }
}

module.exports = { startRemote, roomOf }
