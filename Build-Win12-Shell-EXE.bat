@echo off
title Win12 Shell - Final Windows 11 .EXE Builder
color 0B
echo ========================================================================
echo   WIN12 SHELL v1.0 - FINAL WINDOWS 11 .EXE BUILDER
echo ========================================================================
echo.

cd /d "%~dp0"

echo [1/5] Checking Node.js...
where node >nul 2>&1
if errorlevel 1 (
    echo [!] Node.js not found. Installing via winget...
    winget install -e --id OpenJS.NodeJS.LTS --accept-package-agreements --accept-source-agreements
    echo Please close and re-run this file after Node.js finishes installing.
    pause
    exit /b 1
)
node -v

echo.
echo [2/5] Checking Rust & Cargo...
where cargo >nul 2>&1
if errorlevel 1 (
    echo [!] Rust/Cargo not found. Installing Rustup via winget...
    winget install -e --id Rustlang.Rustup --accept-package-agreements --accept-source-agreements
    echo Please restart your PC or open a new terminal and run this file again.
    pause
    exit /b 1
)
cargo --version

echo.
echo [3/5] Installing frontend packages...
call npm install
if errorlevel 1 (
    echo [ERROR] npm install failed. Check your internet connection and retry.
    pause
    exit /b 1
)

echo.
echo [4/5] Compiling final Windows 11 .EXE and Installer (first build takes 2-5 min)...
call npm run tauri build
if errorlevel 1 (
    echo.
    echo [ERROR] Tauri build failed.
    echo If Rust reported missing MSVC linker (link.exe), install Visual Studio Build Tools:
    echo   winget install Microsoft.VisualStudio.2022.BuildTools --override "--quiet --wait --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
    pause
    exit /b 1
)

echo.
echo [5/5] Copying final .EXE files to READY-EXE folder...
if not exist "READY-EXE" mkdir "READY-EXE"
if exist "src-tauri\target\release\win12-shell.exe" (
    copy /Y "src-tauri\target\release\win12-shell.exe" "READY-EXE\Win12-Shell-Portable.exe" >nul
)
for %%F in ("src-tauri\target\release\bundle\nsis\*.exe") do (
    copy /Y "%%F" "READY-EXE\Win12-Shell-Setup.exe" >nul
)
copy /Y "EMERGENCY-RESTORE-WINDOWS-11.bat" "READY-EXE\EMERGENCY-RESTORE-WINDOWS-11.bat" >nul

echo.
echo ========================================================================
echo   BUILD COMPLETE! Your final Windows 11 .EXE files are in: READY-EXE\
echo     - Win12-Shell-Portable.exe  (Run directly, no install needed)
echo     - Win12-Shell-Setup.exe     (Full Windows 11 Installer)
echo     - EMERGENCY-RESTORE-WINDOWS-11.bat (Safe 1-click taskbar restore)
echo ========================================================================
explorer.exe "%~dp0READY-EXE"
pause
