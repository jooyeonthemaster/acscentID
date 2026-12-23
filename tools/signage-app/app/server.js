// ACSCENT 사이니지 — 매장망(와이파이) 제어 서버 · 상태 저장 (2026-12-20)
//   GET  /                 제어 페이지(휴대폰 · 노트북 브라우저) — 이 PC 밖에서 오면 번호(PIN)가 맞아야 한다
//   GET  /screen/A|B       모니터에 띄우는 화면(앱이 이 PC 안에서 연다)
//   GET  /media/<파일>      사진 · 영상(영상 넘기기용 Range 지원) · /thumb/<id>.jpg 작은 그림
//   GET  /api/events       SSE — 상태 · 명령을 화면 · 제어 페이지로 바로 보낸다
//   POST /api/upload?name= 파일 그대로(본문) 받아 보관함에 넣는다
// 상태는 userdata/state.json 하나(보관함 · A/B 목록 · 화면 설정 · 번호). 파일은 userdata/media.
'use strict'
const http = require('http')
const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const os = require('os')

const IMAGE = new Set(['.jpg', '.jpeg', '.png', '.webp', '.gif', '.avif', '.bmp'])
const VIDEO = new Set(['.mp4', '.m4v', '.mov', '.webm', '.mkv'])
const MIME = {
  '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp', '.gif': 'image/gif',
  '.avif': 'image/avif', '.bmp': 'image/bmp', '.mp4': 'video/mp4', '.m4v': 'video/mp4', '.mov': 'video/quicktime',
  '.webm': 'video/webm', '.mkv': 'video/x-matroska', '.html': 'text/html; charset=utf-8', '.svg': 'image/svg+xml',
}
const SCREENS = ['A', 'B']

const screenDefaults = () => ({
  display: null, // null = 알아서 · 'off' = 안 씀 · { id, label } = 고른 모니터
  list: [], // [{ key, mediaId, sec }] — sec 은 사진만, 비면 imageSec
  fit: 'contain', // contain = 다 보이게 · cover = 꽉 채우기(가장자리 잘림)
  imageSec: 10,
  transition: 'fade',
  sound: false,
  volume: 80,
  sinkId: '',
  rotate: 0,
  shuffle: false,
  mode: 'play', // play · pause · black
  pinned: null, // mediaId — 목록과 상관없이 이것만 반복
  rev: 0,
})

// 원격 코드 — 헷갈리는 글자(0 O 1 I L) 뺀 8자리. 다른 와이파이에서 들어올 때 이것이 열쇠다(약 40비트)
const CODE_CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
function makeRemoteCode() {
  const b = crypto.randomBytes(8)
  const c = [...b].map((x) => CODE_CHARS[x % CODE_CHARS.length]).join('')
  return c.slice(0, 4) + '-' + c.slice(4)
}
const newId = () => Date.now().toString(36) + crypto.randomBytes(3).toString('hex')
// SIGNAGE_TEST=1 이면 x-test-remote 머리말로 「바깥(휴대폰)에서 온 것」처럼 시험한다(맥은 바깥 주소로 부르면 방화벽 창에 걸린다)
const TEST = process.env.SIGNAGE_TEST === '1'
const isLocal = (req) => !(TEST && req.headers['x-test-remote']) && ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(req.socket.remoteAddress)
const extOf = (name) => path.extname(String(name || '')).toLowerCase()
const kindOf = (name) => (IMAGE.has(extOf(name)) ? 'image' : VIDEO.has(extOf(name)) ? 'video' : null)
/** 못 넣는 파일 — 직원이 할 수 있는 말로 */
function whyNot(name) {
  const e = extOf(name)
  if (e === '.heic' || e === '.heif') return '아이폰 HEIC 사진은 올릴 수 없어요. 아이폰 설정 → 카메라 → 포맷 → 「높은 호환성」으로 찍거나 jpg 로 바꿔 주세요.'
  if (['.avi', '.wmv', '.flv', '.mpg', '.mpeg', '.3gp', '.ts', '.mts', '.m2ts'].includes(e)) return `${e.slice(1)} 영상은 이 앱에서 재생할 수 없어요. mp4(H.264)로 바꿔 주세요.`
  return '사진(jpg · png · webp · gif) · 영상(mp4 · mov · webm) 만 넣을 수 있어요'
}

function lanAddresses() {
  const out = []
  for (const [name, list] of Object.entries(os.networkInterfaces())) {
    // 가상 랜(VPN · Hyper-V · VMware 등)은 휴대폰이 못 들어오니 빼고
    if (/vEthernet|VMware|VirtualBox|Hyper-V|Loopback|vmnet|vboxnet|docker|WSL|ZeroTier|Tailscale|utun|bridge|awdl|llw/i.test(name)) continue
    for (const a of list || []) if (a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')) out.push(a.address)
  }
  // 공유기 주소(192.168 · 10. · 172.16~31)를 앞으로
  const rank = (ip) => (/^192\.168\./.test(ip) ? 0 : /^10\./.test(ip) ? 1 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 2 : 3)
  return out.sort((a, b) => rank(a) - rank(b))
}

function createStore(dataDir) {
  const file = path.join(dataDir, 'state.json')
  let st = null
  try {
    st = JSON.parse(fs.readFileSync(file, 'utf8'))
  } catch {}
  if (!st || typeof st !== 'object') st = {}
  st.v = 1
  if (!/^\d{4,8}$/.test(String(st.pin || ''))) st.pin = '2580'
  if (!st.secret) st.secret = crypto.randomBytes(16).toString('hex')
  if (!Array.isArray(st.media)) st.media = []
  if (!/^[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(String(st.remoteCode || ''))) st.remoteCode = makeRemoteCode()
  if (typeof st.remoteOn !== 'boolean') st.remoteOn = true
  st.screens = st.screens || {}
  for (const id of SCREENS) st.screens[id] = { ...screenDefaults(), ...(st.screens[id] || {}) }
  // 한 번이라도 목록을 쓴 뒤로는, 목록이 비어도 손님 화면에 주소 · QR 대신 검은 화면
  st.used = !!st.used || SCREENS.some((id) => st.screens[id].list.length > 0)
  let timer = null
  const saveNow = () => {
    clearTimeout(timer)
    timer = null
    const tmp = file + '.tmp'
    fs.writeFileSync(tmp, JSON.stringify(st, null, 1))
    fs.renameSync(tmp, file)
  }
  const save = () => {
    if (!timer) timer = setTimeout(saveNow, 300)
  }
  return { st, save, saveNow }
}

function createServer({ dataDir, inboxDir, port, version, webDir, hooks }) {
  const mediaDir = path.join(dataDir, 'media')
  const thumbDir = path.join(dataDir, 'thumbs')
  for (const d of [dataDir, mediaDir, thumbDir, inboxDir]) fs.mkdirSync(d, { recursive: true })
  const store = createStore(dataDir)
  const st = store.st
  const status = { A: null, B: null }
  const clients = new Set()
  const token = () => crypto.createHmac('sha256', st.secret).update('pin:' + st.pin).digest('hex').slice(0, 32)

  // 지난번에 남은 반쯤 받은 파일 · 보관함에서 사라진 파일 정리
  for (const f of fs.readdirSync(mediaDir)) if (f.endsWith('.part')) fs.rmSync(path.join(mediaDir, f), { force: true })
  st.media = st.media.filter((m) => fs.existsSync(path.join(mediaDir, m.file)))
  const mediaIds = () => new Set(st.media.map((m) => m.id))
  const cleanScreens = () => {
    const ids = mediaIds()
    for (const id of SCREENS) {
      const s = st.screens[id]
      const before = s.list.length
      s.list = s.list.filter((it) => ids.has(it.mediaId))
      if (s.pinned && !ids.has(s.pinned)) s.pinned = null
      if (before !== s.list.length) s.rev++
    }
  }
  cleanScreens()
  store.saveNow()

  let remoteStatus = { connected: false, remotes: 0, error: '' }
  const info = () => ({
    version,
    port,
    urls: lanAddresses().map((ip) => `http://${ip}:${port}`),
    inboxDir,
    remote: { on: st.remoteOn, code: st.remoteCode, page: hooks.remotePage || '', ...remoteStatus },
    update: hooks.updateStatus ? hooks.updateStatus() : null,
    inboxSkipped: [...inboxSkipped.entries()].map(([name, why]) => ({ name, why })),
  })
  const inboxSkipped = new Map() // 넣기 폴더에 있는데 못 넣는 파일 — 휴대폰 보관함 위에 알린다
  const publicState = () => ({ media: st.media, screens: st.screens, used: st.used })
  const send = (res, msg) => res.write(`data: ${JSON.stringify(msg)}\n\n`)
  const listeners = new Set() // 원격 다리(remote.js)가 같은 소식을 받아 넘긴다
  const broadcast = (msg) => {
    for (const c of clients) send(c, msg)
    for (const fn of listeners) fn(msg)
  }
  const pushState = () => {
    store.save()
    broadcast({ type: 'state', state: publicState() })
  }
  const full = () => ({ type: 'full', state: publicState(), status, displays: hooks.displays(), info: info() })

  // ── 보관함
  function addMediaFile(srcPath, originalName, move) {
    const kind = kindOf(originalName)
    if (!kind) throw new Error(whyNot(originalName))
    const id = newId()
    const file = id + extOf(originalName)
    const dst = path.join(mediaDir, file)
    if (move) {
      try {
        fs.renameSync(srcPath, dst)
      } catch {
        fs.copyFileSync(srcPath, dst)
        fs.rmSync(srcPath, { force: true })
      }
    } else fs.renameSync(srcPath, dst)
    const m = {
      id,
      name: path.basename(String(originalName)).slice(0, 120),
      file,
      type: kind,
      size: fs.statSync(dst).size,
      addedAt: Date.now(),
      w: 0, h: 0, dur: 0, thumb: false, bad: null,
    }
    st.media.unshift(m)
    pushState()
    hooks.onMedia(m)
    return m
  }
  function updateMedia(id, patch) {
    const m = st.media.find((x) => x.id === id)
    if (!m) return
    Object.assign(m, patch)
    pushState()
  }
  function deleteMedia(id) {
    const m = st.media.find((x) => x.id === id)
    if (!m) return
    st.media = st.media.filter((x) => x.id !== id)
    fs.rmSync(path.join(mediaDir, m.file), { force: true })
    fs.rmSync(path.join(thumbDir, m.id + '.jpg'), { force: true })
    cleanScreens()
    pushState()
  }

  // ── 넣기 폴더(USB 로 옮길 때) — 크기가 3초 동안 그대로면 다 복사된 것으로 보고 가져온다
  const seen = new Map()
  const scanInbox = () => {
    let names = []
    try {
      names = fs.readdirSync(inboxDir)
    } catch {
      return
    }
    const skipped = new Map()
    for (const name of names) {
      const p = path.join(inboxDir, name)
      if (name.startsWith('~$') || name.startsWith('.') || /^(desktop\.ini|thumbs\.db)$/i.test(name) || /\.(tmp|crdownload|part)$/i.test(name)) continue
      if (!kindOf(name)) {
        try {
          if (fs.statSync(p).isFile()) skipped.set(name, whyNot(name))
        } catch {}
        continue
      }
      let s
      try {
        s = fs.statSync(p)
      } catch {
        continue
      }
      if (!s.isFile()) continue
      const sig = `${s.size}:${s.mtimeMs}`
      if (seen.get(p) === sig && s.size > 0) {
        seen.delete(p)
        try {
          addMediaFile(p, name, true)
        } catch (e) {
          console.error('넣기 폴더', name, e.message)
        }
      } else seen.set(p, sig)
    }
    if (JSON.stringify([...skipped]) !== JSON.stringify([...inboxSkipped])) {
      inboxSkipped.clear()
      for (const [k, v] of skipped) inboxSkipped.set(k, v)
      broadcast({ type: 'info', info: info() })
    }
  }
  setInterval(scanInbox, 3000).unref()

  // ── 화면 설정 바꾸기
  function patchScreen(id, patch) {
    const s = st.screens[id]
    if (!s) throw new Error('화면은 A 또는 B')
    const ids = mediaIds()
    let displayChanged = false
    let swapped = null
    for (const [k, v] of Object.entries(patch || {})) {
      if (k === 'list' && Array.isArray(v)) {
        s.list = v
          .filter((it) => it && ids.has(it.mediaId))
          .slice(0, 500)
          .map((it) => ({
            key: typeof it.key === 'string' && it.key ? it.key.slice(0, 40) : newId(),
            mediaId: it.mediaId,
            sec: Number(it.sec) >= 1 && Number(it.sec) <= 3600 ? Math.round(Number(it.sec)) : null,
          }))
      } else if (k === 'fit' && ['contain', 'cover'].includes(v)) s.fit = v
      else if (k === 'imageSec' && Number(v) >= 1 && Number(v) <= 3600) s.imageSec = Math.round(Number(v))
      else if (k === 'transition' && ['fade', 'cut'].includes(v)) s.transition = v
      else if (k === 'sound') s.sound = !!v
      else if (k === 'volume' && Number(v) >= 0 && Number(v) <= 100) s.volume = Math.round(Number(v))
      else if (k === 'sinkId' && typeof v === 'string') s.sinkId = v.slice(0, 200)
      else if (k === 'rotate' && [0, 90, 180, 270].includes(Number(v))) s.rotate = Number(v)
      else if (k === 'shuffle') s.shuffle = !!v
      else if (k === 'mode' && ['play', 'pause', 'black'].includes(v)) s.mode = v
      else if (k === 'pinned' && (v === null || ids.has(v))) s.pinned = v
      else if (k === 'display') {
        const next = v === null || v === 'off' ? v : v && Number.isFinite(Number(v.id)) ? { id: Number(v.id), label: String(v.label || '').slice(0, 80) } : undefined
        if (next !== undefined) {
          // 다른 화면이 지금 그 모니터에 있으면 자리를 맞바꾼다(두 화면이 한 모니터에 겹치지 않게)
          if (next && typeof next === 'object') {
            const other = id === 'A' ? 'B' : 'A'
            const ds = hooks.displays()
            const mine = ds.find((d) => (d.usedBy || []).includes(id))
            const theirs = ds.find((d) => (d.usedBy || []).includes(other))
            const otherWant = st.screens[other].display
            if ((theirs && theirs.id === next.id) || (otherWant && otherWant.id === next.id)) {
              st.screens[other].display = mine && mine.id !== next.id ? { id: mine.id, label: `모니터 ${mine.index}` } : null
              st.screens[other].rev++
              swapped = other
            }
          }
          s.display = next
          displayChanged = true
        }
      }
    }
    s.rev++
    if (SCREENS.some((x) => st.screens[x].list.length)) st.used = true
    pushState()
    if (displayChanged) hooks.onScreens()
    return { swapped }
  }

  // ── HTTP
  const json = (res, code, body) => {
    res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
    res.end(JSON.stringify(body))
  }
  const readJson = (req) =>
    new Promise((resolve, reject) => {
      let size = 0
      const chunks = []
      req.on('data', (c) => {
        size += c.length
        if (size > 1e6) {
          reject(new Error('요청이 너무 커요'))
          req.destroy()
        } else chunks.push(c)
      })
      req.on('end', () => {
        try {
          resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString('utf8')) : {})
        } catch {
          reject(new Error('JSON 형식이 아니에요'))
        }
      })
      req.on('error', reject)
    })
  const cookieToken = (req) => {
    const m = /(?:^|;\s*)sg=([a-f0-9]+)/.exec(req.headers.cookie || '')
    return m ? m[1] : ''
  }
  const authed = (req) => isLocal(req) || cookieToken(req) === token()

  function serveFile(req, res, file, type, cache) {
    let stat
    try {
      stat = fs.statSync(file)
    } catch {
      res.writeHead(404)
      return res.end()
    }
    const headers = { 'Content-Type': type || MIME[extOf(file)] || 'application/octet-stream', 'Accept-Ranges': 'bytes', 'Cache-Control': cache || 'no-cache' }
    const range = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range || '')
    if (range) {
      let start = range[1] === '' ? Math.max(0, stat.size - Number(range[2])) : Number(range[1])
      let end = range[1] !== '' && range[2] !== '' ? Math.min(Number(range[2]), stat.size - 1) : stat.size - 1
      if (start > end || start >= stat.size) {
        res.writeHead(416, { 'Content-Range': `bytes */${stat.size}` })
        return res.end()
      }
      res.writeHead(206, { ...headers, 'Content-Range': `bytes ${start}-${end}/${stat.size}`, 'Content-Length': end - start + 1 })
      if (req.method === 'HEAD') return res.end()
      return fs.createReadStream(file, { start, end }).pipe(res)
    }
    res.writeHead(200, { ...headers, 'Content-Length': stat.size })
    if (req.method === 'HEAD') return res.end()
    fs.createReadStream(file).pipe(res)
  }

  // 틀린 번호 — 휴대폰 로그인과 사이니지 번호 칸을 따로 센다(손님이 사이니지에서 틀려도 직원 휴대폰은 안 막히게)
  const locks = { login: { n: 0, until: 0 }, pad: { n: 0, until: 0 } }
  function checkPin(kind, pin) {
    const f = locks[kind]
    const wait = Math.ceil((f.until - Date.now()) / 1000)
    if (wait > 0) return { code: 429, error: `여러 번 틀려서 잠겼어요. ${wait}초 뒤에 다시 넣어 주세요.` }
    if (String(pin || '') !== st.pin) {
      f.n++
      if (f.n >= 5) {
        f.n = 0
        f.until = Date.now() + 30e3
        return { code: 429, error: '5번 틀려서 30초 동안 잠겼어요' }
      }
      return { code: 401, error: `접속 비밀번호가 맞지 않아요(남은 기회 ${5 - f.n}번)` }
    }
    f.n = 0
    return null
  }
  async function api(req, res, url) {
    const p = url.pathname
    if (p === '/api/login' && req.method === 'POST') {
      const body = await readJson(req)
      const bad = checkPin('login', body.pin)
      if (bad) return json(res, bad.code, { error: bad.error })
      res.setHeader('Set-Cookie', `sg=${token()}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly`)
      return json(res, 200, { ok: true })
    }
    if (!authed(req)) return json(res, 401, { error: 'login' })

    if (p === '/api/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' })
      res.write('retry: 2000\n\n')
      send(res, full())
      clients.add(res)
      const beat = setInterval(() => send(res, { type: 'ping', at: Date.now() }), 15e3) // 제어판이 끊김을 알아채게
      req.on('close', () => {
        clearInterval(beat)
        clients.delete(res)
      })
      return
    }
    if (p === '/api/state') return json(res, 200, full())
    if (p === '/api/upload' && req.method === 'POST') {
      const name = url.searchParams.get('name') || ''
      if (!kindOf(name)) {
        req.resume()
        return json(res, 400, { error: whyNot(name) })
      }
      const tmp = path.join(mediaDir, newId() + '.part')
      const out = fs.createWriteStream(tmp)
      let aborted = false
      req.on('aborted', () => {
        aborted = true
        out.destroy()
        fs.rmSync(tmp, { force: true })
      })
      req.pipe(out)
      out.on('finish', () => {
        if (aborted) return
        try {
          const m = addMediaFile(tmp, name, false)
          json(res, 200, { media: m })
        } catch (e) {
          fs.rmSync(tmp, { force: true })
          json(res, 400, { error: e.message })
        }
      })
      out.on('error', (e) => {
        fs.rmSync(tmp, { force: true })
        if (!res.headersSent) json(res, 500, { error: '저장하지 못했어요: ' + e.message })
      })
      return
    }
    if (req.method !== 'POST') return json(res, 404, { error: 'not found' })
    const body = await readJson(req)
    if (p === '/api/status') {
      if (!isLocal(req) || !SCREENS.includes(body.screen)) return json(res, 403, { error: 'screen only' })
      status[body.screen] = { ...body, at: Date.now() }
      broadcast({ type: 'status', status })
      return json(res, 200, { ok: true })
    }
    if (p === '/api/admin/open') {
      // 사이니지 화면 오른쪽 아래를 2초 누르고 번호를 넣으면 그 모니터에 관리자 창 — 화면은 이 PC 안에서만 부른다
      if (!isLocal(req)) return json(res, 403, { error: 'screen only' })
      const bad = checkPin('pad', body.pin)
      if (bad) return json(res, bad.code, { error: bad.error })
      hooks.openAdmin(SCREENS.includes(body.screen) ? body.screen : 'A')
      return json(res, 200, { ok: true })
    }
    if (p === '/api/dev/shot' && TEST && isLocal(req)) {
      const png = await hooks.devShot(String(body.target || 'A'), body)
      res.writeHead(200, { 'Content-Type': 'image/png' })
      return res.end(png)
    }
    if (!actions[p]) return json(res, 404, { error: 'not found' })
    const r = await rpc(p, body, { local: isLocal(req) })
    if (p === '/api/pin' && r.code === 200) res.setHeader('Set-Cookie', `sg=${token()}; Path=/; Max-Age=31536000; SameSite=Lax; HttpOnly`)
    return json(res, r.code, r.body)
  }

  // ── 할 일 표 — 와이파이(HTTP) · 원격(실시간 채널) 둘 다 이것을 부른다. 잘못이면 { code: 4xx } 를 던진다
  const bad = (code, error) => Object.assign(new Error(error), { code })
  const targets = (s) => (s === 'both' ? SCREENS : SCREENS.includes(s) ? [s] : [])
  const actions = {
    '/api/state': () => full(),
    '/api/media/delete': (body) => {
      for (const id of [].concat(body.id || body.ids || [])) deleteMedia(id)
      return { ok: true }
    },
    '/api/media/rename': (body) => {
      updateMedia(body.id, { name: String(body.name || '').trim().slice(0, 120) || '이름 없음' })
      return { ok: true }
    },
    '/api/screen': (body) => {
      let swapped = null
      for (const id of targets(body.screen)) swapped = patchScreen(id, body.patch).swapped || swapped
      return { ok: true, swapped }
    },
    '/api/screen/swap': () => {
      // A · B 모니터 맞바꾸기 — 지금 실제로 놓인 자리 기준
      const ds = hooks.displays()
      const on = (id) => ds.find((d) => (d.usedBy || []).includes(id))
      const a = on('A')
      const b = on('B')
      if (!a || !b) throw bad(400, '두 화면이 모두 모니터에 나와 있어야 바꿀 수 있어요')
      st.screens.A.display = { id: b.id, label: `모니터 ${b.index}` }
      st.screens.B.display = { id: a.id, label: `모니터 ${a.index}` }
      st.screens.A.rev++
      st.screens.B.rev++
      pushState()
      hooks.onScreens()
      return { ok: true }
    },
    '/api/screen/add': (body) => {
      const ids = mediaIds()
      const add = [].concat(body.mediaIds || []).filter((id) => ids.has(id))
      for (const id of targets(body.screen)) {
        const s = st.screens[id]
        patchScreen(id, { list: [...s.list, ...add.map((mediaId) => ({ mediaId }))] })
      }
      return { ok: true }
    },
    '/api/screen/copy': (body) => {
      const from = st.screens[body.from]
      if (!from || !st.screens[body.to] || body.from === body.to) throw bad(400, 'A · B 를 골라 주세요')
      const { list, fit, imageSec, transition, shuffle, pinned } = from
      patchScreen(body.to, { list: list.map((it) => ({ mediaId: it.mediaId, sec: it.sec })), fit, imageSec, transition, shuffle, pinned })
      return { ok: true }
    },
    '/api/cmd': (body) => {
      const cmd = String(body.cmd || '')
      if (!['next', 'prev', 'goto', 'identify', 'reload'].includes(cmd)) throw bad(400, '모르는 명령')
      for (const id of targets(body.screen)) broadcast({ type: 'cmd', screen: id, cmd, arg: body.arg ?? null })
      return { ok: true }
    },
    '/api/pin/show': (_body, ctx) => {
      // 사이니지 PC 안 제어판(트레이 · 관리자 창)에서만 — 번호를 잊었을 때
      if (!ctx.local || ctx.remote) throw bad(403, '현재 접속 비밀번호는 사이니지 PC 에서만 볼 수 있어요')
      return { pin: st.pin }
    },
    '/api/pin': (body, ctx) => {
      if (ctx.remote) throw bad(403, '접속 비밀번호는 사이니지 PC 나 같은 와이파이에서만 바꿀 수 있어요')
      const pin = String(body.pin || '')
      if (!/^\d{4,8}$/.test(pin)) throw bad(400, '숫자 4~8자리')
      st.pin = pin
      store.saveNow()
      return { ok: true }
    },
    '/api/thumb': (body) => {
      // 원격 제어판용 — 작은 그림을 글자(data URL)로
      const m = st.media.find((x) => x.id === body.id)
      if (!m || !m.thumb) throw bad(404, '없음')
      return { id: m.id, data: 'data:image/jpeg;base64,' + fs.readFileSync(path.join(thumbDir, m.id + '.jpg')).toString('base64') }
    },
    '/api/remote': (body, ctx) => {
      // 원격 켬 · 끔 · 코드 새로 — 원격에서 부르면 스스로 끊기니 이 PC · 와이파이에서만
      if (ctx.remote) throw bad(403, '원격 설정은 사이니지 PC 나 같은 와이파이에서만 바꿀 수 있어요')
      if (body.newCode) st.remoteCode = makeRemoteCode()
      if (typeof body.on === 'boolean') st.remoteOn = body.on
      store.saveNow()
      hooks.onRemote(body.newCode ? 'code' : st.remoteOn ? '' : 'off')
      broadcast({ type: 'info', info: info() })
      return { ok: true }
    },
    '/api/restart': () => {
      setTimeout(() => hooks.restart(), 500)
      return { ok: true }
    },
    // ── 앱(관리자 창 · 제어판 「앱」 탭)
    '/api/app/check': () => hooks.update.check(), // 새 버전이 있는지만
    '/api/app/update': () => hooks.update.install(), // 있으면 받아 깔고 다시 켬
    '/api/app/place': () => {
      hooks.onScreens(true) // 「화면 다시 맞추기」 — 두 창을 다시 전체 화면으로
      return { ok: true }
    },
    '/api/app/admin-close': (_body, ctx) => {
      if (ctx.local && !ctx.remote) hooks.closeAdmin()
      return { ok: true }
    },
    '/api/app/quit': (_body, ctx) => {
      // 끄면 휴대폰 · 원격으로는 다시 켤 수 없다 → 사이니지 PC 안에서만
      if (!ctx.local || ctx.remote) throw bad(403, '앱 끄기는 사이니지 PC 의 관리자 창에서만 할 수 있어요')
      setTimeout(() => hooks.quit(), 400)
      return { ok: true }
    },
  }
  async function rpc(p, body, ctx = {}) {
    const fn = actions[p]
    if (!fn) return { code: 404, body: { error: 'not found' } }
    try {
      return { code: 200, body: await fn(body || {}, ctx) }
    } catch (e) {
      return { code: e.code || 500, body: { error: e.message } }
    }
  }

  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, 'http://x')
    const p = decodeURIComponent(url.pathname)
    try {
      if (p.startsWith('/api/')) return await api(req, res, url)
      if (p === '/' || p === '/index.html') return serveFile(req, res, path.join(webDir, 'control.html'), MIME['.html'])
      if (/^\/screen\/[AB]$/.test(p)) {
        if (!isLocal(req)) return json(res, 403, { error: '화면은 이 PC 안에서만' })
        return serveFile(req, res, path.join(webDir, 'player.html'), MIME['.html'])
      }
      if (p === '/worker/thumb') {
        if (!isLocal(req)) return json(res, 403, { error: 'local only' })
        return serveFile(req, res, path.join(webDir, 'thumb.html'), MIME['.html'])
      }
      if (p === '/qr.svg') {
        const text = url.searchParams.get('t') || info().urls[0] || `http://localhost:${port}`
        res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-cache' })
        return res.end(hooks.qrSvg(text))
      }
      if (!authed(req)) {
        res.writeHead(401)
        return res.end()
      }
      let m = /^\/media\/([A-Za-z0-9]+\.[a-z0-9]+)$/.exec(p)
      if (m) return serveFile(req, res, path.join(mediaDir, m[1]), null, 'max-age=31536000, immutable')
      m = /^\/thumb\/([A-Za-z0-9]+)\.jpg$/.exec(p)
      if (m) return serveFile(req, res, path.join(thumbDir, m[1] + '.jpg'), 'image/jpeg', 'no-cache')
      res.writeHead(404)
      res.end()
    } catch (e) {
      if (!res.headersSent) json(res, 500, { error: e.message })
      else res.end()
    }
  })
  server.requestTimeout = 0 // 큰 영상 올리기가 중간에 끊기지 않게
  server.headersTimeout = 60e3

  return {
    server,
    rpc,
    actions,
    addMediaFile,
    tmpPath: () => path.join(mediaDir, newId() + '.part'),
    onBroadcast: (fn) => listeners.add(fn),
    setRemoteStatus: (r) => {
      remoteStatus = { ...remoteStatus, ...r }
      broadcast({ type: 'info', info: info() })
    },
    listen: () =>
      new Promise((resolve, reject) => {
        server.once('error', reject)
        server.listen(port, '0.0.0.0', () => resolve())
      }),
    st,
    status,
    info,
    mediaPath: (m) => path.join(mediaDir, m.file),
    thumbPath: (m) => path.join(thumbDir, m.id + '.jpg'),
    updateMedia,
    broadcast,
    broadcastDisplays: () => broadcast({ type: 'displays', displays: hooks.displays() }),
    identify: () => {
      for (const id of SCREENS) broadcast({ type: 'cmd', screen: id, cmd: 'identify', arg: null })
    },
    saveNow: store.saveNow,
    pushInfo: () => broadcast({ type: 'info', info: info() }),
  }
}

module.exports = { createServer, SCREENS }
