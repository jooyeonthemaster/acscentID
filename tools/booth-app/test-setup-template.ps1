# 「포토부스 테스트」 설치(윈도우) — ACSCENT-Photobooth-Test-Setup.cmd 의 PowerShell 부분. build-test-setup.mjs 가 만든다. 이 파일을 직접 돌리지 않는다.
# 2026-12-24 사용자 지시: 「신포니아 CS2 + 로지텍 C920 전용 앱 · 이름 포토부스 테스트 · 관리자 비밀번호를 넣어야만 모든 프로그램을 한 번씩 · 워터마크 TEST」.
#
# 보통 포토부스 앱(C:\ACSCENT-WOW-Booth)과 따로 깔린다 — 폴더 · 실행 파일 · 데이터 폴더(%APPDATA%\acscent-photobooth-test)가 다르다.
#   1) 런타임(Electron) — 예전에 깐 것 → 보통 포토부스 앱의 것을 복사 → 없으면 GitHub 에서 받기(sha256 확인)
#   2) 앱 코드 — 이 파일 안에 든 것. 그 뒤로는 이 앱 전용 업데이트 채널(/booth-app-test, publish-test.mjs)로 스스로 바뀐다, 화면(웹)은 우리 사이트 배포를 따라간다
#   3) config.json — 시작 주소 /booth · 캐논 DSLR(브리지) 켬 · 캐논 없으면 웹캠 · 워터마크 TEST · 체험 잠금(비밀번호 해시)
#      켜면 「기기 점검」 상황판(diag.html)부터 — 카메라 · 프린터 · 인터넷 판정, 해결 방법, 드라이버 받아 깔기
#   4) 윈도우 — 카메라 권한 · 절전 끔 · 웹캠 확인
#   5) 사진 프린터 — 신포니아 CS2 를 먼저, 없으면 다른 사진 프린터(DNP · HiTi · 미쓰비시 · 시티즌 …)를 기본 프린터로, 시험 인쇄(TEST 워터마크)
#      드라이버가 없으면 기다리지 않는다 — 앱의 기기 점검 화면에서 받아 깐다
#   6) 바탕화면 바로가기 「포토부스 테스트」
# 2026-12-24 2차: 「중고 포토부스 기기에 꽂아 우리 프로그램이 되는지 보기 — 상황판 · 해결 방법 · 감지된 기기에 맞는 드라이버 받기」.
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
# 32비트 윈도우(중고 부스에 흔함 — 칩은 x64 인데 윈도우만 32비트) 용 런타임. 캐논 EDSDK 는 64비트만 있어 32비트에서는 웹캠 · 프린터만
$ElectronShaIa32 = '__ELECTRON_SHA256_IA32__'
$PinSha = '__PIN_SHA256__'
$Watermark = 'TEST'
$PrinterRe = 'Sinfonia|Shinko|CHC-?S\d|S2145|\bCS-?2\b'
# 다른 사진(염료 승화) 프린터 — diag.html PHOTO_RE 와 같은 뜻
$PhotoRe = 'DNP|DS-?\d{2,3}|DS-?RX1|QW410|HiTi|P5\d\dL|P7\d\dL|P9\d\dL|Mitsubishi|CP-?D\d|CP-?M\d|CP-?K\d|CP-?W\d|Citizen|CX-?0\d|CY-?0\d|CZ-?0\d|CW-?0\d|Kodak|SELPHY'
# 앱 코드 · 캐논 부품(EDSDK 13.20.10 64비트 · koffi __KOFFI_VERSION__)은 이 cmd 맨 끝(DATA 표시 줄 아래)에 한 줄씩 들어 있다.
# 2026-12-25 메모리가 작은 32비트 부스 PC 에서 5MB 짜리 스크립트를 한꺼번에 읽다가 「페이징 파일이 너무 작습니다」 →
# 스크립트에는 넣지 않고, 쓸 때 한 줄씩 읽어 바로 파일로 쓴다.
#   줄 모양: #@<묶음>|<이름>|<base64>   묶음 = app · edsdk · koffi
function Write-Payload($group, $destDir) {
  $n = 0
  $sr = New-Object IO.StreamReader($env:ACS_SELF, [Text.Encoding]::UTF8)
  try {
    $inData = $false
    $dataMark = '#' + '==DATA=='   # 이 글자를 그대로 쓰면 cmd 첫 줄이 여기를 데이터 시작으로 착각한다
    $prefix = "#@$group|"
    while ($null -ne ($line = $sr.ReadLine())) {
      if (-not $inData) { if ($line -eq $dataMark) { $inData = $true }; continue }
      if (-not $line.StartsWith($prefix)) { continue }
      $rest = $line.Substring($prefix.Length)
      $k = $rest.IndexOf('|')
      $p = Join-Path $destDir $rest.Substring(0, $k)
      New-Item -ItemType Directory -Force -Path (Split-Path $p) | Out-Null
      [IO.File]::WriteAllBytes($p, [Convert]::FromBase64String($rest.Substring($k + 1)))
      $line = $null; $rest = $null
      $n++
    }
  } finally { $sr.Close() }
  if (-not $n) { throw "설치 파일 안에 $group 묶음이 없습니다 — 설치 파일을 다시 받아 주세요" }
  $n
}
# 넣어 온 드라이버 목록(driver-catalog.json 의 local) — 이름 · sha256
$LocalDrivers = @(
__LOCAL_DRIVERS__
)
$Result = [ordered]@{}

function Say($m, $c = 'Gray') { Write-Host "  $m" -ForegroundColor $c }
function Step($m) { Write-Host ''; Write-Host "== $m" -ForegroundColor Cyan }
# exe 가 32비트(ia32)인지 64비트(x64)인지 — PE 머리글의 Machine 값
function Get-ExeArch($file) {
  try {
    $fs = [IO.File]::OpenRead($file); $b = New-Object byte[] 4096; [void]$fs.Read($b, 0, 4096); $fs.Close()
    $pe = [BitConverter]::ToInt32($b, 0x3C)
    switch ([BitConverter]::ToUInt16($b, $pe + 4)) { 0x8664 { 'x64' } 0x14c { 'ia32' } default { 'other' } }
  } catch { 'unknown' }
}

Write-Host ''
Write-Host "  $AppName 설치 (__APP_VERSION__ · __BUILT_AT__)" -ForegroundColor Yellow
Write-Host "  설치 위치 $Dst · 시작 화면 $AppUrl"
Write-Host '  중고 포토부스 점검용 — 캐논 DSLR 또는 웹캠 · 사진 프린터 · 워터마크 TEST · 체험마다 관리자 비밀번호'
# 이 PC 의 진짜 종류 — 32비트 PowerShell 로 떠도 PROCESSOR_ARCHITEW6432 에 진짜 값이 있다
$OsArch = if ($env:PROCESSOR_ARCHITEW6432) { $env:PROCESSOR_ARCHITEW6432 } else { $env:PROCESSOR_ARCHITECTURE }
$OsName = try { (Get-CimInstance Win32_OperatingSystem).Caption } catch { '윈도우' }
Write-Host "  이 PC: $OsName · $OsArch · 64비트 윈도우=$([Environment]::Is64BitOperatingSystem) · PowerShell 64비트=$([Environment]::Is64BitProcess)"
$Arch = 'x64'
if (-not [Environment]::Is64BitOperatingSystem -or $OsArch -eq 'x86') {
  $Arch = 'ia32'
  $CpuBits = try { [int](Get-CimInstance Win32_Processor | Select-Object -First 1).DataWidth } catch { 0 }
  Write-Host ''
  Write-Host '  ※ 32비트 윈도우예요 — 32비트용으로 깝니다. 웹캠 · 사진 프린터는 시험할 수 있고, 캐논 DSLR 은 안 돼요(캐논 부품이 64비트 전용).' -ForegroundColor Yellow
  if ($CpuBits -eq 64) { Write-Host '     이 PC 칩은 64비트라, 실제 운영(캐논 · 보통 포토부스 앱)엔 64비트 윈도우 10/11 을 새로 깔면 돼요.' -ForegroundColor Yellow }
  else { Write-Host '     실제 운영(캐논 · 보통 포토부스 앱)엔 64비트 PC 가 필요해요.' -ForegroundColor Yellow }
} elseif ($OsArch -ne 'AMD64') { throw "이 PC 는 $OsArch 칩입니다($OsName). 인텔 · AMD PC 에서만 됩니다." }
elseif (-not [Environment]::Is64BitProcess) { throw '32비트 PowerShell 로 열렸어요. 설치 파일을 파일 탐색기에서 더블클릭해 다시 실행해 주세요.' }
if ([Environment]::OSVersion.Version.Major -lt 10) { throw '윈도우 10 또는 11 이 필요합니다.' }
# 메모리 · 페이징 파일(가상 메모리) — 중고 부스 PC 는 페이징 파일을 꺼 둔 경우가 있다. 꺼져 있으면 앱(크롬)이 「시스템 리소스가 부족」으로 멈춘다
try {
  $cs = Get-CimInstance Win32_ComputerSystem
  $ramGb = [math]::Round($cs.TotalPhysicalMemory / 1GB, 1)
  $pf = @(Get-CimInstance Win32_PageFileUsage -ErrorAction SilentlyContinue)
  $pfMb = ($pf | Measure-Object -Property AllocatedBaseSize -Sum).Sum
  Write-Host "  메모리 ${ramGb}GB · 페이징 파일 $(if ($cs.AutomaticManagedPagefile) { '자동' } elseif ($pfMb) { "${pfMb}MB" } else { '꺼짐' })"
  if (-not $cs.AutomaticManagedPagefile -and $pfMb -lt 2048) {
    Write-Host ''
    Write-Host '  ※ 페이징 파일(가상 메모리)이 꺼져 있거나 작아요 — 이대로면 설치 · 앱이 「시스템 리소스가 부족」으로 멈출 수 있어요.' -ForegroundColor Yellow
    if ((Read-Host '  윈도우 자동 관리로 켤까요? 관리자 허용 창에서 「예」 → 끝나면 PC 를 다시 켜고 설치를 다시 실행 (Y/N)') -match '^[yYㅛ]') {
      $cmd = '$c = Get-CimInstance Win32_ComputerSystem; Set-CimInstance -InputObject $c -Property @{ AutomaticManagedPagefile = $true }'
      $pr = Start-Process -FilePath "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -ArgumentList '-NoProfile', '-Command', $cmd -Verb RunAs -Wait -PassThru
      if ($pr.ExitCode -eq 0) {
        Write-Host '  켰어요. PC 를 다시 켠 뒤 이 설치 파일을 다시 실행해 주세요.' -ForegroundColor Green
        if ((Read-Host '  지금 다시 켤까요? (Y/N)') -match '^[yYㅛ]') { Restart-Computer -Force }
        return
      }
      Write-Host '  켜지 못했어요 — 설정 › 시스템 › 정보 › 고급 시스템 설정 › 성능 「설정」 › 고급 › 가상 메모리 「변경」 › 「모든 드라이브에 대한 페이징 파일 크기 자동 관리」 체크 → 다시 켜기' -ForegroundColor Yellow
    }
  }
} catch {}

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
  if ((Test-Path "$Dst\$ExeName") -and (Get-ExeArch "$Dst\$ExeName") -ne $Arch) {
    Say "예전에 깐 런타임이 이 윈도우($Arch)와 맞지 않아 새로 받습니다" 'Yellow'
    Remove-Item -Force -ErrorAction SilentlyContinue "$Dst\$ExeName"
  }
  if (Test-Path "$Dst\$ExeName") {
    Step '런타임 — 예전에 깐 것을 그대로 씁니다'
  } elseif ((Test-Path "$BoothDir\$BoothExe") -and (Get-ExeArch "$BoothDir\$BoothExe") -eq $Arch) {
    Step "런타임 — 보통 포토부스 앱($BoothDir)에서 복사"
    robocopy $BoothDir $Dst /E /XD "$BoothDir\resources\app" "$BoothDir\resources\app.prev" /XF config.json '*.log' admin-pin.json ticket.json receipt-serial.json /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "런타임 복사 실패 (robocopy $LASTEXITCODE)" }
    Move-Item -Force "$Dst\$BoothExe" "$Dst\$ExeName"
    Say '완료 (보통 포토부스 앱은 그대로 둡니다)'
  } else {
    if ($Arch -eq 'ia32') { $ElectronSha = $ElectronShaIa32 }
    Step "런타임 받기 — Electron $ElectronVersion $Arch (약 110MB)"
    $zip = Join-Path $env:TEMP "electron-v$ElectronVersion-win32-$Arch.zip"
    if (-not (Test-Path $zip) -or (Get-FileHash -Algorithm SHA256 $zip).Hash -ne $ElectronSha) {
      $url = "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-$Arch.zip"
      for ($i = 1; $i -le 3; $i++) {
        try { (New-Object Net.WebClient).DownloadFile($url, $zip); break }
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

  # ── 2-1) 캐논 DSLR 부품 — 중고 부스 카메라가 캐논이면 바로 잡게(없어도 웹캠으로 찍는다)
  Step '캐논 DSLR 부품'
  $EdsDir = "$Dst\resources\edsdk-dlls"
  if ($Arch -eq 'ia32') {
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $EdsDir, "$Dst\resources\app.asar.unpacked\node_modules\koffi"
    Say '건너뜀 — 32비트 윈도우는 캐논 DSLR 을 못 써요(웹캠으로 찍어요)' 'Yellow'
    $Result['캐논 DSLR'] = '안 됨 — 32비트 윈도우(64비트 윈도우를 깔면 돼요)'
  } else {
  New-Item -ItemType Directory -Force -Path $EdsDir | Out-Null
  [void](Write-Payload 'edsdk' $EdsDir)
  [void](Write-Payload 'koffi' "$Dst\resources\app.asar.unpacked\node_modules\koffi")
  Say 'EDSDK 13.20.10 · koffi __KOFFI_VERSION__'
  }

  # ── 3) 앱 코드 (이 설치 파일 안에 들어 있음)
  Step '앱 코드 쓰기'
  $AppDir = "$Dst\resources\app"
  Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $AppDir
  New-Item -ItemType Directory -Force -Path $AppDir | Out-Null
  $appCount = Write-Payload 'app' $AppDir
  Say "$appCount개 파일 (__APP_VERSION__)"

  # ── 3-1) USB 에 같이 넣어 온 드라이버(신포니아 등 — 제조사 약관상 인터넷에서 앱이 직접 받지 않는 것) → 앱 폴더 drivers\
  #        이 설치 파일과 같은 폴더(아래 3단계까지)에서 driver-catalog.json 의 이름 + sha256 이 맞는 것만. 기기 점검 화면이 여기서 찾아 깐다
  $SelfDir = Split-Path -Parent $env:ACS_SELF
  if ($SelfDir -and (Test-Path $SelfDir)) {
    $copied = 0
    foreach ($ld in $LocalDrivers) {
      $hit = Get-ChildItem -LiteralPath $SelfDir -Recurse -Depth 3 -File -Filter $ld.File -ErrorAction SilentlyContinue |
        Where-Object { (Get-FileHash -Algorithm SHA256 -LiteralPath $_.FullName).Hash -eq $ld.Sha } | Select-Object -First 1
      if ($hit) {
        New-Item -ItemType Directory -Force -Path "$Dst\drivers" | Out-Null
        Copy-Item -Force -LiteralPath $hit.FullName -Destination (Join-Path "$Dst\drivers" $ld.File)
        $copied++
      }
    }
    if ($copied) { Say "넣어 온 프린터 드라이버 $copied 개 → $Dst\drivers (기기 점검 화면에서 「드라이버 설치」)" 'Green' }
  }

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
    cameraBridge = ($Arch -eq 'x64')
    startPage = 'diag'
    # 자동 업데이트 — 이 앱 전용 채널(publish-test.mjs). 보통 포토부스 앱 채널은 받지 않는다
    pinnedAppCode = $false
    autoUpdate = $true
    updateUrl = '__UPDATE_URL__'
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

  # ── 5) 웹캠 — 캐논 DSLR 이 없을 때 찍는 카메라
  Step '웹캠'
  # 가상 카메라(캐논 EOS Webcam Utility · OBS 등)는 웹캠이 아니다 — 부스는 쓰지 않는다(dslr-bridge.ts VIRTUAL_CAM_RE 와 같은 뜻)
  $VirtualCamRe = 'EOS Webcam|Virtual|\bOBS\b|Snap Camera|XSplit|NVIDIA Broadcast|ManyCam'
  $allCams = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.Class -in @('Camera', 'Image') })
  $cams = @($allCams | Where-Object { $_.FriendlyName -notmatch $VirtualCamRe })
  foreach ($c in $allCams) { if ($c.FriendlyName -match $VirtualCamRe) { Say "· $($c.FriendlyName)  [가상 카메라 — 쓰지 않음]" 'DarkGray' } else { Say "· $($c.FriendlyName)  [$($c.Status)]" } }
  if ($allCams | Where-Object { $_.FriendlyName -match 'EOS Webcam' }) { Say '캐논 EOS Webcam Utility 가 깔려 있습니다 — 캐논 DSLR 을 쓸 때 카메라를 잡고 있으면 연결이 안 되니, 켜져 있으면 꺼 두세요.' 'Yellow' }
  $c920 = $cams | Where-Object { $_.FriendlyName -match 'C920|HD Pro Webcam|Logitech|Logi ' } | Select-Object -First 1
  if ($c920) { $Result['웹캠'] = "OK $($c920.FriendlyName)"; Say "C920 찾음 — $($c920.FriendlyName)" 'Green' }
  elseif ($cams.Count) { $Result['웹캠'] = "OK $($cams[0].FriendlyName)"; Say "웹캠 — $(@($cams | ForEach-Object FriendlyName) -join ', ')" }
  else { $Result['웹캠'] = '없음 — 캐논 DSLR 로 찍거나 웹캠을 꽂으세요'; Say '웹캠이 안 보입니다 — 캐논 DSLR 을 쓰면 괜찮아요(앱의 기기 점검 화면에서 확인).' 'Yellow' }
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

  # ── 7) 사진 프린터 — 신포니아 먼저, 없으면 다른 사진 프린터
  Step '사진 프린터'
  function Get-LiveUsbPrinterPorts {
    # 지금 꽂혀 있는 USB 프린터의 포트 이름(USB001 …) — 윈도우 USB 프린터 포트(usbmon)가 보는 곳과 같은 장치 인터페이스
    $live = @{}
    $base = 'HKLM:\SYSTEM\CurrentControlSet\Control\DeviceClasses\{28d78fad-5a12-11d1-ae5b-0000f803a8c2}'
    foreach ($k in @(Get-ChildItem -LiteralPath $base -ErrorAction SilentlyContinue)) {
      $dp = Get-ItemProperty -LiteralPath "$($k.PSPath)\#\Device Parameters" -ErrorAction SilentlyContinue
      $ctl = Get-ItemProperty -LiteralPath "$($k.PSPath)\#\Control" -ErrorAction SilentlyContinue
      if ($dp -and $dp.'Port Name' -and $ctl -and $ctl.Linked -eq 1) { $live[[string]$dp.'Port Name'] = $true }
    }
    # 위 자리를 못 읽었는데 USB 프린터 장치는 있으면 판단하지 않는다($null → 예전처럼 WorkOffline 만 본다)
    if ($live.Count -eq 0 -and @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -like 'USBPRINT\*' }).Count) { return $null }
    $live
  }
  # 꽂혀 있는 것(살아 있는 USB 포트 · 네트워크) 먼저, 신포니아 먼저
  function Find-Photo([switch]$AllowUnplugged) {
    $live = Get-LiveUsbPrinterPorts
    $all = @(Get-CimInstance Win32_Printer -ErrorAction SilentlyContinue | Where-Object { -not $_.WorkOffline })
    if (-not $AllowUnplugged -and $null -ne $live) { $all = @($all | Where-Object { -not ([string]$_.PortName -match '^USB\d+' -and -not $live[[string]$_.PortName]) }) }
    $hit = $all | Where-Object { "$($_.Name) $($_.DriverName)" -match $PrinterRe } | Sort-Object { -not $_.Default } | Select-Object -First 1
    if (-not $hit) { $hit = $all | Where-Object { "$($_.Name) $($_.DriverName)" -match $PhotoRe } | Sort-Object { -not $_.Default } | Select-Object -First 1 }
    $hit
  }
  $Result['사진 프린터'] = '안 됨 — 사진 프린터를 못 찾음 (앱의 기기 점검 화면에서 드라이버를 받으세요)'
  $target = Find-Photo
  if (-not $target -and ($idle = Find-Photo -AllowUnplugged)) {
    # 드라이버만 깔려 있고 프린터는 안 꽂힘 — 기본 프린터로만 정해 두고 시험 인쇄는 묻지 않는다
    Say "$($idle.Name) — 드라이버는 있는데 프린터가 꽂혀 있지 않습니다(설정 「연결되어 있지 않음」)." 'Yellow'
    Say '프린터 전원을 켜고 USB 를 PC 에 바로 꽂은 뒤, 앱의 기기 점검 화면에서 「다시 확인」 → 「시험 인쇄」.'
    Set-ItemProperty -Path 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Windows' -Name LegacyDefaultPrinterMode -Type DWord -Value 1
    try { (New-Object -ComObject WScript.Network).SetDefaultPrinter($idle.Name); Say "기본 프린터로만 정해 둠 — $($idle.Name)" } catch {}
    $Result['사진 프린터'] = "확인 필요 — $($idle.Name) 드라이버만 있고 프린터가 안 꽂힘"
  }
  elseif (-not $target) {
    $noDrv = @(Get-PnpDevice -PresentOnly -ErrorAction SilentlyContinue | Where-Object { $_.InstanceId -match '^USB\\VID_(1452|1343|06D3|0D16|10CE|040A)' -and $_.Status -ne 'OK' })
    if ($noDrv.Count) { Say "USB 로는 보이는데 드라이버가 없습니다 — $($noDrv[0].FriendlyName)" 'Yellow' }
    else { Say '사진 프린터가 안 보입니다 — 전원 · USB 선(허브 없이 PC 에 바로)을 확인하세요.' 'Yellow' }
    Say '앱을 켜면 「기기 점검」 화면이 맞는 드라이버를 찾아 받아 깔아 줍니다(목록에 있는 기종).'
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
Write-Host '  · 켜면 「기기 점검」 화면부터 뜹니다 — 카메라 · 프린터 · 인터넷이 되는지, 안 되면 고치는 방법과 드라이버 받기.'
Write-Host '  · 「포토부스 열기」 → 잠금 화면 → 관리자 비밀번호를 넣으면 체험 한 번. 손을 90초 떼거나 인화하고 25초 지나면 다시 잠깁니다.'
Write-Host '  · 잠금 화면 아래 「기기 점검」 단추로 언제든 점검 화면으로 돌아갑니다.'
Write-Host '  · 화면 · 인화물 · 휴대폰으로 받는 사진 · MV 영상에 TEST 워터마크가 찍힙니다.'
Write-Host '  · 프로그램 바꾸기: 잠금을 푼 뒤 화면 오른쪽 아래를 길게 → 관리자 창 「프로그램 바꾸기」'
Write-Host '  · 끄기: 관리자 창 「앱 종료」 또는 Ctrl+Shift+F12'
Write-Host ''
if ((Read-Host "  지금 $AppName 를 켤까요? (Y/N)") -match '^[yYㅛ]') {
  Start-Process -FilePath "$Dst\$ExeName" -WorkingDirectory $Dst
}
