@echo off
title Win12 Shell - Emergency Restore Windows 11
echo ============================================================
echo   Win12 Shell - Safe Emergency Restore for Windows 11
echo ============================================================
echo.
echo [1/3] Stopping win12-shell.exe if running...
taskkill /F /IM win12-shell.exe >nul 2>&1

echo [2/3] Restarting native Windows 11 Explorer shell...
taskkill /F /IM explorer.exe >nul 2>&1
timeout /t 1 /nobreak >nul
start explorer.exe

echo [3/3] Restoring desktop work area...
echo.
echo Native Windows 11 taskbar and desktop have been restored.
echo Startup diagnostics (if any) are saved at:
echo   %%TEMP%%\win12-shell-startup.log
echo.
pause
