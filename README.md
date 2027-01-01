# Win12 Shell v1.0 — Full Windows 12 Concept Recreation for Windows 11

An all-in-one desktop environment and shell enhancement suite for Windows 11 built with **Rust + Tauri v2**, **React 19 + TypeScript + Tailwind CSS v4 + Framer Motion**, **Three.js + custom GLSL shaders**, and **SQLite (`rusqlite`)**.

## Included Modules (Phases 1–6 Complete)
1. **3D "Scenes" Adaptive Wallpaper:** Real-time sculpted twisting ribbons in **Neon Plum (Dark)**, **Iridescent Pearl (Light)**, and **Warm Ceramic (Light)** with global cursor parallax, Fresnel iridescence, multi-widget obstacle parting, and automatic fullscreen/battery GPU pause.
2. **Floating 3-Pill Dynamic Taskbar & Quick Settings:** Elastic auto-collapsing mini-widgets (Weather, Calendar, Stocks, Media), Center App Dock with custom Fluent SVG icons, Right System Pill with inline expanding Core Audio volume slider and Bluetooth toast morph, plus side-by-side inline Wi-Fi & Bluetooth Quick Settings.
3. **Dual-Column Floating Start Menu:** 5×3 Pinned grid, Recent Files, instant search, Most Used, and vertical A–Z quick-jump rail.
4. **S/M/L Widget Picker Drawer:** Left-edge frosted glass drawer with Weather, Calendar, To Do, Photos, and Watchlist widgets—drag onto desktop with magnetic grid snap and live multi-widget wallpaper parting.
5. **Windows 12 File Explorer + In-Window Split Screen:** Real local Windows filesystem browsing, pill tabs, bundled SQLite cross-folder color-coded Tags, persistent Drag-and-Collect staging tray, Virtual Collections, and 50/50 Split Screen.
6. **Native Windows 11 Integration & Production Packaging:** `WorkerW` behind-icons wallpaper embedding, real Core Audio, crash-safe `Shell_TrayWnd` taskbar replacement, Settings & Theme Customizer, `.exe`/`.msi` installer build script, and one-click safe restore script.

## Quick Start (Development)
```powershell
cd win12-shell
npm install
npm run tauri dev
```

## Build Installable Windows 11 `.exe` & `.msi`
```powershell
powershell -ExecutionPolicy Bypass -File scripts\build-installer.ps1
```

## One-Click Safe Restore (Uninstall / Emergency Recovery)
```powershell
powershell -ExecutionPolicy Bypass -File scripts\restore-windows-shell.ps1
```
