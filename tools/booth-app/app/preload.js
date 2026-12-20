// 부스 웹에 앱 기능을 노출한다 — 웹은 window.boothShell 이 있으면 앱 안이라고 판단한다
const { contextBridge, ipcRenderer } = require('electron')

/** 설치 파일에서 고른 시작 프로그램 — 웹(src/lib/booth/device-mode.ts)이 고른 때(startStamp)마다 한 번 이 부스의 모드로 적는다 */
let start = { startMode: '', startStamp: '' }
try {
  start = ipcRenderer.sendSync('booth:start') || start
} catch {
  /* 없으면 관리자 창에서 고른 프로그램 그대로 */
}

contextBridge.exposeInMainWorld('boothShell', {
  isShell: true,
  startMode: start.startMode,
  startStamp: start.startStamp,
  info: () => ipcRenderer.invoke('booth:info'),
  /** 대화상자 없이 바로 인화 — 완성 원판(JPEG data URL)을 넘기면 프린터로 직접 보낸다. options.cut '2inch' = 띠지 두 장으로 자르기, options.copies = 장수 */
  print: (imageDataUrl, options) => ipcRenderer.invoke('booth:print', imageDataUrl, options),
  /** 카메라를 놓고 앱 종료 */
  quit: () => ipcRenderer.invoke('booth:quit'),
  reload: () => ipcRenderer.invoke('booth:reload'),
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
  /** 화면 배율 (1 = 100%) */
  setZoom: (factor) => ipcRenderer.invoke('booth:set-zoom', factor),
})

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
