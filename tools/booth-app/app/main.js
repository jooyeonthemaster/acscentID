/**
 * AC'SCENT WOW 포토부스 앱 (Windows exe 셸)
 *
 * 매장 PC 에 이미 있는 NEANDER LAB Photobooth 의 Electron 런타임·캐논 EDSDK·koffi 를
 * 복사해 쓰고(install.ps1), 앱 코드는 이 폴더(resources/app)만 우리 것으로 바꿨다.
 * 원본 NEANDER 앱과 dslrBooth 는 건드리지 않는다.
 *
 * 하는 일
 *   - 부스 웹(/booth)을 전체화면 키오스크로 띄운다 (주소는 exe 옆 config.json 의 appUrl)
 *   - 캐논 DSLR 을 잡아 localhost:9120 으로 넘긴다 (bridge.cjs — 부스 웹이 자동으로 DSLR 을 쓴다)
 *   - 인화는 대화상자 없이 바로 프린터로 (window.boothShell.print)
 *   - 관리자 팝업의 "앱 종료" → 카메라를 놓고 종료 (dslrBooth 가 바로 카메라를 잡을 수 있게)
 *   - 비상 종료: Ctrl+Shift+F12
 *   - 자동 업데이트(updater.js): 켤 때마다 앱 새 버전을 확인해 있으면 깔고 다시 켠다 · 화면(웹)은 캐시를 비우고 새로 받는다.
 *     켜져 있는 동안은 30분마다 앱 새 버전, 10분마다 웹 새 배포를 보고 손님이 없을 때(5분 동안 입력 없음) 적용한다.
 *     배포: node tools/booth-app/publish.mjs → git push(main)
 *   - 키오스크 모드(appUrl 이 /kiosk): 키오스크 웹이 찾는 window.kiosk 를 건다(preload.js) — 영수증(감열) 프린터가 있으면
 *     영수증 PNG 를 ESC/POS 래스터로 바꿔 RAW 로 보내고(raw-print.ps1), 없으면 결과는 휴대폰 QR. 발권 번호는 그날 0001 부터(exe 옆 ticket.json). 화면 배율 'fit' = 설계 560×996 이 다 들어가게. 설치: ACSCENT-Kiosk-Setup.cmd
 */
const { app, BrowserWindow, ipcMain, globalShortcut, session, screen, powerMonitor, nativeImage } = require('electron')
const updater = require('./updater')
const { execFile, fork } = require('child_process')
const os = require('os')
const path = require('path')
const fs = require('fs')

const EXE_DIR = path.dirname(process.execPath)
const CONFIG_PATH = path.join(EXE_DIR, 'config.json')
const LOG_PATH = path.join(EXE_DIR, 'booth.log')

// 로그는 exe 옆 파일로 — 매장 PC 원격 점검용 (카메라 프로세스도 같은 파일에 쓴다)
try {
  // 너무 커지면 새로 시작 (5MB)
  if (fs.statSync(LOG_PATH).size > 5 * 1024 * 1024) fs.unlinkSync(LOG_PATH)
} catch {
  /* 없음 */
}
const logStream = fs.createWriteStream(LOG_PATH, { flags: 'a' })
const log = (...a) => {
  const line = [new Date().toISOString().slice(11, 19), '[app]']
    .concat(a.map((v) => (typeof v === 'string' ? v : JSON.stringify(v))))
    .join(' ')
  console.log(line)
  logStream.write(line + '\n')
}

const DEFAULTS = {
  appUrl: 'https://www.acscent.co.kr/booth',
  /** 비우면 윈도우 기본 프린터 */
  printerName: '',
  /** 용지 이름 — DS-RX1 은 기본 용지가 가로 (6x4) 라서 세로 4x6 을 이름으로 지정해야 한다 */
  paperName: 'PR (4x6)',
  kiosk: true,
  /** 화면 배율 — 큰 모니터에서 글자·버튼이 작아 보이면 키운다 (관리자 팝업에서 변경) */
  zoomFactor: 1,
  /** 앱 자동 업데이트 — false 면 끈다(현장 시험용) */
  autoUpdate: true,
  updateUrl: updater.DEFAULT_UPDATE_URL,
  /** 캐논 DSLR 브리지 — 카메라 없는 키오스크는 false */
  cameraBridge: true,
  /** 키오스크 모드에서 이 기기가 기본으로 도는 체험 모드(관리자 창에서 따로 고르지 않았을 때) — 비우면 매장 기본 */
  defaultMode: '',
  /** 키오스크 웹 관리자 PIN 을 인터넷 없이 확인할 때(앱 종료용) — 비우면 그 확인은 하지 않는다 */
  adminPin: '',
  /** 키오스크 영수증(감열) 프린터 — '' = 켤 때 윈도우 프린터 중에서 찾기, 'none' = 쓰지 않음(QR), 그 밖 = 프린터 이름 */
  receiptPrinter: '',
  /** 헤드 도트 폭 — 0 = 이름에 58 이 있으면 384(58mm), 아니면 576(80mm). 영수증 원판(512)보다 넓으면 가운데 정렬 · 좁으면 줄인다 */
  receiptDots: 0,
  /** 흑백 나누는 밝기(0~255) — 낮출수록 연하게, 올릴수록 진하게 */
  receiptThreshold: 170,
  /** 웹캠을 여는 윈도우 방식 — '' = 크로미움 기본(Media Foundation), 'directshow' = 예전 방식.
   *  키오스크에서 켤 때 웹캠을 한 번 열어 보고, 기본 방식으로 안 열리면 앱이 스스로 'directshow' 로 바꿔 다시 켠다(cameraProbe) */
  cameraBackend: '',
  /** 키오스크에서 켤 때 웹캠 점검(장치 목록 · 한 번 열어 보기 → booth.log) — false 면 안 한다 */
  cameraProbe: true,
}
const clampZoom = (z) => Math.min(2, Math.max(1, Number(z) || 1))
/** 키오스크 화면 설계 크기 — 모든 키오스크 프로그램이 CSS 560×996 으로 짜여 있다(안드로이드 앱과 같은 셈) */
const KIOSK_DESIGN = { w: 560, h: 996 }
/** 'fit' = 설계 크기가 화면에 잘림 없이 다 들어가는 배율(내림 — 올리면 딱 맞춘 화면 아래가 잘린다) */
function zoomFor(z) {
  if (z !== 'fit') return clampZoom(z)
  const { width, height } = screen.getPrimaryDisplay().size
  return Math.max(0.5, Math.min(4, Math.floor(Math.min(width / KIOSK_DESIGN.w, height / KIOSK_DESIGN.h) * 100) / 100))
}

function readConfig() {
  try {
    return { ...DEFAULTS, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8').replace(/^﻿/, '')) }
  } catch {
    return { ...DEFAULTS }
  }
}
const config = readConfig()
if (config.zoomFactor !== 'fit') config.zoomFactor = clampZoom(config.zoomFactor)
/** 화면에 실제로 거는 배율 — 'fit' 은 화면 크기를 알아야 해서 앱이 준비된 뒤 정한다 */
let zoom = 1
const isKioskUrl = (() => {
  try {
    return /^\/kiosk(\/|$)/.test(new URL(config.appUrl).pathname)
  } catch {
    return false
  }
})()

/** 관리자 팝업에서 바꾼 값을 exe 옆 config.json 에 남긴다 (다른 키는 보존) */
function saveConfig(patch) {
  Object.assign(config, patch)
  let current = {}
  try {
    current = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8').replace(/^\uFEFF/, ''))
  } catch {
    /* 없으면 새로 */
  }
  fs.writeFileSync(CONFIG_PATH, JSON.stringify({ ...current, ...patch }, null, 2), 'utf8')
}
const appOrigin = new URL(config.appUrl).origin

// ── 카메라 브리지 (별도 프로세스)
// EDSDK 호출은 동기라 메인 프로세스에서 돌리면 라이브뷰마다 앱 전체가 멈칫한다.
// 같은 exe 를 Node 모드로 하나 더 띄워 맡기고, 죽으면 다시 띄운다.
const BRIDGE_SCRIPT = path.join(__dirname, 'bridge.cjs')
let bridgeProc = null
let bridgeRestarts = 0

function startBridge() {
  if (quitting || bridgeProc || config.cameraBridge === false || !fs.existsSync(BRIDGE_SCRIPT)) return
  bridgeProc = fork(BRIDGE_SCRIPT, [], {
    execPath: process.execPath,
    env: {
      ...process.env,
      ELECTRON_RUN_AS_NODE: '1',
      BOOTH_CAMERA_LOG: LOG_PATH,
      // EDSDK·koffi 는 이 exe 옆 resources 에서 (원본 NEANDER 설치본에 기대지 않게)
      NEANDER_APP_DIR: EXE_DIR,
    },
    stdio: ['ignore', 'ignore', 'ignore', 'ipc'],
    windowsHide: true,
  })
  log('카메라 브리지 시작 pid', bridgeProc.pid)
  bridgeProc.on('exit', (code, signal) => {
    log('카메라 브리지 종료', code ?? signal)
    bridgeProc = null
    if (quitting) return
    // 비정상 종료 — 잠시 뒤 다시 (연속 실패하면 간격을 늘린다)
    bridgeRestarts++
    setTimeout(startBridge, Math.min(30000, 3000 * bridgeRestarts))
  })
}

function stopBridge() {
  return new Promise((resolve) => {
    const proc = bridgeProc
    if (!proc) return resolve()
    const timer = setTimeout(() => {
      try {
        proc.kill()
      } catch {
        /* 이미 종료 */
      }
      resolve()
    }, 2500)
    proc.once('exit', () => {
      clearTimeout(timer)
      resolve()
    })
    try {
      // 세션을 정상적으로 닫아야 다음 앱(dslrBooth)이 카메라를 바로 잡는다
      proc.send('stop')
    } catch {
      proc.kill()
    }
  })
}

// ── 한 대만 실행 (두 번 켜면 카메라를 다툰다)
if (!app.requestSingleInstanceLock()) {
  app.quit()
  process.exit(0)
}

// 매장 개발 서버(http://172.30.x.x)에서 띄울 때도 보안 컨텍스트 전용 기능이 동작하게
if (appOrigin.startsWith('http://') && !/localhost|127\.0\.0\.1/.test(appOrigin)) {
  app.commandLine.appendSwitch('unsafely-treat-insecure-origin-as-secure', appOrigin)
}
app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required')
// 키오스크 — 창이 가려졌다고 판단돼도 라이브뷰·타이머를 늦추지 않는다
app.commandLine.appendSwitch('disable-background-timer-throttling')
app.commandLine.appendSwitch('disable-renderer-backgrounding')
app.commandLine.appendSwitch('disable-backgrounding-occluded-windows')
// 부스 웹 → localhost 카메라 브리지 요청에 권한 프롬프트가 뜨지 않게
// (disable-features 는 한 번에 모아 건다 — 두 번 걸면 앞의 것이 덮인다)
const disabledFeatures = ['LocalNetworkAccessChecks']
if (config.cameraBackend === 'directshow') {
  // 일부 USB 웹캠은 Media Foundation 으로는 안 열리고 DirectShow 로만 열린다
  disabledFeatures.push('MediaFoundationVideoCapture')
  app.commandLine.appendSwitch('force-directshow')
}
app.commandLine.appendSwitch('disable-features', disabledFeatures.join(','))

let win = null
let quitting = false
let retryTimer = null

function loadBooth() {
  if (!win || win.isDestroyed()) return
  clearTimeout(retryTimer)
  win.loadURL(config.appUrl).catch(() => {
    /* did-fail-load 에서 처리 */
  })
}

function showOffline(reason) {
  if (!win || win.isDestroyed()) return
  win.loadFile(path.join(__dirname, 'offline.html'), {
    query: { reason: String(reason || ''), url: config.appUrl },
  })
  clearTimeout(retryTimer)
  retryTimer = setTimeout(loadBooth, 5000)
}

async function quitApp(reason) {
  if (quitting) return
  quitting = true
  log('종료:', reason)
  globalShortcut.unregisterAll()
  await stopBridge()
  app.exit(0)
}

// ── 자동 업데이트
const APP_UPDATE_EVERY_MS = 30 * 60_000
const DEPLOY_CHECK_EVERY_MS = 10 * 60_000
const IDLE_CHECK_MS = 60_000
/** 손님이 없다고 보는 입력 없음 시간(초) — 터치 · 마우스 · 키보드 */
const IDLE_FOR_UPDATE_S = 5 * 60
let pendingUpdate = null
let pendingReload = false
let loadedDeploy = ''

const idleSeconds = () => {
  try {
    return powerMonitor.getSystemIdleTime()
  } catch {
    return 0
  }
}

async function checkAppUpdate(timeoutMs) {
  if (!config.autoUpdate || pendingUpdate) return pendingUpdate
  try {
    const update = await updater.check({ currentVersion: app.getVersion(), updateUrl: config.updateUrl, timeoutMs })
    if (update) {
      log('앱 새 버전 받음', app.getVersion(), '→', update.version)
      pendingUpdate = update
    }
  } catch (e) {
    log('앱 업데이트 확인 실패:', e.message)
  }
  return pendingUpdate
}

/** 받아 둔 새 버전을 깔고 다시 켠다 — 실패하면 지금 버전으로 계속 */
async function installAndRelaunch(update, reason) {
  try {
    await stopBridge()
    updater.apply(update, __dirname)
    log('앱 업데이트 설치', app.getVersion(), '→', update.version, `(${reason})`)
    quitting = true
    globalShortcut.unregisterAll()
    app.relaunch()
    app.exit(0)
    return true
  } catch (e) {
    log('앱 업데이트 설치 실패 — 지금 버전으로 계속:', e.message)
    pendingUpdate = null
    startBridge()
    return false
  }
}

async function checkDeploy() {
  if (pendingReload || !loadedDeploy) return
  try {
    const id = await updater.deployIdOf(config.appUrl)
    if (id && id !== loadedDeploy) {
      log('웹 새 배포', loadedDeploy, '→', id)
      pendingReload = true
    }
  } catch (e) {
    log('웹 배포 확인 실패:', e.message)
  }
}

/** 1분마다 — 손님이 없으면 받아 둔 앱 업데이트 · 웹 새로고침을 적용 */
function applyWhenIdle() {
  if (quitting || idleSeconds() < IDLE_FOR_UPDATE_S) return
  if (pendingUpdate) {
    void installAndRelaunch(pendingUpdate, '손님 없음')
    return
  }
  if (pendingReload) {
    pendingReload = false
    log('웹 새 배포로 새로고침(손님 없음)')
    session.defaultSession.clearCache().catch(() => {}).then(loadBooth)
  }
}

// ── 웹캠 점검 (키오스크) — 켤 때 한 번. 장치 목록 · 윈도우 카메라 권한 · 실제로 한 번 열어 보기를 booth.log 에 남기고,
// 크로미움 기본 방식(Media Foundation)으로 안 열리면 DirectShow 로 바꿔 다시 켠다(한 번만). 그래도 안 되면 기본으로 되돌린다.
let cameraProbed = false
const CAM_CONSENT = 'Software\\Microsoft\\Windows\\CurrentVersion\\CapabilityAccessManager\\ConsentStore\\webcam'
function regValue(key) {
  return new Promise((resolve) => {
    execFile('reg', ['query', key, '/v', 'Value'], { windowsHide: true, timeout: 8000 }, (error, stdout) => {
      resolve(error ? '' : ((String(stdout).match(/Value\s+REG_SZ\s+(\S+)/) || [])[1] || ''))
    })
  })
}
/** 윈도우 개인정보 → 카메라 — 이 사용자의 「앱 · 데스크톱 앱 카메라 액세스」가 꺼져 있으면 켠다(이 키오스크 앱의 카메라라서). 기기 전체(HKLM)는 관리자만 → 로그로 */
async function ensureCameraConsent() {
  if (process.platform !== 'win32') return
  const machine = await regValue(`HKLM\\${CAM_CONSENT}`)
  const user = await regValue(`HKCU\\${CAM_CONSENT}`)
  const desktop = await regValue(`HKCU\\${CAM_CONSENT}\\NonPackaged`)
  log('윈도우 카메라 권한', { 기기: machine || '(없음)', 사용자: user || '(없음)', 데스크톱앱: desktop || '(없음)' })
  if (machine === 'Deny') log('⚠ 기기 전체 카메라 액세스가 꺼져 있음 — 관리자 계정으로 설정 → 개인정보 → 카메라 → 「카메라 액세스」 켜기')
  for (const [key, cur] of [[`HKCU\\${CAM_CONSENT}`, user], [`HKCU\\${CAM_CONSENT}\\NonPackaged`, desktop]]) {
    if (cur !== 'Deny') continue
    await new Promise((resolve) => execFile('reg', ['add', key, '/v', 'Value', '/t', 'REG_SZ', '/d', 'Allow', '/f'], { windowsHide: true, timeout: 8000 }, (e) => {
      log(e ? `카메라 권한 켜기 실패 ${key}: ${e.message}` : `카메라 권한 켬 ${key}`)
      resolve()
    }))
  }
}
async function probeCamera(wc) {
  if (wc.isDestroyed()) return
  await ensureCameraConsent().catch((e) => log('카메라 권한 확인 실패:', e.message))
  let r
  try {
    r = await wc.executeJavaScript(`(async () => {
      const r = {}
      try { r.devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => d.label || '(이름 없음)') } catch (e) { r.devices = 'ERR ' + e.name }
      try {
        const s = await navigator.mediaDevices.getUserMedia({ video: true, audio: false })
        const t = s.getVideoTracks()[0], st = t ? t.getSettings() : {}
        r.ok = (t ? t.label : '?') + ' ' + st.width + 'x' + st.height
        s.getTracks().forEach((x) => x.stop())
        try { r.devices = (await navigator.mediaDevices.enumerateDevices()).filter((d) => d.kind === 'videoinput').map((d) => d.label || '(이름 없음)') } catch {}
      } catch (e) { r.error = e.name + ': ' + e.message }
      return r
    })()`)
  } catch (e) {
    log('웹캠 점검 실패:', e.message)
    return
  }
  const backend = config.cameraBackend === 'directshow' ? 'DirectShow' : 'Media Foundation'
  log('웹캠 점검', backend, r)
  if (r.ok) return
  if (Array.isArray(r.devices) && r.devices.length === 0) {
    log('⚠ 웹캠이 안 보임 — USB 를 다시 꽂거나 다른 포트로, 장치 관리자에서 카메라 · 이미징 장치를 확인')
    return
  }
  if (/NotAllowed|Permission|SecurityError/i.test(r.error || '')) {
    log('⚠ 윈도우가 카메라를 막음 — 설정 → 개인정보 → 카메라 → 「카메라 액세스」 · 「데스크톱 앱이 카메라에 액세스하도록 허용」 켜기')
    return
  }
  if (config.cameraBackend !== 'directshow' && !config.cameraBackendTried) {
    log('웹캠이 기본 방식으로 안 열림 → DirectShow 로 바꿔 다시 켭니다')
    saveConfig({ cameraBackend: 'directshow', cameraBackendTried: true })
    quitting = true
    globalShortcut.unregisterAll()
    app.relaunch()
    app.exit(0)
    return
  }
  if (config.cameraBackend === 'directshow') {
    log('⚠ DirectShow 로도 웹캠이 안 열림 — 기본 방식으로 되돌립니다(다른 프로그램이 카메라를 쓰고 있는지 확인)')
    saveConfig({ cameraBackend: '' })
  } else {
    log('⚠ 웹캠이 안 열림 — 다른 프로그램이 카메라를 쓰고 있는지 확인')
  }
}

function createWindow() {
  const { width, height } = screen.getPrimaryDisplay().bounds
  win = new BrowserWindow({
    width,
    height,
    kiosk: config.kiosk,
    fullscreen: config.kiosk,
    autoHideMenuBar: true,
    backgroundColor: '#0a0a0a',
    icon: path.join(__dirname, 'booth.ico'),
    title: "AC'SCENT WOW 포토부스",
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      spellcheck: false,
      backgroundThrottling: false,
      zoomFactor: zoom,
    },
  })
  win.once('ready-to-show', () => {
    win.show()
    win.focus()
  })
  win.setMenu(null)

  const wc = win.webContents
  // 배율은 페이지마다 다시 건다 (크로미움은 사이트별로 기억해 새 로드 때 되돌아갈 수 있다)
  wc.on('dom-ready', () => wc.setZoomFactor(zoom))
  // 터치 두 손가락 확대 금지 (키오스크)
  wc.on('did-finish-load', () => {
    wc.setVisualZoomLevelLimits(1, 1).catch(() => {})
    // 이 화면을 그린 배포 번호(Vercel ?dpl=) — 새 배포 확인의 기준. 없으면(개발 서버 · 안내 화면) 확인하지 않는다
    if (wc.getURL().startsWith('file:')) return
    wc.executeJavaScript("(document.documentElement.innerHTML.match(/dpl=(dpl_[A-Za-z0-9]+)/)||[])[1]||''")
      .then((id) => {
        if (id && id !== loadedDeploy) log('웹 배포', id)
        loadedDeploy = id || ''
      })
      .catch(() => {})
    if (isKioskUrl && !cameraProbed && config.cameraProbe !== false) {
      cameraProbed = true
      setTimeout(() => void probeCamera(wc), 1500)
    }
  })
  wc.on('did-fail-load', (_e, code, desc, url, isMainFrame) => {
    // -3 = 사용자가 취소(다른 페이지로 이동) — 실패가 아니다
    if (!isMainFrame || code === -3 || url.startsWith('file:')) return
    log('로드 실패:', code, desc, url)
    showOffline(desc)
  })
  wc.on('render-process-gone', (_e, details) => {
    log('화면 프로세스 종료:', details.reason)
    if (!quitting) setTimeout(loadBooth, 2000)
  })
  // 부스 밖으로 나가지 못하게 — 새 창·외부 이동 차단
  wc.setWindowOpenHandler(() => ({ action: 'deny' }))
  wc.on('will-navigate', (event, url) => {
    if (!url.startsWith(appOrigin) && !url.startsWith('file:')) event.preventDefault()
  })

  loadBooth()
}

// ── 부스 웹이 부르는 기능 (preload.js 의 window.boothShell)
ipcMain.handle('booth:info', () => ({
  shell: 'acscent-wow-booth',
  version: app.getVersion(),
  appUrl: config.appUrl,
  printerName: config.printerName || null,
  zoomFactor: zoom,
}))

ipcMain.handle('booth:set-zoom', (event, factor) => {
  const zoomFactor = clampZoom(factor)
  zoom = zoomFactor
  event.sender.setZoomFactor(zoomFactor)
  try {
    saveConfig({ zoomFactor })
  } catch (e) {
    log('설정 저장 실패:', e.message)
  }
  log('화면 배율 →', zoomFactor)
  return { ok: true, zoomFactor }
})

/**
 * 인쇄 — 완성 원판(JPEG)을 프린터로 바로 보낸다.
 *
 * 브라우저 인쇄에 맡기면 용지를 이름으로 고를 수 없어, 기본 용지가 가로 (6x4) 인 DS-RX1 에서
 * 세로 원판이 잘리거나 축소돼 나왔다. 그래서 파일로 저장한 뒤 print-photo.ps1 로 인쇄한다.
 * 실패하면 예전 방식(화면 인쇄)으로 물러난다 — 부스가 사진을 못 뽑는 상황은 없어야 한다.
 * options.cut === '2inch' 이면 이 한 건만 프린터 '2inch cut'(4x6 → 2x6 띠지 두 장, ANSAN 타임캡슐), options.copies 는 장수(1~10)
 * — 예전 웹은 options 를 안 보낸다.
 */
ipcMain.handle('booth:print', async (event, imageDataUrl, options) => {
  const viaPage = () =>
    new Promise((resolve) => {
      log('화면 인쇄로 폴백')
      event.sender.print(
        { silent: true, printBackground: false, margins: { marginType: 'none' }, copies: 1 },
        (success, failureReason) => resolve({ ok: success, error: success ? null : failureReason, printer: null })
      )
    })

  if (typeof imageDataUrl !== 'string' || !imageDataUrl.startsWith('data:image/')) {
    return viaPage()
  }

  const file = path.join(os.tmpdir(), `acscent-booth-print-${Date.now()}.jpg`)
  try {
    fs.writeFileSync(file, Buffer.from(imageDataUrl.split(',')[1], 'base64'))
  } catch (e) {
    log('인쇄 파일 저장 실패:', e.message)
    return viaPage()
  }

  const args = [
    '-NoProfile',
    '-ExecutionPolicy',
    'Bypass',
    '-File',
    path.join(__dirname, 'print-photo.ps1'),
    '-Image',
    file,
    '-Paper',
    config.paperName || 'PR (4x6)',
  ]
  if (config.printerName) args.push('-Printer', config.printerName)
  if (options && options.cut === '2inch') args.push('-Cut2Inch')
  const copies = options && Number.isInteger(options.copies) ? Math.min(10, Math.max(1, options.copies)) : 1
  if (copies > 1) args.push('-Copies', String(copies))

  // 화면은 오래 붙잡지 않는다 — 잉크젯(사진 품질)은 스풀만 수십 초가 걸려 손님이 '멈춘' 줄 안다(2026-12-08 사주 포토부스).
  // PRINT_ANSWER_MS 안에 안 끝나면 '보냄'으로 먼저 답하고 인쇄는 뒤에서 마저 한다(결과는 booth.log).
  const PRINT_ANSWER_MS = 6000
  const started = Date.now()
  log('인쇄 시작', `copies=${copies}`, options && options.cut ? `cut=${options.cut}` : '')
  return new Promise((resolve) => {
    let answered = false
    const answer = (value) => {
      if (answered) return
      answered = true
      clearTimeout(early)
      resolve(value)
    }
    const early = setTimeout(() => {
      log(`인쇄 ${PRINT_ANSWER_MS / 1000}초 넘음 — 화면은 먼저 넘기고 인쇄는 계속`)
      answer({ ok: true, error: null, printer: config.printerName || null })
    }, PRINT_ANSWER_MS)
    execFile('powershell.exe', args, { windowsHide: true, timeout: 180000 }, (error, stdout, stderr) => {
      fs.unlink(file, () => {})
      const out = String(stdout || '').trim()
      const took = `${((Date.now() - started) / 1000).toFixed(1)}s`
      if (!error && /^printed\|/m.test(out)) {
        const printer = (out.match(/printed\|([^|]*)/) || [])[1] || null
        log('인쇄 완료', took, (out.match(/^printed\|.*$/m) || [out])[0])
        answer({ ok: true, error: null, printer })
        return
      }
      log('인쇄 실패', took, (String(stderr || '') + out).slice(0, 400))
      // 이미 '보냄'으로 답했으면 화면 인쇄로 다시 뽑지 않는다(손님은 다음 화면에 있다)
      if (!answered) viaPage().then(answer)
    })
  })
})

ipcMain.handle('booth:quit', () => {
  // 응답을 먼저 돌려주고 끈다
  setTimeout(() => quitApp('관리자 종료'), 150)
  return { ok: true }
})

ipcMain.handle('booth:reload', () => {
  loadBooth()
  return { ok: true }
})

// ── 키오스크 웹이 부르는 기능 (preload.js 의 window.kiosk — 키오스크 주소에서만 건다)
const TICKET_PATH = path.join(EXE_DIR, 'ticket.json')
ipcMain.on('kiosk:bootstrap', (event) => {
  event.returnValue = { version: app.getVersion(), defaultMode: config.defaultMode || '', hasPrinter: Boolean(receiptPrinter) }
})
/** 발권 번호 — 그날 0001 부터. 직원이 손님 휴대폰(QR 결과)의 번호를 보고 조향한다(안드로이드 앱과 같다) */
function nextTicket() {
  const d = new Date(Date.now() + 9 * 3600e3)
  const today = d.toISOString().slice(0, 10)
  let n = 1
  try {
    const t = JSON.parse(fs.readFileSync(TICKET_PATH, 'utf8'))
    if (t.day === today) n = (Number(t.no) || 0) + 1
  } catch {
    /* 처음 */
  }
  try {
    fs.writeFileSync(TICKET_PATH, JSON.stringify({ day: today, no: n }))
  } catch (e) {
    log('발권 번호 저장 실패:', e.message)
  }
  return String(n).padStart(4, '0')
}
ipcMain.handle('kiosk:next-ticket', () => ({ success: true, ticket: nextTicket() }))
// ── 영수증(감열) 프린터
let receiptPrinter = ''
/** 윈도우 프린터 중 영수증 프린터 고르기 — 이름 · 드라이버에 감열 · POS 기종 이름이 들어간 것(가상 프린터 제외) */
const RECEIPT_RE = /pos|receipt|thermal|영수증|감열|tm-|tm[0-9]|srp|bixolon|빅솔론|sewoo|세우|hwasung|화성|hmk|80\s?mm|58\s?mm|rongta|xprinter|xp-|star tsp|tsp1|citizen|ct-s|sam4s|ellix|gp-|zj-|epson tm/i
const VIRTUAL_RE = /pdf|xps|onenote|fax|팩스|microsoft|send to|anydesk|teamviewer/i
function listPrinters() {
  return new Promise((resolve) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; @(Get-CimInstance Win32_Printer | Select-Object Name,DriverName,PortName,WorkOffline,Default) | ConvertTo-Json -Compress'],
      { windowsHide: true, timeout: 15000 },
      (error, stdout) => {
        if (error) return resolve([])
        try {
          const v = JSON.parse(String(stdout || '[]').trim() || '[]')
          resolve(Array.isArray(v) ? v : [v])
        } catch {
          resolve([])
        }
      }
    )
  })
}
async function findReceiptPrinter() {
  const want = String(config.receiptPrinter || '').trim()
  if (want.toLowerCase() === 'none' || process.platform !== 'win32') return ''
  const printers = await listPrinters()
  log('프린터 목록', printers.map((p) => `${p.Name} [${p.DriverName} · ${p.PortName}]`))
  if (want) {
    const hit = printers.find((p) => p.Name === want) || printers.find((p) => String(p.Name).toLowerCase().includes(want.toLowerCase()))
    if (!hit) log('설정한 영수증 프린터가 없음:', want)
    return hit ? hit.Name : ''
  }
  const candidates = printers.filter((p) => !VIRTUAL_RE.test(`${p.Name} ${p.DriverName}`) && RECEIPT_RE.test(`${p.Name} ${p.DriverName}`))
  // USB 에 꽂힌 것 · 기본 프린터 · 오프라인 아닌 것 순
  candidates.sort((a, b) => (/usb/i.test(b.PortName) - /usb/i.test(a.PortName)) || (b.Default - a.Default) || (a.WorkOffline - b.WorkOffline))
  return candidates[0] ? candidates[0].Name : ''
}
const receiptDots = () => Number(config.receiptDots) || (/58/.test(receiptPrinter) ? 384 : 576)

/** PNG → ESC/POS(GS v 0 래스터, 128줄씩) + 피드 · 부분 절단. 원판이 헤드보다 넓으면 줄이고, 좁으면 가운데 정렬 */
function receiptToEscPos(png) {
  const dots = receiptDots()
  let img = nativeImage.createFromBuffer(png)
  if (img.isEmpty()) throw new Error('영수증 그림을 읽지 못함')
  if (img.getSize().width > dots) img = img.resize({ width: dots, quality: 'best' })
  const { width, height } = img.getSize()
  const px = img.toBitmap() // BGRA
  const left = Math.floor((dots - width) / 2)
  const bytesPerRow = Math.ceil(dots / 8)
  const threshold = Number(config.receiptThreshold) || 170
  const BAND = 128
  const chunks = [Buffer.from([0x1b, 0x40]), Buffer.from([0x1b, 0x61, 0x00])]
  for (let top = 0; top < height; top += BAND) {
    const rows = Math.min(BAND, height - top)
    const band = Buffer.alloc(bytesPerRow * rows)
    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < width; x++) {
        const i = ((top + y) * width + x) * 4
        const a = px[i + 3] / 255
        // 투명은 흰 종이로
        const lum = (0.114 * px[i] + 0.587 * px[i + 1] + 0.299 * px[i + 2]) * a + 255 * (1 - a)
        if (lum < threshold) band[y * bytesPerRow + ((x + left) >> 3)] |= 0x80 >> ((x + left) & 7)
      }
    }
    chunks.push(Buffer.from([0x1d, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, rows & 0xff, rows >> 8]), band)
  }
  chunks.push(Buffer.from('\n\n\n\n'), Buffer.from([0x1d, 0x56, 0x42, 0x00]))
  return Buffer.concat(chunks)
}

function sendRaw(bytes) {
  const file = path.join(os.tmpdir(), `acscent-receipt-${Date.now()}.bin`)
  fs.writeFileSync(file, bytes)
  return new Promise((resolve, reject) => {
    execFile(
      'powershell.exe',
      ['-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', path.join(__dirname, 'raw-print.ps1'), '-Printer', receiptPrinter, '-File', file],
      { windowsHide: true, timeout: 60000 },
      (error, stdout, stderr) => {
        fs.unlink(file, () => {})
        if (!error && /^sent\|/m.test(String(stdout))) return resolve()
        reject(new Error((String(stderr || '') + String(stdout || '') || (error && error.message) || '').trim().slice(0, 300)))
      }
    )
  })
}

let printQueue = Promise.resolve()
ipcMain.handle('kiosk:print', (_e, data) => {
  const job = printQueue.then(async () => {
    if (!receiptPrinter) return { success: false, error: '영수증 프린터가 없습니다' }
    const b64 = String((data && data.receiptImageBase64) || '').replace(/^data:image\/\w+;base64,/, '')
    if (!b64) return { success: false, error: '영수증 그림이 없습니다' }
    const ticket = data && /^\d{4,}$/.test(String(data.ticket || '')) ? String(data.ticket) : nextTicket()
    const started = Date.now()
    try {
      const bytes = receiptToEscPos(Buffer.from(b64, 'base64'))
      await sendRaw(bytes)
      log('영수증 인쇄', ticket, `${bytes.length} bytes`, `${((Date.now() - started) / 1000).toFixed(1)}s`, receiptPrinter)
      return { success: true, ticket, bytes: bytes.length }
    } catch (e) {
      log('영수증 인쇄 실패', ticket, e.message)
      return { success: false, ticket, error: '인쇄 실패: ' + e.message }
    }
  })
  printQueue = job.catch(() => {})
  return job
})

ipcMain.handle('kiosk:check-pin', (_e, pin) => Boolean(config.adminPin) && String(pin) === String(config.adminPin))
ipcMain.handle('kiosk:quit', () => {
  setTimeout(() => quitApp('키오스크 관리자 종료'), 150)
  return { ok: true }
})

app.whenReady().then(async () => {
  zoom = zoomFor(config.zoomFactor)
  log('시작', { appUrl: config.appUrl, kiosk: config.kiosk, zoom, kioskBridge: isKioskUrl, exe: process.execPath })

  // 매장망에 프록시는 없다 — 윈도우 프록시 자동 검색(WPAD)이 요청마다 끼어들지 않게
  await session.defaultSession.setProxy({ mode: 'direct' })
  // 카메라(웹캠 폴백)·알림 등 권한은 이 앱 안에서는 모두 허용 — 물어볼 사람이 없다
  session.defaultSession.setPermissionRequestHandler((_wc, _perm, cb) => cb(true))
  session.defaultSession.setPermissionCheckHandler(() => true)
  // "이미지 저장"은 대화상자 없이 사진 폴더로
  session.defaultSession.on('will-download', (_e, item) => {
    const dir = path.join(app.getPath('pictures'), 'ACSCENT Booth')
    fs.mkdirSync(dir, { recursive: true })
    item.setSavePath(path.join(dir, item.getFilename()))
  })

  // 켤 때 — 화면(웹)은 캐시를 비워 늘 최신 배포로, 앱은 새 버전이 있으면 깔고 다시 켠다(인터넷이 없으면 8초 안에 넘어간다)
  await session.defaultSession.clearCache().catch(() => {})
  log('앱 버전', app.getVersion())
  const update = await checkAppUpdate(8000)
  if (update && (await installAndRelaunch(update, '켤 때'))) return

  startBridge()
  if (isKioskUrl) {
    receiptPrinter = await findReceiptPrinter().catch(() => '')
    log('영수증 프린터', receiptPrinter ? `${receiptPrinter} (${receiptDots()}dot)` : '없음 — 결과는 휴대폰 QR')
  }

  globalShortcut.register('Control+Shift+F12', () => quitApp('비상 단축키'))
  createWindow()

  setInterval(() => void checkAppUpdate(15000), APP_UPDATE_EVERY_MS)
  setInterval(() => void checkDeploy(), DEPLOY_CHECK_EVERY_MS)
  setInterval(applyWhenIdle, IDLE_CHECK_MS)
})

app.on('second-instance', () => {
  if (win) {
    if (win.isMinimized()) win.restore()
    win.focus()
  }
})

// Alt+F4 등으로 창이 닫혀도 카메라는 반드시 놓는다
app.on('window-all-closed', () => quitApp('창 닫힘'))
