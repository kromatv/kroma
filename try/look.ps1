<#
Opens the installer and the package of an app as a person does: waits for the window the app draws,
takes its picture, installs with Enter, opens the app with Enter, and removes it. Then installs the
package as a company does, with no window. Fails when a window does not open, or when the app is not
there after it or still there once it is removed.

  check-windows-installers.ps1 <setup.exe> <package.msi> <app id> <title> <directory of the pictures>
#>
param(
  [Parameter(Mandatory)] [string] $Installer,
  [Parameter(Mandatory)] [string] $Package,
  [Parameter(Mandatory)] [string] $AppId,
  [Parameter(Mandatory)] [string] $Title,
  [Parameter(Mandatory)] [string] $Pictures
)
$ErrorActionPreference = 'Stop'
Set-StrictMode -Version Latest
Add-Type -AssemblyName System.Drawing, System.Windows.Forms
Add-Type -Namespace Win32 -Name User32 -MemberDefinition '[DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();'

$Installer = Resolve-Path $Installer
$Package = Resolve-Path $Package
$Pictures = Resolve-Path $Pictures
$program = "$($Title -replace ' ', '-').exe"
$perUser = Join-Path $env:LOCALAPPDATA "Programs\$Title\$program"
$perMachine = Join-Path $env:ProgramFiles "$Title\$program"

function Save-Screen([string] $Name) {
  $screen = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
  $image = [System.Drawing.Bitmap]::new($screen.Width, $screen.Height)
  $graphics = [System.Drawing.Graphics]::FromImage($image)
  $graphics.CopyFromScreen($screen.Location, [System.Drawing.Point]::Empty, $screen.Size)
  $image.Save((Join-Path $Pictures "$Name.png"), [System.Drawing.Imaging.ImageFormat]::Png)
  $graphics.Dispose()
  $image.Dispose()
}

function Wait-Until([scriptblock] $Condition, [int] $Seconds, [string] $Problem) {
  for ($i = 0; -not (& $Condition); $i++) {
    if ($i -eq 10 * $Seconds) {
      Save-Screen 'problem'
      Get-ChildItem (Join-Path $env:LOCALAPPDATA "$AppId\logs") -Recurse -File -ErrorAction Ignore | Get-Content
      throw $Problem
    }
    Start-Sleep -Milliseconds 100
  }
}

function Get-AppWindow {
  Get-Process | Where-Object { $_.MainWindowTitle -eq $Title -and $_.ProcessName -ne 'msiexec' }
}

function Send-Enter {
  $window = Get-AppWindow | Select-Object -First 1
  [void] (New-Object -ComObject WScript.Shell).AppActivate($window.Id)
  Start-Sleep -Milliseconds 500
  [System.Windows.Forms.SendKeys]::SendWait('{ENTER}')
}

function Install-WithWindow([string] $Name, [string] $File, [hashtable] $Arguments, [string] $Installed) {
  $clock = [System.Diagnostics.Stopwatch]::StartNew()
  $setup = Start-Process $File @Arguments -PassThru
  Wait-Until { Get-AppWindow } 60 "$Name showed no window."
  Write-Output "$Name showed its window after $($clock.ElapsedMilliseconds) ms"
  Start-Sleep -Seconds 3
  Save-Screen "$Name-window"
  if (Get-Process msiexec -ErrorAction Ignore | Where-Object { $_.MainWindowHandle -ne 0 }) {
    throw "$Name left a window of Windows Installer behind the app's."
  }
  Send-Enter
  Start-Sleep -Milliseconds 1200
  Save-Screen "$Name-installing"
  Wait-Until { Test-Path $Installed } 60 "$Name did not install the app."
  Start-Sleep -Seconds 10
  Save-Screen "$Name-done"
  Send-Enter
  if (-not $setup.WaitForExit(30000)) { throw "$Name did not end." }
  Write-Output "$Name ended with $($setup.ExitCode)"
  Wait-Until { Get-Process | Where-Object { $_.Path -eq $Installed } } 30 "$Name did not open the app."
  Start-Sleep -Seconds 5
  Save-Screen "$Name-app"
  $front = [Win32.User32]::GetForegroundWindow()
  if (-not (Get-Process | Where-Object { $_.Path -eq $Installed -and $_.MainWindowHandle -eq $front })) {
    throw "$Name opened the app behind another window."
  }
  Get-Process | Where-Object { $_.Path -eq $Installed } | Stop-Process -Force
}

function Invoke-Msi([string] $Action) {
  $msi = Start-Process msiexec.exe -ArgumentList $Action, "`"$Package`"", '/qn', '/norestart' -Wait -PassThru
  if ($msi.ExitCode -ne 0) { throw "msiexec $Action ended with $($msi.ExitCode)." }
}

Install-WithWindow 'installer' $Installer @{} $perUser
Start-Process (Join-Path (Split-Path $perUser) 'uninstall.exe') -ArgumentList '/S' -Wait
Wait-Until { -not (Test-Path $perUser) } 10 'The app is still installed.'

Install-WithWindow 'package' 'msiexec.exe' @{ ArgumentList = '/i', "`"$Package`"" } $perMachine
Invoke-Msi '/x'
if (Test-Path $perMachine) { throw 'The package left the app behind.' }

Invoke-Msi '/i'
if (-not (Test-Path $perMachine)) { throw 'The package installed nothing with no window.' }
if (Get-AppWindow) { throw 'The package showed a window under /qn.' }

$setup = Start-Process $Installer -ArgumentList '/S' -Wait -PassThru
if ($setup.ExitCode -ne 0) { throw "The installer ended with $($setup.ExitCode) beside the package." }
if (-not (Test-Path $perUser)) { throw 'The installer did not install the app beside the package.' }
if (Test-Path $perMachine) { throw 'The installer left the app of the package beside its own.' }
Write-Output 'Both install the app and remove it, and the installer takes the place of the package.'
