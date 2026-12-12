@echo off
setlocal
chcp 65001 >nul
title ACSCENT Kiosk Setup
set "ACS_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:ACS_SELF,[Text.Encoding]::UTF8); $i=$t.IndexOf('#'+'==PS=='); & ([ScriptBlock]::Create($t.Substring($i)))"
if errorlevel 1 (
  echo.
  pause
) else (
  timeout /t 15
)
exit /b

#==PS==
try {
# AC'SCENT 키오스크 앱 설치(윈도우) — ACSCENT-Kiosk-Setup.cmd 의 PowerShell 부분.
# build-kiosk-setup.mjs 가 __자리__ 를 채우고 .cmd 앞부분을 붙인다. 이 파일을 직접 돌리지 않는다.
#
# 설치 파일 안에는 앱 코드가 없다 — 다 웹에서 받는다. 그래서 이 파일은 한 번 만들면 앱이 바뀌어도 그대로 쓴다.
#   1) Electron 런타임(GitHub, 약 110MB) — 이미 깔려 있으면 건너뜀
#   2) 앱 코드 — 우리 사이트의 latest.json(포토부스 앱과 같은 배포)을 받아, 이 파일에 든 공개 키로 서명 확인 뒤 깐다
#   3) config.json — 시작 주소 /kiosk · 화면 배율 fit · 카메라 브리지 끔 (다시 돌려도 기기에서 바꾼 배율 · 기본 모드 · PIN · 프린터 설정은 그대로)
#   3-1) 영수증(감열) 프린터 찾기 · 시험 인쇄 한 장 — 없으면 결과는 휴대폰 QR (앱도 켤 때마다 다시 찾는다)
#   3-2) 웹캠 — 장치가 보이는지, 윈도우 카메라 권한(이 사용자 · 데스크톱 앱)이 꺼져 있으면 켠다. 앱도 켤 때마다 한 번 열어 보고 안 되면 DirectShow 로 바꾼다
#   4) 바탕화면 · 시작프로그램 바로가기(윈도우에 로그인하면 바로 키오스크) · 절전 끄기 → 앱 켜기
# 그 뒤로는 앱이 스스로 업데이트한다(켤 때 · 30분마다 앱, 10분마다 웹 — 손님이 없을 때).
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$Site = 'https://www.acscent.co.kr'
$AppUrl = "$Site/kiosk"
$UpdateUrl = "$Site/booth-app/latest.json"
$Dst = 'C:\ACSCENT-Kiosk'
$ExeName = 'ACSCENT-Kiosk.exe'
$ElectronVersion = '35.7.5'
$MinAppVersion = '1.1.6'
$PublicKey = 'MCowBQYDK2VwAyEAtHyzRncabCqMN8d0EzQSRL+2s0s7yaLuIDWxTEoSHSo='

function Say($msg) { Write-Host $msg }
function Step($msg) { Write-Host ''; Write-Host "== $msg" -ForegroundColor Cyan }
function Fetch($url, $out) {
  for ($i = 1; $i -le 3; $i++) {
    try {
      Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $out -Headers @{ 'Cache-Control' = 'no-cache'; 'Pragma' = 'no-cache' }
      return
    } catch {
      if ($i -eq 3) { throw "받기 실패 — $url ($($_.Exception.Message))" }
      Say "  다시 받는 중… ($i/3)"
      Start-Sleep -Seconds 3
    }
  }
}

Write-Host ''
Write-Host "  AC'SCENT 키오스크 앱 설치 (2026-12-13 04:23)" -ForegroundColor Yellow
Write-Host "  설치 위치: $Dst"
Write-Host "  시작 주소: $AppUrl"

# ── 0) 인터넷
Step '인터넷 확인'
try {
  Invoke-WebRequest -UseBasicParsing -Uri $UpdateUrl -Method Head -TimeoutSec 15 | Out-Null
  Say '  연결됨'
} catch {
  throw "우리 사이트($Site)에 연결할 수 없습니다. 와이파이 · 랜선을 확인하고 다시 실행하세요."
}

# ── 1) 실행 중인 키오스크 앱 끄기
Step '실행 중인 키오스크 앱 정리'
Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq [IO.Path]::GetFileNameWithoutExtension($ExeName) } | ForEach-Object {
  Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
  Say "  끔: $($_.ProcessName) ($($_.Id))"
}
Start-Sleep -Seconds 2
New-Item -ItemType Directory -Force -Path $Dst | Out-Null

# ── 2) Electron 런타임
if (Test-Path "$Dst\$ExeName") {
  Step '런타임 — 예전에 깐 것을 그대로 씁니다'
} else {
  Step "런타임 받기 — Electron $ElectronVersion (약 110MB, 몇 분 걸립니다)"
  $zip = Join-Path $env:TEMP "electron-v$ElectronVersion-win32-x64.zip"
  Fetch "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip" $zip
  Add-Type -AssemblyName System.IO.Compression.FileSystem
  $tmp = Join-Path $env:TEMP "acscent-electron-$([guid]::NewGuid().ToString('N'))"
  [IO.Compression.ZipFile]::ExtractToDirectory($zip, $tmp)
  robocopy $tmp $Dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "Electron 복사 실패 (robocopy $LASTEXITCODE)" }
  Move-Item -Force "$Dst\electron.exe" "$Dst\$ExeName"
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $tmp, $zip
  Say '  완료'
}
if (-not (Test-Path "$Dst\$ExeName")) { throw "실행 파일이 없습니다: $Dst\$ExeName" }
# Electron 기본 앱이 끼지 않게 (resources\app 폴더만 쓴다)
Remove-Item -Force -ErrorAction SilentlyContinue "$Dst\resources\app.asar", "$Dst\resources\default_app.asar"

# ── 3) 앱 코드 — 웹에서 받아 서명 · sha256 확인 뒤 깐다 (확인은 방금 깐 Electron 의 Node 로)
Step '앱 코드 받기'
$work = Join-Path $env:TEMP "acscent-kiosk-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Force -Path $work | Out-Null
$latestFile = Join-Path $work 'latest.json'
Fetch "$($UpdateUrl)?t=$([DateTimeOffset]::UtcNow.ToUnixTimeSeconds())" $latestFile
$latest = [IO.File]::ReadAllText($latestFile, [Text.Encoding]::UTF8) | ConvertFrom-Json
$info = $latest.payload | ConvertFrom-Json
Say "  최신 버전 $($info.version)"
$bundleFile = Join-Path $work 'bundle.json'
Fetch "$Site$($info.bundle)" $bundleFile

$verify = @'
const crypto = require('crypto'), fs = require('fs'), path = require('path')
const [latestFile, bundleFile, appDir, pub, minVersion, resultFile] = process.argv.slice(2)
const done = (msg, code) => { fs.writeFileSync(resultFile, msg); process.exit(code) }
try {
  const latest = JSON.parse(fs.readFileSync(latestFile, 'utf8').replace(/^\uFEFF/, ''))
  const key = crypto.createPublicKey({ key: Buffer.from(pub, 'base64'), format: 'der', type: 'spki' })
  if (!crypto.verify(null, Buffer.from(latest.payload, 'utf8'), key, Buffer.from(latest.signature, 'base64'))) done('서명이 맞지 않습니다 — 받지 않습니다', 2)
  const info = JSON.parse(latest.payload)
  const cmp = (a, b) => { const x = a.split('.').map(Number), y = b.split('.').map(Number); for (let i = 0; i < 3; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) - (y[i] || 0); return 0 }
  if (cmp(info.version, minVersion) < 0) done(`사이트의 앱(${info.version})이 키오스크 모드(${minVersion}~)보다 예전 것입니다`, 3)
  const buf = fs.readFileSync(bundleFile)
  if (crypto.createHash('sha256').update(buf).digest('hex') !== info.sha256) done('받은 묶음의 sha256 이 다릅니다 — 받기가 끊겼을 수 있습니다', 4)
  const bundle = JSON.parse(buf.toString('utf8'))
  if (bundle.version !== info.version || !bundle.files || !bundle.files['main.js']) done('묶음 내용이 다릅니다', 5)
  fs.mkdirSync(appDir, { recursive: true })
  for (const [name, b64] of Object.entries(bundle.files)) {
    if (!/^[A-Za-z0-9._-]+$/.test(name) || name.startsWith('.')) done(`이상한 파일 이름: ${name}`, 6)
    fs.writeFileSync(path.join(appDir, name), Buffer.from(b64, 'base64'))
  }
  done('OK ' + info.version, 0)
} catch (e) {
  done('확인 실패: ' + e.message, 9)
}
'@
$verifyFile = Join-Path $work 'verify.js'
$resultFile = Join-Path $work 'result.txt'
[IO.File]::WriteAllText($verifyFile, $verify, (New-Object Text.UTF8Encoding $false))
$AppDir = "$Dst\resources\app"
$env:ELECTRON_RUN_AS_NODE = '1'
try {
  $p = Start-Process -FilePath "$Dst\$ExeName" -ArgumentList @("`"$verifyFile`"", "`"$latestFile`"", "`"$bundleFile`"", "`"$AppDir`"", $PublicKey, $MinAppVersion, "`"$resultFile`"") -Wait -PassThru -WindowStyle Hidden
} finally {
  Remove-Item Env:\ELECTRON_RUN_AS_NODE -ErrorAction SilentlyContinue
}
$result = if (Test-Path $resultFile) { [IO.File]::ReadAllText($resultFile, [Text.Encoding]::UTF8) } else { "확인 프로그램이 돌지 않았습니다 (종료 코드 $($p.ExitCode))" }
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $work
if ($result -notmatch '^OK ') { throw "앱 코드 설치 실패: $result" }
Say "  앱 $($result.Substring(3)) 설치 — 서명 확인됨"

# ── 4) 설정 — 시작 주소는 늘 운영 키오스크. 이미 있으면 화면 배율 · 기본 모드 · PIN · 업데이트 켬/끔은 그대로
Step '설정'
$configPath = "$Dst\config.json"
$config = [ordered]@{
  appUrl = $AppUrl
  kiosk = $true
  zoomFactor = 'fit'
  cameraBridge = $false
  autoUpdate = $true
  defaultMode = ''
  adminPin = ''
  receiptPrinter = ''
  receiptDots = 0
  receiptThreshold = 170
  receiptPort = ''
  receiptBaud = 0
}
if (Test-Path $configPath) {
  try {
    $old = [IO.File]::ReadAllText($configPath, [Text.Encoding]::UTF8).TrimStart([char]0xFEFF) | ConvertFrom-Json
    if ($old.zoomFactor) { $config.zoomFactor = $old.zoomFactor }
    if ($old.defaultMode) { $config.defaultMode = [string]$old.defaultMode }
    if ($old.adminPin) { $config.adminPin = [string]$old.adminPin }
    if ($null -ne $old.kiosk) { $config.kiosk = [bool]$old.kiosk }
    if ($null -ne $old.autoUpdate) { $config.autoUpdate = [bool]$old.autoUpdate }
    if ($old.receiptPrinter) { $config.receiptPrinter = [string]$old.receiptPrinter }
    if ($old.receiptDots) { $config.receiptDots = [int]$old.receiptDots }
    if ($old.receiptThreshold) { $config.receiptThreshold = [int]$old.receiptThreshold }
    if ($old.receiptPort) { $config.receiptPort = [string]$old.receiptPort }
    if ($old.receiptBaud) { $config.receiptBaud = [int]$old.receiptBaud }
  } catch {}
}
[IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
Say "  $configPath"
Say "  시작 주소 $($config.appUrl) · 화면 배율 $($config.zoomFactor)"

# ── 4-1) 영수증(감열) 프린터 — 앱(main.js findReceiptPrinter)과 같은 기준으로 찾아 보여 주고 시험 인쇄
Step '영수증 프린터'
$receiptRe = 'pos|receipt|thermal|영수증|감열|tm-|tm[0-9]|srp|bixolon|빅솔론|sewoo|세우|hwasung|화성|hmk|80\s?mm|58\s?mm|rongta|xprinter|xp-|star tsp|tsp1|citizen|ct-s|sam4s|ellix|gp-|zj-|epson tm'
$virtualRe = 'pdf|xps|onenote|fax|팩스|microsoft|send to|anydesk|teamviewer'
$printers = @(Get-CimInstance Win32_Printer -ErrorAction SilentlyContinue)
foreach ($pr in $printers) { Say "  · $($pr.Name)  [$($pr.DriverName) · $($pr.PortName)]" }
$want = [string]$config.receiptPrinter
$receipt = $null
if ($want -eq 'none') {
  Say '  설정이 none — 영수증을 뽑지 않고 휴대폰 QR 로 줍니다'
} elseif ($want) {
  $receipt = $printers | Where-Object { $_.Name -eq $want -or $_.Name -like "*$want*" } | Select-Object -First 1
  if (-not $receipt) { Write-Host "  설정한 프린터($want)가 없습니다" -ForegroundColor Yellow }
} else {
  $receipt = $printers | Where-Object { "$($_.Name) $($_.DriverName)" -match $receiptRe -and "$($_.Name) $($_.DriverName)" -notmatch $virtualRe } |
    Sort-Object @{ e = { $_.PortName -match 'usb' }; Descending = $true }, @{ e = { $_.Default }; Descending = $true } | Select-Object -First 1
}
if ($receipt) {
  Write-Host "  영수증 프린터: $($receipt.Name)" -ForegroundColor Green
  # 시험 인쇄 — 영문 몇 줄 + 자르기 (ESC @ · 가운데 · 두 배 글자 · 피드 · 부분 절단)
  $ascii = [Text.Encoding]::ASCII
  $bytes = [byte[]](
    @(0x1b, 0x40, 0x1b, 0x61, 0x01, 0x1d, 0x21, 0x11) +
    $ascii.GetBytes("ACSCENT KIOSK`n") +
    @(0x1d, 0x21, 0x00) +
    $ascii.GetBytes("PRINTER OK`n`n$($receipt.Name)`n$(Get-Date -Format 'yyyy-MM-dd HH:mm')`n`n`n`n") +
    @(0x1d, 0x56, 0x42, 0x00)
  )
  $testFile = Join-Path $env:TEMP 'acscent-printer-test.bin'
  [IO.File]::WriteAllBytes($testFile, $bytes)
  try {
    $out = & powershell -NoProfile -ExecutionPolicy Bypass -File "$AppDir\raw-print.ps1" -Printer $receipt.Name -File $testFile 2>&1
    if ("$out" -match 'sent\|') { Say '  시험 인쇄를 보냈습니다 — 종이에 「ACSCENT KIOSK / PRINTER OK」 가 나오는지 보세요' }
    else { Write-Host "  시험 인쇄 실패: $out" -ForegroundColor Yellow }
  } catch {
    Write-Host "  시험 인쇄 실패: $($_.Exception.Message)" -ForegroundColor Yellow
  }
  Remove-Item -Force -ErrorAction SilentlyContinue $testFile
  Say '  안 나오면: 프린터 전원 · 용지 · USB 를 보고, 프린터 드라이버를 깐 뒤 이 파일을 다시 실행하세요.'
  Say "  글자가 잘리거나 밀리면 $configPath 의 receiptDots 를 576(80mm) 또는 384(58mm) 로 적으세요."
} elseif ($want -ne 'none' -and [string]$config.receiptPort -ne 'none') {
  # 키오스크 내장 영수증 프린터는 보통 윈도우 프린터가 아니라 COM 포트에 바로 붙어 있다 — 포트마다 상태 요청으로 찾는다
  Say '  윈도우 프린터 중에는 없습니다 → COM 포트에서 찾습니다(포트마다 몇 초)…'
  $probeArgs = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "$AppDir\serial-probe.ps1")
  if ([string]$config.receiptPort -match '^COM\d+$') { $probeArgs += @('-Ports', [string]$config.receiptPort) }
  $probe = @()
  $eap = $ErrorActionPreference
  try { $ErrorActionPreference = 'Continue'; $probe = @(& powershell @probeArgs 2>$null) } catch {} finally { $ErrorActionPreference = $eap }
  foreach ($l in $probe) {
    if ($l -like 'port|*') { $f = $l.Split('|'); Say "  · $($f[1])  $($f[2])" }
    elseif ($l -like 'busy|*') { $f = $l.Split('|', 3); Say "  · $($f[1]) 다른 프로그램이 쓰는 중 — 건너뜀" }
  }
  $found = $probe | Where-Object { $_ -like 'found|*' } | Select-Object -First 1
  if ($found) {
    $f = $found.Split('|')
    $port = $f[1]; $baud = [int]$f[2]
    Write-Host "  영수증 프린터: $port ($baud bps)" -ForegroundColor Green
    [IO.File]::WriteAllText("$Dst\receipt-serial.json", (@{ port = $port; baud = $baud; at = (Get-Date).ToString('s') } | ConvertTo-Json -Compress), (New-Object Text.UTF8Encoding $false))
    try {
      $ascii = [Text.Encoding]::ASCII
      $bytes = [byte[]](
        @(0x1b, 0x40, 0x1b, 0x61, 0x01, 0x1d, 0x21, 0x11) +
        $ascii.GetBytes("ACSCENT KIOSK`n") +
        @(0x1d, 0x21, 0x00) +
        $ascii.GetBytes("PRINTER OK`n`n$port $baud`n$(Get-Date -Format 'yyyy-MM-dd HH:mm')`n") +
        @(0x1b, 0x64, 0x07, 0x1d, 0x56, 0x42, 0x00)
      )
      $sp = New-Object IO.Ports.SerialPort $port, $baud, 'None', 8, 'One'
      $sp.Handshake = 'XOnXOff'
      $sp.WriteTimeout = 5000
      $sp.Open()
      try { $sp.Write($bytes, 0, $bytes.Length); Start-Sleep -Milliseconds 800 } finally { $sp.Close() }
      Say '  시험 인쇄를 보냈습니다 — 종이에 「ACSCENT KIOSK / PRINTER OK」 가 나오는지 보세요'
    } catch {
      Write-Host "  시험 인쇄 실패: $($_.Exception.Message)" -ForegroundColor Yellow
    }
  } else {
    Write-Host '  영수증 프린터를 못 찾았습니다 → 결과는 휴대폰 QR 로 줍니다.' -ForegroundColor Yellow
    Say '  프린터 전원 · 용지(덮개)를 확인하고 이 파일을 다시 실행하세요.'
    Say "  포트를 알면 $configPath 의 receiptPort 에 'COM1' 처럼, 속도는 receiptBaud 에 적고 앱을 다시 켜세요."
  }
}

# ── 4-2) 웹캠
Step '웹캠'
$cams = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.Class -in @('Camera', 'Image') })
if ($cams.Count -gt 0) {
  foreach ($c in $cams) { Say "  · $($c.FriendlyName)  [$($c.Status)]" }
  if ($cams | Where-Object { $_.Status -ne 'OK' }) { Write-Host '  상태가 OK 가 아닌 카메라가 있습니다 — USB 를 다시 꽂거나 다른 포트에 꽂아 보세요.' -ForegroundColor Yellow }
} else {
  Write-Host '  웹캠이 보이지 않습니다 — USB 를 다시 꽂거나 다른 포트에 꽂은 뒤 이 파일을 다시 실행하세요.' -ForegroundColor Yellow
}
$consent = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam'
$machine = (Get-ItemProperty -ErrorAction SilentlyContinue "HKLM:\$consent").Value
if ($machine -eq 'Deny') {
  Write-Host '  윈도우 「카메라 액세스」가 기기 전체에서 꺼져 있습니다.' -ForegroundColor Yellow
  Write-Host '  관리자 계정으로 설정 → 개인 정보 및 보안 → 카메라 → 「카메라 액세스」를 켜 주세요.' -ForegroundColor Yellow
}
foreach ($k in @("HKCU:\$consent", "HKCU:\$consent\NonPackaged")) {
  try {
    if (-not (Test-Path $k)) { New-Item -Path $k | Out-Null }
    if ((Get-ItemProperty -ErrorAction SilentlyContinue $k).Value -ne 'Allow') {
      Set-ItemProperty -Path $k -Name Value -Value 'Allow' -Type String
      Say "  카메라 권한 켬 ($(Split-Path $k -Leaf))"
    }
  } catch {
    Write-Host "  카메라 권한을 바꾸지 못했습니다: $($_.Exception.Message)" -ForegroundColor Yellow
  }
}
Say '  윈도우 카메라 권한: 앱 · 데스크톱 앱 허용'
Say '  다른 프로그램(기기 회사 프로그램 · 카메라 앱 · 화상회의)이 웹캠을 잡고 있으면 키오스크가 못 엽니다 — 꺼 두세요.'

# ── 5) 바로가기 — 바탕화면 · 시작프로그램(로그인하면 바로 키오스크)
# WScript.Shell 은 한글 경로(OneDrive「바탕 화면」 등)에 저장하지 못한다 → 영문 경로인 앱 폴더에 만들고 옮긴다.
Step '바로가기'
function Make-Shortcut($folder, $label) {
  try {
    if (-not $folder) { throw '폴더를 모릅니다' }
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $tmpLnk = Join-Path $Dst 'acscent-kiosk-shortcut.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $lnk = $shell.CreateShortcut($tmpLnk)
    $lnk.TargetPath = "$Dst\$ExeName"
    $lnk.WorkingDirectory = $Dst
    $lnk.IconLocation = "$AppDir\booth.ico,0"
    $lnk.Description = "ACSCENT Kiosk"
    $lnk.Save()
    Move-Item -Force -LiteralPath $tmpLnk -Destination (Join-Path $folder "AC'SCENT 키오스크.lnk")
    Say "  $label 에 「AC'SCENT 키오스크」"
  } catch {
    Write-Host "  $label 바로가기를 못 만들었습니다 ($($_.Exception.Message))" -ForegroundColor Yellow
  }
}
Make-Shortcut ([Environment]::GetFolderPath('Desktop')) '바탕화면'
Make-Shortcut ([Environment]::GetFolderPath('Startup')) '시작프로그램'

# ── 6) 절전 · 화면 꺼짐 끄기 (전원 연결 상태)
Step '절전 끄기'
foreach ($arg in @('monitor-timeout-ac 0', 'standby-timeout-ac 0', 'hibernate-timeout-ac 0', 'disk-timeout-ac 0')) {
  try { & powercfg /change $arg.Split(' ') 2>$null | Out-Null } catch {}
}
Say '  화면 꺼짐 · 절전 · 최대 절전: 안 함'

$size = [math]::Round(((Get-ChildItem $Dst -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host ''
Write-Host "  설치 완료 — $Dst ($size MB)" -ForegroundColor Green
Write-Host '  앱 업데이트는 이제 스스로 합니다(켤 때 · 손님 없을 때). 이 파일을 다시 돌릴 일은 없습니다.'
Write-Host '  끄기: 화면 관리자 창의 「앱 종료」 또는 Ctrl+Shift+F12'
Write-Host ''
Say '  키오스크 앱을 켭니다…'
Start-Process -FilePath "$Dst\$ExeName" -WorkingDirectory $Dst

  exit 0
} catch {
  Write-Host ''
  Write-Host "  설치 실패: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host '  이 창을 사진으로 찍어 보내 주세요.'
  exit 1
}
