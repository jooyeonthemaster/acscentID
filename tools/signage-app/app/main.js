// ACSCENT 사이니지 앱(윈도우) — PC 한 대에 모니터 두 대(A · B)를 붙여 사진 · 영상을 띄운다 (2026-12-20)
//   · 모니터마다 전체 화면 창 하나(/screen/A · /screen/B). 모니터가 빠지거나 다시 꽂히면 저절로 자리를 다시 잡는다.
//   · 같은 와이파이의 휴대폰 · 노트북에서 http://<이 PC 주소>:17890 → 번호(기본 2580) → 올리기 · 목록 · 다음 · 멈춤 · 검은 화면
//   · 이 PC 안(트레이 아이콘 · Ctrl+Shift+F11)에서는 번호 없이 제어판이 열린다 — 원격 접속(파섹 · 애니데스크)으로 써도 된다
//   · 끄기: 트레이 아이콘 「끄기」 또는 Ctrl+Shift+F12
// 설치하면 C:\ACSCENT-SIGNAGE (실행 파일 옆 config.json · userdata\ · 사진영상_넣기\).
'use strict'
const { app, BrowserWindow, screen, Tray, Menu, globalShortcut, powerSaveBlocker, dialog, session, nativeImage } = require('electron')
const path = require('path')
const fs = require('fs')
const QRCode = require('qrcode/lib/core/qrcode')
const svgTag = require('qrcode/lib/renderer/svg-tag')
const { createServer, SCREENS } = require('./server')
const { startRemote } = require('./remote')

// 다른 와이파이에서 다루기(원격) — 설치 파일을 만들 때 remote-config.json(공개 키 · 원격 페이지 주소)을 넣는다. 시험은 환경 변수로
function remoteConf() {
  let c = {}
  try {
    c = JSON.parse(fs.readFileSync(path.join(__dirname, 'remote-config.json'), 'utf8'))
  } catch {}
  const url = process.env.SIGNAGE_SB_URL || c.url
  const anon = process.env.SIGNAGE_SB_ANON || c.anon
  const page = process.env.SIGNAGE_REMOTE_PAGE || c.page
  return url && anon && page ? { url, anon, page, relay: page.replace(/\/$/, '') + '/api/relay' } : null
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
/** 알아서: 모니터가 셋 이상이면(이 PC 모니터 + 사이니지 둘) 주 모니터가 아닌 것 둘, 둘이면 왼쪽부터 A · B, 하나면 A 만 */
function autoPick() {
  const all = sortedDisplays()
  const primary = screen.getPrimaryDisplay().id
  const others = all.filter((d) => d.id !== primary)
  const pool = all.length >= 3 && others.length >= 2 ? others : all
  return { A: pool[0] || null, B: pool[1] || null }
}
function wantedDisplay(id) {
  const want = srv.st.screens[id].display
  if (want === 'off') return null
  const all = screen.getAllDisplays()
  if (want && typeof want === 'object') {
    const found = all.find((d) => d.id === want.id)
    if (found) return found
  }
  return autoPick()[id] // 고른 모니터가 빠졌으면 알아서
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
function placeWindows() {
  placing = placing.then(async () => {
    for (const id of SCREENS) {
      const d = WINDOWED ? { id: 0 } : wantedDisplay(id)
      if (!d) {
        if (wins[id]) wins[id].hide()
        if (wins[id]) wins[id].__display = null
        continue
      }
      if (!wins[id] || wins[id].isDestroyed()) wins[id] = makeScreenWindow(id)
      const w = wins[id]
      if (w.__display !== d.id || !w.isVisible()) await putOn(w, d)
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
    autoHideMenuBar: true,
    backgroundColor: '#15161a',
    webPreferences: { contextIsolation: true, sandbox: true },
  })
  if (!WINDOWED) control.setAlwaysOnTop(true, 'screen-saver', 1) // 사이니지 전체 화면 위로
  control.loadURL(BASE + '/')
  control.on('closed', () => (control = null))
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
      srv.updateMedia(m.id, { bad: r && r.err === 'timeout' ? '읽는 데 너무 오래 걸립니다' : '이 PC 에서 열리지 않는 형식입니다(영상이면 H.264 mp4 로 바꿔 주세요)' })
    }
  }
  working = false
}

function trayIcon() {
  const ico = path.join(__dirname, 'signage.ico')
  const img = fs.existsSync(ico) ? nativeImage.createFromPath(ico) : nativeImage.createEmpty()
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
      { label: `휴대폰으로: ${srv.info().urls[0] || '(인터넷 · 와이파이 연결 없음)'}`, enabled: false },
      { type: 'separator' },
      { label: '제어판 열기', click: openControl },
      { label: '화면 번호 보이기', click: () => srv.identify() },
      { label: '창 자리 다시 잡기', click: () => placeWindows() },
      { type: 'separator' },
      { label: '다시 시작', click: () => restart() },
      { label: '끄기', click: () => app.exit(0) },
    ])
  tray.setContextMenu(menu())
  tray.on('click', openControl)
  setInterval(() => tray && tray.setContextMenu(menu()), 60e3).unref()
}
// 시험용 — 화면 · 제어판 창을 그대로 찍는다(맥 화면 캡처 권한 없이). target: A · B · control(휴대폰 크기)
let shotWin = null
async function devShot(target, opt) {
  if (target === 'A' || target === 'B') return (await wins[target].webContents.capturePage()).toPNG()
  if (!shotWin || shotWin.isDestroyed()) shotWin = new BrowserWindow({ show: false, width: 390, height: 844, webPreferences: { contextIsolation: true, sandbox: true } })
  shotWin.setContentSize(Number(opt.w) || 390, Number(opt.h) || 844)
  await shotWin.loadURL(BASE + '/' + (opt.hash ? '#' + opt.hash : ''))
  await new Promise((r) => setTimeout(r, 1500))
  if (opt.js) await shotWin.webContents.executeJavaScript(String(opt.js))
  await new Promise((r) => setTimeout(r, Number(opt.wait) || 800))
  return (await shotWin.webContents.capturePage()).toPNG()
}

function restart() {
  try {
    srv.saveNow()
  } catch {}
  app.relaunch()
  app.exit(0)
}

async function start() {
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
      qrSvg,
      devShot, // 시험(SIGNAGE_TEST=1)에서만 서버가 부른다
      onRemote: () => remote && remote.reconnect(),
      remotePage: RCONF ? RCONF.page : '',
    },
  })
  try {
    await srv.listen()
  } catch (e) {
    dialog.showErrorBox('ACSCENT 사이니지', `제어 서버를 열지 못했습니다(포트 ${PORT}).\n이미 켜져 있거나 다른 프로그램이 쓰고 있습니다.\n\n${e.message}`)
    app.exit(1)
    return
  }
  if (RCONF && config.remote !== false) {
    try {
      remote = startRemote({ srv, conf: RCONF })
    } catch (e) {
      console.error('remote', e)
    }
  }
  powerSaveBlocker.start('prevent-display-sleep')
  for (const ev of ['display-added', 'display-removed', 'display-metrics-changed']) screen.on(ev, placeSoon)
  await placeWindows()
  buildTray()
  globalShortcut.register('Control+Shift+F12', () => app.exit(0))
  globalShortcut.register('Control+Shift+F11', openControl)
  // 작은 그림이 없는 것(지난번에 끄다 만 것)
  for (const m of srv.st.media) if (!m.thumb && !m.bad) queueThumb(m)
  console.log(`ACSCENT 사이니지 ${VERSION} — ${srv.info().urls.join(' · ') || BASE}`)
  if (process.env.SIGNAGE_OPEN_CONTROL === '1') openControl()
}
