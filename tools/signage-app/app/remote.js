// 다른 와이파이(인터넷)에서 다루기 — Supabase 실시간 채널 다리 (2026-12-20)
//   PC 는 밖으로만 붙는다(공유기 · 방화벽 설정 없음). 원격 페이지(acscent-signage.vercel.app)가 같은 채널에 붙어
//   { req: 경로 · 본문 } 을 보내면 server.rpc 로 와이파이와 똑같이 처리해 { res } 로 돌려준다.
//   채널 이름 = sha256('acscent-signage:' + 원격 코드) — 코드를 모르면 채널을 찾을 수 없다.
//   원격에서 올린 파일은 Supabase 저장소(signage-relay, 비공개)에 45MB 조각으로 올라오고, PC 가 받아 붙인 뒤 지운다.
//   저장소 서명은 원격 페이지의 /api/relay(서비스 키는 거기에만)가 한다.
'use strict'
const crypto = require('crypto')
const fs = require('fs')
const { Readable } = require('stream')
const { pipeline } = require('stream/promises')
const { createClient } = require('@supabase/supabase-js')

const roomOf = (code) => crypto.createHash('sha256').update('acscent-signage:' + String(code).toUpperCase()).digest('hex')

function startRemote({ srv, conf }) {
  let client = null
  let ch = null
  let remotes = 0
  let stopped = false

  async function relay(action, body) {
    const r = await fetch(conf.relay, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }) })
    const j = await r.json().catch(() => ({}))
    if (!r.ok) throw new Error(j.error || `relay ${r.status}`)
    return j
  }

  const send = (payload) => ch && ch.send({ type: 'broadcast', event: 'm', payload }).catch(() => {})

  // 원격에서 올린 조각들을 받아 하나로 — 다 받으면 보관함에, 저장소에서는 지운다
  async function importParts(body, room, progress) {
    const parts = [].concat(body.parts || []).map(String)
    if (!parts.length || parts.some((p) => !p.startsWith(`in/${room}/`))) throw Object.assign(new Error('조각 경로가 맞지 않습니다'), { code: 400 })
    const tmp = srv.tmpPath()
    const out = fs.createWriteStream(tmp)
    try {
      let done = 0
      for (let i = 0; i < parts.length; i++) {
        const { url } = await relay('sign-get', { room, path: parts[i] })
        const r = await fetch(url)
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
      relay('remove', { room, paths: parts }).catch(() => {})
    }
  }

  // reason: 'off'(원격 끔) · 'code'(코드 새로) — 붙어 있던 원격 화면에 왜 끊기는지 먼저 알린다
  async function connect(reason) {
    if (ch) {
      if (reason && remotes) {
        await send({ type: 'bye', reason })
        await new Promise((r) => setTimeout(r, 400))
      }
      client.removeChannel(ch)
      ch = null
    }
    remotes = 0
    const st = srv.st
    if (!st.remoteOn || stopped) {
      srv.setRemoteStatus({ connected: false, remotes: 0, error: '' })
      return
    }
    const room = roomOf(st.remoteCode)
    if (!client) client = createClient(conf.url, conf.anon, { auth: { persistSession: false }, realtime: { params: { eventsPerSecond: 20 } } })
    ch = client.channel('sg-' + room, { config: { broadcast: { self: false, ack: false }, presence: { key: 'pc' } } })
    ch.on('presence', { event: 'sync' }, () => {
      const state = ch.presenceState()
      remotes = Object.keys(state).filter((k) => k !== 'pc').reduce((n, k) => n + state[k].length, 0)
      srv.setRemoteStatus({ remotes })
    })
    ch.on('broadcast', { event: 'm' }, async ({ payload: msg }) => {
      if (!msg || msg.type !== 'req') return
      const reply = (code, body) => send({ type: 'res', id: msg.id, code, body })
      try {
        if (msg.path === '/api/import') {
          const m = await importParts(msg.body || {}, room, (done) => send({ type: 'progress', id: msg.id, done }))
          return reply(200, { media: m })
        }
        if (msg.path === '/api/hello') return reply(200, srv.actions['/api/state']())
        const r = await srv.rpc(msg.path, msg.body, { remote: true })
        reply(r.code, r.body)
      } catch (e) {
        reply(e.code || 500, { error: e.message })
      }
    })
    ch.subscribe((s, err) => {
      if (s === 'SUBSCRIBED') {
        ch.track({ role: 'pc', at: Date.now() })
        srv.setRemoteStatus({ connected: true, error: '' })
      } else if (s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' || s === 'CLOSED') {
        srv.setRemoteStatus({ connected: false, error: s === 'CLOSED' ? '' : '인터넷 연결을 다시 잡는 중' })
        if (s !== 'CLOSED') console.error('remote', s, err && err.message)
      }
    })
  }

  // 와이파이 제어판과 같은 소식을 원격에도 — 원격이 붙어 있을 때만(메시지 아끼기)
  srv.onBroadcast((msg) => {
    if (!remotes || !ch) return
    if (msg.type === 'cmd' && msg.cmd !== 'identify') return
    if (msg.type === 'state' || msg.type === 'status' || msg.type === 'displays' || msg.type === 'info') send(msg)
  })

  connect().catch(() => {})
  return {
    reconnect: connect,
    stop: () => {
      stopped = true
      connect().catch(() => {})
    },
  }
}

module.exports = { startRemote, roomOf }
