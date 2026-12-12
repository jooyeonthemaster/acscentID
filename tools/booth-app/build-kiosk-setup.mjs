// 윈도우 키오스크 설치 파일(.cmd) 만들기 — 앱 코드는 넣지 않고, 기기에서 웹(우리 사이트)으로 받아 깐다.
//   node tools/booth-app/build-kiosk-setup.mjs   →  tools/booth-app/release/ACSCENT-Kiosk-Setup.cmd
//                                                   + public/booth-app/ACSCENT-Kiosk-Setup.cmd (www.acscent.co.kr/booth-app/… 에서 받기)
// 키오스크 PC 에서 더블클릭(「PC 보호」 창이면 추가 정보 → 실행). publish.mjs 가 같이 돌린다.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const ELECTRON_VERSION = '35.7.5'
/** 키오스크 모드(window.kiosk) · 영수증 인쇄(raw-print.ps1 · serial-probe.ps1)가 들어간 첫 앱 버전 — 사이트의 앱이 이보다 예전이면 깔지 않는다 */
const MIN_APP_VERSION = '1.1.6'

// 공개 키 — 앱 자동 업데이트(app/updater.js)와 같은 키로 latest.json 서명을 확인한다
const updaterSrc = fs.readFileSync(path.join(here, 'app/updater.js'), 'utf8')
const pem = updaterSrc.match(/-----BEGIN PUBLIC KEY-----([\s\S]+?)-----END PUBLIC KEY-----/)
if (!pem) throw new Error('app/updater.js 에서 공개 키를 못 찾음')
const publicKey = pem[1].replace(/\s+/g, '')

const builtAt = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')
const body = fs
  .readFileSync(path.join(here, 'kiosk-setup-template.ps1'), 'utf8')
  .replace('__ELECTRON_VERSION__', ELECTRON_VERSION)
  .replace('__MIN_APP_VERSION__', MIN_APP_VERSION)
  .replace('__PUBLIC_KEY__', publicKey)
  .replace('__BUILT_AT__', builtAt)
if (/__[A-Z_]+__/.test(body)) throw new Error('채우지 못한 자리: ' + body.match(/__[A-Z_]+__/)[0])

// cmd 가 읽는 앞부분은 ASCII 만. 뒤의 PowerShell 부분은 cmd 가 exit /b 에서 멈춰 읽지 않는다.
// 실패하면 창을 남겨(pause) 화면을 찍어 보낼 수 있게, 성공하면 15초 뒤 닫는다.
const head = [
  '@echo off',
  'setlocal',
  'chcp 65001 >nul',
  'title ACSCENT Kiosk Setup',
  'set "ACS_SELF=%~f0"',
  `powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:ACS_SELF,[Text.Encoding]::UTF8); $i=$t.IndexOf('#'+'==PS=='); & ([ScriptBlock]::Create($t.Substring($i)))"`,
  'if errorlevel 1 (',
  '  echo.',
  '  pause',
  ') else (',
  '  timeout /t 15',
  ')',
  'exit /b',
  '',
]
const ps = [
  '#==PS==',
  'try {',
  body,
  '  exit 0',
  '} catch {',
  "  Write-Host ''",
  '  Write-Host "  설치 실패: $($_.Exception.Message)" -ForegroundColor Red',
  "  Write-Host '  이 창을 사진으로 찍어 보내 주세요.'",
  '  exit 1',
  '}',
  '',
]
if (/[^\x00-\x7f]/.test(head.join('\n'))) throw new Error('cmd 앞부분에 ASCII 아닌 글자')
const out = [...head, ...ps].join('\n').replace(/\r?\n/g, '\r\n')

for (const dir of [path.join(here, 'release'), path.join(here, '../../public/booth-app')]) {
  fs.mkdirSync(dir, { recursive: true })
  fs.writeFileSync(path.join(dir, 'ACSCENT-Kiosk-Setup.cmd'), out, 'utf8')
}
console.log(`ACSCENT-Kiosk-Setup.cmd  ${(out.length / 1024).toFixed(0)} KB  (앱 ${MIN_APP_VERSION}~ 를 웹에서 받음, Electron ${ELECTRON_VERSION})`)

/** 키오스크에서 더블클릭하는 진단 파일 — 결과를 클립보드로 복사해 보내 준다. 늘 창을 남긴다(pause). */
function buildDiagnostic(file, title, template, label) {
  const body = fs.readFileSync(path.join(here, template), 'utf8').replace('__BUILT_AT__', builtAt)
  if (/__[A-Z_]+__/.test(body)) throw new Error('채우지 못한 자리: ' + body.match(/__[A-Z_]+__/)[0])
  const head = [
    '@echo off',
    'setlocal',
    'chcp 65001 >nul',
    `title ${title}`,
    'set "ACS_SELF=%~f0"',
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:ACS_SELF,[Text.Encoding]::UTF8); $i=$t.IndexOf('#'+'==PS=='); & ([ScriptBlock]::Create($t.Substring($i)))"`,
    'echo.',
    'pause',
    'exit /b',
    '',
  ]
  const ps = [
    '#==PS==',
    'try {',
    body,
    '} catch {',
    "  Write-Host ''",
    '  Write-Host "  진단 실패: $($_.Exception.Message)" -ForegroundColor Red',
    "  Write-Host '  이 창을 사진으로 찍어 보내 주세요.'",
    '}',
    '',
  ]
  if (/[^\x00-\x7f]/.test(head.join('\n'))) throw new Error('cmd 앞부분에 ASCII 아닌 글자')
  const out = [...head, ...ps].join('\n').replace(/\r?\n/g, '\r\n')
  for (const dir of [path.join(here, 'release'), path.join(here, '../../public/booth-app')]) {
    fs.writeFileSync(path.join(dir, file), out, 'utf8')
  }
  console.log(`${file}  ${(out.length / 1024).toFixed(0)} KB  (${label})`)
}
buildDiagnostic('ACSCENT-Printer-Test.cmd', 'ACSCENT Printer Test', 'printer-test-template.ps1', '영수증 프린터 진단 · 속도 시험 — 앱을 잠시 끄고 시험 인쇄')
buildDiagnostic('ACSCENT-Printer-Speed.cmd', 'ACSCENT Printer Speed', 'printer-speed-template.ps1', '영수증 프린터 속도 확인 — 보기만')
