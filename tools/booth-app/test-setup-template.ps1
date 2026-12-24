# 「포토부스 테스트」 설치(윈도우) — ACSCENT-Photobooth-Test-Setup.cmd 의 PowerShell 부분. build-test-setup.mjs 가 만든다. 이 파일을 직접 돌리지 않는다.
# 2026-12-24 사용자 지시: 「신포니아 CS2 + 로지텍 C920 전용 앱 · 이름 포토부스 테스트 · 관리자 비밀번호를 넣어야만 모든 프로그램을 한 번씩 · 워터마크 TEST」.
#
# 보통 포토부스 앱(C:\ACSCENT-WOW-Booth)과 따로 깔린다 — 폴더 · 실행 파일 · 데이터 폴더(%APPDATA%\acscent-photobooth-test)가 다르다.
#   1) 런타임(Electron) — 예전에 깐 것 → 보통 포토부스 앱의 것을 복사 → 없으면 GitHub 에서 받기(sha256 확인)
#   2) 앱 코드 — 이 파일 안에 든 것. 앱 코드는 바꾸지 않는다(pinnedAppCode), 화면(웹)은 우리 사이트 배포를 따라간다
#   3) config.json — 시작 주소 /booth · 캐논 브리지 끔(C920 웹캠) · 워터마크 TEST · 체험 잠금(비밀번호 해시)
#   4) 윈도우 — 카메라 권한 · 절전 끔 · 웹캠(C920) 확인
#   5) 사진 프린터 — 신포니아 CS2(CHC-S2145)를 찾아 기본 프린터로, 시험 인쇄(TEST 워터마크)
#   6) 바탕화면 바로가기 「포토부스 테스트」
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$AppName = '포토부스 테스트'
$AppUrl = 'https://www.acscent.co.kr/booth'
$Dst = 'C:\ACSCENT-Photobooth-Test'
$ExeName = 'ACSCENT-Photobooth-Test.exe'
$BoothDir = 'C:\ACSCENT-WOW-Booth'
$BoothExe = 'ACSCENT-WOW-Booth.exe'
$ElectronVersion = '__ELECTRON_VERSION__'
$ElectronSha = '__ELECTRON_SHA256__'
$PinSha = '__PIN_SHA256__'
$Watermark = 'TEST'
$PrinterRe = 'Sinfonia|Shinko|CHC-?S\d|S2145|\bCS-?2\b'
$Files = [ordered]@{
__FILES__
}
$Result = [ordered]@{}

function Say($m, $c = 'Gray') { Write-Host "  $m" -ForegroundColor $c }
function Step($m) { Write-Host ''; Write-Host "== $m" -ForegroundColor Cyan }

Write-Host ''
Write-Host "  $AppName 설치 (__APP_VERSION__ · __BUILT_AT__)" -ForegroundColor Yellow
Write-Host "  설치 위치 $Dst · 시작 화면 $AppUrl"
Write-Host '  카메라 로지텍 C920 · 프린터 신포니아 CS2 · 워터마크 TEST · 체험마다 관리자 비밀번호'
if (-not [Environment]::Is64BitOperatingSystem -or $env:PROCESSOR_ARCHITECTURE -ne 'AMD64') { throw '64비트 인텔 · AMD 윈도우에서만 됩니다.' }
if ([Environment]::OSVersion.Version.Major -lt 10) { throw '윈도우 10 또는 11 이 필요합니다.' }

$logDir = 'C:\ACSCENT-Setup'
$logFile = Join-Path $logDir "photobooth-test-$(Get-Date -Format 'yyyyMMdd-HHmmss').txt"
try { New-Item -ItemType Directory -Force -Path $logDir | Out-Null; Start-Transcript -Path $logFile | Out-Null } catch { $logFile = '' }

try {
  # ── 1) 실행 중인 「포토부스 테스트」 끄기 (보통 포토부스 앱은 건드리지 않는다 — 다만 같은 웹캠을 쓰니 둘을 같이 켜지 않는다)
  Step '실행 중인 앱 정리'
  Get-CimInstance Win32_Process | Where-Object { $_.Name -eq $ExeName } | ForEach-Object {
    Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
    Say "끔: $($_.Name) ($($_.ProcessId))"
  }
  if (Get-Process -Name ($BoothExe -replace '\.exe$', '') -ErrorAction SilentlyContinue) {
    Say '보통 포토부스 앱이 켜져 있습니다 — 웹캠을 같이 쓰지 못하니 「포토부스 테스트」를 켜기 전에 꺼 주세요.' 'Yellow'
  }
  Start-Sleep -Seconds 1
  New-Item -ItemType Directory -Force -Path $Dst | Out-Null

  # ── 2) 런타임
  if (Test-Path "$Dst\$ExeName") {
    Step '런타임 — 예전에 깐 것을 그대로 씁니다'
  } elseif (Test-Path "$BoothDir\$BoothExe") {
    Step "런타임 — 보통 포토부스 앱($BoothDir)에서 복사"
    robocopy $BoothDir $Dst /E /XD "$BoothDir\resources\app" "$BoothDir\resources\app.prev" /XF config.json '*.log' admin-pin.json ticket.json receipt-serial.json /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "런타임 복사 실패 (robocopy $LASTEXITCODE)" }
    Move-Item -Force "$Dst\$BoothExe" "$Dst\$ExeName"
    Say '완료 (보통 포토부스 앱은 그대로 둡니다)'
  } else {
    Step "런타임 받기 — Electron $ElectronVersion (약 110MB)"
    $zip = Join-Path $env:TEMP "electron-v$ElectronVersion-win32-x64.zip"
    if (-not (Test-Path $zip) -or (Get-FileHash -Algorithm SHA256 $zip).Hash -ne $ElectronSha) {
      $url = "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip"
      for ($i = 1; $i -le 3; $i++) {
        try { Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip; break }
        catch { if ($i -eq 3) { throw "받기 실패 — $url ($($_.Exception.Message))" }; Say "다시 받는 중… ($i/3)"; Start-Sleep -Seconds 3 }
      }
    }
    if ((Get-FileHash -Algorithm SHA256 $zip).Hash -ne $ElectronSha) { throw 'Electron 파일이 확인해 둔 것과 다릅니다(sha256).' }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $tmp = Join-Path $env:TEMP "acscent-electron-$([guid]::NewGuid().ToString('N'))"
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $tmp)
    robocopy $tmp $Dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "Electron 복사 실패 (robocopy $LASTEXITCODE)" }
    Move-Item -Force "$Dst\electron.exe" "$Dst\$ExeName"
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $tmp
    Say '완료'
  }
  if (-not (Test-Path "$Dst\$ExeName")) { throw "실행 파일이 없습니다: $Dst\$ExeName" }
  Remove-Item -Force -ErrorAction SilentlyContinue "$Dst\resources\app.asar", "$Dst\resources\default_app.asar"

  # ── 3) 앱 코드 (이 설치 파일 안에 들어 있음)
  Step '앱 코드 쓰기'
  $AppDir = "$Dst\resources\app"
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $AppDir
  New-Item -ItemType Directory -Force -Path $AppDir | Out-Null
  foreach ($name in $Files.Keys) {
    $bytes = [Convert]::FromBase64String($Files[$name])
    [IO.File]::WriteAllBytes((Join-Path $AppDir $name), $bytes)
  }
  Say "$($Files.Count)개 파일 (__APP_VERSION__)"

  # ── 4) 설정 — 이미 있으면 프린터 · 화면 배율 · 전체 화면은 그대로
  Step '설정'
  $configPath = "$Dst\config.json"
  $config = [ordered]@{
    appUrl = $AppUrl
    appName = $AppName
    appId = 'acscent-photobooth-test'
    printerName = ''
    kiosk = $true
    zoomFactor = 1.5
    cameraBridge = $false
    pinnedAppCode = $true
    watermark = $Watermark
    gatePinSha256 = $PinSha
    gateIdleSec = 90
    gateAfterPrintSec = 25
  }
  if (Test-Path $configPath) {
    try {
      $old = [IO.File]::ReadAllText($configPath, [Text.Encoding]::UTF8).TrimStart([char]0xFEFF) | ConvertFrom-Json
      if ($old.printerName) { $config.printerName = [string]$old.printerName }
      if ($old.paperName) { $config.paperName = [string]$old.paperName }
      if ($null -ne $old.kiosk) { $config.kiosk = [bool]$old.kiosk }
      if ($old.zoomFactor) { $config.zoomFactor = $old.zoomFactor }
      if ($old.cameraBackend) { $config.cameraBackend = [string]$old.cameraBackend }
      if ($old.gateIdleSec) { $config.gateIdleSec = [int]$old.gateIdleSec }
      if ($old.gateAfterPrintSec) { $config.gateAfterPrintSec = [int]$old.gateAfterPrintSec }
    } catch {}
  }
  [IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
  Say $configPath
  Say "시작 주소 $AppUrl · 화면 배율 $($config.zoomFactor) · 워터마크 $Watermark · 체험 잠금 켬(한 번 = 손 뗀 지 $($config.gateIdleSec)초 · 인화 뒤 $($config.gateAfterPrintSec)초)"
  $Result['앱'] = "OK $Dst"

  # ── 5) 웹캠 (로지텍 C920)
  Step '웹캠'
  $cams = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.Class -in @('Camera', 'Image') })
  foreach ($c in $cams) { Say "· $($c.FriendlyName)  [$($c.Status)]" }
  $c920 = $cams | Where-Object { $_.FriendlyName -match 'C920|HD Pro Webcam|Logitech|Logi ' } | Select-Object -First 1
  if ($c920) { $Result['웹캠'] = "OK $($c920.FriendlyName)"; Say "C920 찾음 — $($c920.FriendlyName)" 'Green' }
  elseif ($cams.Count) { $Result['웹캠'] = "확인 필요 — C920 이 아닌 카메라만 보임"; Say 'C920 이 안 보입니다. 다른 카메라로 찍게 되면 관리자 창 「이 기기 설정」 → 카메라에서 고르세요.' 'Yellow' }
  else { $Result['웹캠'] = '안 됨 — 웹캠이 안 보임'; Say '웹캠이 안 보입니다 — USB 를 다시 꽂거나 PC 에 바로(허브 없이) 꽂은 뒤 이 파일을 다시 실행하세요.' 'Yellow' }
  $consent = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam'
  if ((Get-ItemProperty -ErrorAction SilentlyContinue "HKLM:\$consent").Value -eq 'Deny') {
    Say '윈도우 「카메라 액세스」가 기기 전체에서 꺼져 있습니다 → 설정 → 개인 정보 및 보안 → 카메라 → 켜기' 'Yellow'
  }
  foreach ($k in @("HKCU:\$consent", "HKCU:\$consent\NonPackaged")) {
    try {
      if (-not (Test-Path $k)) { New-Item -Path $k | Out-Null }
      if ((Get-ItemProperty -ErrorAction SilentlyContinue $k).Value -ne 'Allow') { Set-ItemProperty -Path $k -Name Value -Value 'Allow' -Type String; Say "카메라 권한 켬 ($(Split-Path $k -Leaf))" }
    } catch { Say "카메라 권한을 바꾸지 못했습니다: $($_.Exception.Message)" 'Yellow' }
  }
  Say '로지텍 G HUB · 카메라 앱 · 화상회의 프로그램이 웹캠을 잡고 있으면 앱이 못 엽니다 — 꺼 두세요.'

  # ── 6) 절전 끄기
  Step '절전 끄기'
  foreach ($arg in @('monitor-timeout-ac 0', 'standby-timeout-ac 0', 'hibernate-timeout-ac 0')) {
    try { & powercfg /change $arg.Split(' ') 2>$null | Out-Null } catch {}
  }
  Say '화면 꺼짐 · 절전 · 최대 절전: 안 함'

  # ── 7) 사진 프린터 (신포니아 CS2)
  Step '사진 프린터 (신포니아 CS2)'
  function Find-Sinfonia { Get-CimInstance Win32_Printer -ErrorAction SilentlyContinue | Where-Object { "$($_.Name) $($_.DriverName)" -match $PrinterRe -and -not $_.WorkOffline } | Sort-Object { -not $_.Default } | Select-Object -First 1 }
  function Get-SinfoniaUsb { @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { "$($_.FriendlyName) $($_.InstanceId)" -match 'Sinfonia|Shinko|CHC-?S\d|S2145|CS2' }) }
  $Result['사진 프린터'] = '안 됨 — 신포니아 프린터를 못 찾음'
  $target = Find-Sinfonia
  while (-not $target) {
    if (@(Get-SinfoniaUsb).Count) {
      Say "USB 로는 보입니다($((Get-SinfoniaUsb | Select-Object -First 1).FriendlyName)) — 신포니아 드라이버가 아직 없습니다." 'Yellow'
    } else {
      Say '신포니아 프린터가 안 보입니다 — 전원 · USB 선(허브 없이 PC 에 바로)을 확인하세요.' 'Yellow'
    }
    Say '드라이버: 신포니아 홈페이지(지원 → 드라이버)에서 CHC-S2145(CS2) 윈도우 드라이버를 받아 설치하고 프린터를 껐다 켜세요.'
    if ((Read-Host '  다 했으면 Enter (프린터 없이 넘어가려면 N)') -match '^[nNㅜ]') { break }
    for ($i = 0; $i -lt 15 -and -not $target; $i++) { Start-Sleep -Seconds 2; $target = Find-Sinfonia }
  }
  if ($target) {
    Say "찾았습니다 — $($target.Name) [$($target.DriverName)]" 'Green'
    # 앱은 윈도우 기본 프린터로 보낸다(config printerName 이 비어 있으면) — 아니면 PDF 저장 창이 뜬다
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Windows' -Name LegacyDefaultPrinterMode -Type DWord -Value 1
    (New-Object -ComObject WScript.Network).SetDefaultPrinter($target.Name)
    $now = (Get-CimInstance Win32_Printer | Where-Object { $_.Default } | Select-Object -First 1).Name
    if ($now -eq $target.Name) { Say '기본 프린터로 정했습니다 (윈도우가 마음대로 바꾸지 않게도 해 둠)' 'Green' } else { Say "기본 프린터가 안 바뀌었습니다(지금 $now)" 'Yellow' }
    $Result['사진 프린터'] = "OK $($target.Name) (시험 인쇄 안 함)"
    while ((Read-Host '  4x6 시험 인쇄를 한 장 뽑아 볼까요? (Y/N)') -match '^[yYㅛ]') {
      Add-Type -AssemblyName System.Drawing
      $jpg = Join-Path $env:TEMP 'acscent-phototest-print.jpg'
      $bmp = New-Object System.Drawing.Bitmap 1200, 1800
      $g = [System.Drawing.Graphics]::FromImage($bmp)
      try {
        $g.SmoothingMode = 'AntiAlias'; $g.TextRenderingHint = 'AntiAlias'
        $g.Clear([System.Drawing.Color]::White)
        $g.DrawRectangle((New-Object System.Drawing.Pen ([System.Drawing.Color]::Black), 6), 60, 60, 1080, 1680)
        $big = New-Object System.Drawing.Font 'Malgun Gothic', 72, ([System.Drawing.FontStyle]::Bold), ([System.Drawing.GraphicsUnit]::Pixel)
        $small = New-Object System.Drawing.Font 'Malgun Gothic', 38, ([System.Drawing.FontStyle]::Regular), ([System.Drawing.GraphicsUnit]::Pixel)
        $g.DrawString('시험 인쇄', $big, [System.Drawing.Brushes]::Black, 130, 140)
        $g.DrawString("$($target.Name) · 4x6 · $(Get-Date -Format 'yyyy-MM-dd HH:mm')", $small, [System.Drawing.Brushes]::Black, 136, 260)
        $g.DrawString('네모 테두리 네 변과 TEST 글자가 보이면 정상', $small, [System.Drawing.Brushes]::Black, 136, 1620)
        $i = 0
        foreach ($c in 'Red', 'Orange', 'Gold', 'Green', 'Blue', 'Purple', 'Black', 'Gray') {
          $b = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromName($c)); $g.FillRectangle($b, 140, 400 + 145 * $i, 920, 145); $b.Dispose(); $i++
        }
        $bmp.Save($jpg, [System.Drawing.Imaging.ImageFormat]::Jpeg)
      } finally { $g.Dispose(); $bmp.Dispose() }
      $eap = $ErrorActionPreference
      try { $ErrorActionPreference = 'Continue'; $out = & powershell.exe -NoProfile -ExecutionPolicy Bypass -File "$AppDir\print-photo.ps1" -Image $jpg -Printer $target.Name -Watermark $Watermark 2>&1 | Out-String } finally { $ErrorActionPreference = $eap }
      $line = ($out -split "`n" | Where-Object { $_ -match '^printed\|' } | Select-Object -First 1)
      if (-not $line) { Say "시험 인쇄를 못 보냈습니다: $($out.Trim())" 'Yellow' }
      else {
        Say "보냈습니다 — 용지 $(($line -split '\|')[2]) · 1분쯤 걸립니다"
        Say "기록: $($line.Trim())" 'DarkGray'
      }
      if ((Read-Host '  테두리 · TEST 글자까지 잘 나왔나요? (Y/N)') -match '^[yYㅛ]') { $Result['사진 프린터'] = "OK $($target.Name) · 시험 인쇄 확인"; break }
      $Result['사진 프린터'] = "확인 필요 — $($target.Name) 시험 인쇄가 안 나왔거나 이상함"
      Say '용지 · 리본이 6x4 짝인지, 덮개가 닫혔는지, 표시등이 빨간색이 아닌지 보고 다시 뽑아 보세요.' 'Yellow'
    }
  }

  # ── 8) 바탕화면 바로가기 — WScript.Shell 은 한글 경로에 못 쓴다 → 앱 폴더에 만들고 옮긴다
  Step '바탕화면 바로가기'
  try {
    $tmpLnk = Join-Path $Dst 'acscent-phototest-shortcut.lnk'
    $lnk = (New-Object -ComObject WScript.Shell).CreateShortcut($tmpLnk)
    $lnk.TargetPath = "$Dst\$ExeName"
    $lnk.WorkingDirectory = $Dst
    $lnk.IconLocation = "$AppDir\booth.ico,0"
    $lnk.Description = 'ACSCENT Photobooth Test'
    $lnk.Save()
    Move-Item -Force -LiteralPath $tmpLnk -Destination (Join-Path ([Environment]::GetFolderPath('Desktop')) "$AppName.lnk")
    Say "바탕화면에 「$AppName」"
  } catch {
    Say "바로가기를 못 만들었습니다 ($($_.Exception.Message)) — 앱은 $Dst\$ExeName 로 켭니다" 'Yellow'
  }
} finally {
  Write-Host ''
  Write-Host '  ── 결과' -ForegroundColor Cyan
  foreach ($k in $Result.Keys) { Write-Host ("  {0,-8} {1}" -f $k, $Result[$k]) -ForegroundColor $(if ($Result[$k] -like 'OK*') { 'Green' } else { 'Yellow' }) }
  if ($logFile) { try { Stop-Transcript | Out-Null } catch {}; Write-Host "  기록 $logFile" -ForegroundColor DarkGray }
}

Write-Host ''
Write-Host "  설치 완료 — $Dst" -ForegroundColor Green
Write-Host '  · 켜면 잠금 화면이 뜹니다 → 관리자 비밀번호를 넣으면 체험 한 번. 손을 90초 떼거나 인화하고 25초 지나면 다시 잠깁니다.'
Write-Host '  · 화면 · 인화물 · 휴대폰으로 받는 사진 · MV 영상에 TEST 워터마크가 찍힙니다.'
Write-Host '  · 프로그램 바꾸기: 잠금을 푼 뒤 화면 오른쪽 아래를 길게 → 관리자 창 「프로그램 바꾸기」'
Write-Host '  · 끄기: 관리자 창 「앱 종료」 또는 Ctrl+Shift+F12'
Write-Host ''
if ((Read-Host "  지금 $AppName 를 켤까요? (Y/N)") -match '^[yYㅛ]') {
  Start-Process -FilePath "$Dst\$ExeName" -WorkingDirectory $Dst
}
