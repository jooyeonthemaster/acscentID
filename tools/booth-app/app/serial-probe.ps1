# 시리얼(COM) 영수증 프린터 찾기 — 포트 · 속도마다 ESC/POS 상태 요청(DLE EOT 1 = 10 04 01, 3바이트)을 보내고
# 프린터 상태 바이트(비트 0x93 이 0x12)로 대답하는 곳을 찾는다. 카드 단말기 등 다른 장치는 대답하지 않는다.
#   powershell -File serial-probe.ps1 [-Ports COM1,COM3] [-Bauds 115200,9600]
#   출력: 포트마다 "port|COM1|<설명>", 찾으면 "found|COM1|115200|<상태>" 한 줄 뒤 끝. 못 열면 "busy|COM3|<이유>"
#   main.js(키오스크 영수증 프린터)와 설치 파일이 같이 쓴다.
param(
  [string[]]$Ports = @(),
  [int[]]$Bauds = @(115200, 9600, 38400, 19200, 57600),
  [int]$TimeoutMs = 500
)
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

$names = @{}
try {
  Get-CimInstance Win32_PnPEntity -ErrorAction SilentlyContinue | Where-Object { $_.Name -match '\((COM\d+)\)' } | ForEach-Object {
    if ($_.Name -match '\((COM\d+)\)') { $names[$Matches[1]] = $_.Name }
  }
} catch {}
if (-not $Ports -or $Ports.Count -eq 0) {
  $Ports = [IO.Ports.SerialPort]::GetPortNames() | Sort-Object { [int]($_ -replace '\D', '') } -Unique
}
foreach ($p in $Ports) { Write-Output "port|$p|$($names[$p])" }

foreach ($p in $Ports) {
  foreach ($b in $Bauds) {
    $sp = New-Object IO.Ports.SerialPort $p, $b, 'None', 8, 'One'
    $sp.Handshake = 'None'
    $sp.ReadTimeout = $TimeoutMs
    $sp.WriteTimeout = $TimeoutMs
    $sp.DtrEnable = $true
    $sp.RtsEnable = $true
    try {
      $sp.Open()
    } catch {
      Write-Output "busy|$p|$($_.Exception.Message)"
      break
    }
    try {
      $sp.DiscardInBuffer()
      $sp.Write([byte[]](0x10, 0x04, 0x01), 0, 3)
      $deadline = [DateTime]::UtcNow.AddMilliseconds($TimeoutMs)
      $got = -1
      while ([DateTime]::UtcNow -lt $deadline) {
        if ($sp.BytesToRead -gt 0) {
          $x = $sp.ReadByte()
          if (($x -band 0x93) -eq 0x12) { $got = $x; break }
        } else {
          Start-Sleep -Milliseconds 20
        }
      }
      if ($got -ge 0) {
        Write-Output "found|$p|$b|$got"
        exit 0
      }
    } catch {
    } finally {
      try { $sp.Close() } catch {}
      $sp.Dispose()
    }
  }
}
Write-Output 'none'
