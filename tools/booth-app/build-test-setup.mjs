// 「포토부스 테스트」 설치 파일 — 신포니아 CS2 + 로지텍 C920 시험용 전용 앱(2026-12-24).
//   node tools/booth-app/build-test-setup.mjs  →  tools/booth-app/release/ACSCENT-Photobooth-Test-Setup.cmd
// 앱 코드는 이 파일 안에 넣고 바꾸지 않는다(config pinnedAppCode) — 체험 잠금 · 워터마크가 든 앱 코드가 자동 업데이트로 빠지지 않게.
// 화면(웹)은 우리 사이트 배포를 따라간다. 비밀번호는 sha256 만 넣는다(--pin 으로 바꿀 수 있다).
// 단계 원본 test-setup-template.ps1 · 앱 코드 app-files.mjs(보통 포토부스 앱과 같은 파일).
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { TEST_UPDATE_URL, readTestVersion, testAppFiles } from './test-channel.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const pinArg = process.argv.indexOf('--pin')
const PIN = pinArg > 0 ? process.argv[pinArg + 1] : '110619'
if (!/^\d{6}$/.test(PIN)) throw new Error('비밀번호는 숫자 6자리')
const ELECTRON_VERSION = '35.7.5'
const ELECTRON_SHA256 = 'B87B2D6167845ECE1D373EB37F5CE49868A07EC90203DE44B6BD415D6C673C6D'
// 32비트 윈도우용(electron-v35.7.5-win32-ia32.zip, GitHub SHASUMS256.txt)
const ELECTRON_SHA256_IA32 = '26933D99ABD55556AF771B5626BD23C51BE99E6FD7B733063685F5C4EC67E3A1'

// 테스트 채널 버전(test-version.json, 2.x) — 보통 앱과 따로 센다. 업데이트는 publish-test.mjs
const appVersion = readTestVersion()
const builtAt = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')
// 2026-12-24 중고 부스 점검용으로 캐논 DSLR 도 잡는다 — bridge.cjs + 캐논 부품(EDSDK · koffi)을 이 파일 안에.
// EDSDK 는 캐논 배포 파일이라 공개 폴더(public/)에 올리지 않는다 — 이 cmd 는 release/ 에서 손으로만 전한다.
const entries = testAppFiles(appVersion)
  .map(([name, buf]) => `#@app|${name}|${buf.toString('base64')}`)
  .join('\n')
const EDSDK = {
  'EDSDK.dll': 'f3ad2d1801f0956a47b790b6e1b2a41922ad39d4258d24ea52a34a32fb42b3e7',
  'EdsImage.dll': 'd823509b7be432f721285508ccfdb483e90835164d5a1ae78baf2357d8b037f5',
}
const KOFFI_VERSION = '2.16.4'
const edsDir = path.join(here, 'release', '.edsdk-13.20.10')
const koffiDir = path.join(here, 'release', `.koffi-${KOFFI_VERSION}`, 'package')
const edsEntries = Object.entries(EDSDK).map(([name, want]) => {
  const buf = fs.readFileSync(path.join(edsDir, name))
  const got = crypto.createHash('sha256').update(buf).digest('hex')
  if (got !== want) throw new Error(`${name} sha256 다름 (${got})`)
  return `#@edsdk|${name}|${buf.toString('base64')}`
}).join('\n')
const koffiEntries = ['package.json', 'index.js', 'build/koffi/win32_x64/koffi.node']
  .map((rel) => `#@koffi|${rel.replace(/\//g, '\\')}|${fs.readFileSync(path.join(koffiDir, rel)).toString('base64')}`)
  .join('\n')

// USB 로 넣어 온 드라이버(신포니아) — 이름 · sha256 만 넣는다(파일은 이 설치 파일에 넣지 않는다 — 제조사 약관)
const catalog = JSON.parse(fs.readFileSync(path.join(here, 'app/driver-catalog.json'), 'utf8'))
const localEntries = catalog.printers.filter((p) => p.local && p.file && /^[0-9a-f]{64}$/i.test(p.sha256 || ''))
  .map((p) => `  @{ File = '${p.file.replace(/'/g, "''")}'; Sha = '${p.sha256.toUpperCase()}' }`)
  .join('\n') || "  @{ File = ''; Sha = '' }"

const body = fs
  .readFileSync(path.join(here, 'test-setup-template.ps1'), 'utf8')
  .replaceAll('__KOFFI_VERSION__', KOFFI_VERSION)
  .replace('__LOCAL_DRIVERS__', () => localEntries)
  .replaceAll('__ELECTRON_VERSION__', ELECTRON_VERSION)
  .replace('__ELECTRON_SHA256_IA32__', ELECTRON_SHA256_IA32)
  .replace('__ELECTRON_SHA256__', ELECTRON_SHA256)
  .replace('__PIN_SHA256__', crypto.createHash('sha256').update(PIN).digest('hex'))
  .replaceAll('__APP_VERSION__', `v${appVersion}`)
  .replace('__UPDATE_URL__', TEST_UPDATE_URL)
  .replaceAll('__BUILT_AT__', builtAt)
if (/__[A-Z0-9_]+__/.test(body)) throw new Error(`안 채운 자리: ${body.match(/__[A-Z0-9_]+__/)[0]}`)

// cmd 가 읽는 앞부분은 ASCII 만. 뒤의 PowerShell 부분은 cmd 가 exit /b 에서 멈춰 읽지 않는다(build-installer.mjs 와 같은 틀)
const head = [
  '@echo off',
  'setlocal',
  'chcp 65001 >nul',
  'title ACSCENT Photobooth Test Setup',
  'set "ACS_SELF=%~f0"',
  // 32비트 프로그램(파일 관리자 · 자동 실행)에서 cmd 를 열면 그냥 powershell 은 32비트(SysWOW64)로 떠서 64비트 PC 를 x86 으로 본다 → Sysnative 의 64비트 것을 쓴다
  'set "ACS_PS=%SystemRoot%\\System32\\WindowsPowerShell\\v1.0\\powershell.exe"',
  'if exist "%SystemRoot%\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe" set "ACS_PS=%SystemRoot%\\Sysnative\\WindowsPowerShell\\v1.0\\powershell.exe"',
  `"%ACS_PS%" -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:ACS_SELF,[Text.Encoding]::UTF8); $i=$t.IndexOf('#'+'==PS=='); $j=$t.IndexOf('#'+'==DATA=='); $s=[ScriptBlock]::Create($t.Substring($i,$j-$i)); Remove-Variable t; [GC]::Collect(); & $s"`,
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
  // 데이터 — cmd 첫 줄은 #==PS== ~ 여기까지만 스크립트로 읽고, 설치 중에 Write-Payload 가 한 줄씩 읽어 파일로 쓴다(메모리 적게)
  '#==DATA==',
  entries,
  edsEntries,
  koffiEntries,
  '',
]
if (body.includes('#==DATA==') || body.includes('#==PS==')) throw new Error('스크립트 안에 구분 표시 글자가 그대로 있다')
if (/[^\x00-\x7f]/.test(head.join('\n'))) throw new Error('cmd 앞부분에 ASCII 아닌 글자')
const out = [...head, ...ps].join('\n').replace(/\r?\n/g, '\r\n')

const dir = path.join(here, 'release')
fs.mkdirSync(dir, { recursive: true })
const file = path.join(dir, 'ACSCENT-Photobooth-Test-Setup.cmd')
fs.writeFileSync(file, out, 'utf8')
console.log(`${file}  ${(out.length / 1024).toFixed(0)} KB  (포토부스 테스트 v${appVersion}, Electron ${ELECTRON_VERSION})`)
