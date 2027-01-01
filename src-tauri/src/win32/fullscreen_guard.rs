use serde::Serialize;
use std::sync::atomic::{AtomicBool, Ordering};
use std::time::{Duration, SystemTime};
use tauri::{AppHandle, Emitter};

static FULLSCREEN_APP_ACTIVE: AtomicBool = AtomicBool::new(false);

pub fn is_fullscreen_app_active() -> bool {
    FULLSCREEN_APP_ACTIVE.load(Ordering::Relaxed)
}

#[derive(Debug, Clone, Serialize)]
pub struct GpuThrottleEvent {
    pub paused: bool,
    pub reason: String,
}

#[cfg(target_os = "windows")]
pub fn start_fullscreen_and_battery_guard(
    app: AppHandle,
    wallpaper_hwnd_raw: isize,
    taskbar_hwnd_raw: isize,
) {
    std::thread::spawn(move || {
        use crate::win32::{logger, taskbar_guard, workerw};
        use windows::core::{w, PCWSTR};
        use windows::Win32::Foundation::{HWND, RECT};
        use windows::Win32::System::Power::{GetSystemPowerStatus, SYSTEM_POWER_STATUS};
        use windows::Win32::UI::Shell::{
            SHQueryUserNotificationState, QUNS_BUSY, QUNS_PRESENTATION_MODE,
            QUNS_RUNNING_D3D_FULL_SCREEN,
        };
        use windows::Win32::UI::WindowsAndMessaging::{
            FindWindowW, GetClassNameW, GetForegroundWindow, GetSystemMetrics, GetWindowRect,
            IsWindowVisible, SetWindowPos, ShowWindow, HWND_TOPMOST, SM_CXSCREEN, SM_CYSCREEN,
            SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SW_HIDE, SW_SHOWNA,
        };

        let mut prev_paused = false;
        let mut prev_fullscreen = false;
        let mut last_wall = SystemTime::now();

        loop {
            // 0a. Detect laptop wake from Sleep / Modern Standby / Hibernation (wall-clock jump >= 4s)
            let now_wall = SystemTime::now();
            if let Ok(elapsed) = now_wall.duration_since(last_wall) {
                if elapsed >= Duration::from_secs(4) {
                    logger::log_line(
                        "guard",
                        &format!(
                            "System wake detected ({}s jump); re-attaching WorkerW and syncing shell",
                            elapsed.as_secs()
                        ),
                    );
                    if wallpaper_hwnd_raw != 0 {
                        let _ = workerw::attach_behind_desktop_icons(wallpaper_hwnd_raw);
                    }
                    if taskbar_guard::should_keep_native_taskbar_hidden() {
                        let _ = taskbar_guard::set_native_taskbar_visible(false);
                    }
                    prev_paused = false;
                    let _ = app.emit(
                        "win12://gpu-throttle",
                        GpuThrottleEvent {
                            paused: false,
                            reason: "Active".to_string(),
                        },
                    );
                    let _ = app.emit("win12://system-wake", ());
                }
            }
            last_wall = now_wall;

            let mut should_pause = false;
            let mut is_fullscreen_app = false;
            let mut reason = String::from("Active");

            unsafe {
                // 0b. Keep native Windows 11 taskbar (primary + secondary) hidden while Win12 Shell is active
                //     (also recovers cleanly if explorer.exe restarts).
                if taskbar_guard::should_keep_native_taskbar_hidden() {
                    if let Ok(primary) = FindWindowW(w!("Shell_TrayWnd"), PCWSTR::null()) {
                        if !primary.0.is_null() && IsWindowVisible(primary).as_bool() {
                            logger::log_line(
                                "guard",
                                "Shell_TrayWnd reappeared (explorer restart?); re-hiding native taskbar",
                            );
                            let _ = taskbar_guard::set_native_taskbar_visible(false);
                            if wallpaper_hwnd_raw != 0 {
                                let _ = workerw::attach_behind_desktop_icons(wallpaper_hwnd_raw);
                            }
                        }
                    }
                }

                // 1a. Check Windows SHQueryUserNotificationState for D3D exclusive fullscreen / presentation mode
                if let Ok(state) = SHQueryUserNotificationState() {
                    if state == QUNS_RUNNING_D3D_FULL_SCREEN || state == QUNS_PRESENTATION_MODE {
                        is_fullscreen_app = true;
                        should_pause = true;
                        reason = "Fullscreen Game / Presentation".to_string();
                    } else if state == QUNS_BUSY {
                        // Verify foreground isn't our own shell surface before treating QUNS_BUSY as fullscreen
                        let fg = GetForegroundWindow();
                        let fg_raw = fg.0 as isize;
                        if !fg.0.is_null()
                            && fg_raw != wallpaper_hwnd_raw
                            && fg_raw != taskbar_hwnd_raw
                        {
                            is_fullscreen_app = true;
                            should_pause = true;
                            reason = "Fullscreen App Detected".to_string();
                        }
                    }
                }

                // 1b. Check borderless fullscreen foreground window rect (F11 browser, YouTube, VLC, games),
                //     ignoring our own wallpaper AND taskbar overlay HWNDs!
                if !is_fullscreen_app {
                    let fg = GetForegroundWindow();
                    let fg_raw = fg.0 as isize;
                    if !fg.0.is_null()
                        && fg_raw != wallpaper_hwnd_raw
                        && fg_raw != taskbar_hwnd_raw
                    {
                        let mut class_buf = [0u16; 64];
                        let len = GetClassNameW(fg, &mut class_buf);
                        let cls = String::from_utf16_lossy(&class_buf[..len as usize]);
                        let is_shell_surface = matches!(
                            cls.as_str(),
                            "Progman"
                                | "WorkerW"
                                | "SHELLDLL_DefView"
                                | "Shell_TrayWnd"
                                | "Shell_SecondaryTrayWnd"
                        );
                        if !is_shell_surface {
                            let mut rect = RECT::default();
                            if GetWindowRect(fg, &mut rect).is_ok() {
                                let sw = GetSystemMetrics(SM_CXSCREEN);
                                let sh = GetSystemMetrics(SM_CYSCREEN);
                                if rect.left <= 0
                                    && rect.top <= 0
                                    && rect.right >= sw
                                    && rect.bottom >= sh
                                {
                                    is_fullscreen_app = true;
                                    should_pause = true;
                                    reason = "Fullscreen App Detected".to_string();
                                }
                            }
                        }
                    }
                }

                // 2. Hide Win12 taskbar overlay when an F11 / fullscreen app is active; restore immediately on exit!
                if is_fullscreen_app != prev_fullscreen {
                    prev_fullscreen = is_fullscreen_app;
                    FULLSCREEN_APP_ACTIVE.store(is_fullscreen_app, Ordering::SeqCst);
                    logger::log_line(
                        "guard",
                        &format!("Fullscreen state changed -> active={is_fullscreen_app} ({reason})"),
                    );
                    if taskbar_hwnd_raw != 0 {
                        let tb_hwnd = HWND(taskbar_hwnd_raw as *mut _);
                        if is_fullscreen_app {
                            let _ = ShowWindow(tb_hwnd, SW_HIDE);
                        } else {
                            let _ = ShowWindow(tb_hwnd, SW_SHOWNA);
                            let _ = SetWindowPos(
                                tb_hwnd,
                                HWND_TOPMOST,
                                0,
                                0,
                                0,
                                0,
                                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
                            );
                        }
                    }
                }

                // 3. Check Windows Battery Saver
                if !should_pause {
                    let mut power = SYSTEM_POWER_STATUS::default();
                    if GetSystemPowerStatus(&mut power).is_ok() && power.SystemStatusFlag == 1 {
                        should_pause = true;
                        reason = "Battery Saver".to_string();
                    }
                }
            }

            if should_pause != prev_paused {
                prev_paused = should_pause;
                let _ = app.emit(
                    "win12://gpu-throttle",
                    GpuThrottleEvent {
                        paused: should_pause,
                        reason,
                    },
                );
            }
            std::thread::sleep(Duration::from_millis(260));
        }
    });
}

#[cfg(not(target_os = "windows"))]
pub fn start_fullscreen_and_battery_guard(
    _app: AppHandle,
    _wallpaper_hwnd_raw: isize,
    _taskbar_hwnd_raw: isize,
) {
}
