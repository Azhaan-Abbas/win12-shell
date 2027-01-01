use crate::win32::{audio, taskbar_guard, window_tracker, workerw};
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter, Manager};

#[cfg(target_os = "windows")]
use std::os::windows::process::CommandExt;
#[cfg(target_os = "windows")]
use std::process::Command;

#[cfg(target_os = "windows")]
const CREATE_NO_WINDOW: u32 = 0x0800_0000;

#[derive(Debug, Clone, Serialize)]
pub struct SystemTelemetry {
    pub battery_percent: u8,
    pub is_charging: bool,
    pub is_windows: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RealWifiNetwork {
    pub ssid: String,
    pub signal: u8,
    pub secured: bool,
    pub connected: bool,
    pub known: bool,
    pub location_blocked: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RealBluetoothDevice {
    pub id: String,
    pub name: String,
    pub kind: String,
    pub connected: bool,
    pub paired: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct SystemSearchHit {
    pub id: String,
    pub name: String,
    pub kind: String, // "app" | "system" | "file" | "folder"
    pub target: String,
    pub subtitle: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct LiveNetSpeed {
    pub down_kbps: u32,
    pub up_kbps: u32,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RadioStates {
    pub wifi_enabled: bool,
    pub bluetooth_enabled: bool,
}

fn get_main_hwnd_isize(app: &AppHandle) -> Result<isize, String> {
    let win = app
        .get_webview_window("wallpaper")
        .ok_or("Wallpaper window not found")?;
    #[cfg(target_os = "windows")]
    {
        let hwnd = win.hwnd().map_err(|e| e.to_string())?;
        Ok(hwnd.0 as isize)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = win;
        Ok(0)
    }
}

#[tauri::command]
pub fn set_taskbar_overlay_height(app: AppHandle, height: i32) -> Result<(), String> {
    // NEVER resize the WebView2 taskbar window dynamically (resizing triggers Windows titlebar
    // glitches and WebView2 freezes). Instead, toggle click-through on the full-screen overlay!
    if height > 150 {
        crate::win32::cursor::set_overlay_interactive(&app, true);
    } else {
        crate::win32::cursor::set_taskbar_hit_height(&app, height.max(116));
        crate::win32::cursor::set_overlay_interactive(&app, false);
    }
    Ok(())
}

#[tauri::command]
pub fn broadcast_shell_state(app: AppHandle, payload: serde_json::Value) -> Result<(), String> {
    app.emit("win12://state-sync", payload)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn quit_win12_shell(app: AppHandle) -> Result<(), String> {
    if let Ok(hwnd) = get_main_hwnd_isize(&app) {
        let _ = workerw::detach_from_desktop(hwnd);
    }
    let _ = taskbar_guard::set_native_taskbar_visible(true);
    app.exit(0);
    Ok(())
}

#[tauri::command]
pub fn attach_wallpaper_workerw(app: AppHandle) -> Result<(), String> {
    let hwnd = get_main_hwnd_isize(&app)?;
    workerw::attach_behind_desktop_icons(hwnd)
}

#[tauri::command]
pub fn detach_wallpaper_workerw(app: AppHandle) -> Result<(), String> {
    let hwnd = get_main_hwnd_isize(&app)?;
    workerw::detach_from_desktop(hwnd)
}

#[tauri::command]
pub fn set_native_taskbar_hidden(hidden: bool) -> Result<(), String> {
    taskbar_guard::set_native_taskbar_visible(!hidden)
}

#[tauri::command]
pub fn get_native_volume() -> Result<u8, String> {
    audio::get_master_volume()
}

#[tauri::command]
pub async fn list_native_windows() -> Vec<window_tracker::NativeWindowInfo> {
    tauri::async_runtime::spawn_blocking(move || {
    window_tracker::list_running_windows()
})
        .await
        .unwrap_or(Vec::new())
}

#[tauri::command]
pub fn focus_native_window(hwnd: isize) -> Result<(), String> {
    window_tracker::focus_native_window(hwnd)
}

#[tauri::command]
pub fn close_native_window(hwnd: isize) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::Foundation::{HWND, LPARAM, WPARAM};
        use windows::Win32::UI::WindowsAndMessaging::{PostMessageW, WM_CLOSE};
        unsafe {
            let _ = PostMessageW(HWND(hwnd as *mut _), WM_CLOSE, WPARAM(0), LPARAM(0));
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = hwnd;
    }
    Ok(())
}

#[tauri::command]
pub fn snap_native_split_pair(left_hwnd: isize, right_hwnd: isize) -> Result<(), String> {
    window_tracker::snap_native_split_pair(left_hwnd, right_hwnd)
}

fn launch_native_app_sync(app_id: String) -> Result<String, String> {
    #[cfg(target_os = "windows")]
    {
        let low = app_id.to_lowercase();
        // Launch VS Code directly via Code.exe so code.cmd NEVER opens a Terminal window!
        if low == "vscode" || low == "vs code" || low == "visual studio code" {
            let mut candidates = Vec::new();
            if let Ok(local) = std::env::var("LOCALAPPDATA") {
                candidates.push(format!("{local}\\Programs\\Microsoft VS Code\\Code.exe"));
            }
            candidates.push(r"C:\Program Files\Microsoft VS Code\Code.exe".to_string());
            candidates.push(r"C:\Program Files (x86)\Microsoft VS Code\Code.exe".to_string());
            for exe in candidates {
                if std::path::Path::new(&exe).exists() {
                    Command::new(&exe)
                        .spawn()
                        .map_err(|e| format!("Failed to launch VS Code: {e}"))?;
                    return Ok("Launched VS Code".into());
                }
            }
            // Fallback: run code.cmd hidden without opening Terminal
            Command::new("cmd")
                .args(["/C", "code"])
                .creation_flags(CREATE_NO_WINDOW)
                .spawn()
                .map_err(|e| format!("Failed to launch VS Code: {e}"))?;
            return Ok("Launched VS Code".into());
        }

        let target = match low.as_str() {
            "explorer" | "file explorer" => "explorer.exe",
            "recycle bin" | "recyclebin" => "shell:RecycleBinFolder",
            "control panel" => "control.exe",
            "edge" | "microsoft edge" => "msedge",
            "store" | "microsoft store" => "ms-windows-store:",
            "photos" => "ms-photos:",
            "vscode" | "vs code" => "code",
            "terminal" | "windows terminal" => "wt",
            "chrome" | "google chrome" => "chrome",
            "spotify" => "spotify:",
            "discord" => "discord:",
            "figma" => "figma:",
            "calendar" => "outlookcal:",
            "mail" => "mailto:",
            "calculator" => "calc.exe",
            "notepad" => "notepad.exe",
            "paint" => "mspaint.exe",
            "notes" | "sticky notes" => "ms-stickynotes:",
            "settings" => "ms-settings:",
            "taskmgr" | "task manager" => "taskmgr.exe",
            "snipping" | "snipping tool" => "ms-screenclip:",
            "powershell" => "powershell.exe",
            "cmd" | "command prompt" => "cmd.exe",
            "weather" => "bingweather:",
            "clock" => "ms-clock:",
            "xbox" => "xbox:",
            "onenote" => "onenote:",
            _ => app_id.as_str(),
        };

        Command::new("cmd")
            .args(["/C", "start", "", target])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Failed to launch {app_id}: {e}"))?;

        Ok(format!("Launched {app_id}"))
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!("Preview mode: {app_id}"))
    }
}

#[tauri::command]
pub async fn launch_native_app(app_id: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || launch_native_app_sync(app_id))
        .await
        .unwrap_or(Err("task failed".to_string()))
}

/// Real Windows Search: finds built-in Windows apps (Recycle Bin, Control Panel, etc.), Start Menu .lnk apps, and user files
#[tauri::command]
pub async fn search_windows_system(query: String) -> Vec<SystemSearchHit> {
    tauri::async_runtime::spawn_blocking(move || {
    let q = query.trim().to_lowercase();
    if q.is_empty() {
        return Vec::new();
    }

    let mut hits: Vec<SystemSearchHit> = Vec::new();
    let builtins = [
        ("Recycle Bin", "System Folder", "shell:RecycleBinFolder"),
        ("Control Panel", "Windows System", "control.exe"),
        ("Task Manager", "Windows System", "taskmgr.exe"),
        ("Device Manager", "Windows System", "devmgmt.msc"),
        ("Command Prompt", "Developer Tool", "cmd.exe"),
        ("Windows Terminal", "Developer Tool", "wt"),
        ("PowerShell", "Developer Tool", "powershell.exe"),
        ("Notepad", "Windows App", "notepad.exe"),
        ("Paint", "Windows App", "mspaint.exe"),
        ("Calculator", "Windows App", "calc.exe"),
        ("Snipping Tool", "Windows App", "ms-screenclip:"),
        ("Registry Editor", "Windows System", "regedit.exe"),
        ("Disk Management", "Windows System", "diskmgmt.msc"),
        ("Services", "Windows System", "services.msc"),
        ("Windows Settings", "System Settings", "ms-settings:"),
        ("File Explorer", "Windows App", "explorer.exe"),
        ("Microsoft Store", "Windows App", "ms-windows-store:"),
        ("Photos", "Windows App", "ms-photos:"),
    ];

    for (name, sub, target) in builtins {
        if name.to_lowercase().contains(&q) || sub.to_lowercase().contains(&q) {
            hits.push(SystemSearchHit {
                id: format!("sys-{name}"),
                name: name.to_string(),
                kind: "system".to_string(),
                target: target.to_string(),
                subtitle: sub.to_string(),
            });
        }
    }

    #[cfg(target_os = "windows")]
    {
        let escaped = q.replace('\'', "''");
        let ps = format!(
            "$q='*{escaped}*'; $paths=@(\"$env:ProgramData\\Microsoft\\Windows\\Start Menu\\Programs\",\"$env:APPDATA\\Microsoft\\Windows\\Start Menu\\Programs\"); \
            $apps = Get-ChildItem -Path $paths -Recurse -Filter '*.lnk' -ErrorAction SilentlyContinue | Where-Object {{ $_.BaseName -like $q }} | Select-Object -First 8 | ForEach-Object {{ [PSCustomObject]@{{ name=$_.BaseName; target=$_.FullName; kind='app'; subtitle='Installed App' }} }}; \
            $userDirs = @(\"$env:USERPROFILE\\Desktop\",\"$env:USERPROFILE\\Documents\",\"$env:USERPROFILE\\Downloads\"); \
            $files = Get-ChildItem -Path $userDirs -Depth 1 -ErrorAction SilentlyContinue | Where-Object {{ $_.Name -like $q }} | Select-Object -First 6 | ForEach-Object {{ [PSCustomObject]@{{ name=$_.Name; target=$_.FullName; kind=if($_.PSIsContainer){{'folder'}}else{{'file'}}; subtitle=$_.DirectoryName }} }}; \
            @($apps) + @($files) | ConvertTo-Json -Compress"
        );
        if let Ok(out) = Command::new("powershell")
            .args(["-NoProfile", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let raw = String::from_utf8_lossy(&out.stdout).trim().to_string();
            if !raw.is_empty() && raw != "null" {
                let parsed: Result<Vec<serde_json::Value>, _> = if raw.starts_with('[') {
                    serde_json::from_str(&raw)
                } else {
                    serde_json::from_str::<serde_json::Value>(&raw).map(|v| vec![v])
                };
                if let Ok(items) = parsed {
                    for (idx, v) in items.into_iter().enumerate() {
                        if let (Some(name), Some(target)) = (
                            v.get("name").and_then(|x| x.as_str()),
                            v.get("target").and_then(|x| x.as_str()),
                        ) {
                            if !hits.iter().any(|h| h.name.eq_ignore_ascii_case(name)) {
                                hits.push(SystemSearchHit {
                                    id: format!("hit-{idx}-{name}"),
                                    name: name.to_string(),
                                    kind: v.get("kind").and_then(|x| x.as_str()).unwrap_or("file").to_string(),
                                    target: target.to_string(),
                                    subtitle: v.get("subtitle").and_then(|x| x.as_str()).unwrap_or("").to_string(),
                                });
                            }
                        }
                    }
                }
            }
        }
    }

    hits
})
        .await
        .unwrap_or(Vec::new())
}

/// Runs Start Search context actions: open, run_admin, open_location, uninstall
#[tauri::command]
pub async fn launch_app_action(target: String, action: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        match action.as_str() {
            "run_admin" => {
                let safe = target.replace('\'', "''");
                let ps = format!("Start-Process -FilePath '{safe}' -Verb RunAs");
                Command::new("powershell")
                    .args(["-NoProfile", "-Command", &ps])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| format!("Run as admin failed: {e}"))?;
                Ok(format!("Running {target} as Administrator"))
            }
            "open_location" => {
                Command::new("explorer.exe")
                    .args([&format!("/select,\"{target}\"")])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| format!("Open location failed: {e}"))?;
                Ok("Opened file location".into())
            }
            "uninstall" => {
                Command::new("cmd")
                    .args(["/C", "start", "", "ms-settings:appsfeatures"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| format!("Failed to open Apps & Features: {e}"))?;
                Ok("Opened Installed Apps for uninstall".into())
            }
            _ => launch_native_app_sync(target),
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!("Preview action '{action}' on {target}"))
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

/// File Explorer native shell actions: Open With dialog, Compress to ZIP, Extract All
#[tauri::command]
pub async fn open_with_dialog(path: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        Command::new("rundll32.exe")
            .args(["shell32.dll,OpenAs_RunDLL", &path])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Open With failed: {e}"))?;
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = path;
    }
    Ok(())
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn compress_to_zip(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        let safe = path.replace('\'', "''");
        let dest = format!("{path}.zip");
        let safe_dest = dest.replace('\'', "''");
        let ps = format!("Compress-Archive -Path '{safe}' -DestinationPath '{safe_dest}' -Force");
        let status = Command::new("powershell")
            .args(["-NoProfile", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| format!("Compress failed: {e}"))?;
        if status.success() {
            Ok(format!("Compressed to {dest}"))
        } else {
            Err("Compression failed".into())
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!("Compressed {path}.zip"))
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn extract_zip_archive(path: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        let safe = path.replace('\'', "''");
        let dest = path.trim_end_matches(".zip").trim_end_matches(".ZIP");
        let safe_dest = dest.replace('\'', "''");
        let ps = format!("Expand-Archive -Path '{safe}' -DestinationPath '{safe_dest}' -Force");
        let status = Command::new("powershell")
            .args(["-NoProfile", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| format!("Extract failed: {e}"))?;
        if status.success() {
            Ok(format!("Extracted to {dest}"))
        } else {
            Err("Extraction failed".into())
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!("Extracted {path}"))
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

/// Reads real Windows network download/upload KB/s
static LAST_NET_SAMPLE: std::sync::OnceLock<std::sync::Mutex<Option<(u64, u64, std::time::Instant)>>> =
    std::sync::OnceLock::new();

fn read_netstat_bytes() -> Option<(u64, u64)> {
    #[cfg(target_os = "windows")]
    {
        let out = Command::new("netstat")
            .args(["-e"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .ok()?;
        let txt = String::from_utf8_lossy(&out.stdout);
        for line in txt.lines() {
            let trimmed = line.trim();
            if trimmed.starts_with("Bytes") || trimmed.starts_with("bytes") {
                let nums: Vec<u64> = trimmed
                    .split_whitespace()
                    .filter_map(|tok| tok.parse::<u64>().ok())
                    .collect();
                if nums.len() >= 2 {
                    return Some((nums[0], nums[1]));
                }
            }
        }
    }
    None
}

#[tauri::command]
pub async fn get_live_network_speed() -> LiveNetSpeed {
    tauri::async_runtime::spawn_blocking(|| {
        let Some((rx, tx)) = read_netstat_bytes() else {
            return LiveNetSpeed {
                down_kbps: 0,
                up_kbps: 0,
            };
        };
        let now = std::time::Instant::now();
        let lock = LAST_NET_SAMPLE.get_or_init(|| std::sync::Mutex::new(None));
        let mut guard = match lock.lock() {
            Ok(g) => g,
            Err(_) => {
                return LiveNetSpeed {
                    down_kbps: 0,
                    up_kbps: 0,
                }
            }
        };
        let res = if let Some((prev_rx, prev_tx, prev_t)) = *guard {
            let dt = now.duration_since(prev_t).as_secs_f64().max(0.25);
            let d_rx = rx.saturating_sub(prev_rx) as f64;
            let d_tx = tx.saturating_sub(prev_tx) as f64;
            LiveNetSpeed {
                down_kbps: ((d_rx / dt) / 1024.0).round() as u32,
                up_kbps: ((d_tx / dt) / 1024.0).round() as u32,
            }
        } else {
            LiveNetSpeed {
                down_kbps: 0,
                up_kbps: 0,
            }
        };
        *guard = Some((rx, tx, now));
        res
    })
    .await
    .unwrap_or(LiveNetSpeed {
        down_kbps: 0,
        up_kbps: 0,
    })
}

#[tauri::command]
pub async fn get_real_wifi_networks() -> Vec<RealWifiNetwork> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            use windows::core::GUID;
            use windows::Win32::Foundation::HANDLE;
            use windows::Win32::NetworkManagement::WiFi::{
                WlanCloseHandle, WlanEnumInterfaces, WlanFreeMemory, WlanGetAvailableNetworkList,
                WlanOpenHandle, WlanScan,
            };

            let mut results: Vec<RealWifiNetwork> = Vec::new();
            let mut location_blocked = false;

            unsafe {
                let mut neg_ver: u32 = 0;
                let mut handle = HANDLE::default();
                if WlanOpenHandle(2, None, &mut neg_ver, &mut handle) == 0 {
                    let mut iface_list = std::ptr::null_mut();
                    if WlanEnumInterfaces(handle, None, &mut iface_list) == 0
                        && !iface_list.is_null()
                    {
                        let count = (*iface_list).dwNumberOfItems;
                        if count > 0 {
                            let iface_guid: GUID = (*iface_list).InterfaceInfo[0].InterfaceGuid;
                            // Trigger a fresh background scan so nearby networks update!
                            let _ = WlanScan(handle, &iface_guid, None, None, None);

                            let mut net_list = std::ptr::null_mut();
                            let r = WlanGetAvailableNetworkList(
                                handle,
                                &iface_guid,
                                0,
                                None,
                                &mut net_list,
                            );
                            if r == 5 {
                                location_blocked = true;
                            } else if r == 0 && !net_list.is_null() {
                                let nets = std::slice::from_raw_parts(
                                    (*net_list).Network.as_ptr(),
                                    (*net_list).dwNumberOfItems as usize,
                                );
                                for n in nets {
                                    let s = &n.dot11Ssid;
                                    let ssid = String::from_utf8_lossy(
                                        &s.ucSSID[..(s.uSSIDLength as usize).min(32)],
                                    )
                                    .trim()
                                    .to_string();
                                    if ssid.is_empty() {
                                        continue;
                                    }
                                    let q = n.wlanSignalQuality;
                                    let sig: u8 = if q >= 75 {
                                        4
                                    } else if q >= 50 {
                                        3
                                    } else if q >= 25 {
                                        2
                                    } else {
                                        1
                                    };
                                    let secured = n.bSecurityEnabled.as_bool();
                                    let connected = (n.dwFlags & 1) != 0;
                                    let known = (n.dwFlags & 2) != 0;
                                    if let Some(existing) =
                                        results.iter_mut().find(|x| x.ssid == ssid)
                                    {
                                        existing.signal = existing.signal.max(sig);
                                        existing.connected |= connected;
                                        existing.known |= known;
                                        existing.secured |= secured;
                                    } else {
                                        results.push(RealWifiNetwork {
                                            ssid,
                                            signal: sig,
                                            secured,
                                            connected,
                                            known,
                                            location_blocked: false,
                                        });
                                    }
                                }
                                WlanFreeMemory(net_list as _);
                            }
                        }
                        WlanFreeMemory(iface_list as _);
                    }
                    let _ = WlanCloseHandle(handle, None);
                }
            }

            // Fallback / merge with netsh interfaces so connected SSID always appears even if Location is off
            if results.is_empty() || location_blocked {
                if let Ok(out) = Command::new("netsh")
                    .args(["wlan", "show", "interfaces"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .output()
                {
                    let text = String::from_utf8_lossy(&out.stdout);
                    for line in text.lines() {
                        let trimmed = line.trim();
                        if trimmed.starts_with("SSID") && !trimmed.starts_with("SSID name") {
                            if let Some((_, val)) = trimmed.split_once(':') {
                                let s = val.trim();
                                if !s.is_empty() && !results.iter().any(|n| n.ssid == s) {
                                    results.insert(
                                        0,
                                        RealWifiNetwork {
                                            ssid: s.to_string(),
                                            signal: 4,
                                            secured: true,
                                            connected: true,
                                            known: true,
                                            location_blocked,
                                        },
                                    );
                                    break;
                                }
                            }
                        }
                    }
                }
            }

            if location_blocked {
                for r in &mut results {
                    r.location_blocked = true;
                }
            }

            results.sort_by(|a, b| {
                b.connected
                    .cmp(&a.connected)
                    .then(b.known.cmp(&a.known))
                    .then(b.signal.cmp(&a.signal))
            });
            results
        }
        #[cfg(not(target_os = "windows"))]
        {
            Vec::new()
        }
    })
    .await
    .unwrap_or(Vec::new())
}

#[tauri::command]
pub async fn connect_real_wifi(ssid: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        let out = Command::new("netsh")
            .args(["wlan", "connect", &format!("name={ssid}")])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
            .map_err(|e| format!("Wi-Fi connect error: {e}"))?;
        if out.status.success() {
            Ok(format!("Connecting to {ssid}…"))
        } else {
            let err = String::from_utf8_lossy(&out.stdout).trim().to_string();
            Err(if err.is_empty() {
                format!("Could not connect to {ssid} (ensure it was saved once in Windows)")
            } else {
                err
            })
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!("Connected to {ssid}"))
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn get_radio_states() -> RadioStates {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            use windows::Devices::Radios::{Radio, RadioKind, RadioState};
            use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            let mut wifi_on = true;
            let mut bt_on = false;
            let _ = Radio::RequestAccessAsync().and_then(|o| o.get());
            if let Ok(radios) = Radio::GetRadiosAsync().and_then(|o| o.get()) {
                for r in radios {
                    let kind = r.Kind().ok();
                    let state = r.State().ok();
                    if kind == Some(RadioKind::WiFi) {
                        wifi_on = state == Some(RadioState::On);
                    } else if kind == Some(RadioKind::Bluetooth) {
                        bt_on = state == Some(RadioState::On);
                    }
                }
            }
            RadioStates {
                wifi_enabled: wifi_on,
                bluetooth_enabled: bt_on,
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            RadioStates {
                wifi_enabled: true,
                bluetooth_enabled: true,
            }
        }
    })
    .await
    .unwrap_or(RadioStates {
        wifi_enabled: true,
        bluetooth_enabled: false,
    })
}

#[tauri::command]
pub async fn set_real_wifi_enabled(enabled: bool) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            use windows::Devices::Radios::{Radio, RadioAccessStatus, RadioKind, RadioState};
            use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            let _ = Radio::RequestAccessAsync().and_then(|o| o.get());
            let target = if enabled { RadioState::On } else { RadioState::Off };
            let mut toggled_via_radio = false;
            if let Ok(radios) = Radio::GetRadiosAsync().and_then(|o| o.get()) {
                for r in radios {
                    if r.Kind().ok() == Some(RadioKind::WiFi) {
                        if let Ok(status) = r.SetStateAsync(target).and_then(|o| o.get()) {
                            if status == RadioAccessStatus::Allowed {
                                toggled_via_radio = true;
                            }
                        }
                    }
                }
            }
            if toggled_via_radio {
                return Ok(format!(
                    "Wi-Fi turned {}",
                    if enabled { "On" } else { "Off" }
                ));
            }
            // Fallback via PowerShell WinRT Radio + netsh disconnect
            let ps_state = if enabled { "On" } else { "Off" };
            let ps = format!(
                "Add-Type -AssemblyName System.Runtime.WindowsRuntime;                  $asTask = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {{ $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1' }})[0];                  Function Await($op, $t) {{ $m = $asTask.MakeGenericMethod($t); $task = $m.Invoke($null, @($op)); $task.Wait(-1) | Out-Null; $task.Result }};                  [Windows.Devices.Radios.Radio,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null;                  [Windows.Devices.Radios.RadioAccessStatus,Windows.System.Devices,ContentType=WindowsRuntime] | Out-Null;                  Await ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus]) | Out-Null;                  $radios = Await ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]]);                  $wifi = $radios | Where-Object {{ $_.Kind -eq 'WiFi' }};                  if ($wifi) {{ Await ($wifi.SetStateAsync('{ps_state}')) ([Windows.Devices.Radios.RadioAccessStatus]) | Out-Null }}"
            );
            let _ = Command::new("powershell")
                .args(["-NoProfile", "-Command", &ps])
                .creation_flags(CREATE_NO_WINDOW)
                .status();
            if !enabled {
                let _ = Command::new("netsh")
                    .args(["wlan", "disconnect"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .status();
            }
            Ok(format!(
                "Wi-Fi turned {}",
                if enabled { "On" } else { "Off" }
            ))
        }
        #[cfg(not(target_os = "windows"))]
        {
            Ok(if enabled { "Wi-Fi on".into() } else { "Wi-Fi off".into() })
        }
    })
    .await
    .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn get_real_bluetooth_devices() -> Vec<RealBluetoothDevice> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            use windows::Devices::Bluetooth::{
                BluetoothConnectionStatus, BluetoothDevice, BluetoothLEDevice,
            };
            use windows::Devices::Enumeration::DeviceInformation;
            use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }

            let mut out: Vec<RealBluetoothDevice> = Vec::new();

            let guess_kind = |name: &str| -> String {
                let low = name.to_lowercase();
                if low.contains("mouse") || low.contains("mx master") {
                    "mouse".into()
                } else if low.contains("keyboard") || low.contains("keychron") {
                    "keyboard".into()
                } else if low.contains("phone")
                    || low.contains("redmi")
                    || low.contains("samsung")
                    || low.contains("iphone")
                    || low.contains("pixel")
                    || low.contains("oneplus")
                    || low.contains("xiaomi")
                {
                    "phone".into()
                } else {
                    "audio".into()
                }
            };

            // 1. Paired Classic Bluetooth devices (real user devices only — no Avrcp/Object Push sub-services!)
            if let Ok(sel) = BluetoothDevice::GetDeviceSelectorFromPairingState(true) {
                if let Ok(op) = DeviceInformation::FindAllAsyncAqsFilter(&sel) {
                    if let Ok(col) = op.get() {
                        for dev in col {
                            let Ok(name_h) = dev.Name() else { continue };
                            let name = name_h.to_string().trim().to_string();
                            let Ok(id_h) = dev.Id() else { continue };
                            let id = id_h.to_string();
                            if name.is_empty() {
                                continue;
                            }
                            let connected = BluetoothDevice::FromIdAsync(&id_h)
                                .and_then(|o| o.get())
                                .and_then(|bt| bt.ConnectionStatus())
                                .map(|st| st == BluetoothConnectionStatus::Connected)
                                .unwrap_or(false);
                            if let Some(ex) = out.iter_mut().find(|d| d.name == name) {
                                ex.connected |= connected;
                            } else {
                                out.push(RealBluetoothDevice {
                                    id,
                                    kind: guess_kind(&name),
                                    name,
                                    connected,
                                    paired: true,
                                });
                            }
                        }
                    }
                }
            }

            // 2. Paired Bluetooth LE devices
            if let Ok(sel) = BluetoothLEDevice::GetDeviceSelectorFromPairingState(true) {
                if let Ok(op) = DeviceInformation::FindAllAsyncAqsFilter(&sel) {
                    if let Ok(col) = op.get() {
                        for dev in col {
                            let Ok(name_h) = dev.Name() else { continue };
                            let name = name_h.to_string().trim().to_string();
                            let Ok(id_h) = dev.Id() else { continue };
                            let id = id_h.to_string();
                            if name.is_empty() {
                                continue;
                            }
                            let connected = BluetoothLEDevice::FromIdAsync(&id_h)
                                .and_then(|o| o.get())
                                .and_then(|ble| ble.ConnectionStatus())
                                .map(|st| st == BluetoothConnectionStatus::Connected)
                                .unwrap_or(false);
                            if let Some(ex) = out.iter_mut().find(|d| d.name == name) {
                                ex.connected |= connected;
                            } else {
                                out.push(RealBluetoothDevice {
                                    id,
                                    kind: guess_kind(&name),
                                    name,
                                    connected,
                                    paired: true,
                                });
                            }
                        }
                    }
                }
            }

            // 3. Nearby unpaired Bluetooth devices (discovered in range)
            if let Ok(sel) = BluetoothDevice::GetDeviceSelectorFromPairingState(false) {
                if let Ok(op) = DeviceInformation::FindAllAsyncAqsFilter(&sel) {
                    if let Ok(col) = op.get() {
                        let mut added_unpaired = 0usize;
                        for dev in col {
                            if added_unpaired >= 8 {
                                break;
                            }
                            let Ok(name_h) = dev.Name() else { continue };
                            let name = name_h.to_string().trim().to_string();
                            let Ok(id_h) = dev.Id() else { continue };
                            let id = id_h.to_string();
                            if name.is_empty() || out.iter().any(|d| d.name == name) {
                                continue;
                            }
                            added_unpaired += 1;
                            out.push(RealBluetoothDevice {
                                id,
                                kind: guess_kind(&name),
                                name,
                                connected: false,
                                paired: false,
                            });
                        }
                    }
                }
            }

            out.sort_by(|a, b| {
                b.connected
                    .cmp(&a.connected)
                    .then(b.paired.cmp(&a.paired))
                    .then(a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            });
            out
        }
        #[cfg(not(target_os = "windows"))]
        {
            Vec::new()
        }
    })
    .await
    .unwrap_or(Vec::new())
}

#[tauri::command]
pub async fn connect_real_bluetooth_device(
    id: String,
    name: String,
    paired: bool,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            if !paired {
                let _ = Command::new("cmd")
                    .args(["/C", "start", "", "ms-settings:bluetooth"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn();
                return Ok(format!("Opened Windows Bluetooth to pair {name}"));
            }
            use windows::core::HSTRING;
            use windows::Devices::Bluetooth::BluetoothDevice;
            use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            let id_h = HSTRING::from(&id);
            if let Ok(bt) = BluetoothDevice::FromIdAsync(&id_h).and_then(|o| o.get()) {
                let _ = bt.GetRfcommServicesAsync().and_then(|o| o.get());
                return Ok(format!("Requested connection to {name}"));
            }
            let _ = Command::new("cmd")
                .args(["/C", "start", "", "ms-settings:bluetooth"])
                .creation_flags(CREATE_NO_WINDOW)
                .spawn();
            Ok(format!("Opened Bluetooth settings for {name}"))
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = (id, paired);
            Ok(format!("Connecting to {name}"))
        }
    })
    .await
    .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn set_real_bluetooth_enabled(enabled: bool) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            use windows::Devices::Radios::{Radio, RadioKind, RadioState};
            use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};

            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            let _ = Radio::RequestAccessAsync().and_then(|o| o.get());
            if let Ok(radios) = Radio::GetRadiosAsync().and_then(|o| o.get()) {
                for r in radios {
                    if r.Kind().ok() == Some(RadioKind::Bluetooth) {
                        let target = if enabled {
                            RadioState::On
                        } else {
                            RadioState::Off
                        };
                        let _ = r.SetStateAsync(target).and_then(|o| o.get());
                        return Ok(format!(
                            "Bluetooth turned {}",
                            if enabled { "On" } else { "Off" }
                        ));
                    }
                }
            }
            Ok(format!(
                "Bluetooth {}",
                if enabled { "On" } else { "Off" }
            ))
        }
        #[cfg(not(target_os = "windows"))]
        {
            Ok(format!(
                "Bluetooth {}",
                if enabled { "On" } else { "Off" }
            ))
        }
    })
    .await
    .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn set_real_brightness(level: u8) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        let clamped = level.clamp(5, 100);
        let ps = format!(
            "(Get-WmiObject -Namespace root/WMI -Class WmiMonitorBrightnessMethods -ErrorAction SilentlyContinue).WmiSetBrightness(1, {clamped})"
        );
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = level;
    }
    Ok(())
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn send_media_key(key: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            // First control the active/playing GSMTC session directly (exact Smooth behavior)
            if crate::win32::smart_watcher::control_media(&key) {
                return Ok(());
            }
            // Fallback to hardware media key if no GSMTC session accepted it
            use windows::Win32::UI::Input::KeyboardAndMouse::{
                keybd_event, KEYEVENTF_KEYUP, VK_MEDIA_NEXT_TRACK, VK_MEDIA_PLAY_PAUSE,
                VK_MEDIA_PREV_TRACK,
            };
            let vk = match key.as_str() {
                "next" => VK_MEDIA_NEXT_TRACK.0 as u8,
                "prev" => VK_MEDIA_PREV_TRACK.0 as u8,
                _ => VK_MEDIA_PLAY_PAUSE.0 as u8,
            };
            unsafe {
                keybd_event(vk, 0, Default::default(), 0);
                keybd_event(vk, 0, KEYEVENTF_KEYUP, 0);
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = key;
        }
        Ok(())
    })
    .await
    .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn seek_media_position(seconds: f64) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || crate::win32::smart_watcher::seek_media(seconds))
        .await
        .map_err(|_| "task failed".to_string())
}

#[tauri::command]
pub async fn read_image_preview_base64(path: String) -> Option<String> {
    tauri::async_runtime::spawn_blocking(move || {
        use base64::Engine as _;
        let p = std::path::Path::new(&path);
        let ext = p.extension()?.to_str()?.to_ascii_lowercase();
        let mime = match ext.as_str() {
            "png" => "image/png",
            "jpg" | "jpeg" => "image/jpeg",
            "webp" => "image/webp",
            "gif" => "image/gif",
            "bmp" => "image/bmp",
            _ => return None,
        };
        let meta = std::fs::metadata(p).ok()?;
        if meta.len() == 0 || meta.len() > 3_500_000 {
            return None;
        }
        let bytes = std::fs::read(p).ok()?;
        let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
        Some(format!("data:{mime};base64,{b64}"))
    })
    .await
    .ok()
    .flatten()
}

#[tauri::command]
pub async fn set_windows_power_mode(mode: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        let guid = match mode.as_str() {
            "efficiency" => "a1841308-3541-4fab-bc81-f71556f20b4a",
            "performance" => "8c5e7fda-e8bf-4a96-9a85-a6e23a8c635c",
            _ => "381b4222-f694-41f0-9685-ff5bb260df2e",
        };
        let _ = Command::new("powercfg")
            .args(["/setactive", guid])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
        Ok(format!("Windows Power Plan set to {mode}"))
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!("Power plan: {mode}"))
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn toggle_windows_theme(dark: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        let val = if dark { 0 } else { 1 };
        let ps = format!(
            "Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' -Name AppsUseLightTheme -Value {val}; \
             Set-ItemProperty -Path 'HKCU:\\Software\\Microsoft\\Windows\\CurrentVersion\\Themes\\Personalize' -Name SystemUsesLightTheme -Value {val}"
        );
        let _ = Command::new("powershell")
            .args(["-NoProfile", "-Command", &ps])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn();
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = dark;
    }
    Ok(())
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn open_windows_settings_page(page: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        let uri = match page.as_str() {
            "wifi" => "ms-settings:network-wifi",
            "bluetooth" => "ms-settings:bluetooth",
            "sound" => "ms-settings:sound",
            "power" => "ms-settings:powersleep",
            "display" => "ms-settings:display",
            "graphics" => "ms-settings:display-advancedgraphics",
            "accessibility" => "ms-settings:easeofaccess",
            "cast" => "ms-settings:connecteddevices",
            "personalization" => "ms-settings:personalization",
            "nightlight" => "ms-settings:nightlight",
            "quiethours" | "focus" => "ms-settings:quiethours",
            "notifications" | "quiet" => "ms-settings:notifications",
            "location" => "ms-settings:privacy-location",
            "apps" => "ms-settings:appsfeatures",
            "accounts" => "ms-settings:yourinfo",
            "time" => "ms-settings:dateandtime",
            "gaming" => "ms-settings:gaming-gamemode",
            "update" => "ms-settings:windowsupdate",
            _ => "ms-settings:",
        };
        Command::new("cmd")
            .args(["/C", "start", "", uri])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Failed to open Windows Settings: {e}"))?;
        Ok(())
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = page;
        Ok(())
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

/// Executes native Windows 11 power actions (with proper Modern Standby / S3 Sleep wake support!)
#[tauri::command]
pub async fn run_power_action(action: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        match action.as_str() {
            "lock" => {
                Command::new("rundll32.exe")
                    .args(["user32.dll,LockWorkStation"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| format!("Lock failed: {e}"))?;
                Ok("Locked Windows 11 workstation".into())
            }
            "sleep" => {
                // Uses proper .NET SetSuspendState('Suspend', false, false) so PC wakes cleanly from sleep!
                let ps = "Add-Type -AssemblyName System.Windows.Forms; [System.Windows.Forms.Application]::SetSuspendState('Suspend', $false, $false)";
                Command::new("powershell")
                    .args(["-NoProfile", "-Command", ps])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| format!("Sleep failed: {e}"))?;
                Ok("Putting PC to sleep (wake-safe)".into())
            }
            "restart" => {
                let _ = taskbar_guard::set_native_taskbar_visible(true);
                Command::new("shutdown")
                    .args(["/r", "/t", "3"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| format!("Restart failed: {e}"))?;
                Ok("Restarting Windows in 3 seconds…".into())
            }
            "shutdown" => {
                let _ = taskbar_guard::set_native_taskbar_visible(true);
                Command::new("shutdown")
                    .args(["/s", "/t", "3"])
                    .creation_flags(CREATE_NO_WINDOW)
                    .spawn()
                    .map_err(|e| format!("Shutdown failed: {e}"))?;
                Ok("Shutting down Windows in 3 seconds…".into())
            }
            _ => Err("Unknown power action".into()),
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        Ok(format!("Preview mode: power action '{action}'"))
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn create_restore_point(label: Option<String>) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        let raw_label = label.unwrap_or_else(|| "Win12 Shell Safe Backup".to_string());
        let safe_label: String = raw_label
            .chars()
            .filter(|c| c.is_alphanumeric() || *c == ' ' || *c == '-' || *c == '_')
            .take(64)
            .collect();
        let desc = if safe_label.trim().is_empty() {
            "Win12 Shell Safe Backup".to_string()
        } else {
            safe_label
        };

        let inner_cmd = format!(
            "Enable-ComputerRestore -Drive 'C:\\' -ErrorAction SilentlyContinue; Checkpoint-Computer -Description '{}' -RestorePointType 'MODIFY_SETTINGS'",
            desc
        );
        let wrapper = format!(
            "Start-Process powershell -Verb RunAs -Wait -ArgumentList '-NoProfile','-ExecutionPolicy','Bypass','-Command',\"{}\"",
            inner_cmd
        );

        let status = Command::new("powershell")
            .args(["-NoProfile", "-ExecutionPolicy", "Bypass", "-Command", &wrapper])
            .creation_flags(CREATE_NO_WINDOW)
            .status()
            .map_err(|e| format!("Failed to request Windows Restore Point: {e}"))?;

        if status.success() {
            Ok(format!("Created Windows System Restore Point: \"{desc}\""))
        } else {
            Err("Restore point creation was cancelled or requires Administrator approval (UAC).".into())
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = label;
        Err("System Restore Points are created when running the Windows 11 .exe.".into())
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn open_system_restore_ui() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
    #[cfg(target_os = "windows")]
    {
        Command::new("rstrui.exe")
            .spawn()
            .map_err(|e| format!("Failed to open Windows System Restore (rstrui.exe): {e}"))?;
        Ok("Opened Windows System Restore Wizard".into())
    }
    #[cfg(not(target_os = "windows"))]
    {
        Err("System Restore Wizard (rstrui.exe) is available when running the Windows 11 .exe.".into())
    }
})
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub fn emergency_restore_shell(app: AppHandle) -> Result<String, String> {
    if let Ok(hwnd) = get_main_hwnd_isize(&app) {
        let _ = workerw::detach_from_desktop(hwnd);
    }
    let _ = taskbar_guard::set_native_taskbar_visible(true);
    Ok("Stock Windows 11 taskbar and desktop restored cleanly.".into())
}

#[tauri::command]
pub fn get_system_telemetry() -> SystemTelemetry {
    #[cfg(target_os = "windows")]
    {
        use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
        let mut status = SYSTEM_POWER_STATUS::default();
        let ok = unsafe { GetSystemPowerStatus(&mut status).is_ok() };
        if ok {
            let pct = if status.BatteryLifePercent <= 100 {
                status.BatteryLifePercent
            } else {
                100
            };
            let charging = status.ACLineStatus == 1;
            return SystemTelemetry {
                battery_percent: pct,
                is_charging: charging,
                is_windows: true,
            };
        }
    }
    SystemTelemetry {
        battery_percent: 86,
        is_charging: false,
        is_windows: cfg!(target_os = "windows"),
    }
}


/// Connects to a Wi-Fi network, creating a WPA2 profile with password if supplied
#[tauri::command]
pub async fn connect_real_wifi_with_password(
    ssid: String,
    password: Option<String>,
) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            if let Some(pass) = password.as_ref().map(|p| p.trim()).filter(|p| !p.is_empty()) {
                let esc_ssid = ssid
                    .replace('&', "&amp;")
                    .replace('<', "&lt;")
                    .replace('>', "&gt;")
                    .replace('"', "&quot;");
                let esc_pass = pass
                    .replace('&', "&amp;")
                    .replace('<', "&lt;")
                    .replace('>', "&gt;")
                    .replace('"', "&quot;");
                let xml = format!(
                    r#"<?xml version="1.0"?>
<WLANProfile xmlns="http://www.microsoft.com/networking/WLAN/profile/v1">
  <name>{esc_ssid}</name>
  <SSIDConfig><SSID><name>{esc_ssid}</name></SSID></SSIDConfig>
  <connectionType>ESS</connectionType>
  <connectionMode>auto</connectionMode>
  <MSM><security>
    <authEncryption><authentication>WPA2PSK</authentication><encryption>AES</encryption><useOneX>false</useOneX></authEncryption>
    <sharedKey><keyType>passPhrase</keyType><protected>false</protected><keyMaterial>{esc_pass}</keyMaterial></sharedKey>
  </security></MSM>
</WLANProfile>"#
                );
                let tmp = std::env::temp_dir().join("win12-wifi-profile.xml");
                std::fs::write(&tmp, xml).map_err(|e| format!("Profile write failed: {e}"))?;
                let _ = Command::new("netsh")
                    .args(["wlan", "add", "profile", &format!("filename={}", tmp.display())])
                    .creation_flags(CREATE_NO_WINDOW)
                    .output();
                let _ = std::fs::remove_file(&tmp);
            }

            let out = Command::new("netsh")
                .args(["wlan", "connect", &format!("name={ssid}")])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
                .map_err(|e| format!("Wi-Fi connect error: {e}"))?;
            if out.status.success() {
                Ok(format!("Connecting to {ssid}…"))
            } else {
                let err = String::from_utf8_lossy(&out.stdout).trim().to_string();
                Err(if err.is_empty() {
                    format!("Could not connect to {ssid} — check password")
                } else {
                    err
                })
            }
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = password;
            Ok(format!("Connected to {ssid}"))
        }
    })
    .await
    .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn disconnect_real_wifi() -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            let _ = Command::new("netsh")
                .args(["wlan", "disconnect"])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            Ok("Disconnected from Wi-Fi".into())
        }
        #[cfg(not(target_os = "windows"))]
        {
            Ok("Disconnected from Wi-Fi".into())
        }
    })
    .await
    .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn forget_real_wifi(ssid: String) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            let _ = Command::new("netsh")
                .args(["wlan", "delete", "profile", &format!("name={ssid}")])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            Ok(format!("Forgot network {ssid}"))
        }
        #[cfg(not(target_os = "windows"))]
        {
            Ok(format!("Forgot network {ssid}"))
        }
    })
    .await
    .unwrap_or(Err("task failed".to_string()))
}

/// Toggles real Windows 11 Night Light via the system CloudStore BlueLightReduction state
#[tauri::command]
pub async fn set_windows_night_light(enabled: bool) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            let flag = if enabled { "$true" } else { "$false" };
            let ps_template = r#"$key='HKCU:\Software\Microsoft\Windows\CurrentVersion\CloudStore\Store\DefaultAccount\Current\default$windows.data.bluelightreduction.bluelightreductionstate\windows.data.bluelightreduction.bluelightreductionstate'; $d=(Get-ItemProperty -Path $key -Name Data -ErrorAction SilentlyContinue).Data; if($d){ $enable=__FLAG__; $isOn=($d[18] -eq 0x15); if($enable -and -not $isOn){ $out=New-Object byte[] ($d.Length+2); [Array]::Copy($d,0,$out,0,18); $out[18]=0x15; $out[19]=0x00; $out[20]=0x10; $out[21]=0x00; [Array]::Copy($d,20,$out,22,$d.Length-20); $out[10]=[byte](($out[10]+1) -band 0xFF); Set-ItemProperty -Path $key -Name Data -Value $out -Type Binary; } elseif(-not $enable -and $isOn){ $out=New-Object byte[] ($d.Length-2); [Array]::Copy($d,0,$out,0,18); $out[18]=0x13; $out[19]=0x00; [Array]::Copy($d,22,$out,20,$d.Length-22); $out[10]=[byte](($out[10]+1) -band 0xFF); Set-ItemProperty -Path $key -Name Data -Value $out -Type Binary; } }"#;
            let ps = ps_template.replace("__FLAG__", flag);
            let _ = Command::new("powershell")
                .args(["-NoProfile", "-Command", &ps])
                .creation_flags(CREATE_NO_WINDOW)
                .output();
            Ok(if enabled {
                "Windows Night Light turned ON".into()
            } else {
                "Windows Night Light turned OFF".into()
            })
        }
        #[cfg(not(target_os = "windows"))]
        {
            Ok(if enabled {
                "Night Light ON".into()
            } else {
                "Night Light OFF".into()
            })
        }
    })
    .await
    .unwrap_or(Err("task failed".to_string()))
}


#[tauri::command]
pub async fn list_audio_outputs() -> Vec<audio::AudioOutputDevice> {
    tauri::async_runtime::spawn_blocking(move || audio::list_audio_outputs())
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn set_default_audio_output(device_id: String) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || audio::set_default_audio_output(device_id))
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub fn start_native_drag(
    app: AppHandle,
    paths: Vec<String>,
    text: Option<String>,
) -> Result<bool, String> {
    crate::win32::native_drag::start_native_drag(app, paths, text)
}

#[tauri::command]
pub fn set_desktop_work_area(app: AppHandle, bottom_margin_logical: i32) -> Result<(), String> {
    let scale = app
        .get_webview_window("taskbar")
        .and_then(|w| w.scale_factor().ok())
        .unwrap_or(1.0);
    let phys = ((bottom_margin_logical.clamp(48, 200) as f64) * scale).round() as i32;
    taskbar_guard::set_work_area_bottom_margin(phys)
}

#[tauri::command]
pub fn get_audio_mute() -> Result<bool, String> {
    audio::get_mute()
}

#[tauri::command]
pub fn set_audio_mute(muted: bool) -> Result<(), String> {
    audio::set_mute(muted)
}

#[tauri::command]
pub fn copy_stash_to_clipboard(paths: Vec<String>, text: Option<String>) -> bool {
    crate::win32::native_drag::copy_stash_to_clipboard(paths, text)
}

#[tauri::command]
pub fn set_widget_hit_rects(
    app: AppHandle,
    rects: Vec<crate::win32::cursor::WidgetHitRect>,
) -> Result<(), String> {
    crate::win32::cursor::set_widget_hit_rects(&app, rects);
    Ok(())
}

#[tauri::command]
pub fn get_windows_username() -> String {
    std::env::var("USERNAME")
        .or_else(|_| std::env::var("USER"))
        .unwrap_or_else(|_| "User".to_string())
}

#[tauri::command]
pub async fn list_audio_sessions() -> Vec<audio::AudioAppSession> {
    tauri::async_runtime::spawn_blocking(move || audio::list_audio_sessions())
        .await
        .unwrap_or_default()
}

#[tauri::command]
pub async fn set_audio_session_volume(pid: u32, level: u8) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || audio::set_audio_session_volume(pid, level))
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[tauri::command]
pub async fn set_audio_session_mute(pid: u32, muted: bool) -> Result<(), String> {
    tauri::async_runtime::spawn_blocking(move || audio::set_audio_session_mute(pid, muted))
        .await
        .unwrap_or(Err("task failed".to_string()))
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DeviceInfo {
    pub computer_name: String,
    pub username: String,
    pub os_version: String,
    pub cpu_name: String,
    pub ram_gb: u32,
}

#[tauri::command]
pub async fn get_device_info() -> DeviceInfo {
    tauri::async_runtime::spawn_blocking(move || {
        let username = std::env::var("USERNAME")
            .or_else(|_| std::env::var("USER"))
            .unwrap_or_else(|_| "User".to_string());
        let computer_name = std::env::var("COMPUTERNAME")
            .or_else(|_| std::env::var("HOSTNAME"))
            .unwrap_or_else(|_| "WIN12-PC".to_string());

        #[cfg(target_os = "windows")]
        {
            let ps = "$os=(Get-CimInstance Win32_OperatingSystem -ErrorAction SilentlyContinue); \
                      $cpu=(Get-CimInstance Win32_Processor -ErrorAction SilentlyContinue | Select-Object -First 1); \
                      [PSCustomObject]@{ \
                        os=if($os){ \"$($os.Caption) ($($os.Version))\" } else { 'Windows 11' }; \
                        cpu=if($cpu){ $cpu.Name.Trim() } else { 'x64 Processor' }; \
                        ram=if($os){ [math]::Round($os.TotalVisibleMemorySize / 1MB) } else { 16 } \
                      } | ConvertTo-Json -Compress";
            if let Ok(out) = Command::new("powershell")
                .args(["-NoProfile", "-Command", ps])
                .creation_flags(CREATE_NO_WINDOW)
                .output()
            {
                let raw = String::from_utf8_lossy(&out.stdout).trim().to_string();
                if let Ok(v) = serde_json::from_str::<serde_json::Value>(&raw) {
                    return DeviceInfo {
                        computer_name,
                        username,
                        os_version: v
                            .get("os")
                            .and_then(|x| x.as_str())
                            .unwrap_or("Windows 11")
                            .to_string(),
                        cpu_name: v
                            .get("cpu")
                            .and_then(|x| x.as_str())
                            .unwrap_or("x64 Processor")
                            .to_string(),
                        ram_gb: v.get("ram").and_then(|x| x.as_u64()).unwrap_or(16) as u32,
                    };
                }
            }
            DeviceInfo {
                computer_name,
                username,
                os_version: "Windows 11".to_string(),
                cpu_name: "x64 Processor".to_string(),
                ram_gb: 16,
            }
        }

        #[cfg(not(target_os = "windows"))]
        {
            DeviceInfo {
                computer_name,
                username,
                os_version: "Windows 11 Pro (Win12 Shell)".to_string(),
                cpu_name: "Intel Core Ultra / AMD Ryzen".to_string(),
                ram_gb: 16,
            }
        }
    })
    .await
    .unwrap_or(DeviceInfo {
        computer_name: "WIN12-PC".into(),
        username: "User".into(),
        os_version: "Windows 11".into(),
        cpu_name: "x64 Processor".into(),
        ram_gb: 16,
    })
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct TerminalExecResult {
    pub stdout: String,
    pub stderr: String,
    pub cwd: String,
    pub exit_code: i32,
}

#[tauri::command]
pub async fn run_terminal_command(
    shell: String,
    command: String,
    cwd: String,
) -> Result<TerminalExecResult, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let trimmed = command.trim();
        let current_dir = if !cwd.is_empty() && std::path::Path::new(&cwd).is_dir() {
            std::path::PathBuf::from(&cwd)
        } else {
            dirs::home_dir().unwrap_or_else(|| std::path::PathBuf::from("."))
        };

        // Handle bare `cd <path>` directly so working directory persists cleanly across commands
        if let Some(rest) = trimmed
            .strip_prefix("cd ")
            .or_else(|| trimmed.strip_prefix("CD "))
        {
            let target = rest.trim().trim_matches('"');
            let next_path = if target == "~" {
                dirs::home_dir().unwrap_or(current_dir.clone())
            } else {
                let candidate = std::path::Path::new(target);
                if candidate.is_absolute() {
                    candidate.to_path_buf()
                } else {
                    current_dir.join(candidate)
                }
            };
            if let Ok(canon) = std::fs::canonicalize(&next_path) {
                if canon.is_dir() {
                    let clean = canon
                        .to_string_lossy()
                        .trim_start_matches(r"\\?\")
                        .to_string();
                    return Ok(TerminalExecResult {
                        stdout: String::new(),
                        stderr: String::new(),
                        cwd: clean,
                        exit_code: 0,
                    });
                }
            }
            return Ok(TerminalExecResult {
                stdout: String::new(),
                stderr: format!("The system cannot find the path specified: {target}"),
                cwd: current_dir.to_string_lossy().to_string(),
                exit_code: 1,
            });
        }

        #[cfg(target_os = "windows")]
        {
            let mut cmd_proc = if shell == "powershell" {
                let mut c = Command::new("powershell");
                c.args(["-NoProfile", "-Command", trimmed]);
                c
            } else {
                let mut c = Command::new("cmd");
                c.args(["/C", trimmed]);
                c
            };
            cmd_proc
                .current_dir(&current_dir)
                .creation_flags(CREATE_NO_WINDOW);

            match cmd_proc.output() {
                Ok(out) => Ok(TerminalExecResult {
                    stdout: String::from_utf8_lossy(&out.stdout).to_string(),
                    stderr: String::from_utf8_lossy(&out.stderr).to_string(),
                    cwd: current_dir.to_string_lossy().to_string(),
                    exit_code: out.status.code().unwrap_or(0),
                }),
                Err(e) => Err(format!("Failed to run command: {e}")),
            }
        }

        #[cfg(not(target_os = "windows"))]
        {
            let _ = shell;
            Ok(TerminalExecResult {
                stdout: format!("[Preview mode] Executed: {trimmed}"),
                stderr: String::new(),
                cwd: current_dir.to_string_lossy().to_string(),
                exit_code: 0,
            })
        }
    })
    .await
    .unwrap_or(Err("Terminal execution task failed".to_string()))
}

/// Safely backs up Windows Terminal's settings.json and applies frosted translucent acrylic styling.
#[tauri::command]
pub async fn sync_windows_terminal_theme(dark: bool) -> Result<String, String> {
    tauri::async_runtime::spawn_blocking(move || {
        #[cfg(target_os = "windows")]
        {
            let local_app_data = std::env::var("LOCALAPPDATA")
                .map_err(|_| "LOCALAPPDATA environment variable not found".to_string())?;
            let settings_path = std::path::PathBuf::from(&local_app_data)
                .join("Packages")
                .join("Microsoft.WindowsTerminal_8wekyb3d8bbwe")
                .join("LocalState")
                .join("settings.json");

            if !settings_path.exists() {
                return Err(
                    "Windows Terminal settings.json not found (install Windows Terminal first)."
                        .to_string(),
                );
            }

            let backup_path = settings_path.with_extension("json.win12-backup");
            if !backup_path.exists() {
                let _ = std::fs::copy(&settings_path, &backup_path);
            }

            let raw = std::fs::read_to_string(&settings_path)
                .map_err(|e| format!("Could not read settings.json: {e}"))?;
            let mut doc: serde_json::Value = serde_json::from_str(&raw)
                .map_err(|e| format!("Invalid JSON in settings.json: {e}"))?;

            if let Some(obj) = doc.as_object_mut() {
                obj.insert(
                    "theme".to_string(),
                    serde_json::Value::String(if dark { "dark" } else { "light" }.to_string()),
                );
                let profiles = obj
                    .entry("profiles")
                    .or_insert_with(|| serde_json::json!({}));
                if let Some(p_obj) = profiles.as_object_mut() {
                    let defaults = p_obj
                        .entry("defaults")
                        .or_insert_with(|| serde_json::json!({}));
                    if let Some(d_obj) = defaults.as_object_mut() {
                        d_obj.insert("useAcrylic".to_string(), serde_json::Value::Bool(true));
                        d_obj.insert("opacity".to_string(), serde_json::json!(74));
                    }
                }
            }

            let pretty = serde_json::to_string_pretty(&doc)
                .map_err(|e| format!("Failed to serialize settings.json: {e}"))?;
            std::fs::write(&settings_path, pretty)
                .map_err(|e| format!("Failed to write settings.json: {e}"))?;

            Ok("Synced frosted acrylic theme to Windows Terminal (backup saved).".to_string())
        }
        #[cfg(not(target_os = "windows"))]
        {
            let _ = dark;
            Ok("Preview mode: Windows Terminal frosted theme sync runs on Windows 11 .EXE.".to_string())
        }
    })
    .await
    .unwrap_or(Err("WT sync task failed".to_string()))
}
