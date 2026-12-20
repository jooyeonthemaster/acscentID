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
  ['print-photo.ps1', 'app/print-photo.ps1'],
  ['raw-print.ps1', 'app/raw-print.ps1'],
  ['serial-probe.ps1', 'app/serial-probe.ps1'],
  ['usb-print.ps1', 'app/usb-print.ps1'],
  ['strip-devmode.b64', 'app/strip-devmode.b64'],
  ['bridge.cjs', '../booth-camera-bridge/bridge.cjs'],
]
