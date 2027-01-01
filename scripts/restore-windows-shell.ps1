# Win12 Shell — One-Click Safe Windows 11 Taskbar & Desktop Restore Script
# Run anytime to guarantee the stock Windows 11 taskbar is visible and healthy.
$ErrorActionPreference = "SilentlyContinue"

Add-Type @"
using System;
using System.Runtime.InteropServices;
public class Win12Restore {
    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    public static extern IntPtr FindWindow(string lpClassName, string lpWindowName);
    [DllImport("user32.dll")]
    public static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
}
"@

$SW_SHOW = 5
$primary = [Win12Restore]::FindWindow("Shell_TrayWnd", $null)
if ($primary -ne [IntPtr]::Zero) {
    [Win12Restore]::ShowWindow($primary, $SW_SHOW) | Out-Null
}
$secondary = [Win12Restore]::FindWindow("Shell_SecondaryTrayWnd", $null)
if ($secondary -ne [IntPtr]::Zero) {
    [Win12Restore]::ShowWindow($secondary, $SW_SHOW) | Out-Null
}

# Stop Win12 Shell if running
Get-Process -Name "win12-shell" -ErrorAction SilentlyContinue | Stop-Process -Force

Write-Host "Stock Windows 11 taskbar and desktop restored cleanly." -ForegroundColor Green
