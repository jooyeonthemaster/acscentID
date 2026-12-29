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
const { app, BrowserWindow, ipcMain, globalShortcut, session, screen, powerMonitor, nativeImage, net, desktopCapturer, shell, clipboard, dialog } = require('electron')
const updater = require('./updater')
const { execFile, fork } = require('child_process')
const crypto = require('crypto')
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
  /** 포토부스 — 설치 파일에서 고른 시작 프로그램(웹 운영 모드 id)과 고른 때. 고른 때가 바뀔 때만 웹이 이 부스의 프로그램을 바꾼다(그 뒤 관리자 창에서 고른 것이 먼저) */
  startMode: '',
  startStamp: '',
  /** 인터넷 없이 앱을 종료할 때 확인할 관리자 PIN 을 직접 정할 때 — 비우면 마지막으로 관리자 창을 연 PIN(admin-pin.json, 해시) */
  adminPin: '',
  /** 키오스크 영수증(감열) 프린터 — '' = 켤 때 윈도우 프린터 중에서 찾기, 'none' = 쓰지 않음(QR), 그 밖 = 프린터 이름 */
  receiptPrinter: '',
  /** USB 로 꽂힌 영수증 프린터에 바로 쓰기(윈도우 프린터 등록 · 드라이버 필요 없음) — 시리얼보다 먼저. false 면 시리얼만 */
  receiptUsb: true,
  /** 시리얼(COM) 영수증 프린터 — '' = 윈도우 · USB 프린터가 없을 때 COM 포트마다 물어 찾기, 'none' = 안 씀, 'COM1' 등 = 그 포트(속도 receiptBaud) */
  receiptPort: '',
  receiptBaud: 0,
  /** 시리얼 흐름 제어 'xonxoff' | 'none' | 'hardware' · 그림 보내는 속도(KB/s, 0 = 조절 안 함) */
  receiptFlow: 'xonxoff',
  receiptThrottle: 8,
  /** USB 직결로 보내는 속도(KB/s, 0 = 조절 안 함) — 흰 자리까지 보내 양이 두 배라 시리얼의 두 배. 획이 뭉치면 낮춘다 */
  receiptUsbThrottle: 16,
  /** 그림 보내는 방식 'column'(ESC *, 기본) | 'raster'(GS v 0) · 끝에서 커터까지 미는 줄 수 */
  receiptImageMode: 'column',
  receiptFeedEnd: 7,
  /** column 방식에서 줄무늬 안의 빈칸을 ESC $ 로 건너뛰기(보내는 양 30% 안팎 ↓) — null = 시리얼만, true · false = 늘 켬 · 끔. 앞줄이 겹쳐 찍히는 프린터면 false */
  receiptSkipBlank: null,
  /** 헤드 도트 폭 — 0 = USB 직결 · 시리얼 512, 윈도우 프린터는 이름에 58 이 있으면 384(58mm) 아니면 576(80mm). 원판(512)보다 넓으면 가운데 정렬 · 좁으면 줄인다 */
  receiptDots: 0,
  /** 흑백 나누는 밝기(0~255) — 낮출수록 연하게, 올릴수록 진하게 */
  receiptThreshold: 170,
  /** 웹캠을 여는 윈도우 방식 — '' = 크로미움 기본(Media Foundation), 'directshow' = 예전 방식.
   *  키오스크에서 켤 때 웹캠을 한 번 열어 보고, 기본 방식으로 안 열리면 앱이 스스로 'directshow' 로 바꿔 다시 켠다(cameraProbe) */
  cameraBackend: '',
  /** 키오스크에서 켤 때 웹캠 점검(장치 목록 · 한 번 열어 보기 → booth.log) — false 면 안 한다 */
  cameraProbe: true,
  // ── 전용 시험 앱(「포토부스 테스트」, 2026-12-24 · build-test-setup.mjs). 비워 두면 보통 부스 앱과 같다
  /** 창 제목 */
  appName: '',
  /** 데이터 폴더(%APPDATA%\<appId>) — 같은 PC 의 보통 부스 앱과 저장소 · 「한 대만 실행」 잠금을 나눈다 */
  appId: '',
  /** 워터마크 글자(예: 'TEST') — 화면 전체 · 인화물 · 우리 서버로 올리는 결과(요청 머리 X-Booth-Watermark, 서버가 찍는다) */
  watermark: '',
  /** 체험 잠금 — 비밀번호 sha256(hex). 있으면 비밀번호를 넣어야 체험을 한 번 할 수 있다 */
  gatePinSha256: '',
  /** 한 번이 끝났다고 보는 때 — 손을 뗀 지 이만큼(초), 인화한 뒤면 gateAfterPrintSec. 끝나면 첫 화면을 새로 열고 다시 잠근다 */
  gateIdleSec: 90,
  gateAfterPrintSec: 25,
  /** 앱 코드를 설치 파일 것 그대로 둔다 — 자동 · 관리자 창 업데이트 모두 앱은 안 바꾸고 화면만 새로 */
  pinnedAppCode: false,
  /** 'diag' = 켜면 기기 점검 상황판(diag.html)부터. 잠금 화면에도 「기기 점검」 단추가 생긴다 */
  startPage: '',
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
// 전용 앱은 데이터 폴더를 따로 — 「한 대만 실행」 잠금(requestSingleInstanceLock)도 이 폴더로 갈린다
if (/^[a-z0-9-]{3,40}$/.test(String(config.appId || ''))) app.setPath('userData', path.join(app.getPath('appData'), config.appId))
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
    query: { reason: String(reason || ''), url: config.appUrl, kiosk: isKioskUrl ? '1' : '' },
  })
  retryLater()
}

// 끊긴 동안 — 화면을 새로 열어 보지 않고 뒤에서 연결만 확인한다. 예전처럼 5초마다 화면째 다시 열면 누르던 단추가 사라지고
// (관리자 비밀번호를 넣을 수 없다) 다시 열린 안내 화면이 멈춰 보이기도 한다.
const RETRY_MS = 5000
/** 끊김 화면의 관리자 창이 열려 있다 — 연결돼도 닫을 때까지 넘어가지 않는다(화면이 대답을 안 하면 1분 뒤 풀린다) */
let offlineHoldUntil = 0
/** 부스 주소에 닿는가 — 화면을 여는 것과 같은 크로미움 통신으로. 무엇이든 대답이 오면 연결된 것 */
function reachable(timeoutMs = 8000) {
  return new Promise((resolve) => {
    const request = net.request({ method: 'HEAD', url: config.appUrl, redirect: 'manual' })
    let settled = false
    const done = (ok) => {
      if (settled) return
      settled = true
      clearTimeout(timer)
      resolve(ok)
      try {
        request.abort()
      } catch {
        /* 이미 끝남 */
      }
    }
    const timer = setTimeout(() => done(false), timeoutMs)
    request.on('response', () => done(true))
    request.on('redirect', () => done(true))
    request.on('error', () => done(false))
    request.end()
  })
}
function retryLater() {
  clearTimeout(retryTimer)
  retryTimer = setTimeout(retryNow, RETRY_MS)
}
async function retryNow() {
  clearTimeout(retryTimer)
  const ok = await reachable()
  if (quitting) return ok
  // 확인하는 사이 이미 손님 화면으로 넘어갔으면 건드리지 않는다
  if (!win || win.isDestroyed() || !win.webContents.getURL().startsWith('file:')) return ok
  if (onDiagPage()) return ok // 기기 점검 상황판을 보는 중이면 그대로
  if (ok && Date.now() > offlineHoldUntil) loadBooth()
  else retryLater()
  return ok
}

async function quitApp(reason) {
  if (quitting) return
  quitting = true
  log('종료:', reason)
  try { win?.webContents.send('booth:closing', `앱 끔(${reason})`) } catch { /* 없음 */ }
  await new Promise((r) => setTimeout(r, 300))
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
/** 관리자 창에서 누른 업데이트를 하는 중 — 손님 없을 때의 자동 적용과 겹치지 않게 */
let updating = false
let installError = ''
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
  if (!config.autoUpdate || config.pinnedAppCode || pendingUpdate) return pendingUpdate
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
    installError = e.message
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
  if (quitting || updating || idleSeconds() < IDLE_FOR_UPDATE_S) return
  if (pendingUpdate) {
    void installAndRelaunch(pendingUpdate, '손님 없음')
    return
  }
  if (pendingReload) {
    pendingReload = false
    log('웹 새 배포로 새로고침(손님 없음)')
    session.defaultSession.clearCache().catch(() => {}).then(() => { if (!onDiagPage()) loadBooth() })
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
    icon: APP_ICON,
    title: config.appName || (isFungroundApp ? 'FUN GROUND 별내 체험기' : "AC'SCENT WOW 포토부스"),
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
  // 윈도우가 꺼질 때 — 화면에 알려 상황판에 「PC 끔」으로 남기게(밤에 전원을 끄는 현장, 2026-12-30 롯데)
  win.on('session-end', () => { try { win.webContents.send('booth:closing', 'PC 끔(윈도우 종료)') } catch { /* 없음 */ } })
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

  if (config.startPage === 'diag') loadDiag()
  else loadBooth()
}

// ── 별내 체험기 앱 아이콘(1.2.8 — 2026-12-21 사용자 지시 「앱 아이콘: 파란 라운드 사각형 안 카메라 + 오른쪽 아래 한글 별내」)
// 시작 주소가 펀그라운드 시작 화면이면 별내 아이콘(funground.ico)으로 창을 띄우고, 바탕화면 · 시작프로그램 바로가기 아이콘도 바꾼다(이미 깔린 기기 포함).
const isFungroundApp = /\/booth-demo\/funground\//.test(String(config.appUrl || ''))
// 롯데시네마 cine SALON 전용 앱(1.2.12 — 2026-12-30 사용자 「작업 표시줄 아이콘도 이거 전용으로」) — 설치 파일(build-lotte-setup.mjs)이 appId acscent-cinesalon · 시작 주소 ?only=lotte-cine-saju-palm 로 깐다.
// 창 · 작업 표시줄 · 바로가기 모두 cinesalon.ico(짐플렉스 아이콘 틀: 버건디 · 금 테두리 · 필름 릴 · 「신년운세」)
const isCineSalonApp = config.appId === 'acscent-cinesalon' || /[?&]only=lotte-cine-saju-palm(?:&|$)/.test(String(config.appUrl || ''))
const iconFile = isCineSalonApp ? 'cinesalon.ico' : isFungroundApp ? 'funground.ico' : 'booth.ico'
const APP_ICON = path.join(__dirname, fs.existsSync(path.join(__dirname, iconFile)) ? iconFile : 'booth.ico')
// 작업 표시줄에서 일반 포토부스 앱과 따로 묶이게(같은 PC 에 둘 다 있어도 아이콘이 섞이지 않는다)
if (isCineSalonApp && process.platform === 'win32') app.setAppUserModelId('com.acscent.cinesalon')

function refreshShortcutIcons() {
  if (process.platform !== 'win32' || !(isFungroundApp || isCineSalonApp)) return
  let changed = 0
  const folders = [app.getPath('desktop'), path.join(app.getPath('appData'), 'Microsoft', 'Windows', 'Start Menu', 'Programs', 'Startup'), path.join(process.env.PUBLIC || 'C:\\Users\\Public', 'Desktop')]
  for (const dir of folders) {
    let names = []
    try { names = fs.readdirSync(dir).filter((n) => n.toLowerCase().endsWith('.lnk')) } catch { continue }
    for (const name of names) {
      const file = path.join(dir, name)
      try {
        const link = shell.readShortcutLink(file)
        if (path.resolve(link.target || '').toLowerCase() !== path.resolve(process.execPath).toLowerCase()) continue
        if (path.resolve(link.icon || '').toLowerCase() === APP_ICON.toLowerCase()) continue
        if (shell.writeShortcutLink(file, 'update', { icon: APP_ICON, iconIndex: 0, ...(isCineSalonApp ? { appUserModelId: 'com.acscent.cinesalon' } : {}) })) changed++
        log('바로가기 아이콘 바꿈', file)
      } catch (e) {
        log('바로가기 아이콘 못 바꿈', file, e.message)
      }
    }
  }
  // 윈도우는 아이콘을 경로로 기억한다 — 바꿨으면 아이콘 캐시를 새로 읽힌다(짐플렉스와 같은 방법)
  if (changed) execFile(path.join(process.env.WINDIR || 'C:\\Windows', 'System32', 'ie4uinit.exe'), ['-show'], { windowsHide: true, timeout: 15000 }, () => {})
}

// ── 사진 프린터 연결(1.2.8 — 원격 관리 · 알림용). 앱 설정 프린터(없으면 윈도우 기본 프린터)를 윈도우에 묻는다. 1분 동안 기억
const PRINTER_ERRORS = { 4: '용지 없음', 6: '리본 · 잉크 없음', 7: '덮개 열림', 8: '용지 걸림', 10: '점검 필요', 11: '배출구 가득' }
let printerCache = { at: 0, value: null }
const psq = (v) => `'${String(v).replace(/'/g, "''")}'`
function printerStatus() {
  if (printerCache.value && Date.now() - printerCache.at < 60_000) return Promise.resolve(printerCache.value)
  if (process.platform !== 'win32') return Promise.resolve({ state: 'ok', name: config.printerName || null, detail: null })
  const want = String(config.printerName || '')
  const script = [
    `$w = ${psq(want)}`,
    "$all = @(Get-CimInstance Win32_Printer)",
    "$p = if ($w) { $all | Where-Object { $_.Name -eq $w } | Select-Object -First 1 } else { $all | Where-Object { $_.Default } | Select-Object -First 1 }",
    "if (-not $p) { 'missing' } else { @($p.Name, $p.WorkOffline, $p.PrinterStatus, $p.ExtendedPrinterStatus, $p.DetectedErrorState) -join '|' }",
  ].join('; ')
  return new Promise((resolve) => {
    execFile('powershell.exe', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-Command', script], { windowsHide: true, timeout: 20000 }, (error, stdout) => {
      const out = String(stdout || '').trim().split(/\r?\n/).pop() || ''
      let value
      if (error && !out) value = { state: 'error', name: want || null, detail: `상태 확인 실패: ${error.message}`.slice(0, 120) }
      else if (out === 'missing') value = { state: 'missing', name: want || null, detail: want ? `윈도우에 「${want}」 프린터가 없음` : '윈도우 기본 프린터가 없음' }
      else {
        const [name, workOffline, status, extended, detected] = out.split('|')
        const err = PRINTER_ERRORS[Number(detected)]
        if (!want && /PDF|XPS|OneNote|Fax|팩스/i.test(name)) value = { state: 'missing', name, detail: `기본 프린터가 사진 프린터가 아님(${name})` }
        else if (workOffline === 'True' || status === '7' || extended === '7' || detected === '9') value = { state: 'offline', name, detail: name }
        else if (err) value = { state: 'error', name, detail: `${name} · ${err}` }
        else value = { state: 'ok', name, detail: name }
      }
      printerCache = { at: Date.now(), value }
      resolve(value)
    })
  })
}
ipcMain.handle('booth:printer-status', () => printerStatus())

// ── 부스 웹이 부르는 기능 (preload.js 의 window.boothShell)
ipcMain.handle('booth:info', () => ({
  shell: 'acscent-wow-booth',
  version: app.getVersion(),
  appUrl: config.appUrl,
  printerName: config.printerName || null,
  zoomFactor: zoom,
}))

// ── 체험 잠금 · 워터마크(전용 시험 앱 「포토부스 테스트」, 2026-12-24 사용자 지시: 「관리자 비밀번호를 넣어야만 모든 프로그램의 1회차 실행 · 워터마크 TEST」)
// 잠금 화면 · 화면 워터마크는 preload.js 가 그린다(어느 프로그램 · 어느 화면이든 같은 자리). 상태는 여기 — 화면을 새로 불러도 이어진다.
// 한 번 = 비밀번호를 넣은 뒤 손을 gateIdleSec 동안 떼거나, 인화한 뒤 gateAfterPrintSec 동안 떼면 끝 → 첫 화면을 새로 열고 다시 잠근다.
const gate = {
  on: /^[0-9a-f]{64}$/i.test(String(config.gatePinSha256 || '')),
  open: false,
  lastInput: 0,
  printedAt: 0,
  runs: 0,
  wrong: 0,
  blockedUntil: 0,
}
ipcMain.on('gate:state', (event) => {
  event.returnValue = { on: gate.on, open: gate.open, watermark: String(config.watermark || ''), appName: String(config.appName || ''), diag: config.startPage === 'diag' }
})
ipcMain.on('gate:activity', () => { gate.lastInput = Date.now() })
ipcMain.handle('gate:unlock', (_event, pin) => {
  if (!gate.on) return { ok: true }
  const now = Date.now()
  if (now < gate.blockedUntil) return { ok: false, waitSec: Math.ceil((gate.blockedUntil - now) / 1000) }
  const hash = crypto.createHash('sha256').update(String(pin || '')).digest('hex')
  if (hash !== String(config.gatePinSha256).toLowerCase()) {
    gate.wrong++
    log('체험 잠금 — 비밀번호 틀림', gate.wrong)
    if (gate.wrong >= 5) {
      gate.wrong = 0
      gate.blockedUntil = now + 60000
      return { ok: false, waitSec: 60 }
    }
    return { ok: false, waitSec: 0 }
  }
  gate.wrong = 0
  gate.open = true
  gate.lastInput = now
  gate.printedAt = 0
  gate.runs++
  log('체험 잠금 풀림 — 오늘', gate.runs, '번째')
  return { ok: true }
})
function closeGate(reason) {
  if (!gate.open) return
  gate.open = false
  gate.printedAt = 0
  log('체험 한 번 끝 — 다시 잠금', reason)
  loadBooth()
}
setInterval(() => {
  if (!gate.on || !gate.open || quitting) return
  const now = Date.now()
  // 이 앱 화면 안 손길(preload 가 3초마다 알림)만 — 윈도우 전체 입력(원격 조종 · 다른 프로그램)으로는 늘리지 않는다
  const idle = (now - gate.lastInput) / 1000
  if (gate.printedAt && idle >= Number(config.gateAfterPrintSec || 25)) closeGate(`인화 뒤 ${Math.round(idle)}초 손 뗌`)
  else if (idle >= Number(config.gateIdleSec || 90)) closeGate(`${Math.round(idle)}초 손 뗌`)
}, 2000)

// ── 기기 점검 상황판(diag.html, 「포토부스 테스트」 2026-12-24 사용자: 「중고 포토부스에 꽂아 우리 프로그램이 되는지 —
// 카메라 · 프린터가 잘 잡히는지 상황판, 문제면 해결 방법, 감지된 기기에 맞는 드라이버를 받아 깔기」).
// 읽기는 device-scan.ps1, 판정 · 해결 방법 글은 diag.html, 드라이버 목록은 driver-catalog.json(공식 주소 + sha256 만).
const DIAG_FILE = path.join(__dirname, 'diag.html')
function onDiagPage() {
  try { return Boolean(win && !win.isDestroyed() && /\/diag\.html(\?|$)/.test(win.webContents.getURL())) } catch { return false }
}
function loadDiag() {
  if (!win || win.isDestroyed() || !fs.existsSync(DIAG_FILE)) return loadBooth()
  clearTimeout(retryTimer)
  win.loadFile(DIAG_FILE).catch(() => {})
}
function readCatalog() {
  try { return JSON.parse(fs.readFileSync(path.join(__dirname, 'driver-catalog.json'), 'utf8')) } catch { return { printers: [], cameras: [] } }
}
const psQuote = (v) => `'${String(v).replace(/'/g, "''")}'`
const diagSend = (ch, data) => { try { if (win && !win.isDestroyed()) win.webContents.send(ch, data) } catch { /* 닫힘 */ } }

// 점검 기능(인쇄 · 드라이버 설치 · 관리자 권한)은 앱 안 diag.html 에서 부를 때만 — 부스 웹(원격 주소)에서는 못 부른다
const isDiagSender = (e) => { try { return /^file:.*\/diag\.html(\?|$)/.test(e.senderFrame.url) } catch { return false } }
const diagHandle = (ch, fn) => ipcMain.handle(ch, (e, ...args) => (isDiagSender(e) ? fn(e, ...args) : { ok: false, error: '점검 화면에서만 쓸 수 있어요' }))

// 잠금 화면 단추(부스 웹 위) — 점검 앱일 때만
ipcMain.handle('diag:open', () => { if (config.startPage !== 'diag') return { ok: false }; loadDiag(); return { ok: true } })
diagHandle('diag:open-booth', () => { loadBooth(); return { ok: true } })
/** 점검 화면 「앱 끄기」 — 터치만 되는 부스에서도 끌 수 있게(2026-12-25 사용자). 화면에서 한 번 더 묻고 부른다 */
diagHandle('diag:quit', () => { setTimeout(() => quitApp('점검 화면에서 종료'), 150); return { ok: true } })
diagHandle('diag:info', () => {
  const displays = screen.getAllDisplays().map((d) => ({ w: d.size.width, h: d.size.height, scale: d.scaleFactor, touch: d.touchSupport, primary: d.id === screen.getPrimaryDisplay().id }))
  return {
    version: app.getVersion(), appName: config.appName || "AC'SCENT 포토부스", watermark: config.watermark || '', appUrl: config.appUrl,
    printerName: config.printerName || '', cameraBridge: config.cameraBridge !== false, cameraBackend: config.cameraBackend || '',
    platform: process.platform, arch: process.arch, displays, exeDir: EXE_DIR, catalog: readCatalog(),
  }
})
diagHandle('diag:scan', async () => {
  if (process.platform !== 'win32') return { ok: false, error: '윈도우에서만 기기를 읽을 수 있어요' }
  const t0 = Date.now()
  const { error, out, err } = await runPs(['-File', path.join(__dirname, 'device-scan.ps1')], 60000)
  const line = out.split(/\r?\n/).reverse().find((l) => l.trim().startsWith('{'))
  if (!line) { log('기기 점검 실패', (err || (error && error.message) || out).slice(0, 300)); return { ok: false, error: '기기 목록을 읽지 못했어요' } }
  try {
    const data = JSON.parse(line)
    log('기기 점검', `${Date.now() - t0}ms`, `프린터 ${[].concat(data.printers || []).length} · 장치 ${[].concat(data.devices || []).length}`)
    return { ok: true, data }
  } catch (e) { return { ok: false, error: e.message } }
})
diagHandle('diag:internet', async () => {
  const t0 = Date.now()
  try {
    const res = await net.fetch(`${appOrigin}/api/photobooth/version`, { cache: 'no-store' })
    return { ok: res.ok, status: res.status, ms: Date.now() - t0 }
  } catch (e) { return { ok: false, error: e.message, ms: Date.now() - t0 } }
})
/** 시험 인쇄 — 상황판이 그린 4x6 원판(JPEG)을 부스와 같은 길(print-photo.ps1)로 그 프린터에 */
diagHandle('diag:print-test', async (_e, printerName, dataUrl) => {
  if (typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/jpeg')) return { ok: false, error: '원판이 없어요' }
  const file = path.join(os.tmpdir(), `acscent-diag-print-${Date.now()}.jpg`)
  fs.writeFileSync(file, Buffer.from(dataUrl.split(',')[1], 'base64'))
  const args = ['-File', path.join(__dirname, 'print-photo.ps1'), '-Image', file, '-Paper', config.paperName || 'PR (4x6)']
  if (printerName) args.push('-Printer', String(printerName))
  if (config.watermark) args.push('-Watermark', String(config.watermark))
  const t0 = Date.now()
  const { out, err, error } = await runPs(args, 120000)
  fs.unlink(file, () => {})
  const line = (out.match(/^printed\|.*$/m) || [])[0]
  log('점검 시험 인쇄', printerName, line || (err || (error && error.message) || out).slice(0, 300))
  return line ? { ok: true, line, ms: Date.now() - t0 } : { ok: false, error: (err || out || (error && error.message) || '').trim().slice(0, 300) }
})
/** 윈도우 기본 프린터로 — 부스는 config printerName 이 비어 있으면 기본 프린터로 보낸다 */
diagHandle('diag:set-default', async (_e, name) => {
  const { out, err } = await runPs(['-Command', `[Console]::OutputEncoding=[Text.Encoding]::UTF8; Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows NT\\CurrentVersion\\Windows' -Name LegacyDefaultPrinterMode -Type DWord -Value 1; (New-Object -ComObject WScript.Network).SetDefaultPrinter(${psQuote(name)}); (Get-CimInstance Win32_Printer | Where-Object { $_.Default } | Select-Object -First 1).Name`], 20000)
  const now = out.trim().split(/\r?\n/).pop()
  if (config.printerName && config.printerName !== name) saveConfig({ printerName: '' })
  log('점검 기본 프린터', name, '→', now)
  return now === name ? { ok: true } : { ok: false, error: (err || `지금 기본 프린터: ${now}`).slice(0, 200) }
})
diagHandle('diag:clear-jobs', async (_e, name) => {
  const { out, err } = await runPs(['-Command', `Get-PrintJob -PrinterName ${psQuote(name)} -ErrorAction Stop | Remove-PrintJob -ErrorAction Stop; @(Get-PrintJob -PrinterName ${psQuote(name)}).Count`], 30000)
  const left = parseInt(out.trim().split(/\r?\n/).pop(), 10)
  log('점검 밀린 인쇄 지우기', name, out.trim(), err.slice(0, 200))
  return left === 0 ? { ok: true } : { ok: false, error: '다 지우지 못했어요 — 「인쇄 스풀러 다시 켜기」를 눌러 보세요' }
})
/** 관리자 권한으로 한 줄 — 윈도우 허용 창(UAC)이 뜬다. 결과는 파일로 돌려받는다 */
async function runElevated(script, timeout) {
  const tag = `${Date.now()}`
  const result = path.join(os.tmpdir(), `acscent-elev-${tag}.txt`)
  const body = path.join(os.tmpdir(), `acscent-elev-${tag}.ps1`)
  fs.writeFileSync(body, '\ufeff' + `$ErrorActionPreference = 'Continue'\n$log = @()\ntry {\n${script}\n} catch { $log += "ERR $($_.Exception.Message)" }\n[IO.File]::WriteAllText(${psQuote(result)}, ($log -join "\`n"), (New-Object Text.UTF8Encoding $false))\n`, 'utf8')
  const { err, error } = await runPs(['-Command', `Start-Process -FilePath powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList '-NoProfile -ExecutionPolicy Bypass -File "${body}"'`], timeout)
  let text = ''
  try { text = fs.readFileSync(result, 'utf8') } catch { /* 허용 안 함 */ }
  fs.unlink(body, () => {}); fs.unlink(result, () => {})
  if (!text && /cancel|취소|1223/i.test(String(err || (error && error.message) || ''))) return { ok: false, error: '윈도우 허용 창에서 「예」를 눌러야 해요', text }
  if (!text) return { ok: false, error: '관리자 권한으로 실행하지 못했어요', text }
  return { ok: !/^ERR /m.test(text), text }
}
diagHandle('diag:restart-spooler', async () => {
  const r = await runElevated(`Restart-Service Spooler -Force; Start-Sleep -Seconds 2; $log += "spooler $((Get-Service Spooler).Status)"`, 60000)
  log('점검 스풀러 다시 켜기', r.text || r.error)
  return r
})
diagHandle('diag:camera-consent', async () => { await ensureCameraConsent().catch(() => {}); return { ok: true } })
/** 웹캠 여는 방식 바꾸기 — 앱을 다시 켜야 먹는다 */
diagHandle('diag:camera-backend', (_e, mode) => {
  saveConfig({ cameraBackend: mode === 'directshow' ? 'directshow' : '', startPage: config.startPage })
  log('점검 웹캠 방식', mode || '기본')
  setTimeout(() => { quitting = true; globalShortcut.unregisterAll(); app.relaunch(); app.exit(0) }, 300)
  return { ok: true }
})
/** 드라이버 받아 깔기 — 목록(driver-catalog.json)의 공식 주소에서 받고 sha256 이 맞을 때만. inf 묶음은 pnputil, exe · msi 는 설치 창을 띄운다 */
let driverBusy = false
/** sha256 이 맞는 파일인지 */
function fileSha256Is(file, want) {
  try { return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex') === String(want).toLowerCase() } catch { return false }
}
/**
 * 넣어 온 드라이버 파일 찾기(item.local — 신포니아처럼 제조사 약관상 앱이 공식 주소를 직접 쓰지 않는 것).
 * 앱 폴더 drivers\ (설치 파일이 USB 옆에서 복사해 둔다) → 모든 드라이브의 맨 위 · 2단계 폴더까지에서 같은 이름 + 같은 sha256.
 */
function findLocalDriver(item) {
  const name = String(item.file || '')
  if (!name) return null
  const roots = [path.join(EXE_DIR, 'drivers'), EXE_DIR]
  // 웹으로 설치한 PC(USB 없음) — 「공식 다운로드 페이지」에서 받은 파일은 보통 다운로드 · 바탕 화면에 있다
  for (const k of ['downloads', 'desktop']) { try { roots.push(app.getPath(k)) } catch {} }
  if (process.platform === 'win32') for (const l of 'DEFGHIJKLMNOPQRSTUVWXYZC') roots.push(`${l}:\\`)
  const skip = /^(windows|program files|program files \(x86\)|programdata|users|\$recycle\.bin|system volume information|recovery|perflogs)$/i
  const seen = new Set()
  const walk = (dir, depth) => {
    if (seen.has(dir)) return null
    seen.add(dir)
    const direct = path.join(dir, name)
    if (fs.existsSync(direct) && fileSha256Is(direct, item.sha256)) return direct
    if (depth <= 0) return null
    let list = []
    try { list = fs.readdirSync(dir, { withFileTypes: true }) } catch { return null }
    for (const d of list) {
      if (!d.isDirectory() || skip.test(d.name)) continue
      const hit = walk(path.join(dir, d.name), depth - 1)
      if (hit) return hit
    }
    return null
  }
  for (const r of roots) {
    if (!fs.existsSync(r)) continue
    const hit = walk(r, r.length <= 3 ? 3 : 2)
    if (hit) return hit
  }
  return null
}
/** 넣어 온 파일을 사람이 고르기(USB 를 못 찾을 때) — 이름이 달라도 sha256 이 맞으면 쓴다 */
diagHandle('diag:pick-driver', async (_e, id) => {
  const item = [].concat(readCatalog().printers || []).find((x) => x.id === id)
  if (!item || !/^[0-9a-f]{64}$/i.test(item.sha256 || '')) return { ok: false, error: '목록에 없는 드라이버예요' }
  const r = await dialog.showOpenDialog(win, { title: `${item.vendor} ${item.model} 드라이버 파일 고르기 (${item.file})`, properties: ['openFile'], filters: [{ name: '드라이버', extensions: ['zip', 'exe', 'msi'] }] })
  if (r.canceled || !r.filePaths[0]) return { ok: false, error: '고르지 않았어요' }
  if (!fileSha256Is(r.filePaths[0], item.sha256)) return { ok: false, error: `${item.file} 가 아니에요(확인값이 달라요)` }
  try {
    fs.mkdirSync(path.join(EXE_DIR, 'drivers'), { recursive: true })
    fs.copyFileSync(r.filePaths[0], path.join(EXE_DIR, 'drivers', item.file))
  } catch (e) { return { ok: false, error: `복사 실패 — ${e.message}` } }
  return { ok: true }
})
diagHandle('diag:install-driver', async (_e, id) => {
  if (driverBusy) return { ok: false, error: '다른 드라이버를 까는 중이에요' }
  const cat = readCatalog()
  const item = [].concat(cat.printers || [], cat.cameras || []).find((x) => x.id === id)
  if (!item || !/^[0-9a-f]{64}$/i.test(item.sha256 || '')) return { ok: false, error: '이 기기는 자동으로 깔 드라이버가 없어요' }
  if (!item.local && (!item.download || !/^https:\/\//.test(item.download))) return { ok: false, error: '이 기기는 자동으로 받을 드라이버가 없어요' }
  // 32비트 윈도우 — 64비트 전용 설치 파일(이름에 x64)은 돌지 않는다
  if (process.arch === 'ia32' && /x64/i.test(`${item.run || ''} ${item.download || ''}`)) return { ok: false, error: '이 드라이버는 64비트 윈도우용이에요 — 「공식 다운로드 페이지」에서 32비트(x86)용을 받거나, 64비트 윈도우를 까세요' }
  driverBusy = true
  const dir = path.join(os.tmpdir(), 'acscent-drivers', id)
  try {
    fs.mkdirSync(dir, { recursive: true })
    const file = path.join(dir, item.file || path.basename(new URL(item.download).pathname) || 'driver.bin')
    let have = fileSha256Is(file, item.sha256)
    if (!have && item.local) {
      diagSend('diag:progress', { id, step: '넣어 온 드라이버 파일 찾는 중', ratio: 0.2 })
      const found = findLocalDriver(item)
      if (!found) return { ok: false, needFile: true, error: `드라이버 파일(${item.file})을 못 찾았어요 — 「공식 다운로드 페이지」에서 받은 뒤 다시 누르거나, USB 를 꽂거나 「파일 고르기」` }
      fs.copyFileSync(found, file)
      have = true
      log('점검 드라이버 파일', id, found)
    }
    if (!have) {
      diagSend('diag:progress', { id, step: '받는 중', ratio: 0 })
      const res = await net.fetch(item.download, { cache: 'no-store' })
      if (!res.ok || !res.body) throw new Error(`받기 실패 (${res.status})`)
      const total = Number(res.headers.get('content-length')) || item.bytes || 0
      const hash = crypto.createHash('sha256')
      const outStream = fs.createWriteStream(file)
      let got = 0, last = 0
      const reader = res.body.getReader()
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        hash.update(value); outStream.write(Buffer.from(value)); got += value.length
        if (Date.now() - last > 300) { last = Date.now(); diagSend('diag:progress', { id, step: '받는 중', ratio: total ? got / total : 0, got }) }
      }
      await new Promise((r) => outStream.end(r))
      if (hash.digest('hex') !== item.sha256.toLowerCase()) { fs.unlink(file, () => {}); throw new Error('받은 파일이 확인해 둔 것과 달라요(sha256) — 설치하지 않았어요') }
    }
    diagSend('diag:progress', { id, step: '설치 중 — 윈도우 허용 창에서 「예」', ratio: 1 })
    let r
    if (item.kind === 'inf-zip') {
      const ex = path.join(dir, 'x')
      r = await runElevated([
        `if (Test-Path ${psQuote(ex)}) { Remove-Item -Recurse -Force ${psQuote(ex)} }`,
        `Expand-Archive -Force -LiteralPath ${psQuote(file)} -DestinationPath ${psQuote(ex)}`,
        // 묶음 안에 zip 이 또 있으면 한 번 더 푼다
        `Get-ChildItem -Recurse -Filter *.zip ${psQuote(ex)} | ForEach-Object { Expand-Archive -Force -LiteralPath $_.FullName -DestinationPath (Join-Path $_.DirectoryName $_.BaseName) }`,
        `$pnp = Join-Path $env:WINDIR 'System32\\pnputil.exe'`,
        // infDir — 한 묶음에 윈도우 판마다 폴더가 따로 있으면(시티즌 CY-02 등) 맞는 폴더만
        `$o = & $pnp /add-driver (Join-Path ${psQuote(path.join(ex, String(item.infDir || '').replace(/\.\./g, '')))} '*.inf') /subdirs /install 2>&1 | Out-String; $log += "pnputil $LASTEXITCODE $($o -replace '\\s+', ' ')"`,
        `& $pnp /scan-devices 2>&1 | Out-Null`,
        `if (@(0, 259, 3010) -notcontains $LASTEXITCODE) { $log += "scan $LASTEXITCODE" }`,
      ].join('\n'), 300000)
      if (r.ok && /pnputil (\d+)/.test(r.text) && !['0', '259', '3010'].includes(r.text.match(/pnputil (\d+)/)[1])) r.ok = false
    } else if (item.kind === 'zip-exe') {
      // 묶음 안 설치 프로그램(item.run, 예: DriverPackage/setup_x64.exe)을 켠다 — 창이 뜨면 사람이 「설치」
      const ex = path.join(dir, 'x')
      const rel = String(item.run || '').replace(/\//g, '\\')
      r = await runElevated([
        `if (Test-Path ${psQuote(ex)}) { Remove-Item -Recurse -Force ${psQuote(ex)} }`,
        `Expand-Archive -Force -LiteralPath ${psQuote(file)} -DestinationPath ${psQuote(ex)}`,
        `$exe = Get-ChildItem -Recurse -File ${psQuote(ex)} | Where-Object { $_.FullName.EndsWith(${psQuote(rel)}, 'OrdinalIgnoreCase') } | Select-Object -First 1`,
        `if (-not $exe) { throw '묶음 안에 설치 프로그램이 없어요' }`,
        `Start-Process -FilePath $exe.FullName -WorkingDirectory $exe.DirectoryName -Wait; $log += "ran $($exe.Name)"`,
      ].join('\n'), 900000)
    } else if (item.kind === 'exe' || item.kind === 'msi') {
      const run = item.kind === 'msi' ? `Start-Process msiexec.exe -ArgumentList '/i', ${psQuote(file)} -Wait` : `Start-Process -FilePath ${psQuote(file)} -Wait`
      // then — 풀기만 하는 설치 파일(코닥: C:\Kodak 에 풀림)이면 풀린 곳의 Install_Drv.exe 를 이어서
      const then = item.then && /^[A-Za-z]:\\/.test(item.then)
        ? `; $n = Get-ChildItem -Recurse -File -Filter 'Install_Drv.exe' ${psQuote(item.then)} -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1; if ($n) { Start-Process -FilePath $n.FullName -WorkingDirectory $n.DirectoryName -Wait; $log += "ran $($n.FullName)" }`
        : ''
      r = await runElevated(`${run}; $log += 'installer done'${then}`, 900000)
    } else {
      throw new Error('이 드라이버는 손으로 깔아야 해요')
    }
    log('점검 드라이버 설치', id, r.ok ? '성공' : '실패', (r.text || r.error || '').slice(0, 400))
    return r.ok ? { ok: true, text: r.text } : { ok: false, error: r.error || '설치가 끝나지 않았어요', text: r.text }
  } catch (e) {
    log('점검 드라이버 설치 실패', id, e.message)
    return { ok: false, error: e.message }
  } finally {
    driverBusy = false
  }
})
/** 공식 다운로드 페이지 열기(자동으로 받을 수 없는 기기) — 기본 브라우저로 */
diagHandle('diag:open-page', (_e, url) => {
  if (!/^https:\/\//.test(String(url || ''))) return { ok: false }
  shell.openExternal(String(url)).catch(() => {})
  return { ok: true }
})
/** 점검 보고서 — exe 옆 파일 + 클립보드(카톡 · 메일로 보내기) */
diagHandle('diag:save-report', (_e, text) => {
  const file = path.join(EXE_DIR, `점검-${new Date().toISOString().slice(0, 19).replace(/[-:T]/g, '')}.txt`)
  try { fs.writeFileSync(file, '\ufeff' + String(text || ''), 'utf8') } catch (e) { return { ok: false, error: e.message } }
  try { clipboard.writeText(String(text || '')) } catch { /* 없음 */ }
  log('점검 보고서', file)
  return { ok: true, file }
})

ipcMain.on('booth:start', (event) => {
  event.returnValue = { startMode: String(config.startMode || ''), startStamp: String(config.startStamp || '') }
})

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
  if (config.watermark) args.push('-Watermark', String(config.watermark))
  if (gate.open) gate.printedAt = Date.now()
  const copies = options && Number.isInteger(options.copies) ? Math.min(10, Math.max(1, options.copies)) : 1
  if (copies > 1) args.push('-Copies', String(copies))

  // 화면은 오래 붙잡지 않는다 — 잉크젯(사진 품질)은 스풀만 수십 초가 걸려 손님이 '멈춘' 줄 안다(2026-12-08 사주 포토부스).
  // PRINT_ANSWER_MS 안에 안 끝나면 '보냄'으로 먼저 답하고 인쇄는 뒤에서 마저 한다(결과는 booth.log).
  const PRINT_ANSWER_MS = 6000
  const started = Date.now()
  log('인쇄 시작', `copies=${copies}`, options && options.cut ? `cut=${options.cut}` : '')
  photoPrinting++ // 남은 인화 장수는 다 뽑을 때까지 묻지 않는다(프린터가 자료를 받는 중)
  lastPrintAt = Date.now()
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
      photoPrinting = Math.max(0, photoPrinting - 1)
      lastPrintAt = Date.now()
      mediaAfterPrint()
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

// ───── 남은 인화 장수(2026-12-29 사용자 「관리자 창에서 프린터랑 소통해서 인화 장수가 몇 장 남았는지」 — JIMFFLEX 데스크 것을 옮김) ─────
// DNP 프린터에 USB 로 직접 묻는다(dnp-media.ps1 — INFO MQTY). 윈도우 인쇄 대기열은 대답을 못 받아서 usbprint 장치 길을 연다.
// 인쇄 중 · 인쇄 뒤 60초는 묻지 않는다(대기열이 아직 자료를 보내는 중일 수 있다) — 그동안은 마지막 값.
let photoPrinting = 0
let lastPrintAt = 0
let mediaRun = null
let mediaCache = null // { ok, left, full, at, error }
let mediaTimer = null
const MEDIA_QUIET_MS = 60000
function dnpMedia(force = false) {
  if (process.platform !== 'win32') return Promise.resolve({ ok: false, left: null, full: null, at: Date.now(), error: '윈도우에서만 물어요' })
  if (mediaRun) return mediaRun
  if (!force && mediaCache && Date.now() - mediaCache.at < 30000) return Promise.resolve(mediaCache)
  if (photoPrinting > 0 || Date.now() - lastPrintAt < MEDIA_QUIET_MS) return Promise.resolve(mediaCache ? { ...mediaCache, busy: true } : { ok: false, left: null, full: null, at: Date.now(), busy: true, error: '인쇄 중' })
  mediaRun = runPs(['-File', path.join(__dirname, 'dnp-media.ps1')], 15000).then(({ error, out, err }) => {
    const line = String(out || '').trim().split(/\r?\n/).pop() || ''
    // media|남은|새 롤|롤 종류|장치 — 롤 종류(INFO MEDIA, 1.2.11~)로 화면이 4x6 장수를 센다
    const m = /^media\|(\d+)\|(-?\d+)\|(?:(-?\d+)\|)?/.exec(line)
    const next = m
      ? { ok: true, left: Number(m[1]), full: Number(m[2]) > 0 ? Number(m[2]) : null, media: m[3] && Number(m[3]) > 0 ? Number(m[3]) : null, at: Date.now(), error: null }
      : {
          ok: false, left: null, full: null, at: Date.now(),
          error: (line.startsWith('none')
            ? `DNP 사진 프린터를 USB 로 찾지 못했어요 (${line.replace(/^none\|?/, '') || '목록 없음'})`
            : line.startsWith('fail|') ? line.slice(5)
            : error?.killed ? '프린터 확인이 15초 안에 끝나지 않았어요'
            : (String(err || '').trim().split(/\r?\n/).find(Boolean) || error?.message || line || '프린터 확인 결과가 비어 있어요')).slice(0, 300),
        }
    if (!mediaCache || mediaCache.left !== next.left || mediaCache.ok !== next.ok) log('남은 인화 장수', next.ok ? `${next.left}${next.full ? ` / ${next.full}` : ''}장${next.media ? ` · 롤 ${next.media}` : ''}` : `모름 — ${next.error}`)
    mediaCache = next
    return next
  }).finally(() => { mediaRun = null })
  return mediaRun
}
/** 뽑고 나면 조용해진 뒤(60초 + 5초) 다시 묻는다 */
function mediaAfterPrint() {
  clearTimeout(mediaTimer)
  mediaTimer = setTimeout(() => { if (photoPrinting === 0) void dnpMedia(true) }, MEDIA_QUIET_MS + 5000)
}
ipcMain.handle('booth:printer-media', (_e, force) => dnpMedia(Boolean(force)))

ipcMain.handle('booth:quit', () => {
  // 응답을 먼저 돌려주고 끈다
  setTimeout(() => quitApp('관리자 종료'), 150)
  return { ok: true }
})

// ── 인터넷이 끊겼을 때의 관리자 — 비밀번호는 원래 서버가 확인한다. 앱 묶음은 누구나 받을 수 있어 비밀번호를 넣어 둘 수 없으므로,
// 인터넷이 될 때 관리자 창이 맞는 비밀번호로 열리면 그 해시를 이 기기에 남겨(admin-pin.json) 끊겼을 때 종료 확인에 쓴다.
const PIN_PATH = path.join(EXE_DIR, 'admin-pin.json')
const PIN_TRIES = 5
const PIN_LOCK_MS = 60_000
let pinFails = 0
let pinLockedUntil = 0
const hashPin = (pin, salt) => crypto.scryptSync(String(pin), Buffer.from(salt, 'base64'), 32).toString('base64')
const samePin = (a, b) => crypto.timingSafeEqual(crypto.createHash('sha256').update(a).digest(), crypto.createHash('sha256').update(b).digest())
function savedPin() {
  try {
    const saved = JSON.parse(fs.readFileSync(PIN_PATH, 'utf8'))
    return typeof saved.salt === 'string' && typeof saved.hash === 'string' ? saved : null
  } catch {
    return null
  }
}
/** 이 기기가 아는 비밀번호와 맞는가. known: false = 아직 모름(관리자 창을 연 적이 없음) → 막지 않는다(끊긴 기기를 끌 길은 있어야 한다). 빈 값은 known 만 묻는 것 */
function checkPin(pin) {
  const saved = config.adminPin ? null : savedPin()
  if (!config.adminPin && !saved) return { known: false, ok: true }
  // 몇 자리인지 — 기억한 길이, 예전 파일은 전용 앱(4자리) · 일반(6자리)
  const len = config.adminPin ? String(config.adminPin).length : Number.isInteger(saved.len) ? saved.len : isCineSalonApp ? 4 : 6
  const waitSec = Math.ceil((pinLockedUntil - Date.now()) / 1000)
  if (waitSec > 0) return { known: true, ok: false, waitSec, len }
  if (!pin) return { known: true, ok: false, len }
  if (saved ? samePin(hashPin(pin, saved.salt), saved.hash) : samePin(String(pin), String(config.adminPin))) {
    pinFails = 0
    return { known: true, ok: true }
  }
  if (++pinFails < PIN_TRIES) return { known: true, ok: false }
  pinFails = 0
  pinLockedUntil = Date.now() + PIN_LOCK_MS
  log('관리자 비밀번호(오프라인) 여러 번 틀림 — 1분 막음')
  return { known: true, ok: false, waitSec: PIN_LOCK_MS / 1000 }
}
ipcMain.handle('booth:check-pin', (_e, pin) => checkPin(pin))
/** 서버가 맞다고 한 비밀번호 — 웹 관리자 창이 열릴 때마다 온다(바뀌었으면 새 것으로) */
ipcMain.handle('booth:remember-pin', (_e, pin) => {
  if (typeof pin !== 'string' || !/^\d{4,12}$/.test(pin)) return { ok: false }
  try {
    const saved = savedPin()
    if (saved && saved.len === pin.length && samePin(hashPin(pin, saved.salt), saved.hash)) return { ok: true }
    const salt = crypto.randomBytes(16).toString('base64')
    // len — 끊김 화면 숫자판이 몇 자리를 받을지(cine SALON 전용 앱은 4자리, 2026-12-30)
    fs.writeFileSync(PIN_PATH, JSON.stringify({ salt, hash: hashPin(pin, salt), len: pin.length }), 'utf8')
    log('관리자 비밀번호 기억(해시) — 인터넷이 끊겨도 앱 종료 가능')
    return { ok: true }
  } catch (e) {
    log('관리자 비밀번호 기억 실패:', e.message)
    return { ok: false }
  }
})
/** 끊김 화면(offline.html)의 관리자 창이 열려 있는 동안은 연결돼도 넘어가지 않는다 */
ipcMain.handle('booth:offline-hold', (_e, on) => {
  offlineHoldUntil = on ? Date.now() + 60_000 : 0
})
/** 끊김 화면의 「지금 다시 시도」 — 연결되면 손님 화면으로, 아니면 { ok: false } */
ipcMain.handle('booth:offline-retry', async () => ({ ok: await retryNow() }))

ipcMain.handle('booth:reload', () => {
  loadBooth()
  return { ok: true }
})

// ── 사무실 상황판의 원격 명령(2026-12-30 롯데 원격 대비) — 화면이 서버 신호의 대답으로 받아 부른다(lib/ops-monitor/booth-beat.ts)
/** 앱 다시 켜기 — 카메라 연결 프로그램까지 새로(인쇄 중이면 마저 뽑고, 최대 20초) */
ipcMain.handle('booth:restart', async () => {
  if (quitting) return { ok: false }
  log('원격 명령 — 앱 다시 켜기')
  await Promise.race([printQueue, new Promise((r) => setTimeout(r, 20000))])
  app.relaunch()
  setTimeout(() => quitApp('원격 다시 켜기'), 150)
  return { ok: true }
})
/** PC 다시 시작 — 윈도우가 15초 뒤 다시 켠다(자동 로그인 · 시작 프로그램으로 앱이 다시 뜬다) */
ipcMain.handle('booth:reboot', async () => {
  if (process.platform !== 'win32') return { ok: false, error: '윈도우가 아니에요' }
  log('원격 명령 — PC 다시 시작')
  await Promise.race([printQueue, new Promise((r) => setTimeout(r, 20000))])
  return await new Promise((resolve) => execFile('shutdown', ['/r', '/f', '/t', '15', '/c', '사무실 상황판 원격 명령 — PC 를 다시 시작해요'], { windowsHide: true, timeout: 10000 }, (e) => {
    if (e) { log('PC 다시 시작 실패:', e.message); resolve({ ok: false, error: e.message }) } else resolve({ ok: true })
  }))
})

/**
 * 관리자 창 「최신 버전으로 업데이트」 — 손님이 없을 때까지 기다리지 않고 지금 한다. autoUpdate 를 끈 기기도 사람이 누르면 한다.
 * 새 앱이 있으면 설치 · 다시 켜기(화면도 새로 받는다), 없으면 화면만 새로. 인쇄 중이면 마저 뽑고 한다(최대 20초).
 */
ipcMain.handle('booth:update', async () => {
  if (updating || quitting) return { ok: false, error: '이미 업데이트하는 중이에요' }
  updating = true
  try {
    // 받아 둔 새 버전이 있어도 그 사이 더 새것이 나왔는지 본다 — 못 물어보면 받아 둔 것으로
    // 앱 코드를 묶어 둔 전용 앱(pinnedAppCode)은 화면만 새로 — 앱을 바꾸면 체험 잠금 · 워터마크가 빠질 수 있다
    const newer = config.pinnedAppCode ? null : await updater.check({
      currentVersion: pendingUpdate ? pendingUpdate.version : app.getVersion(),
      updateUrl: config.updateUrl,
      timeoutMs: 15000,
    }).catch((e) => { if (pendingUpdate) return null; throw e })
    const update = config.pinnedAppCode ? null : newer || pendingUpdate
    log('관리자 업데이트', update ? `앱 ${app.getVersion()} → ${update.version}` : '화면만')
    await Promise.race([printQueue, new Promise((r) => setTimeout(r, 20000))])
    if (update) {
      if (await installAndRelaunch(update, '관리자 창')) return { ok: true }
      return { ok: false, error: `설치 실패: ${installError}` }
    }
    pendingReload = false
    await session.defaultSession.clearCache().catch(() => {})
    setTimeout(loadBooth, 150) // 대답을 먼저 돌려주고
    return { ok: true }
  } catch (e) {
    log('관리자 업데이트 실패:', e.message)
    return { ok: false, error: '새 버전을 받지 못했어요. 인터넷 연결을 확인해 주세요' }
  } finally {
    updating = false
  }
})

/** 점검 화면 「업데이트 확인」 — 새 앱 버전이 있으면 깔고 다시 켠다(다시 켜면 점검 화면부터). 없으면 그대로 */
diagHandle('diag:update', async () => {
  if (updating || quitting) return { ok: false, error: '이미 업데이트하는 중이에요' }
  if (config.pinnedAppCode || !config.updateUrl) return { ok: false, error: '이 앱은 자동 업데이트를 꺼 두었어요(설치 파일로만 바꿔요)' }
  updating = true
  try {
    const update = (await updater.check({ currentVersion: app.getVersion(), updateUrl: config.updateUrl, timeoutMs: 15000 })) || pendingUpdate
    log('점검 화면 업데이트 확인', update ? `앱 ${app.getVersion()} → ${update.version}` : '최신')
    if (!update) return { ok: true, latest: true, version: app.getVersion() }
    await Promise.race([printQueue, new Promise((r) => setTimeout(r, 20000))])
    if (await installAndRelaunch(update, '점검 화면')) return { ok: true, version: update.version }
    return { ok: false, error: `설치 실패: ${installError}` }
  } catch (e) {
    log('점검 화면 업데이트 실패:', e.message)
    return { ok: false, error: '새 버전을 확인하지 못했어요. 인터넷 연결을 확인해 주세요' }
  } finally {
    updating = false
  }
})

// ── 키오스크 웹이 부르는 기능 (preload.js 의 window.kiosk — 키오스크 주소에서만 건다)
const TICKET_PATH = path.join(EXE_DIR, 'ticket.json')
ipcMain.on('kiosk:bootstrap', (event) => {
  event.returnValue = { version: app.getVersion(), defaultMode: config.defaultMode || '', hasPrinter: Boolean(receipt) }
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
// ── 영수증(감열) 프린터 — 윈도우 프린터(드라이버 · RAW 전송) 또는 시리얼(COM 포트로 직접, 키오스크 내장 프린터는 보통 이쪽)
// 찾는 차례: config.receiptPrinter(윈도우 프린터 이름) → 윈도우 프린터 중 POS · 감열 이름 → config.receiptPort(COM) → USB 직결(usb-print.ps1) → COM 포트 찾기(serial-probe.ps1).
// 시리얼 전송은 예전 JIMFF 셸(RX831, COM1 · 115200 · XON/XOFF)에서 실측으로 굳힌 방식 그대로: ESC * 33 줄무늬 · DLE 실시간 명령 지우기 · 속도 조절.
/** { kind: 'spooler', name } | { kind: 'usb', path } | { kind: 'serial', port, baud } | null */
let receipt = null
const receiptLabel = () => (!receipt ? '' : receipt.kind === 'spooler' ? receipt.name : receipt.kind === 'usb' ? 'USB 직결' : `${receipt.port} ${receipt.baud}bps`)
/** 윈도우 프린터 중 영수증 프린터 고르기 — 이름 · 드라이버에 감열 · POS 기종 이름이 들어간 것(가상 프린터 제외) */
const RECEIPT_RE = /pos|receipt|thermal|영수증|감열|tm-|tm[0-9]|srp|bixolon|빅솔론|sewoo|세우|hwasung|화성|hmk|rx8|80\s?mm|58\s?mm|rongta|xprinter|xp-|star tsp|tsp1|citizen|ct-s|sam4s|ellix|gp-|zj-|epson tm/i
/** 사진 · 사무용 프린터의 USB 이름표 */
const OFFICE_RE = /escpr|esc\/p-?r|pcl|pjl|postscript|bjl|bjraster|pwg|urf|dnp|photo|sinfonia|shinko|chc-?s\d/i
const VIRTUAL_RE = /pdf|xps|onenote|fax|팩스|microsoft|send to|anydesk|teamviewer/i
function runPs(args, timeout) {
  return new Promise((resolve) => {
    // timeout 은 정수여야 한다 — 소수면 Node 가 실행도 않고 'The value of "timeout" is out of range' 를 던진다(1.1.9 · 1.2.0 USB 인쇄가 전부 실패)
    execFile('powershell.exe', ['-NoProfile', '-ExecutionPolicy', 'Bypass', ...args], { windowsHide: true, timeout: Math.ceil(timeout) }, (error, stdout, stderr) =>
      resolve({ error, out: String(stdout || ''), err: String(stderr || '') })
    )
  })
}
async function listPrinters() {
  const { error, out } = await runPs(
    ['-Command', '[Console]::OutputEncoding=[Text.Encoding]::UTF8; @(Get-CimInstance Win32_Printer | Select-Object Name,DriverName,PortName,WorkOffline,Default) | ConvertTo-Json -Compress'],
    15000
  )
  if (error) return []
  try {
    const v = JSON.parse(out.trim() || '[]')
    return Array.isArray(v) ? v : [v]
  } catch {
    return []
  }
}
async function findSpoolerPrinter() {
  const want = String(config.receiptPrinter || '').trim()
  if (want.toLowerCase() === 'none') return null
  const printers = await listPrinters()
  log('윈도우 프린터 목록', printers.map((p) => `${p.Name} [${p.DriverName} · ${p.PortName}]`))
  if (want) {
    const hit = printers.find((p) => p.Name === want) || printers.find((p) => String(p.Name).toLowerCase().includes(want.toLowerCase()))
    if (!hit) log('설정한 영수증 프린터가 없음:', want)
    return hit ? { kind: 'spooler', name: hit.Name } : null
  }
  const candidates = printers.filter((p) => !VIRTUAL_RE.test(`${p.Name} ${p.DriverName}`) && RECEIPT_RE.test(`${p.Name} ${p.DriverName}`))
  // USB 에 꽂힌 것 · 기본 프린터 · 오프라인 아닌 것 순
  candidates.sort((a, b) => (/usb/i.test(b.PortName) - /usb/i.test(a.PortName)) || (b.Default - a.Default) || (a.WorkOffline - b.WorkOffline))
  return candidates[0] ? { kind: 'spooler', name: candidates[0].Name } : null
}
/**
 * USB 로 바로 꽂힌 영수증 프린터 — 윈도우에 프린터로 등록돼 있지 않아도 된다(드라이버 · 관리자 권한 필요 없음).
 * 시리얼 속도가 9600 에 묶인 기판(OKPOS K1 · RX831 의 SLK-R10C)도 USB 선만 꽂고 앱을 다시 켜면 빠르다. 못 찾으면 null
 */
async function findUsbPrinter() {
  if (config.receiptUsb === false) return null
  const { error, out, err } = await runPs(['-File', path.join(__dirname, 'usb-print.ps1'), '-List'], 20000)
  const devs = out
    .split(/\r?\n/)
    .filter((l) => l.startsWith('dev|'))
    .map((l) => {
      const [, devPath, status, ...id] = l.split('|')
      return { path: devPath, status: Number(status), id: id.join('|') }
    })
  if (!devs.length) {
    if (error || !/^done\|/m.test(out)) log('USB 프린터 찾기 실패:', (err || (error && error.message) || '대답 없음').trim().slice(0, 200))
    return null
  }
  log('USB 인쇄 장치', devs.map((d) => `${d.path} [${d.id || '이름표 없음'} · ${d.status >= 0 ? `상태 ${d.status}` : '대답 없음'}]`))
  // 상태 요청에 대답한 것 → 이름표가 영수증 기종인 것 → 하나뿐이고 윈도우가 다른 프린터로 쓰지 않는 것
  let hit = devs.find((d) => d.status >= 0) || devs.find((d) => !OFFICE_RE.test(d.id) && (RECEIPT_RE.test(d.id) || /rexod|rmp-/i.test(d.id)))
  if (!hit && devs.length === 1 && !OFFICE_RE.test(devs[0].id) && !(await listPrinters()).some((p) => /usb/i.test(p.PortName))) hit = devs[0]
  return hit ? { kind: 'usb', path: hit.path } : null
}
/** COM 포트마다 상태 요청을 보내 대답하는 프린터를 찾는다 — 못 찾으면 null */
async function probeSerial(ports, bauds) {
  const args = ['-File', path.join(__dirname, 'serial-probe.ps1')]
  if (ports && ports.length) args.push('-Ports', ports.join(','))
  if (bauds) args.push('-Bauds', String(bauds))
  const { out, err } = await runPs(args, 60000)
  const lines = out.split(/\r?\n/).filter(Boolean)
  log('COM 포트', lines.filter((l) => !l.startsWith('found|')).join(' / ') || err.slice(0, 200) || '(없음)')
  const found = lines.find((l) => l.startsWith('found|'))
  if (!found) return null
  const [, port, baud, status] = found.split('|')
  log('시리얼 영수증 프린터 대답', port, baud, `상태 ${status}`)
  return { kind: 'serial', port, baud: Number(baud) }
}
const SERIAL_CACHE = path.join(EXE_DIR, 'receipt-serial.json')
/** 켤 때 — 창을 띄우기 전에 정한다(웹이 인쇄 · QR 을 이 값으로 고른다). 시리얼은 지난번 찾은 포트를 믿고, 확인은 창을 띄운 뒤 뒤에서 */
async function findReceiptPrinter() {
  if (process.platform !== 'win32') return null
  const spooler = await findSpoolerPrinter()
  if (spooler || String(config.receiptPrinter || '').trim()) return spooler
  const port = String(config.receiptPort || '').trim()
  if (port.toLowerCase() === 'none') return null
  if (/^COM\d+$/i.test(port)) return { kind: 'serial', port: port.toUpperCase(), baud: Number(config.receiptBaud) || 115200, fixed: true }
  return (await findUsbPrinter().catch(() => null)) || cachedSerial()
}
/** 지난번 찾은 시리얼 프린터 */
function cachedSerial() {
  try {
    const c = JSON.parse(fs.readFileSync(SERIAL_CACHE, 'utf8'))
    if (/^COM\d+$/.test(c.port) && c.baud) return { kind: 'serial', port: c.port, baud: c.baud, cached: true }
  } catch {
    /* 처음 */
  }
  return null
}
/** 창을 띄운 뒤 — 시리얼 프린터를 다시 찾아 보고, 처음 찾았거나 포트 · 속도가 바뀌었으면 화면을 새로 연다(인쇄 단추가 생긴다) */
async function verifySerialInBackground() {
  if (process.platform !== 'win32' || (receipt && !receipt.cached && receipt.kind === 'serial') || (receipt && receipt.kind !== 'serial')) return
  if (String(config.receiptPrinter || '').trim() || /^(none|COM\d+)$/i.test(String(config.receiptPort || '').trim())) return
  // 윈도우가 막 켜져 USB 를 늦게 알아봤을 수 있다 — 한 번 더 본다
  const usb = await findUsbPrinter().catch(() => null)
  if (usb) {
    const first = !receipt
    receipt = usb
    log('영수증 프린터', receiptLabel())
    if (first) reloadForPrinter()
    return
  }
  let hit = await probeSerial(receipt ? [receipt.port] : null).then((r) => r || (receipt ? probeSerial(null) : null)).catch(() => null)
  // 느린 속도로 잡혔으면 다른 포트(USB 가 COM 포트로 잡히는 기판)가 빠르게 대답하는지 본다
  if (hit && hit.baud < 115200) hit = (await probeSerial(null, 115200).catch(() => null)) || hit
  if (!hit) {
    if (receipt) log('지난번 찾은 시리얼 프린터가 지금은 대답하지 않음(전원 · 용지 확인) — 그대로 씁니다', receiptLabel())
    else log('영수증 프린터 없음 — 결과는 휴대폰 QR')
    return
  }
  const changed = !receipt || receipt.port !== hit.port || receipt.baud !== hit.baud
  receipt = hit
  try {
    fs.writeFileSync(SERIAL_CACHE, JSON.stringify({ port: hit.port, baud: hit.baud, at: new Date().toISOString() }))
  } catch {
    /* 기록 못 해도 이번엔 쓴다 */
  }
  if (changed) {
    log('영수증 프린터', receiptLabel(), '— 화면을 새로 엽니다(인쇄로)')
    await reloadForPrinter()
  }
}
/** 켠 직후라 손님이 없으면 바로, 누가 쓰고 있으면 손님이 없을 때(applyWhenIdle) 화면을 새로 연다 */
async function reloadForPrinter() {
  const atStart = win && !win.isDestroyed()
    ? await win.webContents.executeJavaScript(`!!document.querySelector('.ksk-attract, [data-program-step="attract"]')`).catch(() => false)
    : false
  if (atStart || idleSeconds() >= 10) loadBooth()
  else pendingReload = true
}
const receiptDots = () =>
  Number(config.receiptDots) || (receipt && receipt.kind !== 'spooler' ? 512 : /58/.test(receiptLabel()) ? 384 : 576)

/** 그림 보내는 속도(KB/s) — 지금 프린터가 붙은 방식에 맞춰 */
const throttleOf = () => Math.max(0, Number(receipt && receipt.kind === 'usb' ? config.receiptUsbThrottle ?? 16 : config.receiptThrottle ?? 8) || 0)
/** 빈칸 건너뛰기 — 속도가 모자란 시리얼만. OKPOS K1 새 기판(SLK-R10C)은 건너뛴 자리에 앞줄을 다시 찍는다(2026-12-13 · 14 실기, 표 · 좌우로 나뉜 줄) */
const skipBlankOn = () => (typeof config.receiptSkipBlank === 'boolean' ? config.receiptSkipBlank : !!receipt && receipt.kind === 'serial')

/** ESC/POS 는 데이터 안의 10 04 · 10 05 · 10 14 를 실시간 명령으로 삼킨다 → 점 하나(0x10)를 지워 깨뜨린다(예전 셸 실측) */
function scrubRealtime(buf) {
  for (let i = 0; i < buf.length - 1; i++) {
    if (buf[i] === 0x10 && (buf[i + 1] === 0x04 || buf[i + 1] === 0x05 || buf[i + 1] === 0x14)) buf[i] = 0x00
  }
}
/**
 * PNG → ESC/POS 조각 [{ buf, image }]. 원판이 헤드보다 넓으면 줄이고, 좁으면 가운데 정렬.
 * column(기본): ESC * 33 — 24점 줄무늬, 클론 프린터까지 가장 잘 먹는다. 빈 줄무늬는 종이만 민다(ESC J).
 * raster: GS v 0 — 128줄씩.
 */
function receiptToEscPos(png) {
  const dots = receiptDots() & ~7
  let img = nativeImage.createFromBuffer(png)
  if (img.isEmpty()) throw new Error('영수증 그림을 읽지 못함')
  if (img.getSize().width > dots) img = img.resize({ width: dots, quality: 'best' })
  const { width, height } = img.getSize()
  const px = img.toBitmap() // BGRA
  const left = Math.floor((dots - width) / 2)
  const threshold = Number(config.receiptThreshold) || 170
  const ink = new Uint8Array(dots * height) // 1 = 검정, 가운데 정렬된 자리
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      const a = px[i + 3] / 255
      const lum = (0.114 * px[i] + 0.587 * px[i + 1] + 0.299 * px[i + 2]) * a + 255 * (1 - a) // 투명은 흰 종이
      if (lum < threshold) ink[y * dots + x + left] = 1
    }
  }
  const segs = [{ buf: Buffer.from([0x1b, 0x40, 0x1b, 0x61, 0x00]), image: false }]
  if (config.receiptImageMode === 'raster') {
    const bytesPerRow = dots / 8
    for (let top = 0; top < height; top += 128) {
      const rows = Math.min(128, height - top)
      const band = Buffer.alloc(bytesPerRow * rows)
      for (let y = 0; y < rows; y++) for (let x = 0; x < dots; x++) if (ink[(top + y) * dots + x]) band[y * bytesPerRow + (x >> 3)] |= 0x80 >> (x & 7)
      scrubRealtime(band)
      segs.push({ buf: Buffer.concat([Buffer.from([0x1d, 0x76, 0x30, 0x00, bytesPerRow & 0xff, bytesPerRow >> 8, rows & 0xff, rows >> 8]), band]), image: true })
    }
  } else {
    // 줄무늬 안의 빈칸 건너뛰기(receiptSkipBlank, 기본은 시리얼만): 잉크 있는 구간만 ESC $(가로 위치, 점 단위)로 옮겨 가며 ESC * 로 보낸다.
    // 시리얼은 115200bps 에서도 초당 11KB 남짓이라 보내는 양이 곧 인쇄 시간 — 글자 영수증은 30% 안팎 준다.
    // 끄면 헤드 폭을 흰 자리까지 통째로 보낸다 — 프린터 줄 버퍼에 앞줄이 남아 있어도 덮인다. 마지막 한 점은 잉크가 있을 때만(줄이 꽉 차면 스스로 한 줄 더 넘기는 프린터가 있다).
    const skipBlank = skipBlankOn()
    const GAP = 16 // 이보다 짧은 빈칸은 그냥 보낸다(ESC $ + ESC * 머리 9바이트 = 3칸 — 명령 수도 줄인다)
    segs.push({ buf: Buffer.from([0x1b, 0x33, 24]), image: false }) // 줄 간격 24점 = 줄무늬 높이
    const has = new Uint8Array(dots)
    for (let y0 = 0; y0 < height; y0 += 24) {
      has.fill(0)
      for (let x = 0; x < dots; x++) for (let k = 0; k < 24 && y0 + k < height; k++) if (ink[(y0 + k) * dots + x]) { has[x] = 1; break }
      const runs = [] // [시작, 끝(포함)]
      for (let x = 0; x < dots; x++) {
        if (!has[x]) continue
        if (!skipBlank) {
          runs[0] = [0, Math.max(x, dots - 2)]
          continue
        }
        const last = runs[runs.length - 1]
        if (last && x - last[1] - 1 < GAP) last[1] = x
        else runs.push([x, x])
      }
      if (!runs.length) {
        segs.push({ buf: Buffer.from([0x1b, 0x4a, Math.min(24, height - y0)]), image: false }) // 빈 줄무늬 — 종이만
        continue
      }
      const parts = []
      for (const [x0, x1] of runs) {
        const n = x1 - x0 + 1
        const data = Buffer.alloc(n * 3)
        for (let x = 0; x < n; x++) {
          for (let k = 0; k < 3; k++) {
            let byte = 0
            for (let b = 0; b < 8; b++) {
              const y = y0 + k * 8 + b
              if (y < height && ink[y * dots + x0 + x]) byte |= 0x80 >> b
            }
            data[x * 3 + k] = byte
          }
        }
        scrubRealtime(data)
        if (skipBlank) parts.push(Buffer.from([0x1b, 0x24, x0 & 0xff, x0 >> 8])) // ESC $ — 줄 왼쪽 끝에서 x0 점
        parts.push(Buffer.from([0x1b, 0x2a, 33, n & 0xff, n >> 8]), data)
      }
      parts.push(Buffer.from([0x0a]))
      segs.push({ buf: Buffer.concat(parts), image: true })
    }
    segs.push({ buf: Buffer.from([0x1b, 0x32]), image: false }) // 줄 간격 기본으로
  }
  // 커터까지 밀고 부분 절단 (커터가 헤드보다 아래라 그만큼 더 민다)
  segs.push({ buf: Buffer.from([0x1b, 0x64, Math.max(0, Math.min(15, Number(config.receiptFeedEnd ?? 7))), 0x1d, 0x56, 0x42, 0x00]), image: false })
  return segs
}

async function sendSpooler(bytes) {
  const file = path.join(os.tmpdir(), `acscent-receipt-${Date.now()}.bin`)
  fs.writeFileSync(file, bytes)
  const { error, out, err } = await runPs(['-File', path.join(__dirname, 'raw-print.ps1'), '-Printer', receipt.name, '-File', file], 60000)
  fs.unlink(file, () => {})
  if (!error && /^sent\|/m.test(out)) return
  throw new Error((err + out || (error && error.message) || '').trim().slice(0, 300))
}

/** USB 장치에 바로 쓰기 — 실패하면 e.written = 프린터가 받은 바이트(모르면 undefined) */
async function writeUsb(devPath, bytes) {
  // 고르게 흘린다 — 한꺼번에 부으면 쉬지 않고 달궈져 획이 뭉친다(1.1.8 실기)
  const kbps = throttleOf()
  const file = path.join(os.tmpdir(), `acscent-receipt-${Date.now()}.bin`)
  fs.writeFileSync(file, bytes)
  const { error, out, err } = await runPs(['-File', path.join(__dirname, 'usb-print.ps1'), '-Path', devPath, '-File', file, '-Kbps', String(kbps)], 60000 + (kbps > 0 ? (bytes.length / kbps / 1024) * 1000 : 0))
  fs.unlink(file, () => {})
  if (/^sent\|/m.test(out)) return
  const fail = out.match(/^fail\|(\d+)\|(.*)$/m)
  const e = new Error(fail ? fail[2].trim() : (err || (error && error.message) || 'USB 응답 없음').trim().slice(0, 300))
  if (fail) e.written = Number(fail[1])
  throw e
}
/** USB 로 인쇄 — 한 글자도 못 보냈으면(선이 빠짐 · 다른 구멍에 꽂음) 다시 찾아 보고, 그래도 없으면 시리얼로 */
async function sendUsb(segs) {
  const bytes = Buffer.concat(segs.map((s) => s.buf))
  try {
    return await writeUsb(receipt.path, bytes)
  } catch (e) {
    if (e.written !== 0) throw e
    const again = await findUsbPrinter().catch(() => null)
    if (again) {
      receipt = again
      return writeUsb(receipt.path, bytes)
    }
    const serial = cachedSerial()
    if (!serial) throw e
    log('USB 프린터가 없어 시리얼로 인쇄합니다:', e.message)
    receipt = serial
    return sendSerial(segs)
  }
}

/** COM 포트로 직접 — mode 로 속도 · XON/XOFF 를 맞추고 \\.\COMn 에 쓴다. 그림 조각은 throttle(KB/s)로 고르게 흘린다(어두운 줄 버퍼 넘침 방지) */
function sendSerial(segs) {
  return new Promise((resolve, reject) => {
    const port = receipt.port.toUpperCase()
    const flow = config.receiptFlow === 'none' ? ['to=off', 'xon=off', 'odsr=off', 'octs=off', 'dtr=on', 'rts=on', 'idsr=off'] : config.receiptFlow === 'hardware' ? ['to=off', 'xon=off', 'octs=on', 'rts=hs', 'dtr=on'] : ['XON=ON']
    execFile('cmd.exe', ['/c', 'mode', `${port}:`, `BAUD=${receipt.baud}`, 'PARITY=N', 'DATA=8', 'STOP=1', ...flow], { windowsHide: true, timeout: 10000 }, (modeErr) => {
      if (modeErr) return reject(new Error(`${port} 설정 실패: ${modeErr.message}`))
      const kbps = throttleOf()
      const SLICE = 256
      const sliceMs = kbps > 0 ? (SLICE / (kbps * 1024)) * 1000 : 0
      const stream = fs.createWriteStream(`\\\\.\\${port}`)
      let idx = 0
      stream.on('error', reject)
      stream.on('finish', resolve)
      // 벽시계 기준으로 흘린다 — 조각마다 setTimeout(31ms)를 걸면 윈도우 타이머(15.6ms 눈금)에 31~47ms 로 늘어 8KB/s 가 실제로는 5.5KB/s 남짓이 된다(1.1.6).
      // due = 다음 조각을 보내도 되는 시각. 밀렸으면(프린터 XOFF · 포트가 느림) 따라잡느라 몰아 보내지 않게 50ms 앞까지만 당긴다.
      let due = Date.now()
      const writeSliced = (buf, off, done) => {
        if (off >= buf.length) return done()
        const ok = stream.write(buf.subarray(off, off + SLICE))
        due = Math.max(due, Date.now() - 50) + sliceMs
        const cont = () => {
          const wait = due - Date.now()
          if (wait > 1) setTimeout(() => writeSliced(buf, off + SLICE, done), wait)
          else writeSliced(buf, off + SLICE, done)
        }
        if (ok) cont()
        else stream.once('drain', cont)
      }
      const next = () => {
        if (idx >= segs.length) return stream.end()
        const seg = segs[idx++]
        if (seg.image && sliceMs > 0) writeSliced(seg.buf, 0, next)
        else if (stream.write(seg.buf)) next()
        else stream.once('drain', next)
      }
      next()
    })
  })
}

let printQueue = Promise.resolve()
ipcMain.handle('kiosk:print', (_e, data) => {
  const b64 = String((data && data.receiptImageBase64) || '').replace(/^data:image\/\w+;base64,/, '')
  if (!receipt) return { success: false, error: '영수증 프린터가 없어요' }
  if (!b64) return { success: false, error: '영수증 그림이 없어요' }
  const ticket = data && /^\d{4,}$/.test(String(data.ticket || '')) ? String(data.ticket) : nextTicket()
  // 시리얼은 한 장에 10초 넘게 걸릴 수 있다 — 화면은 PRINT_ANSWER_MS 뒤 먼저 넘기고 인쇄는 뒤에서 마저 한다(결과는 booth.log)
  const PRINT_ANSWER_MS = 7000
  const job = printQueue.then(async () => {
    const started = Date.now()
    try {
      const segs = receiptToEscPos(Buffer.from(b64, 'base64'))
      const bytes = segs.reduce((a, s) => a + s.buf.length, 0)
      if (receipt.kind === 'spooler') await sendSpooler(Buffer.concat(segs.map((s) => s.buf)))
      else if (receipt.kind === 'usb') await sendUsb(segs)
      else await sendSerial(segs)
      const sec = (Date.now() - started) / 1000
      // 시리얼은 보내는 양 ÷ 속도가 곧 인쇄 시간 — 느리면 여기 baud · KB/s 를 본다(9600bps 면 115200 의 1/12)
      const pace = receipt.kind !== 'spooler' ? ` · ${(bytes / 1024 / Math.max(sec, 0.001)).toFixed(1)}KB/s(상한 ${throttleOf() || '없음'}${skipBlankOn() ? ' · 빈칸 건너뜀' : ''})` : ''
      log('영수증 인쇄', ticket, receiptLabel(), `${bytes} bytes`, `${sec.toFixed(1)}s${pace}`)
      return { success: true, ticket, bytes }
    } catch (e) {
      log('영수증 인쇄 실패', ticket, receiptLabel(), e.message)
      return { success: false, ticket, error: '인쇄 실패: ' + e.message }
    }
  })
  printQueue = job.catch(() => {})
  return Promise.race([job, new Promise((r) => setTimeout(() => r({ success: true, ticket, pending: true }), PRINT_ANSWER_MS))])
})

ipcMain.handle('kiosk:check-pin', (_e, pin) => checkPin(pin).ok)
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
  // 워터마크 — 우리 사이트 API 로 가는 요청마다 머리를 붙인다. 결과 사진을 받는 서버가 이것을 보고 사진에 찍는다(src/lib/photobooth/watermark-server.ts)
  if (/^[\x20-\x7e]{1,24}$/.test(String(config.watermark || ''))) { // 머리 값은 ASCII 만
    session.defaultSession.webRequest.onBeforeSendHeaders({ urls: [`${appOrigin}/api/*`] }, (details, callback) => {
      callback({ requestHeaders: { ...details.requestHeaders, 'X-Booth-Watermark': String(config.watermark) } })
    })
  }
  // 화면 녹화(원격 조종 노트북 「화면 녹화」) — 페이지가 화면을 달라 하면 묻지 않고 이 창 화면 · 소리를 준다(1.2.5~).
  //   소리: 창 소리(request.frame)로 잡으면 크로미움이 부스 스피커를 끈다(12/16 현장) → 윈도우는 시스템 소리(loopback, 스피커 그대로)로(1.2.6).
  //   loopback 이 실패하면 페이지가 곧바로 다시 청하고(screen-send.ts), 그때는 창 소리로 — 소리는 꺼져도 녹화는 된다.
  let loopTriedAt = 0
  session.defaultSession.setDisplayMediaRequestHandler((request, callback) => {
    if (request.frame) {
      const loop = process.platform === 'win32' && Date.now() - loopTriedAt > 3000
      if (loop) loopTriedAt = Date.now()
      log('화면 보내기 — 이 창', loop ? '시스템 소리' : '창 소리')
      callback({ video: request.frame, audio: loop ? 'loopback' : request.frame })
      return
    }
    desktopCapturer.getSources({ types: ['screen'] }).then((sources) => {
      log('화면 보내기 — 화면 전체', sources.length)
      if (!sources.length) return callback({})
      callback({ video: sources[0], ...(process.platform === 'win32' ? { audio: 'loopback' } : {}) })
    }).catch((e) => { log('화면 보내기 실패', String(e)); callback({}) })
  })
  // "이미지 저장"은 대화상자 없이 사진 폴더로
  session.defaultSession.on('will-download', (_e, item) => {
    const dir = path.join(app.getPath('pictures'), 'ACSCENT Booth')
    fs.mkdirSync(dir, { recursive: true })
    item.setSavePath(path.join(dir, item.getFilename()))
  })

  refreshShortcutIcons()

  // 켤 때 — 화면(웹)은 캐시를 비워 늘 최신 배포로, 앱은 새 버전이 있으면 깔고 다시 켠다(인터넷이 없으면 8초 안에 넘어간다)
  await session.defaultSession.clearCache().catch(() => {})
  log('앱 버전', app.getVersion())
  const update = await checkAppUpdate(8000)
  if (update && (await installAndRelaunch(update, '켤 때'))) return

  startBridge()
  if (isKioskUrl) {
    receipt = await findReceiptPrinter().catch(() => null)
    log('영수증 프린터', receipt ? `${receiptLabel()} (${receiptDots()}dot${receipt.cached ? ' · 지난번 찾은 포트' : ''})` : '아직 없음 — COM 포트를 찾아 봅니다(없으면 휴대폰 QR)')
  }

  globalShortcut.register('Control+Shift+F12', () => quitApp('비상 단축키'))
  createWindow()
  if (isKioskUrl) setTimeout(() => void verifySerialInBackground().catch((e) => log('시리얼 프린터 찾기 실패:', e.message)), 4000)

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
