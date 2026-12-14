# USB 로 꽂힌 영수증(감열) 프린터 — 윈도우 프린터 등록 · 제조사 드라이버 · 관리자 권한 없이 USB 인쇄 장치(usbprint.sys)에 바로 쓴다.
# 윈도우는 USB 프린터를 꽂으면 기본 드라이버 usbprint 를 스스로 붙이고, 그 장치 길(\\?\usb#vid_…#{28d78fad-…})은 파일처럼 열어 쓸 수 있다.
#   powershell -File usb-print.ps1 -List                     장치마다 "dev|<길>|<상태 바이트, 대답 없으면 -1>|<IEEE-1284 이름표>" , 끝에 "done|<개수>"
#   powershell -File usb-print.ps1 -Path "<길>" -File <.bin> [-Kbps 8]   다 보내면 "sent|<바이트>", 안 되면 "fail|<보낸 바이트>|<이유>"
# -Kbps = 1초에 보낼 양(KB, 0 = 제한 없음). USB 로 한꺼번에 부으면 쉬지 않고 달궈져 획이 뭉친다(2026-12-13 실기) — 고르게 흘린다.
# 앞줄이 겹쳐 찍히던 것은 속도가 아니라 빈칸 건너뛰기(ESC $) 때문으로 보여 main.js 가 USB 에는 쓰지 않는다(1.2.3).
# C# 은 윈도우 PowerShell 5.1 이 컴파일한다 — C# 5 문법까지만($"" · out var 금지).
param(
  [switch]$List,
  [string]$Path = '',
  [string]$File = '',
  [double]$Kbps = 0
)
$ErrorActionPreference = 'Stop'
try { [Console]::OutputEncoding = [Text.Encoding]::UTF8 } catch {}

Add-Type -TypeDefinition @'
using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
/** 벽시계 기준으로 고르게 — 밀렸으면 따라잡느라 몰아 보내지 않게 50ms 앞까지만 당긴다(main.js sendSerial 과 같은 셈) */
public class AcscentPacer {
  readonly System.Diagnostics.Stopwatch clock = System.Diagnostics.Stopwatch.StartNew();
  readonly double msPerByte;
  double due;
  public AcscentPacer(double kbps) { msPerByte = kbps > 0 ? 1000.0 / (kbps * 1024) : 0; }
  public void After(int bytes) {
    if (msPerByte <= 0) return;
    due = Math.Max(due, clock.Elapsed.TotalMilliseconds - 50) + bytes * msPerByte;
    double wait = due - clock.Elapsed.TotalMilliseconds;
    if (wait > 1) Thread.Sleep((int)wait);
  }
}
public static class AcscentUsbPrinter {
  static readonly IntPtr INVALID = new IntPtr(-1);
  const uint GENERIC_READ = 0x80000000, GENERIC_WRITE = 0x40000000;
  const uint IOCTL_USBPRINT_GET_1284_ID = 0x220034;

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
  [DllImport("kernel32.dll", SetLastError = true)]
  static extern bool DeviceIoControl(IntPtr h, uint code, IntPtr inBuf, int inSize, byte[] outBuf, int outSize, out int returned, IntPtr overlapped);

  static IntPtr Open(string path, uint access) { return CreateFile(path, access, 3, IntPtr.Zero, 3, 0, IntPtr.Zero); } // 함께 쓰기 · OPEN_EXISTING

  /** 지금 꽂혀 있는 USB 인쇄 장치의 길 */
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
          Marshal.WriteInt32(detail, IntPtr.Size == 8 ? 8 : 6); // 구조체 크기(길 글자 제외)
          int got;
          if (GetDetail(set, ref data, detail, need, out got, IntPtr.Zero)) found.Add(Marshal.PtrToStringUni(new IntPtr(detail.ToInt64() + 4)));
        } finally { Marshal.FreeHGlobal(detail); }
      }
    } finally { DestroyList(set); }
    return found.ToArray();
  }

  /** 프린터가 스스로 말하는 이름표 — "MFG:…;MDL:…;CMD:ESC/POS;" */
  public static string Id1284(string path) {
    IntPtr h = Open(path, GENERIC_READ | GENERIC_WRITE);
    if (h == INVALID) return "";
    try {
      var buf = new byte[1024]; int n;
      if (!DeviceIoControl(h, IOCTL_USBPRINT_GET_1284_ID, IntPtr.Zero, 0, buf, buf.Length, out n, IntPtr.Zero) || n <= 2) return "";
      return Encoding.ASCII.GetString(buf, 2, n - 2).Replace("\0", "").Replace("|", "/").Replace("\r", " ").Replace("\n", " ").Trim();
    } finally { CloseHandle(h); }
  }

  /** ESC/POS 상태 요청(DLE EOT 1) — 영수증 프린터면 상태 바이트, 아니면 -1. 읽기가 안 끝나는 장치가 있어 다른 스레드에서 하고 끊는다 */
  public static int Status(string path, int timeoutMs) {
    IntPtr h = Open(path, GENERIC_READ | GENERIC_WRITE);
    if (h == INVALID) return -1;
    int result = -1;
    bool stop = false;
    var worker = new Thread(delegate() {
      int n;
      if (!WriteFile(h, new byte[] { 0x10, 0x04, 0x01 }, 3, out n, IntPtr.Zero)) return;
      var buf = new byte[64];
      while (!Volatile.Read(ref stop)) {
        if (!ReadFile(h, buf, buf.Length, out n, IntPtr.Zero)) return;
        for (int i = 0; i < n; i++) if ((buf[i] & 0x93) == 0x12) { result = buf[i]; return; }
        if (n == 0) Thread.Sleep(20);
      }
    });
    worker.IsBackground = true;
    worker.Start();
    if (!worker.Join(timeoutMs)) {
      Volatile.Write(ref stop, true);
      CancelIoEx(h, IntPtr.Zero);
      if (!worker.Join(500)) return -1; // 손잡이는 프로세스가 끝날 때 닫힌다
    }
    CloseHandle(h);
    return result;
  }

  /** 다 보내면 "sent|n", 안 되면 "fail|보낸 만큼|이유" */
  public static string Send(string path, byte[] bytes, double kbps) {
    IntPtr h = Open(path, GENERIC_WRITE);
    if (h == INVALID) return "fail|0|" + Reason();
    int off = 0;
    int slice = kbps > 0 ? 256 : 4096;
    var pacer = new AcscentPacer(kbps);
    try {
      while (off < bytes.Length) {
        var part = new byte[Math.Min(slice, bytes.Length - off)];
        Buffer.BlockCopy(bytes, off, part, 0, part.Length);
        int n;
        if (!WriteFile(h, part, part.Length, out n, IntPtr.Zero)) return "fail|" + off + "|" + Reason();
        if (n <= 0) return "fail|" + off + "|프린터가 받지 않음";
        off += n;
        pacer.After(n);
      }
      return "sent|" + off;
    } finally { CloseHandle(h); }
  }
  static string Reason() { int code = Marshal.GetLastWin32Error(); return new Win32Exception(code).Message.Trim() + " (" + code + ")"; }
}
'@

if ($List) {
  $paths = @([AcscentUsbPrinter]::Paths())
  foreach ($p in $paths) {
    $id = [AcscentUsbPrinter]::Id1284($p)
    # 사진 · 사무용 프린터에는 상태 요청을 보내지 않는다
    $status = -1
    if ($id -notmatch '(?i)ESCPR|ESC/P-?R|PCL|PJL|POSTSCRIPT|BJL|BJRASTER|PWG|URF|DNP|CITIZEN SYSTEMS;.*CX|PHOTO') { $status = [AcscentUsbPrinter]::Status($p, 900) }
    Write-Output "dev|$p|$status|$id"
  }
  Write-Output "done|$($paths.Count)"
  exit 0
}
if (-not $Path -or -not $File) { throw '-List 또는 -Path 와 -File 이 필요합니다' }
Write-Output ([AcscentUsbPrinter]::Send($Path, [IO.File]::ReadAllBytes($File), $Kbps))
exit 0
