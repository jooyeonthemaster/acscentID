# AC'SCENT 포토부스 앱 설치 — 한 파일 설치본(.cmd)의 PowerShell 부분.
# build-installer.mjs 가 아래 $Files 자리에 앱 파일(base64)을 넣고 .cmd 앞부분을 붙인다. 이 파일을 직접 돌리지 않는다.
#
# 하는 일
#   1) 이 PC 의 NEANDER LAB Photobooth 에서 Electron 런타임 · 캐논 EDSDK · koffi 를 복사 (원본은 건드리지 않음)
#      없으면 Electron 을 인터넷에서 받고, 캐논 EDSDK 는 이 PC 의 다른 촬영 프로그램 폴더에서 찾는다
#      (koffi 는 이 파일 안에 들어 있다). EDSDK 를 못 찾으면 캐논 DSLR 없이 웹캠으로 찍는다
#   2) 앱 코드(resources\app)를 이 파일 안에 든 것으로 쓴다 (인터넷 · 개발 서버 필요 없음)
#   3) config.json (이미 있으면 프린터 · 화면 배율은 그대로) · 바탕화면 바로가기
#   4) 시작할 때 켤 프로그램 고르기 (Enter = 지금 그대로, 나중에 관리자 창에서 바꿀 수 있다)
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$AppUrl = 'https://www.acscent.co.kr/booth'
$Dst = 'C:\ACSCENT-WOW-Booth'
$ExeName = 'ACSCENT-WOW-Booth.exe'
$ElectronVersion = '__ELECTRON_VERSION__'
$Files = [ordered]@{
__FILES__
}
# koffi(DLL 호출, 윈도우 64비트) — NEANDER 앱이 없을 때 쓴다
$KoffiVersion = '__KOFFI_VERSION__'
$KoffiFiles = [ordered]@{
__KOFFI_FILES__
}

function Say($msg) { Write-Host $msg }
function Step($msg) { Write-Host ''; Write-Host "== $msg" -ForegroundColor Cyan }

Write-Host ''
Write-Host "  AC'SCENT 포토부스 앱 설치 (__APP_VERSION__ · __BUILT_AT__)" -ForegroundColor Yellow
Write-Host "  설치 위치: $Dst"
Write-Host "  시작 주소: $AppUrl"

# ── 시작 프로그램 — 이름표는 화면용, id 는 웹 운영 모드(src/lib/booth/modes.ts · 시험 booth-admin.test.ts 가 맞춰 본다)
$StartModes = @(
  @('robot-show',      'SBS 로봇 쇼 (관상 · 손금 · 아이돌 · 시대여행)'),
  @('housing-policy',  '주거복지 · HOME FIT! 나의 주거 처방전'),
  @('housing-tojeong', '주거복지 · AI 토정비결'),
  @('housing-family',  '주거복지 · FAMILY! 미래가족 상상'),
  @('housing-movein',  '주거복지 · MOVE IN! 입주 기념사진'),
  @('housing-cover',   '주거복지 · COVER! 드림하우스 매거진'),
  @('housing-2046',    '주거복지 · 2046! 미래 도시 주민')
)
Write-Host ''
Write-Host '  앱을 켜면 바로 시작할 프로그램을 고르세요.' -ForegroundColor Yellow
for ($i = 0; $i -lt $StartModes.Count; $i++) { Write-Host "    $($i + 1)  $($StartModes[$i][1])" }
Write-Host '    Enter  고르지 않음 (다시 설치하면 쓰던 프로그램 그대로, 처음이면 매장 기본)'
Write-Host '  나중에 관리자 창의 「프로그램 바꾸기」에서 언제든 바꿀 수 있습니다.'
$StartMode = ''; $StartName = ''
while ($true) {
  $pick = "$(Read-Host '  번호')".Trim()
  if ($pick -eq '') { break }
  if ($pick -match '^[1-7]$') { $StartMode, $StartName = $StartModes[[int]$pick - 1]; break }
  Write-Host '  1 ~ 7 가운데 하나를 쓰거나, 그냥 Enter 를 누르세요.' -ForegroundColor Yellow
}

# ── 0) NEANDER LAB Photobooth 찾기
$candidates = @(
  "$env:ProgramFiles\NEANDER LAB Photobooth",
  "${env:ProgramFiles(x86)}\NEANDER LAB Photobooth",
  "$env:LOCALAPPDATA\Programs\NEANDER LAB Photobooth",
  'C:\Program Files\NEANDER LAB Photobooth'
) | Where-Object { $_ -and (Test-Path -ErrorAction SilentlyContinue "$_\resources\edsdk-dlls\EDSDK.dll") }
$Src = $candidates | Select-Object -First 1

# ── 1) 실행 중인 부스 앱 끄기 (카메라를 놓게)
Step '실행 중인 부스 앱 정리'
Get-CimInstance Win32_Process | Where-Object {
  $_.Name -eq $ExeName -or "$($_.CommandLine)" -match 'camera-bridge|acscent-cdp'
} | ForEach-Object {
  Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue
  Say "  끔: $($_.Name) ($($_.ProcessId))"
}
Start-Sleep -Seconds 2
New-Item -ItemType Directory -Force -Path $Dst | Out-Null

# ── 2) 런타임
if ($Src) {
  Step "런타임 복사 — $Src"
  robocopy $Src $Dst /E /XD "$Src\resources" /XF 'Uninstall*.exe' /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "런타임 복사 실패 (robocopy $LASTEXITCODE)" }
  robocopy "$Src\resources\edsdk-dlls" "$Dst\resources\edsdk-dlls" /E /NFL /NDL /NJH /NJS /NP | Out-Null
  if ($LASTEXITCODE -ge 8) { throw "캐논 EDSDK 복사 실패 (robocopy $LASTEXITCODE)" }
  $koffi = "$Src\resources\app.asar.unpacked\node_modules\koffi"
  if (Test-Path $koffi) {
    robocopy $koffi "$Dst\resources\app.asar.unpacked\node_modules\koffi" /E /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "koffi 복사 실패 (robocopy $LASTEXITCODE)" }
  } else {
    Say '  (koffi 없음 — 캐논 DSLR 대신 웹캠으로 찍습니다)'
  }
  if (Test-Path "$Dst\NEANDER LAB Photobooth.exe") {
    Move-Item -Force "$Dst\NEANDER LAB Photobooth.exe" "$Dst\$ExeName"
  }
  Say '  완료 (NEANDER 원본 앱은 그대로 둡니다)'
} elseif (Test-Path "$Dst\$ExeName") {
  Step '런타임 — 예전에 깐 것을 그대로 씁니다'
} else {
  Step "런타임 받기 — Electron $ElectronVersion (약 110MB)"
  Say '  이 PC 에 NEANDER LAB Photobooth 가 없습니다 → Electron 을 받습니다.'
  [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
  $zip = Join-Path $env:TEMP "electron-v$ElectronVersion-win32-x64.zip"
  $url = "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip"
  $ProgressPreference = 'SilentlyContinue'
  Invoke-WebRequest -UseBasicParsing -Uri $url -OutFile $zip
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

# ── 2-1) 캐논 DSLR 부품 — EDSDK(캐논 DLL) · koffi(DLL 호출)
Step '캐논 DSLR 부품'
$KoffiDir = "$Dst\resources\app.asar.unpacked\node_modules\koffi"
if (-not (Test-Path "$KoffiDir\package.json")) {
  foreach ($rel in $KoffiFiles.Keys) {
    $path = Join-Path $KoffiDir $rel
    New-Item -ItemType Directory -Force -Path (Split-Path $path) | Out-Null
    [IO.File]::WriteAllBytes($path, [Convert]::FromBase64String($KoffiFiles[$rel]))
  }
  Say "  koffi $KoffiVersion 설치"
} else {
  Say '  koffi 있음'
}

function Test-Dll64($p) {
  try {
    $fs = [IO.File]::OpenRead($p)
    try {
      $br = New-Object IO.BinaryReader($fs)
      [void]$fs.Seek(0x3c, 'Begin'); $pe = $br.ReadInt32()
      [void]$fs.Seek($pe + 4, 'Begin'); return ($br.ReadUInt16() -eq 0x8664)
    } finally { $fs.Close() }
  } catch { return $false }
}

$EdsDir = "$Dst\resources\edsdk-dlls"
if ((Test-Path "$EdsDir\EDSDK.dll") -and (Test-Path "$EdsDir\EdsImage.dll")) {
  Say '  캐논 EDSDK 있음'
} else {
  Say '  캐논 EDSDK 를 이 PC 에서 찾는 중… (1~2분)'
  # 바탕화면 바로가기가 가리키는 프로그램 폴더(다른 포토부스 앱) → 설치 폴더 → C:\ 바로 아래 폴더 순
  $roots = New-Object System.Collections.Generic.List[string]
  try {
    $sh = New-Object -ComObject WScript.Shell
    foreach ($d in @([Environment]::GetFolderPath('Desktop'), [Environment]::GetFolderPath('CommonDesktopDirectory'))) {
      if (-not $d -or -not (Test-Path -LiteralPath $d)) { continue }
      Get-ChildItem -LiteralPath $d -Filter *.lnk -ErrorAction SilentlyContinue | ForEach-Object {
        try { $t = $sh.CreateShortcut($_.FullName).TargetPath; if ($t -and (Test-Path -LiteralPath $t)) { $roots.Add((Split-Path $t)) } } catch {}
      }
    }
  } catch {}
  foreach ($r in @($env:ProgramFiles, ${env:ProgramFiles(x86)}, "$env:LOCALAPPDATA\Programs", $env:LOCALAPPDATA, $env:APPDATA, $env:ProgramData)) {
    if ($r) { $roots.Add($r) }
  }
  $topDirs = if (Test-Path -LiteralPath 'C:\') { Get-ChildItem -LiteralPath 'C:\' -ErrorAction SilentlyContinue } else { @() }
  $topDirs | Where-Object { $_.PSIsContainer -and $_.Name -notmatch '^(Windows|Users|Program Files.*|ProgramData|\$.*|Recovery|PerfLogs|System Volume Information|ACSCENT-WOW-Booth)$' } |
    ForEach-Object { $roots.Add($_.FullName) }

  $found = $null; $only32 = $null; $seen = @{}
  foreach ($r in $roots) {
    if ($found -or $seen[$r] -or -not (Test-Path -LiteralPath $r)) { continue }
    $seen[$r] = $true
    foreach ($f in (Get-ChildItem -LiteralPath $r -Recurse -Depth 7 -Filter 'EDSDK.dll' -ErrorAction SilentlyContinue)) {
      if ($f.PSIsContainer) { continue }
      if ($f.DirectoryName -like "$Dst*") { continue }
      if (-not (Test-Path -LiteralPath (Join-Path $f.DirectoryName 'EdsImage.dll'))) { continue }
      if (Test-Dll64 $f.FullName) { $found = $f.DirectoryName; break } else { $only32 = $f.DirectoryName }
    }
  }
  if ($found) {
    New-Item -ItemType Directory -Force -Path $EdsDir | Out-Null
    Get-ChildItem -LiteralPath $found -Filter *.dll | Where-Object { -not $_.PSIsContainer } | Copy-Item -Destination $EdsDir -Force
    Say "  캐논 EDSDK 복사 — $found"
  } elseif ($only32) {
    Write-Host "  32비트 캐논 EDSDK 만 있어 쓸 수 없습니다 ($only32) → 웹캠으로 찍습니다." -ForegroundColor Yellow
  } else {
    Write-Host '  캐논 EDSDK 를 못 찾았습니다 → 캐논 DSLR 대신 웹캠으로 찍습니다.' -ForegroundColor Yellow
    Write-Host '  (캐논 카메라를 쓰는 다른 촬영 프로그램이 깔린 PC 면 그 폴더의 EDSDK.dll · EdsImage.dll 을' -ForegroundColor Yellow
    Write-Host "   $EdsDir 에 넣고 앱을 다시 켜면 됩니다)" -ForegroundColor Yellow
  }
}
# 다른 앱 코드가 섞이지 않게 (resources\app 폴더만 쓴다)
Remove-Item -Force -ErrorAction SilentlyContinue "$Dst\resources\app.asar", "$Dst\resources\default_app.asar"

# ── 3) 앱 코드 (이 설치 파일 안에 들어 있음)
Step '앱 코드 쓰기'
$AppDir = "$Dst\resources\app"
New-Item -ItemType Directory -Force -Path $AppDir | Out-Null
foreach ($name in $Files.Keys) {
  $bytes = [Convert]::FromBase64String($Files[$name])
  [IO.File]::WriteAllBytes((Join-Path $AppDir $name), $bytes)
  Say ("  {0,-20} {1,8:N0} bytes" -f $name, $bytes.Length)
}

# ── 4) 설정 — 시작 주소는 늘 운영 부스, 이미 있으면 프린터 · 용지 · 화면 배율 · 전체화면은 그대로
Step '설정'
$configPath = "$Dst\config.json"
$config = [ordered]@{ appUrl = $AppUrl; printerName = ''; kiosk = $true; zoomFactor = 1.5 }
if (Test-Path $configPath) {
  try {
    $old = [IO.File]::ReadAllText($configPath, [Text.Encoding]::UTF8).TrimStart([char]0xFEFF) | ConvertFrom-Json
    if ($old.printerName) { $config.printerName = [string]$old.printerName }
    if ($old.paperName) { $config.paperName = [string]$old.paperName }
    if ($null -ne $old.kiosk) { $config.kiosk = [bool]$old.kiosk }
    if ($old.zoomFactor) { $config.zoomFactor = [double]$old.zoomFactor }
    if ($old.startMode) { $config.startMode = [string]$old.startMode; $config.startStamp = [string]$old.startStamp }
  } catch {}
}
if ($StartMode) { $config.startMode = $StartMode; $config.startStamp = (Get-Date).ToString('yyyyMMddHHmmss') }
[IO.File]::WriteAllText($configPath, ($config | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
Say "  $configPath"
Say "  시작 주소 $($config.appUrl) · 화면 배율 $($config.zoomFactor) · 프린터 $(if ($config.printerName) { $config.printerName } else { '(윈도우 기본 프린터)' })"
if ($StartMode) { Say "  시작 프로그램 $StartName" }

# ── 5) 바탕화면 바로가기
# WScript.Shell 은 한글 경로(OneDrive「바탕 화면」 등)에 저장하지 못한다 → 영문 경로인 앱 폴더에 만들고 옮긴다.
# 바로가기가 안 돼도 설치는 끝난 것이다 (앱은 $Dst\$ExeName 로 켠다).
Step '바탕화면 바로가기'
try {
  $desktop = [Environment]::GetFolderPath('Desktop')
  $tmpLnk = Join-Path $Dst 'acscent-booth-shortcut.lnk'
  $shell = New-Object -ComObject WScript.Shell
  $lnk = $shell.CreateShortcut($tmpLnk)
  $lnk.TargetPath = "$Dst\$ExeName"
  $lnk.WorkingDirectory = $Dst
  $lnk.IconLocation = "$AppDir\booth.ico,0"
  $lnk.Description = "ACSCENT Photobooth"
  $lnk.Save()
  Move-Item -Force -LiteralPath $tmpLnk -Destination (Join-Path $desktop "AC'SCENT 포토부스.lnk")
  Say "  바탕화면에 「AC'SCENT 포토부스」"
} catch {
  Write-Host "  바로가기를 못 만들었습니다 ($($_.Exception.Message))" -ForegroundColor Yellow
  Write-Host "  앱은 이 파일로 켭니다: $Dst\$ExeName" -ForegroundColor Yellow
}

$size = [math]::Round(((Get-ChildItem $Dst -Recurse -File | Measure-Object Length -Sum).Sum / 1MB), 1)
Write-Host ''
Write-Host "  설치 완료 — $Dst ($size MB)" -ForegroundColor Green
Write-Host '  관리자 창: 화면 오른쪽 아래를 1.5초 길게 누르기 → 비밀번호 (프로그램 바꾸기 · 최신 버전으로 업데이트)'
Write-Host '  끄기: 화면 관리자 창의 「앱 종료」 또는 Ctrl+Shift+F12'
Write-Host '  캐논 카메라를 다른 촬영 프로그램이 쓰고 있으면 그 프로그램을 먼저 끄세요.'
Write-Host ''
$answer = Read-Host '  지금 포토부스 앱을 켤까요? (Y/N)'
if ($answer -match '^[yYㅛ]') {
  Start-Process -FilePath "$Dst\$ExeName" -WorkingDirectory $Dst
}
