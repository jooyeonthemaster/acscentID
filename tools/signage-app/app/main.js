// ACSCENT 사이니지 앱(윈도우) — PC 한 대에 모니터 두 대(A · B)를 붙여 사진 · 영상을 띄운다 (2026-12-20)
//   · 모니터마다 전체 화면 창 하나(/screen/A · /screen/B). 모니터가 빠지거나 다시 꽂히면 저절로 자리를 다시 잡는다.
//   · 같은 와이파이의 휴대폰 · 노트북에서 http://<이 PC 주소>:17890 → 번호(기본 2580) → 올리기 · 목록 · 다음 · 멈춤 · 검은 화면
//   · 이 PC 안(트레이 아이콘 · Ctrl+Shift+F11)에서는 번호 없이 제어판이 열린다 — 원격 접속(파섹 · 애니데스크)으로 써도 된다
//   · 관리자 창: 사이니지 화면 오른쪽 아래를 2초 누르고 번호 → 그 모니터에 제어판(목록 · 업데이트 · 앱 끄기)
//   · 끄기: 관리자 창 「앱 끄기」 · 트레이 아이콘 「끄기」 · Ctrl+Shift+F12
//   · 업데이트(updater.js): 새벽 3~5시에 새 버전이면 스스로 깔고 다시 켠다(켤 때는 확인만) · 「최신 버전으로 업데이트」는 확인 뒤 바로
// 설치하면 C:\ACSCENT-SIGNAGE (실행 파일 옆 config.json · userdata\ · 사진영상_넣기\).
'use strict'
const { app, BrowserWindow, screen, Tray, Menu, globalShortcut, powerSaveBlocker, dialog, session, nativeImage, shell, ipcMain, net } = require('electron')
const path = require('path')
const fs = require('fs')
const QRCode = require('qrcode/lib/core/qrcode')
const svgTag = require('qrcode/lib/renderer/svg-tag')
const { createServer, SCREENS } = require('./server')
const { startRemote } = require('./remote')
const updater = require('./updater')

// 다른 와이파이에서 다루기(원격) — 설치 파일을 만들 때 remote-config.json(공개 키 · 원격 페이지 주소)을 넣는다. 시험은 환경 변수로
function remoteConf() {
  let c = {}
  try {
    c = JSON.parse(fs.readFileSync(path.join(__dirname, 'remote-config.json'), 'utf8'))
  } catch {}
  const url = process.env.SIGNAGE_SB_URL || c.url
  const anon = process.env.SIGNAGE_SB_ANON || c.anon
  const page = process.env.SIGNAGE_REMOTE_PAGE || c.page
  // relay 는 원격 페이지 본래 주소로 바로(jimfflex 프록시를 거치면 우회 연결의 20초 기다리기가 끊길 수 있어서)
  const relay = process.env.SIGNAGE_RELAY || c.relay || 'https://acscent-signage.vercel.app/api/relay'
  return url && anon && page ? { url, anon, page, relay } : null
}

// 주소 받기는 크롬 네트워크로 — 윈도우 프록시 · 회사 보안 인증서를 브라우저와 똑같이 탄다(Node 는 그걸 모른다) (2026-12-23)
const netFetch = (url, opts) => net.fetch(url, { ...(opts || {}), bypassCustomProtocolHandlers: true })

// 원격 실시간 연결을 하는 숨은 크롬 창(web/bridge.html) — remote.js 가 부른다
function makeBridge() {
  // 시험: 행사장처럼 웹소켓만 막기(SIGNAGE_TEST=1 SIGNAGE_TEST_BLOCK_WS=1)
  if (process.env.SIGNAGE_TEST === '1' && process.env.SIGNAGE_TEST_BLOCK_WS === '1' && !makeBridge.blocked) {
    makeBridge.blocked = true
    session.defaultSession.webRequest.onBeforeRequest({ urls: ['wss://*/*', 'ws://*/*'] }, (_d, cb) => cb({ cancel: true }))
  }
  const win = new BrowserWindow({
    show: false,
    width: 200,
    height: 200,
    skipTaskbar: true,
    webPreferences: { preload: path.join(__dirname, 'bridge-preload.js'), contextIsolation: true, sandbox: true, backgroundThrottling: false },
  })
  let ready = false
  let cb = () => {}
  const queue = []
  const flush = () => {
    while (queue.length && !win.isDestroyed()) win.webContents.send('sg-bridge', queue.shift())
  }
  const onIpc = (e, m) => {
    if (win.isDestroyed() || e.sender !== win.webContents || !m) return
    if (m.ev === 'ready') {
      clearTimeout(readyTimer)
      ready = true
      flush()
    }
    cb(m)
  }
  ipcMain.on('sg-bridge', onIpc)
  const readyTimer = setTimeout(() => !ready && cb({ ev: 'ready', ok: false }), 15e3)
  const destroy = () => {
    clearTimeout(readyTimer)
    ipcMain.removeListener('sg-bridge', onIpc)
    if (!win.isDestroyed()) win.destroy()
  }
  win.webContents.on('render-process-gone', () => {
    destroy()
    setTimeout(() => remote && remote.bridgeGone(), 3000)
  })
  win.loadFile(path.join(__dirname, 'web', 'bridge.html')).catch(() => {})
  return {
    kind: 'chrome',
    on: (f) => (cb = f),
    post: (m) => {
      if (win.isDestroyed()) return
      queue.push(m)
      if (ready) flush()
    },
    destroy,
  }
}

const VERSION = require('./package.json').version
const ROOT = process.env.SIGNAGE_DATA ? path.resolve(process.env.SIGNAGE_DATA) : app.isPackaged ? path.dirname(process.execPath) : path.join(__dirname, '..', 'dev-data')
const WINDOWED = process.env.SIGNAGE_WINDOWED === '1' // 맥에서 시험할 때 — 전체 화면 대신 작은 창 둘
fs.mkdirSync(ROOT, { recursive: true })
app.setPath('userData', path.join(ROOT, 'userdata', 'electron'))

let config = { port: 17890 }
try {
  config = { ...config, ...JSON.parse(fs.readFileSync(path.join(ROOT, 'config.json'), 'utf8').replace(/^\uFEFF/, '')) }
} catch {}
const PORT = Number(config.port) || 17890
const UPDATE_URL = config.updateUrl || process.env.SIGNAGE_UPDATE_URL || updater.DEFAULT_UPDATE_URL
const AUTO_UPDATE = config.autoUpdate !== false
const BASE = `http://127.0.0.1:${PORT}`

app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
app.commandLine.appendSwitch('disable-features', 'HardwareMediaKeyHandling,MediaSessionService')
if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => openControl())
  app.whenReady().then(start)
}
app.on('window-all-closed', () => {}) // 창이 다 닫혀도 트레이로 계속

const wins = { A: null, B: null }
let control = null
let admin = null
let tray = null
let srv = null
let remote = null
const RCONF = remoteConf()

const qrSvg = (text) => svgTag.render(QRCode.create(text, { errorCorrectionLevel: 'M' }), { margin: 2, color: { dark: '#000000ff', light: '#ffffffff' } })

// ── 모니터
function sortedDisplays() {
  return screen.getAllDisplays().slice().sort((a, b) => a.bounds.x - b.bounds.x || a.bounds.y - b.bounds.y)
}
function displayList() {
  const primary = screen.getPrimaryDisplay().id
  return sortedDisplays().map((d, i) => ({
    id: d.id,
    index: i + 1,
    label: d.label || '',
    w: Math.round(d.size.width * d.scaleFactor),
    h: Math.round(d.size.height * d.scaleFactor),
    primary: d.id === primary,
    rotation: d.rotation,
    usedBy: SCREENS.filter((s) => wins[s] && wins[s].__display === d.id),
  }))
}
// 이 PC 에 PC 용 모니터(주 모니터)가 따로 있는지 기억한다 — 모니터가 셋이었던 적이 있으면 그렇다고 본다.
// 그래야 사이니지 하나가 빠졌을 때 A 가 PC 모니터를 덮지 않는다.
const MON_FILE = path.join(ROOT, 'userdata', 'monitors.json')
let monMem = { pcMonitor: false }
try {
  monMem = { ...monMem, ...JSON.parse(fs.readFileSync(MON_FILE, 'utf8')) }
} catch {}
function rememberMonitors() {
  if (screen.getAllDisplays().length >= 3 && !monMem.pcMonitor) {
    monMem.pcMonitor = true
    try {
      fs.mkdirSync(path.dirname(MON_FILE), { recursive: true })
      fs.writeFileSync(MON_FILE, JSON.stringify(monMem))
    } catch {}
  }
}
/** 알아서 고를 모니터 차례 — PC 모니터가 따로 있으면 그것은 빼고(사이니지만), 아니면 왼쪽부터 */
function autoPool() {
  const all = sortedDisplays()
  const primary = screen.getPrimaryDisplay().id
  const others = all.filter((d) => d.id !== primary)
  if (all.length >= 3 || (monMem.pcMonitor && others.length)) return others
  return all
}
/** A · B 가 실제로 갈 모니터 — 직접 고른 것 먼저, 나머지는 「알아서」 차례에서 아직 아무도 안 쓰는 것. 한 모니터에 둘이 겹치지 않는다 */
function resolveDisplays() {
  const all = screen.getAllDisplays()
  const out = { A: null, B: null }
  const taken = new Set()
  const auto = []
  for (const id of SCREENS) {
    const want = srv.st.screens[id].display
    if (want === 'off') continue
    const found = want && typeof want === 'object' ? all.find((d) => d.id === want.id) : null
    if (found && !taken.has(found.id)) {
      out[id] = found
      taken.add(found.id)
    } else auto.push(id) // 「알아서」 · 고른 모니터가 빠졌거나 다른 화면이 먼저 씀
  }
  const pool = autoPool().filter((d) => !taken.has(d.id))
  for (const id of auto) {
    const d = pool.shift()
    if (d) out[id] = d
  }
  return out
}

async function putOn(w, d) {
  if (WINDOWED) {
    const i = w.__screen === 'A' ? 0 : 1
    w.setBounds({ x: 40 + i * 500, y: 80, width: 480, height: 270 })
    w.showInactive()
    return
  }
  if (w.isFullScreen()) {
    w.setFullScreen(false)
    await new Promise((r) => setTimeout(r, 400))
  }
  w.setBounds(d.bounds)
  w.setFullScreen(true)
  w.setAlwaysOnTop(true, 'screen-saver')
  w.showInactive()
}

function makeScreenWindow(id) {
  const w = new BrowserWindow({
    show: false,
    frame: false,
    backgroundColor: '#000000',
    autoHideMenuBar: true,
    skipTaskbar: !WINDOWED,
    title: `ACSCENT 사이니지 ${id}`,
    webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true },
  })
  w.__screen = id
  w.loadURL(`${BASE}/screen/${id}`)
  // 화면이 죽거나 멈추면 다시 띄운다
  w.webContents.on('render-process-gone', () => setTimeout(() => !w.isDestroyed() && w.reload(), 1500))
  w.on('unresponsive', () => setTimeout(() => !w.isDestroyed() && w.webContents.forcefullyCrashRenderer(), 8000))
  w.webContents.on('did-fail-load', () => setTimeout(() => !w.isDestroyed() && w.loadURL(`${BASE}/screen/${id}`), 2000))
  w.on('closed', () => {
    if (wins[id] === w) wins[id] = null
  })
  return w
}

let placing = Promise.resolve()
/** force = 「화면 다시 맞추기」 — 자리가 같아 보여도 두 창을 다시 전체 화면으로 놓는다 */
function placeWindows(force) {
  placing = placing.then(async () => {
    rememberMonitors()
    const want = WINDOWED ? { A: { id: 0 }, B: { id: 0 } } : resolveDisplays()
    for (const id of SCREENS) {
      const d = want[id]
      if (!d) {
        if (wins[id]) wins[id].hide()
        if (wins[id]) wins[id].__display = null
        continue
      }
      if (!wins[id] || wins[id].isDestroyed()) wins[id] = makeScreenWindow(id)
      const w = wins[id]
      if (force === true || w.__display !== d.id || !w.isVisible() || (!WINDOWED && !w.isFullScreen())) await putOn(w, d)
      w.__display = d.id
    }
    srv.broadcastDisplays()
  }).catch((e) => console.error('placeWindows', e))
  return placing
}
let placeTimer = null
const placeSoon = () => {
  clearTimeout(placeTimer)
  placeTimer = setTimeout(placeWindows, 1200)
}

// ── 제어판(이 PC 안) — 번호 없이
function openControl() {
  if (control && !control.isDestroyed()) {
    control.show()
    control.focus()
    return
  }
  const d = screen.getPrimaryDisplay()
  control = new BrowserWindow({
    width: Math.min(1180, d.workArea.width - 80),
    height: Math.min(860, d.workArea.height - 80),
    x: d.workArea.x + 40,
    y: d.workArea.y + 40,
    title: 'ACSCENT 사이니지 — 제어판',
    ...(ICON ? { icon: ICON } : {}),
    autoHideMenuBar: true,
    backgroundColor: '#15161a',
    webPreferences: { contextIsolation: true, sandbox: true },
  })
  if (!WINDOWED) control.setAlwaysOnTop(true, 'screen-saver', 1) // 사이니지 전체 화면 위로
  control.loadURL(BASE + '/?pc=1')
  control.on('closed', () => (control = null))
}

// ── 관리자 창 — 사이니지 화면 오른쪽 아래 2초 + 번호. 그 모니터 위에 제어판을 크게(테두리 없이 · 「닫기」 단추)
function displayOf(id) {
  const all = screen.getAllDisplays()
  if (id === 'cursor') return screen.getDisplayNearestPoint(screen.getCursorScreenPoint())
  const w = wins[id]
  return (w && !w.isDestroyed() && all.find((d) => d.id === w.__display)) || screen.getPrimaryDisplay()
}
/** id = 'A' · 'B'(그 사이니지 위) · 'cursor'(트레이에서 — 마우스가 있는 모니터) */
function openAdmin(id) {
  if (admin && !admin.isDestroyed()) admin.destroy()
  const b = WINDOWED ? { x: 60, y: 60, width: 1000, height: 720 } : displayOf(id).bounds
  const width = WINDOWED ? b.width : Math.min(b.width - 24, Math.max(400, Math.round(b.width * 0.92)))
  const height = WINDOWED ? b.height : Math.min(b.height - 24, Math.max(400, Math.round(b.height * 0.92)))
  admin = new BrowserWindow({
    x: Math.round(b.x + (b.width - width) / 2),
    y: Math.round(b.y + (b.height - height) / 2),
    width,
    height,
    frame: false,
    show: false,
    skipTaskbar: true,
    backgroundColor: '#15161a',
    title: 'ACSCENT 사이니지 — 관리자',
    webPreferences: { contextIsolation: true, sandbox: true },
  })
  admin.setAlwaysOnTop(true, 'screen-saver', 2) // 사이니지 전체 화면 위로
  // 큰 화면(4K · 100%)에서도 글자가 읽히게 — 가로 1100 · 세로 760 을 기준으로 키운다
  const zoom = Math.max(1, Math.min(2, Math.min(width / 1100, height / 760)))
  admin.webContents.on('did-finish-load', () => admin && !admin.isDestroyed() && admin.webContents.setZoomFactor(zoom))
  admin.loadURL(BASE + `/?pc=1&admin=1&tab=app`)
  admin.once('ready-to-show', () => {
    admin.show()
    admin.focus()
  })
  admin.on('closed', () => (admin = null))
}
function closeAdmin() {
  if (admin && !admin.isDestroyed()) admin.close()
}

// ── 업데이트 — 상태는 제어판 「앱」 탭에 보인다(info.update)
// 다시 켠 뒤 「1.2.0 → 1.2.1 로 업데이트했습니다」를 하루 동안 보여 준다
const UPDATED_FILE = path.join(ROOT, 'userdata', 'updated.json')
let justUpdated = null
try {
  const j = JSON.parse(fs.readFileSync(UPDATED_FILE, 'utf8'))
  if (j.to === VERSION && Date.now() - j.at < 24 * 3600e3) justUpdated = j
} catch {}
let upd = { state: 'idle', current: VERSION, latest: null, checkedAt: 0, error: '', auto: AUTO_UPDATE, justUpdated }
let installing = null
function setUpd(patch) {
  upd = { ...upd, ...patch }
  if (srv) srv.pushInfo()
}
const httpError = (code, msg) => Object.assign(new Error(msg), { code })
async function checkUpdate() {
  if (installing) return { ...upd }
  setUpd({ state: 'checking', error: '' })
  try {
    const info = await updater.latest({ updateUrl: UPDATE_URL })
    const newer = updater.compareVersion(info.version, VERSION) > 0
    setUpd({ state: newer ? 'available' : 'latest', latest: info.version, checkedAt: Date.now() })
    return { ...upd, info }
  } catch (e) {
    setUpd({ state: 'error', error: e.message, checkedAt: Date.now() })
    throw httpError(502, e.message)
  }
}
function installUpdate(info, reason) {
  if (installing) return installing
  installing = (async () => {
    try {
      if (!app.isPackaged && process.env.SIGNAGE_ALLOW_UPDATE !== '1') throw new Error('개발 버전에서는 설치하지 않아요')
      setUpd({ state: 'downloading', error: '' })
      const u = await updater.download(info, { updateUrl: UPDATE_URL })
      setUpd({ state: 'installing' })
      updater.apply(u, __dirname)
      console.log('업데이트 설치', VERSION, '→', u.version, `(${reason})`)
      try {
        fs.writeFileSync(UPDATED_FILE, JSON.stringify({ from: VERSION, to: u.version, at: Date.now(), reason }))
      } catch {}
      setUpd({ state: 'restarting', latest: u.version })
      setTimeout(restart, 1500)
      return u.version
    } catch (e) {
      installing = null
      setUpd({ state: 'error', error: e.message })
      throw e
    }
  })()
  return installing
}
const updateHooks = {
  check: async () => {
    const r = await checkUpdate()
    delete r.info
    return r
  },
  // 확인은 기다리고(새 버전이 없으면 바로 「최신」), 받기 · 깔기는 뒤에서 — 진행은 info.update 로 보인다
  install: async () => {
    const r = await checkUpdate()
    if (r.state === 'restarting' || r.state === 'downloading' || r.state === 'installing') return { started: true, version: r.latest }
    if (r.state !== 'available') return { upToDate: true, version: VERSION }
    installUpdate(r.info, '관리자').catch(() => {})
    return { started: true, version: r.latest }
  },
}
// 켤 때(20초 뒤) · 1시간마다 확인만 한다. 스스로 까는 것은 새벽 3~5시에만(행사 중 · 재부팅 뒤에 화면이 꺼지지 않게)
function autoUpdateLoop() {
  const tick = async () => {
    try {
      const r = await checkUpdate()
      // 한국 시간으로 — 행사 PC 시간대가 미국으로 되어 있으면 저녁 8~10시에 깔려 버린다(12/23 현장 PC)
      const hour = Number(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Seoul', hour: 'numeric', hourCycle: 'h23' }).format(new Date()))
      if (r.state === 'available' && AUTO_UPDATE && hour >= 3 && hour < 5) await installUpdate(r.info, '새벽')
    } catch {}
  }
  setTimeout(tick, 20e3)
  setInterval(tick, 60 * 60e3).unref()
}

// ── 작은 그림 · 길이 · 크기 — 숨은 창이 영상 한 장면을 그려 준다. 못 그리면 이 PC 에서 안 나오는 형식으로 표시
let worker = null
const queue = []
let working = false
async function ensureWorker() {
  if (worker && !worker.isDestroyed()) return worker
  worker = new BrowserWindow({ show: false, width: 400, height: 300, webPreferences: { backgroundThrottling: false, contextIsolation: true, sandbox: true } })
  await worker.loadURL(BASE + '/worker/thumb')
  return worker
}
function queueThumb(m) {
  queue.push(m)
  runQueue()
}
async function runQueue() {
  if (working) return
  working = true
  while (queue.length) {
    const m = queue.shift()
    if (!srv.st.media.find((x) => x.id === m.id)) continue
    let r = null
    try {
      const w = await ensureWorker()
      r = await Promise.race([
        w.webContents.executeJavaScript(`makeThumb(${JSON.stringify('/media/' + m.file)}, ${JSON.stringify(m.type)})`),
        new Promise((resolve) => setTimeout(() => resolve({ ok: false, err: 'timeout' }), 60e3)),
      ])
    } catch (e) {
      r = { ok: false, err: String(e && e.message) }
      if (worker && !worker.isDestroyed()) worker.destroy()
      worker = null
    }
    if (r && r.ok) {
      try {
        fs.writeFileSync(srv.thumbPath(m), Buffer.from(r.data.split(',')[1], 'base64'))
      } catch {}
      srv.updateMedia(m.id, { w: r.w, h: r.h, dur: r.dur || 0, thumb: true, bad: null })
    } else {
      srv.updateMedia(m.id, {
        bad: r && r.err === 'timeout' ? '불러오는 데 너무 오래 걸려요'
          : m.type === 'video' ? '이 PC 에서 재생할 수 없는 영상이에요. 아이폰이면 설정 → 카메라 → 포맷 → 「높은 호환성」으로 다시 찍거나 mp4(H.264)로 바꿔 주세요.'
          : '이 PC 에서 열리지 않는 사진이에요. jpg 로 바꿔 주세요.',
      })
    }
  }
  working = false
}

// 앱 아이콘 — 1.2.2 부터 JIMFFLEX 행사 아이콘(금색 · 화면 두 대). 윈도우가 아이콘을 경로로 기억하니 이름을 바꿔 새로 보이게 한다
const ICON = ['jimfflex-signage.ico', 'signage.ico'].map((f) => path.join(__dirname, f)).find((f) => fs.existsSync(f)) || ''

/** 설치 때 만든 바로 가기(바탕화면 · 시작프로그램)의 아이콘을 지금 아이콘으로 — 업데이트로 아이콘이 바뀌어도 다시 깔지 않게 */
function refreshShortcuts() {
  if (process.platform !== 'win32' || !app.isPackaged || !ICON) return
  const dirs = [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup')]
  let changed = false
  for (const d of dirs) {
    const p = path.join(d, 'ACSCENT 사이니지.lnk')
    try {
      if (!fs.existsSync(p)) continue
      const l = shell.readShortcutLink(p)
      if (String(l.icon || '').toLowerCase() === ICON.toLowerCase()) continue
      if (shell.writeShortcutLink(p, 'update', { icon: ICON, iconIndex: 0 })) changed = true
    } catch {}
  }
  if (changed) {
    try {
      require('child_process').spawn('ie4uinit.exe', ['-show'], { detached: true, stdio: 'ignore', windowsHide: true }).unref()
    } catch {}
  }
}

function trayIcon() {
  const ico = ICON
  const img = ico ? nativeImage.createFromPath(ico) : nativeImage.createEmpty()
  return img.isEmpty() ? img : img.resize({ width: 16, height: 16 })
}
function buildTray() {
  try {
    tray = new Tray(trayIcon())
  } catch {
    return
  }
  const urls = srv.info().urls
  tray.setToolTip(`ACSCENT 사이니지 ${VERSION}\n${urls[0] || ''}`)
  const menu = () =>
    Menu.buildFromTemplate([
      { label: `ACSCENT 사이니지 ${VERSION}`, enabled: false },
      { label: `휴대폰으로: ${srv.info().urls[0] || '와이파이 · 랜선 연결 없음'}`, enabled: false },
      { type: 'separator' },
      { label: '제어판 열기', click: openControl },
      { label: '화면 번호 보이기', click: () => srv.identify() },
      { label: '화면 다시 맞추기', click: () => placeWindows(true) },
      { label: '관리자 창 열기', click: () => openAdmin('cursor') },
      { type: 'separator' },
      { label: '앱 다시 시작', click: () => askThen('사이니지 앱을 다시 시작할까요?', '10초쯤 화면이 꺼졌다 켜져요.', '다시 시작', restart) },
      { label: '앱 끄기', click: () => askQuit() },
    ])
  tray.setContextMenu(menu())
  tray.on('click', openControl)
  setInterval(() => tray && tray.setContextMenu(menu()), 60e3).unref()
}
// 시험용 — 화면 · 제어판 창을 그대로 찍는다(맥 화면 캡처 권한 없이). target: A · B · control(휴대폰 크기)
let shotWin = null
async function devShot(target, opt) {
  if (target === 'A' || target === 'B' || target === 'admin') {
    const w = target === 'admin' ? admin : wins[target]
    if (!w || w.isDestroyed()) throw new Error(target + ' 창 없음')
    if (opt.js) await w.webContents.executeJavaScript(String(opt.js))
    if (opt.js || opt.wait) await new Promise((r) => setTimeout(r, Number(opt.wait) || 600))
    return (await w.webContents.capturePage()).toPNG()
  }
  if (!shotWin || shotWin.isDestroyed()) shotWin = new BrowserWindow({ show: false, width: 390, height: 844, webPreferences: { contextIsolation: true, sandbox: true } })
  shotWin.setContentSize(Number(opt.w) || 390, Number(opt.h) || 844)
  await shotWin.loadURL(BASE + '/' + (opt.hash ? '#' + opt.hash : ''))
  await new Promise((r) => setTimeout(r, 1500))
  if (opt.js) await shotWin.webContents.executeJavaScript(String(opt.js))
  await new Promise((r) => setTimeout(r, Number(opt.wait) || 800))
  return (await shotWin.webContents.capturePage()).toPNG()
}

// 트레이 「끄기 · 다시 시작」 · Ctrl+Shift+F12 — 실수로 손님 화면이 꺼지지 않게 한 번 묻는다
let asking = false
async function askThen(message, detail, okLabel, fn) {
  if (asking) return
  asking = true
  try {
    const r = await dialog.showMessageBox({ type: 'question', title: 'ACSCENT 사이니지', message, detail, buttons: [okLabel, '취소'], defaultId: 1, cancelId: 1, noLink: true })
    if (r.response === 0) fn()
  } finally {
    asking = false
  }
}
const askQuit = () => askThen('사이니지 앱을 끌까요?', '두 모니터 화면이 꺼져요. 다시 켜려면 바탕화면 「ACSCENT 사이니지」를 눌러 주세요.', '앱 끄기', () => app.exit(0))

function restart() {
  try {
    srv.saveNow()
  } catch {}
  app.relaunch()
  app.exit(0)
}

async function start() {
  refreshShortcuts()
  updater.setFetch(netFetch)
  // 소리 나갈 곳(HDMI 스피커) 이름을 읽게 · 다른 권한은 쓰지 않는다
  session.defaultSession.setPermissionCheckHandler((_wc, perm) => ['media', 'speaker-selection'].includes(perm))
  session.defaultSession.setPermissionRequestHandler((_wc, perm, cb) => cb(['media', 'speaker-selection'].includes(perm)))

  srv = createServer({
    dataDir: path.join(ROOT, 'userdata'),
    inboxDir: path.join(ROOT, '사진영상_넣기'),
    port: PORT,
    version: VERSION,
    webDir: path.join(__dirname, 'web'),
    hooks: {
      displays: displayList,
      onScreens: placeWindows,
      onMedia: queueThumb,
      restart,
      quit: () => app.exit(0),
      openAdmin,
      closeAdmin,
      update: updateHooks,
      updateStatus: () => upd,
      qrSvg,
      devShot, // 시험(SIGNAGE_TEST=1)에서만 서버가 부른다
      onRemote: (reason) => remote && remote.reconnect(reason).catch(() => {}),
      remotePage: RCONF ? RCONF.page : '',
    },
  })
  try {
    await srv.listen()
  } catch (e) {
    dialog.showErrorBox('ACSCENT 사이니지', `제어 서버를 열지 못했어요(포트 ${PORT}).\n앱이 이미 실행 중이거나 다른 프로그램이 이 포트를 쓰고 있어요.\n\n${e.message}`)
    app.exit(1)
    return
  }
  if (RCONF && config.remote !== false) {
    try {
      remote = startRemote({ srv, conf: RCONF, makeBridge: process.env.SIGNAGE_NODE_REMOTE === '1' ? null : makeBridge, netFetch, version: VERSION })
    } catch (e) {
      console.error('remote', e)
    }
  }
  powerSaveBlocker.start('prevent-display-sleep')
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, placeSoon)
  await placeWindows()
  buildTray()
  globalShortcut.register('Control+Shift+F12', askQuit)
  globalShortcut.register('Control+Shift+F11', openControl)
  // 작은 그림이 없는 것(지난번에 끄다 만 것)
  for (const m of srv.st.media) if (!m.thumb && !m.bad) queueThumb(m)
  if (app.isPackaged || process.env.SIGNAGE_ALLOW_UPDATE === '1') autoUpdateLoop()
  console.log(`ACSCENT 사이니지 ${VERSION} — ${srv.info().urls.join(' · ') || BASE}`)
  if (process.env.SIGNAGE_OPEN_CONTROL === '1') openControl()
}
