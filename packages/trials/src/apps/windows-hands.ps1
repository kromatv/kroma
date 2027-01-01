$ErrorActionPreference = 'Stop'
$apps = 'kroma-desktop', 'KROMA'
$welcome = 'wslsettings'
$programs = 'Programs\KROMA\KROMA.exe', 'KROMA\kroma-desktop.exe'
$kept = 'tv.kroma.desktop', 'tv.kroma.app'
$errors = Join-Path $PSScriptRoot 'app.log'
$arrows = 0x25..0x28
$extended = 1
$released = 2
$maximized = 3
$restored = 9

Add-Type -AssemblyName System.Windows.Forms, System.Drawing
Add-Type @'
using System;
using System.Runtime.InteropServices;
public static class Desk {
  [DllImport("user32.dll")] public static extern void keybd_event(byte key, byte scan, uint flags, UIntPtr extra);
  [DllImport("user32.dll")] public static extern uint MapVirtualKey(uint key, uint how);
  [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr window);
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr window, int how);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr window, int x, int y, int width, int height, bool draw);
  [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
}
'@
[void][Desk]::SetProcessDPIAware()

function Find-Window {
  Get-Process $apps -ErrorAction SilentlyContinue | Where-Object MainWindowHandle -ne 0 | Select-Object -First 1
}

function Find-Program {
  $programs | ForEach-Object { Join-Path $env:LOCALAPPDATA $_ } | Where-Object { Test-Path $_ } | Select-Object -First 1
}

function Clear-Desk {
  Get-Process $welcome -ErrorAction SilentlyContinue | Stop-Process -Force
}

function Show-Whole {
  $window = (Find-Window).MainWindowHandle
  [void][Desk]::ShowWindow($window, $maximized)
  [void][Desk]::SetForegroundWindow($window)
}

function Open-App {
  Clear-Desk
  Start-Process (Find-Program) -RedirectStandardError $errors
  for ($look = 0; $look -lt 120 -and -not (Find-Window); $look++) { Start-Sleep -Milliseconds 500 }
  Show-Whole
  Start-Sleep -Seconds 3
  Show-Whole
}

function Set-Shape([string] $shape) {
  $window = (Find-Window).MainWindowHandle
  if ($shape -eq 'whole') {
    [void][Desk]::ShowWindow($window, $maximized)
  } else {
    [void][Desk]::ShowWindow($window, $restored)
    [void][Desk]::MoveWindow($window, 200, 120, 1280, 800, $true)
  }
  Start-Sleep -Milliseconds 700
}

function Close-App {
  Get-Process $apps -ErrorAction SilentlyContinue | Stop-Process -Force
  Start-Sleep -Seconds 2
}

function Install-App([string] $setup) {
  Close-App
  Start-Process $setup -ArgumentList '/S' -Wait
}

function Clear-App {
  Close-App
  foreach ($root in $env:LOCALAPPDATA, $env:APPDATA) {
    $kept | ForEach-Object { Remove-Item (Join-Path $root $_) -Recurse -Force -ErrorAction SilentlyContinue }
  }
}

function Press-Key([byte] $key) {
  $place = [byte] [Desk]::MapVirtualKey($key, 0)
  $kind = if ($arrows -contains $key) { $extended } else { 0 }
  [Desk]::keybd_event($key, $place, $kind, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 30
  [Desk]::keybd_event($key, $place, $kind -bor $released, [UIntPtr]::Zero)
  Start-Sleep -Milliseconds 60
}

function Save-Screen([string] $file) {
  Clear-Desk
  $size = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds.Size
  $picture = New-Object System.Drawing.Bitmap $size.Width, $size.Height
  $canvas = [System.Drawing.Graphics]::FromImage($picture)
  $canvas.CopyFromScreen(0, 0, 0, 0, $size)
  $picture.Save($file, [System.Drawing.Imaging.ImageFormat]::Png)
  $canvas.Dispose()
  $picture.Dispose()
}

function Get-Crashes {
  $since = (Get-Process -Id $PID).StartTime
  $found = Get-WinEvent -FilterHashtable @{ LogName = 'Application'; Level = 2; StartTime = $since } -ErrorAction SilentlyContinue
  @($found | Where-Object Message -match ($apps -join '|') | ForEach-Object { $_.Message -replace '\s+', ' ' }) -join '; '
}

while ($null -ne ($line = [Console]::In.ReadLine())) {
  $verb, $rest = $line -split "`t", 2
  $answer = ''
  try {
    switch ($verb) {
      'open' { Open-App }
      'close' { Close-App }
      'install' { Install-App $rest }
      'forget' { Clear-App }
      'shape' { Set-Shape $rest }
      'press' { Press-Key ([byte] $rest) }
      'type' { [System.Windows.Forms.SendKeys]::SendWait($rest) }
      'picture' { Save-Screen $rest }
      'crashes' { $answer = Get-Crashes }
    }
    [Console]::Out.WriteLine("ok`t$answer")
  } catch {
    [Console]::Out.WriteLine("failed`t$verb $($_.Exception.Message -replace '\s+', ' ')")
  }
}
