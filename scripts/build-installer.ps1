# Win12 Shell v1.0 — Production Windows 11 Installer Builder (.exe NSIS + .msi WiX)
$ErrorActionPreference = "Stop"

Write-Host "==> Checking Windows 11 build prerequisites..." -ForegroundColor Cyan
node -v
cargo --version

Write-Host "==> Installing frontend dependencies..." -ForegroundColor Cyan
npm install

Write-Host "==> Building optimized Win12 Shell production installers (.exe & .msi)..." -ForegroundColor Cyan
npm run tauri build

Write-Host "`nBuild complete! Find your installers in:" -ForegroundColor Green
Write-Host "  NSIS (.exe): src-tauri\target\release\bundle\nsis\" -ForegroundColor Yellow
Write-Host "  WiX  (.msi): src-tauri\target\release\bundle\msi\" -ForegroundColor Yellow
