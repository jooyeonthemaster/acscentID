// 포토부스 앱 한 파일 설치본(.cmd) 만들기 — 앱 코드를 안에 넣어 인터넷 · 개발 서버 없이 깔린다.
//   node tools/booth-app/build-installer.mjs   →  tools/booth-app/release/ACSCENT-Photobooth-Setup.cmd
//                                                 + public/booth-app/ACSCENT-Photobooth-Setup.cmd (www.acscent.co.kr/booth-app/… 에서 받기)
// 윈도우 PC 에서 더블클릭. NEANDER LAB Photobooth 가 있으면 그 런타임 · 캐논 EDSDK 를 쓰고, 없으면 Electron 을 받고 EDSDK 는 PC 에서 찾는다.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { APP_FILES } from './app-files.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const ELECTRON_VERSION = '35.7.5'
const files = APP_FILES

// koffi(윈도우 64비트) — node_modules 에 없으면 npm 에서 받아 둔다(저장소에는 넣지 않음)
const KOFFI_VERSION = '2.16.4'
const koffiDir = path.join(here, 'release', `.koffi-${KOFFI_VERSION}`, 'package')
if (!fs.existsSync(path.join(koffiDir, 'build/koffi/win32_x64/koffi.node'))) {
  const { execSync } = await import('node:child_process')
  const tmp = path.dirname(koffiDir)
  fs.mkdirSync(tmp, { recursive: true })
  execSync(`npm pack koffi@${KOFFI_VERSION} --silent && tar -xzf koffi-${KOFFI_VERSION}.tgz`, { cwd: tmp, stdio: 'inherit' })
}
const koffiEntries = ['package.json', 'index.js', 'build/koffi/win32_x64/koffi.node']
  .map((rel) => `  '${rel.replace(/\//g, '\\')}' = '${fs.readFileSync(path.join(koffiDir, rel)).toString('base64')}'`)
  .join('\n')

const appVersion = JSON.parse(fs.readFileSync(path.join(here, 'app/package.json'), 'utf8')).version
const builtAt = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')
const entries = files
  .map(([name, rel]) => `  '${name}' = '${fs.readFileSync(path.join(here, rel)).toString('base64')}'`)
  .join('\n')

const body = fs
  .readFileSync(path.join(here, 'installer-template.ps1'), 'utf8')
  .replace('__FILES__', () => entries)
  .replace('__KOFFI_FILES__', () => koffiEntries)
  .replace('__KOFFI_VERSION__', KOFFI_VERSION)
  .replace('__ELECTRON_VERSION__', ELECTRON_VERSION)
  .replace('__APP_VERSION__', `v${appVersion}`)
  .replace('__BUILT_AT__', builtAt)

// cmd 가 읽는 앞부분은 ASCII 만. 뒤의 PowerShell 부분은 cmd 가 exit /b 에서 멈춰 읽지 않는다.
const head = [
  '@echo off',
  'setlocal',
  'chcp 65001 >nul',
  'title ACSCENT Photobooth Setup',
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
  '  Write-Host "  설치 실패: $($_.Exception.Message)" -ForegroundColor Red',
  "  Write-Host '  이 창을 사진으로 찍어 보내 주세요.'",
  '}',
  '',
]
const out = [...head, ...ps].join('\n').replace(/\r?\n/g, '\r\n')
if (/[^\x00-\x7f]/.test(head.join('\n'))) throw new Error('cmd 앞부분에 ASCII 아닌 글자')

const dir = path.join(here, 'release')
fs.mkdirSync(dir, { recursive: true })
const file = path.join(dir, 'ACSCENT-Photobooth-Setup.cmd')
fs.writeFileSync(file, out, 'utf8')
fs.copyFileSync(file, path.join(here, '../../public/booth-app', path.basename(file)))
console.log(`${file}  ${(out.length / 1024).toFixed(0)} KB  (앱 v${appVersion}, Electron 대체 ${ELECTRON_VERSION})`)
