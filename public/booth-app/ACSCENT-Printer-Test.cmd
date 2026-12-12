@echo off
setlocal
chcp 65001 >nul
title ACSCENT Printer Test
set "ACS_SELF=%~f0"
powershell -NoProfile -ExecutionPolicy Bypass -Command "$t=[IO.File]::ReadAllText($env:ACS_SELF,[Text.Encoding]::UTF8); $i=$t.IndexOf('#'+'==PS=='); & ([ScriptBlock]::Create($t.Substring($i)))"
echo.
pause
exit /b

#==PS==
try {
# AC'SCENT 키오스크 영수증 프린터 진단 · 속도 시험(윈도우) — ACSCENT-Printer-Test.cmd 의 PowerShell 부분.
# build-kiosk-setup.mjs 가 __자리__ 를 채우고 .cmd 앞부분을 붙인다. 이 파일을 직접 돌리지 않는다.
#
#   1) 앱 버전 · 영수증 설정 · booth.log 의 영수증 줄
#   2) 키오스크 앱을 잠시 끄고(COM 포트를 비우려고) 포트 · 속도(9600~230400)마다 프린터 상태 요청 — 프린터의 통신 속도를 안다
#   3) 시험 인쇄 네 장(한 장씩 잘림) — 걸린 시간 · 실제 KB/s
#      [A] 글자(프린터 글꼴, 한글 두 가지)  [B] 그림 · 지금 앱 방식(ESC * · 빈칸 건너뜀 · 8KB/s)
#      [C] 그림 · 속도 제한 없이(XON/XOFF 만)  [D] 그림 · 래스터(GS v 0) · 제한 없이
#   4) 판정(케이블 속도가 한계인가 · 프린터가 쉬어 가며 받는가) → 결과를 클립보드 · C:\ACSCENT-Kiosk\printer-test.txt 에 → 앱 다시 켜기
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$Dst = 'C:\ACSCENT-Kiosk'
$ExeName = 'ACSCENT-Kiosk.exe'
$report = New-Object System.Collections.Generic.List[string]
# 이름을 R 로 줄이지 말 것 — PowerShell 의 r(Invoke-History) 별칭이 함수보다 먼저라 시작하자마자 실패한다
function Report($msg, $color) {
  $report.Add([string]$msg)
  if ($color) { Write-Host $msg -ForegroundColor $color } else { Write-Host $msg }
}
function Step($msg) { $report.Add(''); $report.Add("== $msg"); Write-Host ''; Write-Host "== $msg" -ForegroundColor Cyan }

Add-Type -Language CSharp -TypeDefinition @'
using System;
using System.Collections.Generic;
public static class AcsReceiptTest {
  // 글자처럼 생긴 시험 그림(줄마다 낱말 덩어리, 점 38%) + 아래 굵은 검정 막대(어두운 줄에서 프린터가 느려지는지)
  public static byte[] Ink(int w, int h, int seed) {
    var ink = new byte[w * h];
    var rnd = new Random(seed);
    for (int top = 8; top + 24 <= h - 48; top += 34) {
      int x = 24 + rnd.Next(0, 40);
      int lineEnd = 488 - rnd.Next(0, 160);
      while (x < lineEnd) {
        int ww = 18 + rnd.Next(0, 50);
        for (int xx = x; xx < Math.Min(x + ww, lineEnd); xx++)
          for (int y = top + 3; y < top + 21; y++)
            if (rnd.Next(100) < 38) ink[y * w + xx] = 1;
        x += ww + 10 + rnd.Next(0, 8);
      }
    }
    for (int y = Math.Max(0, h - 40); y < h - 16; y++) for (int xx = 24; xx < 488; xx++) ink[y * w + xx] = 1;
    return ink;
  }
  static void Scrub(byte[] b) {
    for (int i = 0; i < b.Length - 1; i++) if (b[i] == 0x10 && (b[i + 1] == 0x04 || b[i + 1] == 0x05 || b[i + 1] == 0x14)) b[i] = 0;
  }
  // 앱(main.js receiptToEscPos column)과 같은 방식 — ESC * 33 · 24점 줄무늬 · 빈 줄은 ESC J · skip 이면 줄 안의 빈칸(16칸 이상)은 ESC $ 로 건너뜀
  public static byte[] Column(byte[] ink, int w, int h, bool skip) {
    var o = new List<byte>();
    o.AddRange(new byte[] { 0x1b, 0x33, 24 });
    var has = new bool[w];
    for (int y0 = 0; y0 < h; y0 += 24) {
      for (int x = 0; x < w; x++) {
        has[x] = false;
        for (int k = 0; k < 24 && y0 + k < h; k++) if (ink[(y0 + k) * w + x] != 0) { has[x] = true; break; }
      }
      var runs = new List<int[]>();
      for (int x = 0; x < w; x++) {
        if (!has[x]) continue;
        if (runs.Count > 0 && (!skip || x - runs[runs.Count - 1][1] - 1 < 16)) runs[runs.Count - 1][1] = x;
        else runs.Add(new int[] { skip ? x : 0, x });
      }
      if (runs.Count == 0) { o.AddRange(new byte[] { 0x1b, 0x4a, (byte)Math.Min(24, h - y0) }); continue; }
      foreach (var r in runs) {
        int n = r[1] - r[0] + 1;
        var data = new byte[n * 3];
        for (int x = 0; x < n; x++)
          for (int k = 0; k < 3; k++) {
            int bt = 0;
            for (int b = 0; b < 8; b++) { int y = y0 + k * 8 + b; if (y < h && ink[y * w + r[0] + x] != 0) bt |= 0x80 >> b; }
            data[x * 3 + k] = (byte)bt;
          }
        Scrub(data);
        if (skip) o.AddRange(new byte[] { 0x1b, 0x24, (byte)(r[0] & 0xff), (byte)(r[0] >> 8) });
        o.AddRange(new byte[] { 0x1b, 0x2a, 33, (byte)(n & 0xff), (byte)(n >> 8) });
        o.AddRange(data);
      }
      o.Add(0x0a);
    }
    o.AddRange(new byte[] { 0x1b, 0x32 });
    return o.ToArray();
  }
  // GS v 0 래스터 — 128줄씩
  public static byte[] Raster(byte[] ink, int w, int h) {
    var o = new List<byte>();
    int bpr = w / 8;
    for (int top = 0; top < h; top += 128) {
      int rows = Math.Min(128, h - top);
      var band = new byte[bpr * rows];
      for (int y = 0; y < rows; y++)
        for (int x = 0; x < w; x++)
          if (ink[(top + y) * w + x] != 0) band[y * bpr + (x >> 3)] |= (byte)(0x80 >> (x & 7));
      Scrub(band);
      o.AddRange(new byte[] { 0x1d, 0x76, 0x30, 0, (byte)(bpr & 0xff), (byte)(bpr >> 8), (byte)(rows & 0xff), (byte)(rows >> 8) });
      o.AddRange(band);
    }
    return o.ToArray();
  }
}
'@

Report "AC'SCENT 영수증 프린터 진단 (2026-12-13 04:23) · 실행 $(Get-Date -Format 'yyyy-MM-dd HH:mm:ss')"

# ── 1) 앱 · 설정 · booth.log
Step '앱 · 영수증 설정'
$pkg = "$Dst\resources\app\package.json"
if (Test-Path $pkg) { Report "  앱 버전: $((Get-Content $pkg -Raw -Encoding UTF8 | ConvertFrom-Json).version)" }
else { Report "  앱이 없습니다($Dst) — 키오스크 설치 파일을 먼저 돌리세요" Yellow }
$cfgPath = "$Dst\config.json"
if (Test-Path $cfgPath) {
  try {
    $cfg = Get-Content $cfgPath -Raw -Encoding UTF8 | ConvertFrom-Json
    $keys = @($cfg.PSObject.Properties | Where-Object { $_.Name -like 'receipt*' } | ForEach-Object { "$($_.Name)=$($_.Value)" })
    if ($keys.Count) { Report "  config: $($keys -join ' · ')" } else { Report '  config: 영수증 설정 없음(기본값)' }
  } catch { Report "  config.json 을 읽지 못함: $($_.Exception.Message)" Yellow }
}
$cachePath = "$Dst\receipt-serial.json"
if (Test-Path $cachePath) { Report "  앱이 기억한 프린터: $((Get-Content $cachePath -Raw -Encoding UTF8).Trim())" }

Step 'booth.log — 영수증 · 프린터 · 버전 줄(최근 25)'
$logPath = "$Dst\booth.log"
if (Test-Path $logPath) {
  $lines = @(Get-Content $logPath -Encoding UTF8 -Tail 5000 | Where-Object { $_ -match '영수증|시리얼|프린터|앱 버전|앱 업데이트' } | Select-Object -Last 25)
  if ($lines.Count) { foreach ($l in $lines) { Report "  $l" } } else { Report '  (영수증 관련 줄 없음)' }
} else { Report '  booth.log 없음' }

# ── 2) 앱 끄기 · 포트 찾기
Step '키오스크 앱 잠시 끄기(COM 포트를 비우려고) — 끝나면 다시 켭니다'
$wasRunning = $false
foreach ($proc in @(Get-Process -ErrorAction SilentlyContinue | Where-Object { $_.ProcessName -eq [IO.Path]::GetFileNameWithoutExtension($ExeName) })) {
  $wasRunning = $true
  Stop-Process -Id $proc.Id -Force -ErrorAction SilentlyContinue
}
if ($wasRunning) { Start-Sleep -Seconds 2; Report '  껐습니다' } else { Report '  켜져 있지 않았습니다' }

function Probe($port, $baud) {
  $sp = New-Object IO.Ports.SerialPort $port, $baud, 'None', 8, 'One'
  $sp.Handshake = 'None'; $sp.ReadTimeout = 400; $sp.WriteTimeout = 400; $sp.DtrEnable = $true; $sp.RtsEnable = $true
  try { $sp.Open() } catch {
    $e = $_.Exception; if ($e.InnerException) { $e = $e.InnerException }
    $sp.Dispose()
    if ($e -is [UnauthorizedAccessException]) { return 'busy' }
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

Step 'COM 포트 · 속도마다 프린터 상태 요청(DLE EOT 1, 두 번 다 대답해야 인정)'
$names = @{}
try { Get-CimInstance Win32_PnPEntity -ErrorAction SilentlyContinue | ForEach-Object { if ($_.Name -match '\((COM\d+)\)') { $names[$Matches[1]] = $_.Name } } } catch {}
$ports = @([IO.Ports.SerialPort]::GetPortNames() | Sort-Object { [int]($_ -replace '\D', '') } -Unique)
$bauds = @(9600, 19200, 38400, 57600, 115200, 230400)
$hits = @()
if (-not $ports.Count) { Report '  COM 포트가 하나도 없습니다' Yellow }
foreach ($p in $ports) {
  $ans = @()
  foreach ($b in $bauds) {
    $r = Probe $p $b
    if ($r -is [string]) { $ans += '다른 프로그램이 쓰는 중'; break }
    if ($r -ge 0) { $ans += "${b}bps(상태 $r)"; $hits += [pscustomobject]@{ Port = $p; Baud = $b } }
  }
  Report "  · $p  $($names[$p])  →  $(if ($ans.Count) { $ans -join ', ' } else { '대답 없음' })"
}

$target = $null
if ($hits.Count) {
  $remembered = $null
  try { $remembered = (Get-Content $cachePath -Raw -Encoding UTF8 | ConvertFrom-Json).port } catch {}
  $onPort = @($hits | Where-Object { $_.Port -eq $remembered })
  if (-not $onPort.Count) { $onPort = @($hits | Where-Object { $_.Port -eq $hits[0].Port }) }
  $target = $onPort | Where-Object { $_.Baud -eq 115200 } | Select-Object -First 1
  if (-not $target) { $target = $onPort | Sort-Object Baud -Descending | Select-Object -First 1 }
}

# ── 3) 시험 인쇄
$results = @{}
if (-not $target) {
  Report '  프린터가 어느 포트 · 속도에서도 대답하지 않습니다 — 전원 · 용지 덮개를 확인하고 다시 돌려 주세요' Yellow
} else {
  $port = $target.Port; $baud = [int]$target.Baud
  $link = $baud / 10 / 1024
  Step "시험 인쇄 — $port · ${baud}bps (케이블 상한 약 $([math]::Round($link, 1))KB/s) · 네 장이 차례로 잘려 나옵니다"
  $h = if ($baud -lt 38400) { 240 } else { 480 }
  $ink = [AcsReceiptTest]::Ink(512, $h, 7)
  $imgB = [AcsReceiptTest]::Column($ink, 512, $h, $true)
  $imgD = [AcsReceiptTest]::Raster($ink, 512, $h)
  $ascii = [Text.Encoding]::ASCII
  $cp949 = $null
  try { $cp949 = [Text.Encoding]::GetEncoding(949) } catch {}

  $sp = New-Object IO.Ports.SerialPort $port, $baud, 'None', 8, 'One'
  $sp.Handshake = 'XOnXOff'
  $sp.WriteTimeout = 30000
  $sp.WriteBufferSize = 4096
  $sp.Open()

  function Send([byte[]]$bytes, [double]$kbps) {
    $sw = [Diagnostics.Stopwatch]::StartNew()
    if ($kbps -le 0) { $sp.Write($bytes, 0, $bytes.Length) }
    else {
      $slice = 256; $sliceMs = $slice / ($kbps * 1024) * 1000; $due = 0.0
      for ($o = 0; $o -lt $bytes.Length; $o += $slice) {
        $sp.Write($bytes, $o, [Math]::Min($slice, $bytes.Length - $o))
        $due = [Math]::Max($due, $sw.Elapsed.TotalMilliseconds - 50) + $sliceMs
        $wait = $due - $sw.Elapsed.TotalMilliseconds
        if ($wait -gt 1) { Start-Sleep -Milliseconds ([int]$wait) }
      }
    }
    $limit = [DateTime]::UtcNow.AddSeconds(120)
    while ($sp.BytesToWrite -gt 0 -and [DateTime]::UtcNow -lt $limit) { Start-Sleep -Milliseconds 5 }
    return $sw.Elapsed.TotalSeconds
  }
  function Label([string]$text) { [byte[]](@(0x1b, 0x40, 0x1b, 0x61, 0x00, 0x1d, 0x21, 0x01) + $ascii.GetBytes("$text`n") + @(0x1d, 0x21, 0x00)) }
  $cut = [byte[]](0x1b, 0x64, 0x07, 0x1d, 0x56, 0x42, 0x00)

  try {
    # [A] 글자
    $a = New-Object System.Collections.Generic.List[byte]
    $a.AddRange([byte[]](Label '[A] TEXT - printer font'))
    $a.AddRange($ascii.GetBytes("ACSCENT KIOSK  $port ${baud}bps`n"))
    if ($cp949) {
      $ko = "가나다라 마바사 오늘의 향 영수증 테스트"
      $a.AddRange($ascii.GetBytes("1) "))
      $a.AddRange($cp949.GetBytes("$ko`n"))
      $a.AddRange([byte[]](0x1c, 0x26))
      $a.AddRange($ascii.GetBytes("2) "))
      $a.AddRange($cp949.GetBytes("$ko`n"))
      $a.AddRange([byte[]](0x1c, 0x2e))
    }
    for ($i = 1; $i -le 8; $i++) { $a.AddRange($ascii.GetBytes("line $i  The quick brown fox jumps over the lazy dog`n")) }
    $a.AddRange($cut)
    $bytes = $a.ToArray(); $sec = Send $bytes 0
    $results['A'] = @($bytes.Length, $sec)
    Report ("  [A] 글자: {0} bytes · {1:N1}초" -f $bytes.Length, $sec)
    Start-Sleep -Milliseconds 1500

    $tests = @(
      @('B', '[B] IMAGE - app now (ESC* skip, 8KB/s)', $imgB, 8, '그림 · 지금 앱 방식(8KB/s)'),
      @('C', '[C] IMAGE - no limit (ESC* skip)', $imgB, 0, '그림 · 속도 제한 없이'),
      @('D', '[D] IMAGE - raster GS v 0, no limit', $imgD, 0, '그림 · 래스터 · 제한 없이')
    )
    foreach ($t in $tests) {
      [byte[]]$lab = Label $t[1]
      $sp.Write($lab, 0, $lab.Length)
      $sec = Send ([byte[]]$t[2]) ([double]$t[3])
      $sp.Write($cut, 0, $cut.Length)
      $n = ([byte[]]$t[2]).Length
      $results[$t[0]] = @($n, $sec)
      Report ("  [{0}] {1}: {2} bytes · {3:N1}초 · {4:N1}KB/s" -f $t[0], $t[4], $n, $sec, ($n / 1024 / [Math]::Max($sec, 0.001)))
      Start-Sleep -Milliseconds 2500
    }
  } catch {
    Report "  시험 인쇄 중 오류: $($_.Exception.Message)" Yellow
  } finally {
    try { Start-Sleep -Milliseconds 500; $sp.Close() } catch {}
    $sp.Dispose()
  }

  # ── 판정
  Step '판정'
  if ($baud -lt 115200) {
    Report ("  프린터 통신 속도가 {0}bps — 115200 의 1/{1} 입니다. 프린터 설정을 115200 으로 바꾸면 그만큼 빨라집니다(고장 아님)." -f $baud, [math]::Round(115200 / $baud)) Yellow
  }
  if ($results.ContainsKey('C')) {
    $rc = $results['C'][0] / 1024 / [Math]::Max($results['C'][1], 0.001)
    if ($rc -ge 0.8 * $link) {
      Report ("  제한 없이 보내면 {0:N1}KB/s — 케이블 상한({1:N1})만큼 받아 줍니다. 프린터는 정상이고, 느린 건 영수증 전체를 그림으로 케이블에 보내는 양 때문입니다." -f $rc, $link)
    } else {
      Report ("  제한 없이 보내도 {0:N1}KB/s — 케이블 상한({1:N1})보다 한참 낮습니다. 프린터가 쉬어 가며 받는 것(인쇄 속도 한계)입니다." -f $rc, $link) Yellow
    }
    $rb = $results['B'][0] / 1024 / [Math]::Max($results['B'][1], 0.001)
    Report ("  실제 영수증(약 58KB)으로 치면: 지금 앱 방식 ≈ {0:N0}초 · 제한 없이 ≈ {1:N0}초" -f (58 / [Math]::Max($rb, 0.01)), (58 / [Math]::Max($rc, 0.01)))
  }
  Report '  종이 네 장을 보고 알려 주세요: [A] 1) · 2) 중 한글이 제대로 나온 줄 · [C] [D] 그림이 깨지거나 끊기지 않았는지 · 각 장이 나오는 체감 속도'
}

# ── 4) 결과 저장 · 앱 다시 켜기
$outFile = "$Dst\printer-test.txt"
try {
  if (-not (Test-Path $Dst)) { $outFile = Join-Path $env:TEMP 'acscent-printer-test.txt' }
  [IO.File]::WriteAllText($outFile, ($report -join "`r`n"), (New-Object Text.UTF8Encoding $true))
} catch {}
$copied = $false
try { Set-Clipboard -Value ($report -join "`r`n"); $copied = $true } catch {}
if ($wasRunning -and (Test-Path "$Dst\$ExeName")) {
  Start-Process -FilePath "$Dst\$ExeName" -WorkingDirectory $Dst
  Write-Host ''
  Write-Host '  키오스크 앱을 다시 켰습니다' -ForegroundColor Green
}
Write-Host ''
if ($copied) { Write-Host '  결과를 복사했습니다 — 대화창에 붙여 넣기(Ctrl+V) 해 주세요.' -ForegroundColor Green }
Write-Host "  결과 파일: $outFile"

} catch {
  Write-Host ''
  Write-Host "  진단 실패: $($_.Exception.Message)" -ForegroundColor Red
  Write-Host '  이 창을 사진으로 찍어 보내 주세요.'
}
