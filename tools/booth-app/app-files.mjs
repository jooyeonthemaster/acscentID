// 포토부스 앱 코드(resources/app)에 들어가는 파일 — 설치 파일(build-installer.mjs)과 자동 업데이트 묶음(publish.mjs)이 같이 쓴다.
// [앱 안 이름, tools/booth-app 기준 원본 경로]
export const APP_FILES = [
  ['package.json', 'app/package.json'],
  ['main.js', 'app/main.js'],
  ['updater.js', 'app/updater.js'],
  ['preload.js', 'app/preload.js'],
  ['offline.html', 'app/offline.html'],
  ['booth.ico', 'app/booth.ico'],
  ['funground.ico', 'app/funground.ico'],
  ['cinesalon.ico', 'app/cinesalon.ico'],
  ['print-photo.ps1', 'app/print-photo.ps1'],
  ['raw-print.ps1', 'app/raw-print.ps1'],
  ['serial-probe.ps1', 'app/serial-probe.ps1'],
  ['usb-print.ps1', 'app/usb-print.ps1'],
  ['dnp-media.ps1', 'app/dnp-media.ps1'],
  ['strip-devmode.b64', 'app/strip-devmode.b64'],
  // 기기 점검 상황판(config startPage 'diag' 일 때만 열림 — 「포토부스 테스트」)
  ['diag.html', 'app/diag.html'],
  ['device-scan.ps1', 'app/device-scan.ps1'],
  ['driver-catalog.json', 'app/driver-catalog.json'],
  ['bridge.cjs', '../booth-camera-bridge/bridge.cjs'],
]
