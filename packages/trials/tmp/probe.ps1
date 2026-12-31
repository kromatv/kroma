param([string] $out)
$ErrorActionPreference = 'Continue'
Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System;
using System.Text;
using System.Runtime.InteropServices;
public static class Look {
  public delegate bool Each(IntPtr w, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumWindows(Each e, IntPtr l);
  [DllImport("user32.dll")] public static extern bool EnumChildWindows(IntPtr p, Each e, IntPtr l);
  [DllImport("user32.dll")] public static extern int GetClassName(IntPtr w, StringBuilder s, int n);
  [DllImport("user32.dll")] public static extern int GetWindowLong(IntPtr w, int i);
  [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr w, out uint p);
  [DllImport("user32.dll")] public static extern bool GetLayeredWindowAttributes(IntPtr w, out uint key, out byte a, out uint f);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr w, int how);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
  public static void Say(IntPtr w, string pad) {
    var s = new StringBuilder(200); GetClassName(w, s, 200); uint p; GetWindowThreadProcessId(w, out p);
    int ex = GetWindowLong(w, -20); uint key; byte a; uint f; bool l = GetLayeredWindowAttributes(w, out key, out a, out f);
    Console.WriteLine(pad + s + " pid=" + p + " style=" + GetWindowLong(w, -16).ToString("x") + " ex=" + ex.ToString("x") + (l ? " LAYERED key=" + key.ToString("x") + " alpha=" + a + " flags=" + f : ""));
  }
  public static void All(uint[] pids) {
    EnumWindows((w, l) => { uint p; GetWindowThreadProcessId(w, out p); if (Array.IndexOf(pids, p) >= 0) { Say(w, ""); EnumChildWindows(w, (c, m) => { Say(c, "    "); return true; }, IntPtr.Zero); } return true; }, IntPtr.Zero);
  }
}
'@
[void][Look]::SetProcessDPIAware()
function Shoot($name) {
  $size = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Size
  $p = New-Object System.Drawing.Bitmap $size.Width, $size.Height
  $c = [System.Drawing.Graphics]::FromImage($p); $c.CopyFromScreen(0, 0, 0, 0, $size)
  $p.Save("$out\$name.png"); $c.Dispose(); $p.Dispose()
}
function Launch($name) {
  Get-Process kroma-desktop, msedgewebview2 -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep 2
  Start-Process "$env:LOCALAPPDATA\KROMA\kroma-desktop.exe"
  Start-Sleep 25
  $app = Get-Process kroma-desktop | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
  [void][Look]::ShowWindow($app.MainWindowHandle, 3)
  Start-Sleep 5
  "== $name"
  [Look]::All([uint32[]] @((Get-Process kroma-desktop, msedgewebview2).Id))
  Shoot $name
}
Get-CimInstance Win32_VideoController | Format-List Name, DriverVersion, CurrentBitsPerPixel | Out-String
$cells = foreach ($r in 11..15) { foreach ($g in 9..13) { foreach ($b in 10..14) { "<i style='background:rgb($r,$g,$b)'></i>" } } }
"<style>body{margin:0;background:#fff}i{display:inline-block;width:40px;height:40px;margin:2px}</style>$($cells -join '')" | Set-Content "$out\cells.html"
Start-Process msedge "--no-first-run --kiosk file:///$($out -replace '\\','/')/cells.html"
Start-Sleep 12
Shoot 'edge'
Get-Process msedge -ErrorAction SilentlyContinue | Stop-Process -Force
Launch 'plain'
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--disable-gpu --disable-gpu-compositing'
Launch 'no-gpu'
$env:WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS = '--disable-direct-composition'
Launch 'no-dcomp'
