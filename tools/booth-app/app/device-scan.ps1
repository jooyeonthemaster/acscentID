<#
  기기 점검(「포토부스 테스트」 상황판, 2026-12-24) — 이 PC 에 꽂힌 카메라 · 프린터를 한 번에 읽어 JSON 한 줄로 낸다.
  main.js 「diag:scan」이 부르고, 판정 · 해결 방법은 diag.html 이 한다(여기는 읽기만, 아무것도 바꾸지 않는다).
  실행: powershell -NoProfile -ExecutionPolicy Bypass -File device-scan.ps1
  (UTF-8 BOM 으로 저장 — 한글 주석)
#>
$ErrorActionPreference = 'Continue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}
Add-Type -AssemblyName System.Drawing

function VidPid([string]$id) {
  $m = [regex]::Match($id, 'VID_([0-9A-F]{4})&PID_([0-9A-F]{4})', 'IgnoreCase')
  if ($m.Success) { return @($m.Groups[1].Value.ToUpper(), $m.Groups[2].Value.ToUpper()) }
  return @('', '')
}

$out = [ordered]@{ at = (Get-Date).ToString('s'); errors = @() }

# ── 윈도우 · 인쇄 스풀러
try {
  $os = Get-CimInstance Win32_OperatingSystem
  $out.os = "$($os.Caption) $($os.Version) $($os.OSArchitecture)"
} catch { $out.errors += "os: $($_.Exception.Message)" }
try { $out.spooler = "$((Get-Service Spooler).Status)" } catch { $out.spooler = 'unknown' }

# ── 장치(USB · 카메라 · 이미징 · 프린터 · 휴대 장치) — 드라이버 없는 것(코드 28)도 여기서 보인다
$devs = @()
try {
  $all = Get-CimInstance Win32_PnPEntity -ErrorAction Stop | Where-Object { $_.Present -ne $false }
  foreach ($d in $all) {
    $id = "$($d.DeviceID)"
    $cls = "$($d.PNPClass)"
    $usb = $id -like 'USB\*' -or $id -like 'USBPRINT\*'
    if (-not ($cls -in @('Camera', 'Image', 'Printer', 'PrintQueue', 'WPD', 'USB', 'Ports', 'Media') -or ($usb -and $d.ConfigManagerErrorCode -ne 0))) { continue }
    if ($cls -eq 'USB' -and $id -notmatch 'VID_') { continue } # 허브 · 컨트롤러
    if ($cls -eq 'Media' -and $id -notmatch '^USB\\') { continue }
    $vp = VidPid $id
    $devs += [ordered]@{ name = "$($d.Name)"; cls = $cls; id = $id; vid = $vp[0]; pid = $vp[1]; status = "$($d.Status)"; code = [int]$d.ConfigManagerErrorCode; service = "$($d.Service)" }
  }
} catch { $out.errors += "pnp: $($_.Exception.Message)" }
$out.devices = $devs

# ── 윈도우 프린터 · 밀린 인쇄 · 4x6 용지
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
$livePorts = Get-LiveUsbPrinterPorts
$printers = @()
try {
  foreach ($p in @(Get-CimInstance Win32_Printer -ErrorAction Stop)) {
    $item = [ordered]@{
      name = "$($p.Name)"; driver = "$($p.DriverName)"; port = "$($p.PortName)"; default = [bool]$p.Default; offline = [bool]$p.WorkOffline
      # USB 포트인데 지금 꽂혀 있지 않으면(설정 「연결되어 있지 않음」) — WorkOffline 은 이걸 못 잡는다
      unplugged = ($null -ne $livePorts -and [string]$p.PortName -match '^USB\d+' -and -not $livePorts[[string]$p.PortName])
      status = [int]$p.PrinterStatus; state = [int]$p.DetectedErrorState; ext = [int]$p.ExtendedPrinterStatus; jobs = @(); paper4x6 = $null; papers = 0
    }
    $virtual = "$($p.Name) $($p.DriverName) $($p.PortName)" -match 'PDF|XPS|OneNote|Fax|팩스|Send To|PORTPROMPT|nul:|FILE:|Microsoft Print|Microsoft XPS'
    $item.virtual = $virtual
    if ($item.unplugged) { $item.offline = $true }
    if (-not $virtual) {
      try {
        $item.jobs = @(Get-PrintJob -PrinterName $p.Name -ErrorAction Stop | ForEach-Object { [ordered]@{ id = [int]$_.Id; status = "$($_.JobStatus)"; doc = "$($_.DocumentName)"; at = "$($_.SubmittedTime)" } })
      } catch {}
      try {
        $ps = New-Object System.Drawing.Printing.PrinterSettings
        $ps.PrinterName = $p.Name
        if ($ps.IsValid) {
          $sizes = @($ps.PaperSizes)
          $item.papers = $sizes.Count
          $hit = $sizes | Where-Object { $_.PaperName -eq 'PR (4x6)' } | Select-Object -First 1
          if (-not $hit) {
            $hit = $sizes | Where-Object {
              (($_.Width -ge 395 -and $_.Width -le 420 -and $_.Height -ge 595 -and $_.Height -le 625) -or ($_.Height -ge 395 -and $_.Height -le 420 -and $_.Width -ge 595 -and $_.Width -le 625)) -and
              $_.PaperName -notmatch '2\s*(inch|in\b|split)|x\s*2\b|cut|strip|split'
            } | Select-Object -First 1
          }
          if ($hit) { $item.paper4x6 = "$($hit.PaperName)" }
        }
      } catch {}
    }
    $printers += $item
  }
} catch { $out.errors += "printers: $($_.Exception.Message)" }
$out.printers = $printers

# ── 윈도우 카메라 권한
$consent = 'Software\Microsoft\Windows\CurrentVersion\CapabilityAccessManager\ConsentStore\webcam'
$out.cameraConsent = [ordered]@{
  machine = "$((Get-ItemProperty -ErrorAction SilentlyContinue "HKLM:\$consent").Value)"
  user = "$((Get-ItemProperty -ErrorAction SilentlyContinue "HKCU:\$consent").Value)"
  desktop = "$((Get-ItemProperty -ErrorAction SilentlyContinue "HKCU:\$consent\NonPackaged").Value)"
}

# ── 카메라를 잡고 있을 만한 프로그램(캐논 EOS Utility · dslrBooth · 다른 포토부스 앱 · 화상회의)
try {
  $out.busyApps = @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -match '^(EOS ?Utility|EOSUtility|dslrBooth|Sparkbooth|DSLRRemotePro|DSLR Remote|BreezeSys|Darkroom|Zoom|Teams|ms-teams|Skype|Discord|obs64|obs32|WindowsCamera|LogiTune|lghub|LogiCapture|NEANDER LAB Photobooth|ACSCENT-WOW-Booth|ACSCENT-Funground)$' } | ForEach-Object { $_.ProcessName } | Sort-Object -Unique)
} catch { $out.busyApps = @() }

$out | ConvertTo-Json -Depth 6 -Compress
