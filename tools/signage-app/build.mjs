// ACSCENT 사이니지 설치 파일(.cmd) 만들기 (2026-12-20)
//   node tools/signage-app/build.mjs   →  tools/signage-app/release/ACSCENT-Signage-Setup.cmd
//   --out <폴더>                        →  그 폴더에도 복사(예: B2B 공유 폴더)
//
// 사이트 빌드는 필요 없다 — 앱 코드(main.js · server.js · web/)만 묶는다(stage-app.mjs). 업데이트 묶음은 publish.mjs.
// .cmd 앞부분이 PowerShell 부분(installer-template.ps1)만 읽어 돌리고, 뒤의 묶음(zip, base64)은 스크립트가 바이트 자리로 직접 읽는다.
// Electron 런타임은 묶지 않는다 — 설치 파일 옆 electron-v35.7.5-win32-x64.zip, 이미 깔린 우리 앱, 인터넷 순으로 찾는다.
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import { stageApp } from './stage-app.mjs'

const here = path.dirname(fileURLToPath(import.meta.url))
const release = path.join(here, 'release')
const ELECTRON_VERSION = '35.7.5'
const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined }
const run = (cmd, args, opts = {}) => execFileSync(cmd, args, { stdio: 'inherit', ...opts })

const stage = fs.mkdtempSync(path.join(os.tmpdir(), 'acscent-signage-'))
const version = stageApp(path.join(stage, 'app'))

const zip = path.join(stage, 'signage.zip')
run('zip', ['-r', '-q', '-X', zip, 'app'], { cwd: stage })
const zipBytes = fs.readFileSync(zip)
const zipSha = crypto.createHash('sha256').update(zipBytes).digest('hex')

const builtAt = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 16).replace('T', ' ')
const body = fs
  .readFileSync(path.join(here, 'installer-template.ps1'), 'utf8')
  .replace('__ELECTRON_VERSION__', ELECTRON_VERSION)
  .replace('__APP_VERSION__', version)
  .replace('__BUILT_AT__', builtAt)
  .replace('__ZIP_SHA256__', zipSha)
  .replaceAll('__ZIP_OFFSET__', '000000000000')
if (/__[A-Z0-9_]+__/.test(body)) throw new Error('채우지 못한 자리: ' + body.match(/__[A-Z0-9_]+__/)[0])
if (/#==(PS|ZIP)==/.test(body)) throw new Error('템플릿 안에 표시 줄이 있습니다')

const head = [
  '@echo off',
  'setlocal',
  'chcp 65001 >nul',
  'title ACSCENT Signage Setup',
  'set "ACS_SELF=%~f0"',
  `powershell -NoProfile -ExecutionPolicy Bypass -Command "$r=New-Object IO.StreamReader($env:ACS_SELF,[Text.Encoding]::UTF8); $b=New-Object Text.StringBuilder; $on=$false; while($null -ne ($l=$r.ReadLine())){ if($l -eq '#==ZIP=='){break}; if($l -eq '#==PS=='){$on=$true}; if($on){[void]$b.AppendLine($l)} }; $r.Close(); & ([ScriptBlock]::Create($b.ToString()))"`,
  'if errorlevel 1 (',
  '  echo.',
  '  pause',
  ') else (',
  '  timeout /t 20',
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
const b64 = zipBytes.toString('base64').replace(/.{1,1000}/g, '$&\r\n')
const front = ([...head, ...ps].join('\n') + '#==ZIP==\n').replace(/\r?\n/g, '\r\n')
const offset = String(Buffer.byteLength(front, 'utf8')).padStart(12, '0')
const out = front.replaceAll('000000000000', offset) + b64
const mark = out.indexOf('\r\n#==ZIP==\r\n') + '\r\n#==ZIP==\r\n'.length
if ((front.match(/000000000000/g) ?? []).length !== 2 || Buffer.byteLength(out.slice(0, mark), 'utf8') !== Number(offset)) throw new Error('묶음 시작 자리 계산이 틀렸습니다')

fs.mkdirSync(release, { recursive: true })
const file = path.join(release, 'ACSCENT-Signage-Setup.cmd')
fs.writeFileSync(file, out, 'utf8')
console.log(`ACSCENT-Signage-Setup.cmd  ${(out.length / 1024).toFixed(0)} KB  (앱 ${version} · ${builtAt})`)
console.log(`  ${file}`)
const extra = arg('--out')
if (extra) {
  fs.mkdirSync(extra, { recursive: true })
  fs.copyFileSync(file, path.join(extra, 'ACSCENT-Signage-Setup.cmd'))
  console.log(`  ${path.join(extra, 'ACSCENT-Signage-Setup.cmd')}`)
}
fs.rmSync(stage, { recursive: true, force: true })
