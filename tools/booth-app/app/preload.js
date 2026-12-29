// 부스 웹에 앱 기능을 노출한다 — 웹은 window.boothShell 이 있으면 앱 안이라고 판단한다
const { contextBridge, ipcRenderer } = require('electron')

/** 설치 파일에서 고른 시작 프로그램 — 웹(src/lib/booth/device-mode.ts)이 고른 때(startStamp)마다 한 번 이 부스의 모드로 적는다 */
let start = { startMode: '', startStamp: '' }
try {
  start = ipcRenderer.sendSync('booth:start') || start
} catch {
  /* 없으면 관리자 창에서 고른 프로그램 그대로 */
}

/** 전용 시험 앱(「포토부스 테스트」) — 체험 잠금 · 워터마크(main.js gate). 보통 부스 앱은 on:false · watermark:'' */
let gate = { on: false, open: false, watermark: '', appName: '', diag: false }
try {
  gate = ipcRenderer.sendSync('gate:state') || gate
} catch {
  /* 예전 앱 */
}

contextBridge.exposeInMainWorld('boothShell', {
  isShell: true,
  /** 이 앱이 결과물에 찍는 워터마크 글자 — 웹이 직접 만드는 영상에도 찍는다(src/app/booth/programs/video.ts) */
  watermark: gate.watermark || '',
  startMode: start.startMode,
  startStamp: start.startStamp,
  info: () => ipcRenderer.invoke('booth:info'),
  /** 대화상자 없이 바로 인화 — 완성 원판(JPEG data URL)을 넘기면 프린터로 직접 보낸다. options.cut '2inch' = 띠지 두 장으로 자르기, options.copies = 장수 */
  print: (imageDataUrl, options) => ipcRenderer.invoke('booth:print', imageDataUrl, options),
  /** 카메라를 놓고 앱 종료 */
  quit: () => ipcRenderer.invoke('booth:quit'),
  reload: () => ipcRenderer.invoke('booth:reload'),
  /** 사무실 상황판 원격 명령 — 앱 다시 켜기 · PC 다시 시작(1.2.13 부터) */
  restart: () => ipcRenderer.invoke('booth:restart'),
  reboot: () => ipcRenderer.invoke('booth:reboot'),
  /** 관리자 창 「최신 버전으로 업데이트」 — 새 앱 버전이 있으면 설치하고 다시 켠다, 없으면 화면만 새로 연다 */
  update: () => ipcRenderer.invoke('booth:update'),
  /** 서버가 맞다고 한 관리자 비밀번호를 이 기기에 해시로 남긴다 — 인터넷이 끊겨도 앱을 종료할 수 있게 */
  rememberPin: (pin) => ipcRenderer.invoke('booth:remember-pin', pin),
  /** 인터넷 없이 확인 — { known: 이 기기가 비밀번호를 아는가, ok, waitSec: 여러 번 틀려 기다릴 초 } */
  checkPin: (pin) => ipcRenderer.invoke('booth:check-pin', pin),
  /** 끊김 화면(offline.html) 전용 — 관리자 창이 열려 있는 동안 넘어가지 않게 · 지금 다시 시도 */
  offlineHold: (on) => ipcRenderer.invoke('booth:offline-hold', on),
  offlineRetry: () => ipcRenderer.invoke('booth:offline-retry'),
  /** 사진 프린터 연결(1.2.8) — { state: ok · offline · missing · error, name, detail } */
  printerStatus: () => ipcRenderer.invoke('booth:printer-status'),
  /** 남은 인화 장수(1.2.10, DNP 프린터에 USB 로 직접) — { ok, left, full, at, error, busy } */
  printerMedia: (force) => ipcRenderer.invoke('booth:printer-media', Boolean(force)),
  /** 화면 배율 (1 = 100%) */
  setZoom: (factor) => ipcRenderer.invoke('booth:set-zoom', factor),
})

// 기기 점검 상황판(diag.html, 앱 안 파일)에서만 — main.js 「diag:*」
if (location.protocol === 'file:' && /\/diag\.html$/.test(location.pathname)) {
  contextBridge.exposeInMainWorld('diag', {
    info: () => ipcRenderer.invoke('diag:info'),
    scan: () => ipcRenderer.invoke('diag:scan'),
    internet: () => ipcRenderer.invoke('diag:internet'),
    printTest: (name, dataUrl) => ipcRenderer.invoke('diag:print-test', name, dataUrl),
    setDefault: (name) => ipcRenderer.invoke('diag:set-default', name),
    clearJobs: (name) => ipcRenderer.invoke('diag:clear-jobs', name),
    restartSpooler: () => ipcRenderer.invoke('diag:restart-spooler'),
    cameraConsent: () => ipcRenderer.invoke('diag:camera-consent'),
    cameraBackend: (mode) => ipcRenderer.invoke('diag:camera-backend', mode),
    installDriver: (id) => ipcRenderer.invoke('diag:install-driver', id),
    pickDriver: (id) => ipcRenderer.invoke('diag:pick-driver', id),
    openPage: (url) => ipcRenderer.invoke('diag:open-page', url),
    saveReport: (text) => ipcRenderer.invoke('diag:save-report', text),
    openBooth: () => ipcRenderer.invoke('diag:open-booth'),
    quit: () => ipcRenderer.invoke('diag:quit'),
    update: () => ipcRenderer.invoke('diag:update'),
    onProgress: (fn) => ipcRenderer.on('diag:progress', (_e, data) => fn(data)),
  })
}

// 키오스크 웹(/kiosk…)에서만 — 키오스크 웹이 찾는 window.kiosk(src/lib/kiosk/kiosk-bridge.ts 의 계약).
// 영수증(감열) 프린터가 있으면 인쇄(main.js 가 켤 때 찾는다), 없으면 결과는 휴대폰 QR(안드로이드 키오스크 앱과 같다).
// isElectron = "매장 기기 앱 안" — DEMO 워터마크가 걷히고 관리자 창의 앱 종료가 이 앱을 끈다.
if (/^\/kiosk(\/|$)/.test(location.pathname)) {
  let boot = { version: '', defaultMode: '', hasPrinter: false }
  try {
    boot = ipcRenderer.sendSync('kiosk:bootstrap') || boot
  } catch {
    /* 예전 앱 — 기본값 */
  }
  contextBridge.exposeInMainWorld('kiosk', {
    isElectron: true,
    locked: true,
    autoPrint: false,
    hasPrinter: Boolean(boot.hasPrinter),
    receiptMode: 'image',
    receiptDetail: 'full',
    receiptDelivery: boot.hasPrinter ? undefined : 'qr',
    defaultMode: boot.defaultMode || undefined,
    version: `windows-${boot.version || '?'}`,
    printReceipt: (data) => ipcRenderer.invoke('kiosk:print', data),
    nextTicket: () => ipcRenderer.invoke('kiosk:next-ticket'),
    saveResult: async () => ({ success: true }),
    quitApp: () => ipcRenderer.invoke('kiosk:quit'),
    checkAdminPin: (pin) => ipcRenderer.invoke('kiosk:check-pin', pin),
  })
}

// ── 체험 잠금 · 화면 워터마크 (전용 시험 앱, 2026-12-24)
// 어느 프로그램 · 어느 화면이든 맨 위에 그린다 — 웹 스타일과 섞이지 않게 shadow DOM, documentElement 맨 끝(같은 z-index 면 뒤에 붙은 것이 위).
// 잠겨 있으면 화면을 덮고 숫자판만 받는다. 비밀번호가 맞으면 한 번 체험 — 끝나면 main.js 가 첫 화면을 새로 열고 다시 잠근다.
if (gate.on || gate.watermark) {
  const mount = () => {
    if (document.getElementById('acs-gate-host')) return
    const host = document.createElement('div')
    host.id = 'acs-gate-host'
    host.style.cssText = 'all:initial;position:fixed;inset:0;z-index:2147483647;pointer-events:none;'
    const root = host.attachShadow({ mode: 'closed' })
    const text = String(gate.watermark || '').replace(/[<>&"']/g, '')
    const tile = text
      ? "url(\"data:image/svg+xml," + encodeURIComponent(
        `<svg xmlns='http://www.w3.org/2000/svg' width='340' height='200'><g transform='rotate(-28 170 100)' font-family='Arial,Helvetica,sans-serif' font-weight='900' font-size='54' text-anchor='middle'>` +
        `<text x='172' y='122' fill='rgba(0,0,0,0.22)'>${text}</text><text x='170' y='120' fill='rgba(255,255,255,0.42)'>${text}</text></g></svg>`) + "\")"
      : 'none'
    root.innerHTML = `
<style>
  .wm { position: fixed; inset: 0; pointer-events: none; background-image: ${tile}; background-repeat: repeat; }
  .lock { position: fixed; inset: 0; pointer-events: auto; display: flex; align-items: center; justify-content: center;
    background: rgba(12, 12, 16, 0.985); font-family: 'Malgun Gothic', 'Apple SD Gothic Neo', system-ui, sans-serif; color: #fff;
    user-select: none; -webkit-user-select: none; touch-action: manipulation; }
  .lock[hidden] { display: none; }
  .card { width: min(440px, 92vw); text-align: center; }
  .name { font-size: 15px; letter-spacing: .14em; color: #f5c84c; font-weight: 700; }
  h1 { margin: 10px 0 6px; font-size: 30px; font-weight: 800; }
  p { margin: 0; font-size: 17px; color: #c9c9d2; line-height: 1.5; }
  .dots { display: flex; gap: 14px; justify-content: center; margin: 26px 0 8px; }
  .dot { width: 18px; height: 18px; border-radius: 50%; border: 2px solid #8a8a96; }
  .dot.on { background: #fff; border-color: #fff; }
  .msg { min-height: 26px; font-size: 16px; color: #ff8a80; }
  .pad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 12px; margin-top: 10px; }
  button { font: inherit; font-size: 30px; font-weight: 700; height: 76px; border-radius: 16px; border: 0; color: #fff;
    background: #2a2a33; cursor: pointer; }
  button:active { background: #44444f; }
  button.small { font-size: 18px; }
  button.go { background: #f5c84c; color: #1a1a1a; }
  button.diag { width: 100%; margin-top: 18px; height: 58px; font-size: 18px; background: transparent; border: 2px solid #4a4a56; color: #d8d8e0; }
</style>
<div class="wm"></div>
<div class="lock" hidden>
  <div class="card">
    <div class="name"></div>
    <h1>관리자 비밀번호</h1>
    <p>비밀번호를 넣으면 체험을 한 번 할 수 있어요.</p>
    <div class="dots"></div>
    <div class="msg"></div>
    <div class="pad"></div>
    <button type="button" class="diag" hidden>기기 점검 (카메라 · 프린터)</button>
  </div>
</div>`
    const lock = root.querySelector('.lock')
    root.querySelector('.name').textContent = gate.appName || '포토부스 테스트'
    const dots = root.querySelector('.dots')
    const msg = root.querySelector('.msg')
    const pad = root.querySelector('.pad')
    const LEN = 6
    let pin = ''
    let busy = false
    const draw = () => {
      dots.innerHTML = ''
      for (let i = 0; i < LEN; i++) {
        const d = document.createElement('span')
        d.className = i < pin.length ? 'dot on' : 'dot'
        dots.appendChild(d)
      }
    }
    const submit = async () => {
      if (busy || !pin) return
      busy = true
      const r = await ipcRenderer.invoke('gate:unlock', pin).catch(() => ({ ok: false }))
      busy = false
      pin = ''
      draw()
      if (r && r.ok) {
        msg.textContent = ''
        lock.hidden = true
        return
      }
      msg.textContent = r && r.waitSec ? `여러 번 틀렸어요. ${r.waitSec}초 뒤에 다시 넣어 주세요.` : '비밀번호가 맞지 않아요.'
    }
    const press = (k) => {
      if (busy) return
      if (k === 'del') pin = pin.slice(0, -1)
      else if (k === 'ok') return void submit()
      else if (pin.length < LEN) pin += k
      msg.textContent = ''
      draw()
      if (pin.length === LEN) void submit()
    }
    for (const k of ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'del', '0', 'ok']) {
      const b = document.createElement('button')
      b.type = 'button'
      b.textContent = k === 'del' ? '지우기' : k === 'ok' ? '확인' : k
      if (k === 'del') b.className = 'small'
      if (k === 'ok') b.className = 'small go'
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); press(k) })
      pad.appendChild(b)
    }
    draw()
    const diagBtn = root.querySelector('button.diag')
    if (gate.diag) {
      diagBtn.hidden = false
      diagBtn.addEventListener('pointerdown', (e) => { e.preventDefault(); void ipcRenderer.invoke('diag:open') })
    }
    // file:(끊김 화면)은 잠그지 않는다 — 그 화면의 관리자 자리로 앱을 끌 수 있게
    const locked = gate.on && !gate.open && location.protocol !== 'file:'
    lock.hidden = !locked
    // 잠긴 동안 웹으로 가는 키 · 손길을 막는다(숫자판은 shadow 안이라 먼저 받는다)
    const block = (e) => {
      if (lock.hidden) return
      if (e.type === 'keydown') {
        if (/^[0-9]$/.test(e.key)) press(e.key)
        else if (e.key === 'Backspace') press('del')
        else if (e.key === 'Enter') press('ok')
      }
      if (e.composedPath && e.composedPath().includes(host)) return
      e.stopImmediatePropagation()
      e.preventDefault()
    }
    for (const t of ['keydown', 'keyup', 'pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'touchstart', 'touchend', 'wheel', 'contextmenu']) {
      window.addEventListener(t, block, { capture: true, passive: false })
    }
    document.documentElement.appendChild(host)
    // 웹이 documentElement 를 다시 그려 떨어져 나가면 다시 붙인다
    new MutationObserver(() => { if (!host.isConnected) document.documentElement.appendChild(host) }).observe(document.documentElement, { childList: true })
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount, { once: true })
  else mount()
  // 체험 중 손길 — 한 번이 끝났는지(손 뗀 시간) main.js 가 본다. 3초에 한 번만 알린다
  if (gate.on) {
    let sent = 0
    const touch = () => {
      const now = Date.now()
      if (now - sent < 3000) return
      sent = now
      ipcRenderer.send('gate:activity')
    }
    for (const t of ['pointerdown', 'keydown', 'touchstart', 'wheel']) window.addEventListener(t, touch, { capture: true, passive: true })
  }
}

// 앱 · 윈도우가 꺼질 때 — 화면(booth-beat)이 상황판에 까닭을 남긴다(1.2.13 부터)
ipcRenderer.on('booth:closing', (_e, reason) => { try { window.dispatchEvent(new CustomEvent('booth-closing', { detail: String(reason || '') })) } catch { /* 없음 */ } })
