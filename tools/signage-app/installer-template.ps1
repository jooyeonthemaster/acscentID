# ACSCENT 사이니지 앱 설치(윈도우) — ACSCENT-Signage-Setup.cmd 의 PowerShell 부분.
# build.mjs 가 __자리__ 를 채우고, 앞에 .cmd 부분을, 뒤에 표시 줄과 묶음(zip, base64)을 붙인다. 이 파일을 직접 돌리지 않는다.
#
#   1) Electron 런타임 — 이미 깔린 우리 앱(키오스크 · 포토부스 · 짐플렉스)에서 복사 → 없으면 이 파일 옆 electron zip → 그것도 없으면 인터넷
#   2) 앱 코드(resources\app). 올려 둔 사진 · 영상 · 목록(userdata\)과 넣기 폴더는 다시 깔아도 그대로
#   3) 방화벽 — 휴대폰이 이 PC 의 17890 번 문으로 들어오게(윈도우 허용 창에서 「예」)
#   4) 바탕화면 · 시작프로그램 바로가기 · 절전 끄기 → 앱 켜기
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$Dst = 'C:\ACSCENT-SIGNAGE'
$ExeName = 'ACSCENT-Signage.exe'
$ElectronVersion = '__ELECTRON_VERSION__'
$ShortcutName = 'ACSCENT 사이니지'
$Port = 17890

function Say($msg) { Write-Host $msg }
function Step($msg) { Write-Host ''; Write-Host "== $msg" -ForegroundColor Cyan }

Write-Host ''
Write-Host "  ACSCENT 사이니지 앱 설치 (앱 __APP_VERSION__ · __BUILT_AT__)" -ForegroundColor Yellow
Write-Host "  설치 위치: $Dst"
Write-Host '  이 PC 에 붙은 모니터 두 대(A · B)에 사진 · 영상을 띄우고, 같은 와이파이의 휴대폰으로 다룹니다.'

# ── 1) 실행 중인 사이니지 앱 끄기
Step '실행 중인 사이니지 앱 정리'
Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq [IO.Path]::GetFileNameWithoutExtension($ExeName) } | ForEach-Object {
  Stop-Process -Id $_.Id -Force -ErrorAction SilentlyContinue
  Say "  끔: $($_.ProcessName) ($($_.Id))"
}
Start-Sleep -Seconds 1
New-Item -ItemType Directory -Force -Path $Dst | Out-Null

# ── 2) Electron 런타임
$Self = $env:ACS_SELF
$Here = Split-Path -Parent $Self
if (Test-Path "$Dst\$ExeName") {
  Step '실행 프로그램 — 예전에 깐 것을 그대로 씁니다'
} else {
  # 이미 깔린 우리 앱의 런타임(같은 Electron)을 복사 — 그 앱의 코드 · 설정 · 기록은 가져오지 않는다
  $donor = @(
    @{ Dir = 'C:\ACSCENT-JIMFFLEX'; Exe = 'ACSCENT-JIMFFLEX.exe' },
    @{ Dir = 'C:\ACSCENT-Kiosk'; Exe = 'ACSCENT-Kiosk.exe' },
    @{ Dir = 'C:\ACSCENT-WOW-Booth'; Exe = 'ACSCENT-WOW-Booth.exe' },
    @{ Dir = 'C:\ACSCENT-ROOM'; Exe = 'ACSCENT-ROOM.exe' }
  ) | Where-Object { (Test-Path "$($_.Dir)\$($_.Exe)") -and (Test-Path "$($_.Dir)\resources") -and (Test-Path "$($_.Dir)\icudtl.dat") } | Select-Object -First 1
  $zipNear = Join-Path $Here "electron-v$ElectronVersion-win32-x64.zip"
  if ((Test-Path $zipNear) -or -not $donor) {
    $zip = $zipNear
    if (-not (Test-Path $zip)) {
      Step "실행 프로그램 받기 — 약 110MB, 인터넷 필요(처음 한 번만, 몇 분 걸릴 수 있음)"
      Say "  이 파일 옆에 electron-v$ElectronVersion-win32-x64.zip 이 없고 이 PC 에 우리 앱도 없습니다 → 인터넷으로 받습니다."
      [Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
      $zip = Join-Path $env:TEMP "electron-v$ElectronVersion-win32-x64.zip"
      try {
        Invoke-WebRequest -UseBasicParsing -Uri "https://github.com/electron/electron/releases/download/v$ElectronVersion/electron-v$ElectronVersion-win32-x64.zip" -OutFile $zip
      } catch {
        throw "Electron 을 받지 못했습니다 — 인터넷에 한 번 연결하거나, 이 파일 옆에 electron-v$ElectronVersion-win32-x64.zip 을 두고 다시 실행하세요."
      }
    } else {
      Step "실행 프로그램 — 이 파일 옆의 $(Split-Path -Leaf $zip)"
    }
    Add-Type -AssemblyName System.IO.Compression.FileSystem
    $tmp = Join-Path $env:TEMP "acscent-electron-$([guid]::NewGuid().ToString('N'))"
    [IO.Compression.ZipFile]::ExtractToDirectory($zip, $tmp)
    robocopy $tmp $Dst /E /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "실행 프로그램을 C:\ACSCENT-SIGNAGE 에 복사하지 못했습니다 — 디스크 공간을 확인하고 다시 실행해 주세요 (코드 $LASTEXITCODE)" }
    Move-Item -Force "$Dst\electron.exe" "$Dst\$ExeName"
    Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $tmp
    if ($zip -ne $zipNear) { Remove-Item -Force -ErrorAction SilentlyContinue $zip }
  } else {
    Step "실행 프로그램 — 이 PC 에 깔린 우리 앱($($donor.Dir))에서 복사"
    robocopy $donor.Dir $Dst /E /XD "$($donor.Dir)\resources\app" "$($donor.Dir)\userdata" "$($donor.Dir)\site" "$($donor.Dir)\gallery" /XF config.json state.json ticket.json receipt-serial.json admin-pin.json '*.log' '*.lnk' 'Uninstall*.exe' /NFL /NDL /NJH /NJS /NP | Out-Null
    if ($LASTEXITCODE -ge 8) { throw "실행 프로그램 복사 실패 — 이 파일 옆에 electron-v$ElectronVersion-win32-x64.zip 을 두고 다시 실행해 주세요 (코드 $LASTEXITCODE)" }
    Move-Item -Force "$Dst\$($donor.Exe)" "$Dst\$ExeName"
  }
  Say '  완료'
}
if (-not (Test-Path "$Dst\$ExeName")) { throw "실행 파일이 없습니다: $Dst\$ExeName" }
Remove-Item -Force -ErrorAction SilentlyContinue "$Dst\resources\app.asar", "$Dst\resources\default_app.asar"

# ── 3) 앱 코드 — 이 파일 끝의 표시 줄 뒤(base64)
Step '앱 풀기'
$work = Join-Path $env:TEMP "acscent-signage-$([guid]::NewGuid().ToString('N'))"
New-Item -ItemType Directory -Force -Path $work | Out-Null
$zipFile = Join-Path $work 'signage.zip'
$in = [IO.File]::OpenRead($Self)
try {
  if ($in.Length -le __ZIP_OFFSET__) { throw '설치 파일이 잘렸습니다 — 파일을 다시 받아 주세요.' }
  [void]$in.Seek(__ZIP_OFFSET__, [IO.SeekOrigin]::Begin)
  $reader = New-Object IO.StreamReader($in, [Text.Encoding]::ASCII)
  $out = [IO.File]::Create($zipFile)
  try {
    while ($null -ne ($line = $reader.ReadLine())) {
      if ($line.Length) { $chunk = [Convert]::FromBase64String($line); $out.Write($chunk, 0, $chunk.Length) }
    }
  } finally { $out.Close(); $reader.Close() }
} finally { $in.Close() }
$sha = (Get-FileHash -Algorithm SHA256 -LiteralPath $zipFile).Hash.ToLower()
if ($sha -ne '__ZIP_SHA256__') { throw '설치 파일이 잘렸거나 바뀌었습니다(sha256 다름) — 파일을 다시 받아 주세요.' }
Add-Type -AssemblyName System.IO.Compression.FileSystem
[IO.Compression.ZipFile]::ExtractToDirectory($zipFile, "$work\x")
robocopy "$work\x\app" "$Dst\resources\app" /MIR /NFL /NDL /NJH /NJS /NP | Out-Null
if ($LASTEXITCODE -ge 8) { throw "앱을 C:\ACSCENT-SIGNAGE 에 복사하지 못했습니다 — 사이니지 앱이 켜져 있으면 끄고 다시 실행해 주세요 (코드 $LASTEXITCODE)" }
Remove-Item -Recurse -Force -ErrorAction SilentlyContinue $work
Say '  완료 — 올려 둔 사진 · 영상 · 목록은 그대로 둡니다'

# ── 4) 설정 — 있으면 그대로
Step '설정'
$configPath = "$Dst\config.json"
if (-not (Test-Path $configPath)) {
  [IO.File]::WriteAllText($configPath, ([ordered]@{ port = $Port } | ConvertTo-Json), (New-Object Text.UTF8Encoding $false))
} else {
  try { $Port = [int](([IO.File]::ReadAllText($configPath, [Text.Encoding]::UTF8).TrimStart([char]0xFEFF) | ConvertFrom-Json).port) } catch {}
  if (-not $Port) { $Port = 17890 }
}
New-Item -ItemType Directory -Force -Path "$Dst\사진영상_넣기" | Out-Null
Say "  $configPath (포트 $Port)"
Say "  USB 로 옮길 때 넣는 폴더: $Dst\사진영상_넣기"

# ── 5) 방화벽 — 와이파이가 「공용 네트워크」여도 들어오게(profile=any). 관리자 허용 창이 뜬다
Step "방화벽 — 휴대폰이 들어오는 문($Port) 열기"
$ruleName = "ACSCENT Signage $Port"
$have = $false
try { $have = [bool](Get-NetFirewallRule -DisplayName $ruleName -ErrorAction SilentlyContinue) } catch {}
if ($have) {
  Say '  이미 열려 있습니다'
} else {
  Say '  윈도우 허용 창이 뜨면 「예」를 누르세요.'
  $cmd = "netsh advfirewall firewall add rule name=`"$ruleName`" dir=in action=allow protocol=TCP localport=$Port profile=any`nnetsh advfirewall firewall add rule name=`"ACSCENT Signage app`" dir=in action=allow program=`"$Dst\$ExeName`" profile=any"
  # 따옴표가 넘어가다 깨지지 않게 통째로 인코딩해 넘긴다
  $enc = [Convert]::ToBase64String([Text.Encoding]::Unicode.GetBytes($cmd))
  try {
    Start-Process -FilePath powershell.exe -Verb RunAs -Wait -WindowStyle Hidden -ArgumentList "-NoProfile -EncodedCommand $enc"
    Say '  열었습니다'
  } catch {
    Write-Host '  방화벽을 열지 못했습니다 — 휴대폰에서 안 들어와지면 이 설치 파일을 한 번 더 실행해 「예」를 누르세요.' -ForegroundColor Yellow
  }
}

# ── 6) 바로가기 — 영문 경로(앱 폴더)에 만들고 옮긴다(한글 「바탕 화면」 경로에 바로 못 쓰는 경우)
Step '바로가기'
function Make-Shortcut($folder, $label) {
  try {
    if (-not $folder) { throw '폴더를 모릅니다' }
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $tmpLnk = Join-Path $Dst 'acscent-signage-shortcut.lnk'
    $shell = New-Object -ComObject WScript.Shell
    $lnk = $shell.CreateShortcut($tmpLnk)
    $lnk.TargetPath = "$Dst\$ExeName"
    $lnk.WorkingDirectory = $Dst
    $lnk.IconLocation = "$Dst\resources\app\jimfflex-signage.ico,0"
    $lnk.Description = 'ACSCENT Signage'
    $lnk.Save()
    Move-Item -Force -LiteralPath $tmpLnk -Destination (Join-Path $folder "$ShortcutName.lnk")
    Say "  $label 에 「$ShortcutName」"
  } catch {
    Write-Host "  $label 바로가기를 못 만들었습니다 ($($_.Exception.Message))" -ForegroundColor Yellow
  }
}
Make-Shortcut ([Environment]::GetFolderPath('Desktop')) '바탕화면'
$startup = [Environment]::GetFolderPath('Startup')
$autoStart = (Read-Host '  윈도우를 켜면 사이니지가 바로 켜지게 할까요? (Y/N, Enter = Y)').Trim()
if ($autoStart -eq '' -or $autoStart -match '^[yYㅛ]') {
  Make-Shortcut $startup '시작프로그램'
} else {
  Remove-Item -Force -ErrorAction SilentlyContinue -LiteralPath (Join-Path $startup "$ShortcutName.lnk")
  Say '  시작프로그램에는 넣지 않았습니다(바탕화면 바로가기로 켭니다)'
}

# ── 7) 절전 · 화면 꺼짐 끄기
Step '절전 끄기'
foreach ($arg in @('monitor-timeout-ac 0', 'standby-timeout-ac 0', 'hibernate-timeout-ac 0', 'disk-timeout-ac 0')) {
  try { & powercfg /change $arg.Split(' ') 2>$null | Out-Null } catch {}
}
Say '  화면 꺼짐 · 절전 · 최대 절전: 안 함'

$ips = @()
try {
  # 가상 랜(VPN · Hyper-V · VMware 등)은 휴대폰이 못 들어오니 빼고
  $ips = Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' -and $_.InterfaceAlias -notmatch 'vEthernet|VMware|VirtualBox|Hyper-V|Loopback|ZeroTier|Tailscale|WSL|Bluetooth' } | ForEach-Object { $_.IPAddress }
} catch {}
Write-Host ''
Write-Host "  설치 완료 — $Dst" -ForegroundColor Green
foreach ($ip in $ips) { Write-Host "  휴대폰(같은 와이파이)에서: http://$($ip):$Port" -ForegroundColor Green }
Write-Host '  들어가는 번호: 처음은 2580 (바꿨으면 바꾼 번호 — 다시 깔아도 그대로)' -ForegroundColor Green
Write-Host '  다른 와이파이 · LTE 에서: https://jimfflex.vercel.app/signage/  + 원격 코드(제어판 「설정」 탭)' -ForegroundColor Green
Write-Host '  사이니지 화면에서: 오른쪽 아래 모서리를 2초 누르고 번호 → 관리자 창(목록 · 업데이트 · 앱 끄기)'
Write-Host '  이 PC 에서: 작업 표시줄 오른쪽 트레이 아이콘 → 「제어판 열기」 (또는 Ctrl+Shift+F11)'
Write-Host ''
Say '  사이니지 앱을 켭니다…'
Start-Process -FilePath "$Dst\$ExeName" -WorkingDirectory $Dst
