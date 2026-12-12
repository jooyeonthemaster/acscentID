// 부스 웹에 앱 기능을 노출한다 — 웹은 window.boothShell 이 있으면 앱 안이라고 판단한다
const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('boothShell', {
  isShell: true,
  info: () => ipcRenderer.invoke('booth:info'),
  /** 대화상자 없이 바로 인화 — 완성 원판(JPEG data URL)을 넘기면 프린터로 직접 보낸다. options.cut '2inch' = 띠지 두 장으로 자르기, options.copies = 장수 */
  print: (imageDataUrl, options) => ipcRenderer.invoke('booth:print', imageDataUrl, options),
  /** 카메라를 놓고 앱 종료 */
  quit: () => ipcRenderer.invoke('booth:quit'),
  reload: () => ipcRenderer.invoke('booth:reload'),
  /** 화면 배율 (1 = 100%) */
  setZoom: (factor) => ipcRenderer.invoke('booth:set-zoom', factor),
})

// 키오스크 웹(/kiosk…)에서만 — 키오스크 웹이 찾는 window.kiosk(src/lib/kiosk/kiosk-bridge.ts 의 계약).
// 이 윈도우 키오스크에는 영수증 프린터가 없다고 보고 결과는 휴대폰 QR 로 준다(안드로이드 키오스크 앱과 같다).
// isElectron = "매장 기기 앱 안" — DEMO 워터마크가 걷히고 관리자 창의 앱 종료가 이 앱을 끈다.
if (/^\/kiosk(\/|$)/.test(location.pathname)) {
  let boot = { version: '', defaultMode: '' }
  try {
    boot = ipcRenderer.sendSync('kiosk:bootstrap') || boot
  } catch {
    /* 예전 앱 — 기본값 */
  }
  contextBridge.exposeInMainWorld('kiosk', {
    isElectron: true,
    locked: true,
    autoPrint: false,
    hasPrinter: false,
    receiptMode: 'image',
    receiptDetail: 'full',
    receiptDelivery: 'qr',
    defaultMode: boot.defaultMode || undefined,
    version: `windows-${boot.version || '?'}`,
    printReceipt: async () => ({ success: false, error: '이 기기에는 프린터가 없습니다' }),
    nextTicket: () => ipcRenderer.invoke('kiosk:next-ticket'),
    saveResult: async () => ({ success: true }),
    quitApp: () => ipcRenderer.invoke('kiosk:quit'),
    checkAdminPin: (pin) => ipcRenderer.invoke('kiosk:check-pin', pin),
  })
}
