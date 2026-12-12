@echo off
setlocal
chcp 65001 >nul
title ACSCENT Printer Speed
set "ACS_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:ACS_SELF,[Text.Encoding]::UTF8); $i=$t.IndexOf('#'+'==PS=='); & ([ScriptBlock]::Create($t.Substring($i)))"
echo.
pause
exit /b

#==PS==
try {
# AC'SCENT 키오스크 영수증 프린터 속도 확인(윈도우) — ACSCENT-Printer-Speed.cmd 의 PowerShell 부분.
# build-kiosk-setup.mjs 가 __자리__ 를 채우고 .cmd 앞부분을 붙인다. 이 파일을 직접 돌리지 않는다.
#
#   보기만 한다 — 앱을 끄지 않고, 종이를 쓰지 않고, 설정을 바꾸지 않는다(포트 · 속도마다 상태 요청 3바이트만 보낸다).
#   1) COM 포트 · 속도마다 물어 프린터의 지금 속도를 안다  2) booth.log 의 최근 인쇄 속도  3) 판정 · 바꾸는 법 안내
#   결과는 클립보드 · C:\ACSCENT-Kiosk\printer-speed.txt. 시험 인쇄까지 하는 것은 ACSCENT-Printer-Test.cmd.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$Dst = 'C:\ACSCENT-Kiosk'
$report = New-Object System.Collections.Generic.List[string]
# 이름을 R 로 줄이지 말 것 — PowerShell 의 r(Invoke-History) 별칭이 함수보다 먼저라 시작하자마자 실패한다
function Report($msg, $color) {
  $report.Add([string]$msg)
  if ($color) { Write-Host $msg -ForegroundColor $color } else { Write-Host $msg }
}

# 대답 = 상태 값(0 이상) · 대답 없음 = -1 · 열 수 없음 = -2 · 다른 프로그램이 쓰는 중 = -3. 두 번 다 대답해야 인정한다
function Probe($port, $baud) {
  $sp = New-Object IO.Ports.SerialPort $port, $baud, 'None', 8, 'One'
  $sp.Handshake = 'None'; $sp.ReadTimeout = 400; $sp.WriteTimeout = 400; $sp.DtrEnable = $true; $sp.RtsEnable = $true
  try { $sp.Open() } catch {
    $e = $_.Exception; if ($e.InnerException) { $e = $e.InnerException }
    $sp.Dispose()
    if ($e -is [UnauthorizedAccessException]) { return -3 }
    return -2
  }
  try {
    $got = -1
    for ($t = 0; $t -lt 2; $t++) {
      $sp.DiscardInBuffer()
      $sp.Write([byte[]](0x10, 0x04, 0x01), 0, 3)
      $deadline = [DateTime]::UtcNow.AddMilliseconds(400)
      $got = -1
      while ([DateTime]::UtcNow -lt $deadline) {
        if ($sp.BytesToRead -gt 0) { $x = $sp.ReadByte(); if (($x -band 0x93) -eq 0x12) { $got = $x; break } }
        else { Start-Sleep -Milliseconds 15 }
      }
      if ($got -lt 0) { return -1 }
    }
    return $got
  } catch { return -1 } finally { try { $sp.Close() } catch {}; $sp.Dispose() }
}
function ComPorts { [IO.Ports.SerialPort]::GetPortNames() }

Write-Host ''
Report "AC'SCENT 영수증 프린터 속도 확인 (2026-12-13 04:23)"
Report "PC $env:COMPUTERNAME · $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"
Write-Host '  영수증이 나오는 중이면 다 나온 뒤에 돌려 주세요. 10초쯤 걸립니다.' -ForegroundColor DarkGray

# ── 1) 프린터의 지금 속도
Report ''
Report '== 프린터에게 묻기' Cyan
$ports = @(ComPorts | Sort-Object { [int]($_ -replace '\D', '') } -Unique)
$hits = @(); $busy = @()
if (-not $ports.Count) { Report '  COM 포트가 없습니다' }
foreach ($p in $ports) {
  $said = '대답 없음'
  foreach ($b in @(115200, 9600, 19200, 38400, 57600)) {
    $r = Probe $p $b
    if ($r -eq -3) { $said = '다른 프로그램이 쓰는 중'; $busy += $p; break }
    if ($r -eq -2) { $said = '열 수 없음'; break }
    if ($r -ge 0) { $said = "프린터 · ${b}bps"; $hits += [pscustomobject]@{ Port = $p; Baud = $b }; break }
  }
  Report "  $p : $said"
}

# ── 2) 앱 기록
Report ''
Report '== 앱 기록' Cyan
$ver = ''
try { $ver = (Get-Content "$Dst\resources\app\package.json" -Raw -Encoding UTF8 | ConvertFrom-Json).version } catch {}
if ($ver) { Report "  앱 버전 $ver" } else { Report '  키오스크 앱을 찾지 못함' }
$cfg = $null
try { $cfg = Get-Content "$Dst\config.json" -Raw -Encoding UTF8 | ConvertFrom-Json } catch {}
$prints = @(); $now = ''
if (Test-Path "$Dst\booth.log") {
  $info = @(Get-Content "$Dst\booth.log" -Encoding UTF8 -Tail 8000 | Where-Object { $_ -match '\[app\] (영수증 프린터|USB )' })
  foreach ($l in @($info | Where-Object { $_ -match '\] USB ' } | Select-Object -Last 1)) { Report "  $l" }
  foreach ($l in @($info | Where-Object { $_ -match '\] 영수증 프린터' } | Select-Object -Last 1)) { Report "  $l"; $now = $l }
  $prints = @(Get-Content "$Dst\booth.log" -Encoding UTF8 -Tail 8000 | Where-Object { $_ -match '영수증 인쇄(?! 실패).* bytes ' } | Select-Object -Last 3)
}
if ($prints.Count) { foreach ($l in $prints) { Report "  $l" } } else { Report '  인쇄한 기록이 없습니다' }
$lastKb = $null; $lastSec = $null
if ($prints.Count -and $prints[-1] -match ' ([\d.]+)s · ([\d.]+)KB/s') { $lastSec = [double]$Matches[1]; $lastKb = [double]$Matches[2] }

# ── 3) 판정
$hit = $null
if ($hits.Count) {
  $remembered = ''
  try { $remembered = (Get-Content "$Dst\receipt-serial.json" -Raw -Encoding UTF8 | ConvertFrom-Json).port } catch {}
  $hit = $hits | Where-Object { $_.Port -eq $remembered } | Select-Object -First 1
  if (-not $hit) { $hit = $hits[0] }
}
Report ''
Report '========================================'
if ("$now" -match 'USB 직결' -and -not ($prints.Count -and $prints[-1] -match ' COM\d+ ')) {
  Report '  앱이 USB 로 인쇄하고 있습니다 (빠름 · 정상)' Green
  Report '  시리얼 속도는 이제 상관없습니다.'
} elseif ($hit -and $hit.Baud -eq 115200) {
  Report "  프린터 속도: 115200 (가장 빠름 · 정상)" Green
  Report '  스위치는 건드리지 마세요.'
  if ($null -ne $lastKb -and $lastKb -lt 4) { Report "  그런데 최근 인쇄가 ${lastSec}초 · ${lastKb}KB/s 로 느립니다 — 다른 원인입니다. 이 결과를 보내 주세요." Yellow }
  elseif ($null -eq $lastKb) { Report '  영수증을 한 장 뽑고 다시 돌리면 걸린 시간도 나옵니다.' }
} elseif ($hit) {
  $slow = [math]::Round(115200 / $hit.Baud)
  Report "  프린터 속도: $($hit.Baud) (느림 · 115200 의 1/$slow)" Red
  Report '  영수증이 느린 원인입니다.' Yellow
  Report ''
  Report '  프린터의 네모난 USB 단자와 키오스크 PC 를 USB 선으로 잇고 키오스크 앱을 껐다 켜 주세요(앱 1.1.8 부터 USB 로 바로 인쇄).'
  Report '  이미 꽂았는데도 이렇게 나오면 이 결과를 보내 주세요.'
} elseif ($busy.Count) {
  Report "  확인 못 함 - 다른 프로그램이 $($busy -join ', ') 를 쓰는 중" Yellow
  Report '  영수증이 다 나왔는지, OKPOS 프로그램이 켜져 있지 않은지 보고 다시 돌려 주세요.'
} else {
  $win = @()
  try { $win = @(Get-CimInstance Win32_Printer | Where-Object { "$($_.Name) $($_.DriverName)" -notmatch 'pdf|xps|onenote|fax|팩스|microsoft|anydesk' } | ForEach-Object { "$($_.Name) [$($_.PortName)]" }) } catch {}
  Report '  확인 못 함 - COM 포트에서 대답하는 프린터가 없습니다' Yellow
  if ($win.Count) { Report "  윈도우 프린터: $($win -join ' / ')"; Report '  이 프린터로 나오고 있다면 USB 연결이라 통신 속도 문제가 아닙니다. 이 결과를 보내 주세요.' }
  else { Report '  프린터 전원 · 용지 · 덮개를 확인하고 다시 돌려 주세요.' }
}
if ($hit -and $cfg -and [string]$cfg.receiptPort -match '^COM\d+$') {
  $fixed = 115200; if ([int]$cfg.receiptBaud) { $fixed = [int]$cfg.receiptBaud }
  if ($fixed -ne 115200) { Report "  참고: 앱 설정(config.json)에 $($cfg.receiptPort) · $fixed 로 고정돼 있습니다 - 프린터 속도를 바꾸면 이 값도 맞춰야 합니다." Yellow }
}
Report '========================================'

$text = $report -join "`r`n"
$saved = $false
try { [IO.File]::WriteAllText("$Dst\printer-speed.txt", $text, (New-Object Text.UTF8Encoding $true)); $saved = $true } catch {}
Write-Host ''
try { Set-Clipboard -Value $text; Write-Host '  결과를 복사해 두었습니다 - 카톡 · 메일에 붙여넣기(Ctrl+V) 하거나 이 창을 찍어 보내 주세요.' -ForegroundColor Cyan }
catch { Write-Host '  이 창을 사진으로 찍어 보내 주세요.' -ForegroundColor Cyan }
if ($saved) { Write-Host "  파일: $Dst\printer-speed.txt" -ForegroundColor DarkGray }

} catch {
  Write-Host ''
  Write-Host "  진단 실패: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host '  이 창을 사진으로 찍어 보내 주세요.'
}
