# DNP 사진 프린터(DS620 · DS-RX1 등)에 남은 인화 장수를 묻는다(2026-12-24 JIMFFLEX 데스크 → 2026-12-29 일반 포토부스 관리자 창, 사용자 「프린터랑 소통해서 인화 장수가 몇 장 남았는지」).
# 윈도우가 USB 프린터에 붙이는 기본 장치(usbprint.sys) 길을 파일처럼 열어 DNP 명령을 쓰고 대답을 읽는다 — usb-print.ps1 과 같은 길.
#   명령: ESC P + 이름(6) + 값(16) + 길이(8) = 32바이트. 대답: 앞 8자리가 길이, 뒤가 내용.
#   INFO MQTY → "MQTY0312"(남은 장수) · INFO MQTY_DEFAULT → "MQTD0400"(새 롤 장수) — ~/Developer/ds620-tester 와 같은 명령.
#   INFO MEDIA → 들어 있는 롤 종류(300 6x4 · 310 6x8 …, 2026-12-30 사용자 「기기에 들어가 있는 걸 기준으로」)
#   powershell -File dnp-media.ps1   →  "media|<남은 장수>|<새 롤 장수, 모르면 -1>|<롤 종류 코드, 모르면 -1>|<장치 길>" · 프린터가 없으면 "none|<보인 USB 인쇄 장치 · DNP 장치>" · 대답이 없으면 "fail|<이유>"
# 인쇄 중에는 부르지 않는다(main.js 가 photoPrinting · 마지막 인쇄 시각으로 막는다). 프린터가 대답하지 않으면 4초 뒤 끊는다.
# C# 은 윈도우 PowerShell 5.1 이 컴파일한다 — C# 5 문법까지만.
param([int]$TimeoutMs = 4000)
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
public static class AcscentDnp {
  static readonly IntPtr INVALID = new IntPtr(-1);
  const uint GENERIC_READ = 0x80000000, GENERIC_WRITE = 0x40000000;

  [StructLayout(LayoutKind.Sequential)]
  struct InterfaceData { public int cbSize; public Guid guid; public int flags; public IntPtr reserved; }

  [DllImport("setupapi.dll", EntryPoint = "SetupDiGetClassDevsW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern IntPtr GetClassDevs(ref Guid guid, IntPtr enumerator, IntPtr hwnd, int flags);
  [DllImport("setupapi.dll", EntryPoint = "SetupDiEnumDeviceInterfaces", SetLastError = true)]
  static extern bool EnumInterfaces(IntPtr set, IntPtr dev, ref Guid guid, int index, ref InterfaceData data);
  [DllImport("setupapi.dll", EntryPoint = "SetupDiGetDeviceInterfaceDetailW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern bool GetDetail(IntPtr set, ref InterfaceData data, IntPtr detail, int size, out int required, IntPtr devInfo);
  [DllImport("setupapi.dll", EntryPoint = "SetupDiDestroyDeviceInfoList")]
  static extern bool DestroyList(IntPtr set);
  [DllImport("kernel32.dll", EntryPoint = "CreateFileW", SetLastError = true, CharSet = CharSet.Unicode)]
  static extern IntPtr CreateFile(string name, uint access, uint share, IntPtr security, uint disposition, uint flags, IntPtr template);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool CloseHandle(IntPtr h);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool WriteFile(IntPtr h, byte[] buf, int count, out int written, IntPtr overlapped);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool ReadFile(IntPtr h, byte[] buf, int count, out int read, IntPtr overlapped);
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool CancelIoEx(IntPtr h, IntPtr overlapped);

  /** 이번에 본 USB 인쇄 장치(vid_xxxx&pid_xxxx) — 못 찾았을 때 이유에 쓴다 */
  public static List<string> Seen = new List<string>();
  /** 마지막으로 실패한 까닭(쓰기 · 읽기 · 시간 초과) */
  public static string LastWhy = "";

  /** 꽂혀 있는 USB 인쇄 장치 중 DNP(1452:*) · Citizen(1343:*) — DS620 은 1452:8b01 이지만 DS620A · 펌웨어에 따라 달라 제조사로만 고른다(2026-12-24) */
  public static string[] Paths() {
    var guid = new Guid("28d78fad-5a12-11d1-ae5b-0000f803a8c2");
    var found = new List<string>();
    IntPtr set = GetClassDevs(ref guid, IntPtr.Zero, IntPtr.Zero, 0x12); // PRESENT | DEVICEINTERFACE
    if (set == INVALID) return found.ToArray();
    try {
      for (int i = 0; ; i++) {
        var data = new InterfaceData();
        data.cbSize = Marshal.SizeOf(typeof(InterfaceData));
        if (!EnumInterfaces(set, IntPtr.Zero, ref guid, i, ref data)) break;
        int need;
        GetDetail(set, ref data, IntPtr.Zero, 0, out need, IntPtr.Zero);
        if (need <= 0) continue;
        IntPtr detail = Marshal.AllocHGlobal(need);
        try {
          Marshal.WriteInt32(detail, IntPtr.Size == 8 ? 8 : 6);
          int got;
          if (GetDetail(set, ref data, detail, need, out got, IntPtr.Zero)) {
            string p = Marshal.PtrToStringUni(new IntPtr(detail.ToInt64() + 4));
            string l = p.ToLowerInvariant();
            int v = l.IndexOf("vid_");
            Seen.Add(v >= 0 ? l.Substring(v, Math.Min(17, l.Length - v)) : l);
            if (l.Contains("vid_1452&") || l.Contains("vid_1343&")) found.Add(p);
          }
        } finally { Marshal.FreeHGlobal(detail); }
      }
    } finally { DestroyList(set); }
    return found.ToArray();
  }

  static byte[] Command(string a1, string a2) {
    var d = new byte[32];
    for (int i = 0; i < 32; i++) d[i] = 0x20;
    d[0] = 0x1b; d[1] = 0x50;
    var b1 = Encoding.ASCII.GetBytes(a1); Buffer.BlockCopy(b1, 0, d, 2, Math.Min(6, b1.Length));
    var b2 = Encoding.ASCII.GetBytes(a2); Buffer.BlockCopy(b2, 0, d, 8, Math.Min(16, b2.Length));
    return d;
  }

  /** 한 명령의 대답(내용) — 못 받으면 null. 읽기가 안 끝나는 일이 있어 다른 스레드에서 하고 끊는다 */
  public static string Ask(IntPtr h, string a1, string a2, int timeoutMs) {
    string result = null;
    bool stop = false;
    var worker = new Thread(delegate() {
      int n;
      var cmd = Command(a1, a2);
      if (!WriteFile(h, cmd, cmd.Length, out n, IntPtr.Zero) || n != cmd.Length) { LastWhy = "명령 보내기 실패(" + Marshal.GetLastWin32Error() + ")"; return; }
      var got = new List<byte>();
      var buf = new byte[512];
      int want = -1;
      while (!Volatile.Read(ref stop)) {
        if (!ReadFile(h, buf, buf.Length, out n, IntPtr.Zero)) { LastWhy = "대답 읽기 실패(" + Marshal.GetLastWin32Error() + ")"; return; }
        for (int i = 0; i < n; i++) got.Add(buf[i]);
        if (n == 0) { Thread.Sleep(20); continue; }
        if (want < 0 && got.Count >= 8) {
          int len;
          if (!int.TryParse(Encoding.ASCII.GetString(got.ToArray(), 0, 8).Trim(), out len) || len < 0 || len > 4096) { LastWhy = "알 수 없는 대답"; return; }
          want = 8 + len;
        }
        if (want >= 0 && got.Count >= want) {
          var body = got.GetRange(8, want - 8).ToArray();
          result = Encoding.ASCII.GetString(body).Split('\r', '\0')[0].Trim();
          return;
        }
      }
    });
    worker.IsBackground = true;
    worker.Start();
    if (!worker.Join(timeoutMs)) {
      LastWhy = "프린터가 " + (timeoutMs / 1000) + "초 안에 대답하지 않음";
      Volatile.Write(ref stop, true);
      CancelIoEx(h, IntPtr.Zero);
      worker.Join(500);
    }
    return result;
  }

  /** "MQTY0312" → 312 (앞 글자 4개 뒤 숫자) */
  public static int Number(string s) {
    if (s == null || s.Length <= 4) return -1;
    var digits = new StringBuilder();
    foreach (char c in s.Substring(4).TrimStart(' ')) { if (char.IsDigit(c)) digits.Append(c); else break; }
    int v;
    return int.TryParse(digits.ToString(), out v) ? v : -1;
  }

  /** "MDA 310  " → 310 (앞 4글자 뒤 세 자리, 무광 끝자리 뗌). 못 읽으면 -1 */
  public static int MediaCode(string s) {
    if (s == null || s.Length < 7) return -1;
    int v;
    return int.TryParse(s.Substring(4, 3), out v) ? (v & ~1) : -1;
  }

  public static string Media(int timeoutMs) {
    var paths = Paths();
    if (paths.Length == 0) return "none|USB 인쇄 장치 " + (Seen.Count == 0 ? "없음" : string.Join(" ", Seen.ToArray()));
    string last = "대답 없음";
    foreach (var p in paths) {
      IntPtr h = CreateFile(p, GENERIC_READ | GENERIC_WRITE, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); // 함께 쓰기 · OPEN_EXISTING
      if (h == INVALID) { int code = Marshal.GetLastWin32Error(); last = "프린터 열기 실패(" + code + ") " + new Win32Exception(code).Message.Trim() + (code == 32 || code == 5 ? " — 다른 프로그램(DNP 상태 모니터 등)이 프린터를 쓰는 중일 수 있어요" : ""); continue; }
      try {
        LastWhy = "";
        string ans = Ask(h, "INFO", "MQTY", timeoutMs);
        int left = Number(ans);
        if (left < 0) { last = "남은 장수 대답 없음" + (LastWhy != "" ? " — " + LastWhy : ans != null ? " — 대답 " + ans : ""); continue; }
        int full = Number(Ask(h, "INFO", "MQTY_DEFAULT", timeoutMs));
        // 들어 있는 롤 — "MDA 310" 처럼 앞 4글자 뒤 세 자리, 끝자리는 무광 표시라 뗀다(300 6x4 · 310 6x8 · 400 6x9 · 200 5x3.5 · 210 5x7, ds620-tester 와 같음). 모르면 -1
        int media = MediaCode(Ask(h, "INFO", "MEDIA", timeoutMs));
        return "media|" + left + "|" + full + "|" + media + "|" + p.Replace("|", "/");
      } finally { CloseHandle(h); }
    }
    return "fail|" + last.Replace("|", "/");
  }
}
'@

$r = [AcscentDnp]::Media($TimeoutMs)
# 못 찾았으면 윈도우 장치 목록에서 DNP · Citizen 을 찾아 어떤 장치로 잡혔는지 덧붙인다(드라이버가 usbprint 가 아닐 때)
if ($r.StartsWith('none')) {
  try {
    $pnp = @(Get-CimInstance Win32_PnPEntity | Where-Object { $_.DeviceID -match 'VID_1452|VID_1343' } | ForEach-Object { "$($_.Name) [$($_.PNPClass) · $($_.Service) · $($_.Status)]" })
    $r += ' / DNP 장치 ' + $(if ($pnp.Count) { $pnp -join ', ' } else { '없음(USB 연결 · 전원 확인)' })
  } catch {}
}
Write-Output ($r -replace "`r|`n", ' ')
exit 0
