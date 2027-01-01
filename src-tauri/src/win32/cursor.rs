use serde::{Deserialize, Serialize};
use std::sync::atomic::{AtomicBool, AtomicI32, AtomicIsize, Ordering};
use std::sync::{Mutex, OnceLock};
use std::time::{Duration, Instant};
use tauri::{AppHandle, Emitter, Manager};

#[derive(Debug, Clone, Serialize)]
pub struct GlobalCursorEvent {
    pub x: f64,
    pub y: f64,
}

#[derive(Debug, Clone, Deserialize)]
pub struct WidgetHitRect {
    pub x: f64,
    pub y: f64,
    pub width: f64,
    pub height: f64,
}

static OVERLAY_INTERACTIVE: AtomicBool = AtomicBool::new(false);
static OVERLAY_DIRTY: AtomicBool = AtomicBool::new(false);
static TASKBAR_HIT_HEIGHT: AtomicI32 = AtomicI32::new(116);
static WALLPAPER_HWND: AtomicIsize = AtomicIsize::new(0);
static TASKBAR_HWND: AtomicIsize = AtomicIsize::new(0);
static WIDGET_RECTS: OnceLock<Mutex<Vec<(i32, i32, i32, i32)>>> = OnceLock::new();

pub fn register_shell_hwnds(wallpaper: isize, taskbar: isize) {
    WALLPAPER_HWND.store(wallpaper, Ordering::SeqCst);
    TASKBAR_HWND.store(taskbar, Ordering::SeqCst);
}

pub fn get_taskbar_hwnd() -> isize {
    TASKBAR_HWND.load(Ordering::Relaxed)
}

pub fn mark_overlay_dirty() {
    OVERLAY_DIRTY.store(true, Ordering::SeqCst);
}

pub fn set_overlay_interactive(app: &AppHandle, interactive: bool) {
    OVERLAY_INTERACTIVE.store(interactive, Ordering::SeqCst);
    OVERLAY_DIRTY.store(true, Ordering::SeqCst);
    // Only disable click-through immediately when opening a flyout; NEVER blindly force
    // click-through=true while cursor might still be over the taskbar (the 60Hz loop handles that)!
    #[cfg(target_os = "windows")]
    {
        if interactive && !crate::win32::native_drag::is_drag_out_active() {
            if let Some(win) = app.get_webview_window("taskbar") {
                let _ = win.set_ignore_cursor_events(false);
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = app;
    }
}

pub fn set_taskbar_hit_height(app: &AppHandle, logical_height: i32) {
    let scale = app
        .get_webview_window("taskbar")
        .and_then(|w| w.scale_factor().ok())
        .unwrap_or(1.0);
    let phys = ((logical_height.clamp(112, 220) as f64) * scale).round() as i32;
    TASKBAR_HIT_HEIGHT.store(phys.max(112), Ordering::SeqCst);
    OVERLAY_DIRTY.store(true, Ordering::SeqCst);
}

pub fn set_widget_hit_rects(app: &AppHandle, rects: Vec<WidgetHitRect>) {
    let scale = app
        .get_webview_window("taskbar")
        .and_then(|w| w.scale_factor().ok())
        .unwrap_or(1.0);
    let phys: Vec<(i32, i32, i32, i32)> = rects
        .into_iter()
        .map(|r| {
            let x1 = ((r.x - 6.0) * scale).round() as i32;
            let y1 = ((r.y - 22.0) * scale).round() as i32;
            let x2 = ((r.x + r.width + 6.0) * scale).round() as i32;
            let y2 = ((r.y + r.height + 6.0) * scale).round() as i32;
            (x1, y1, x2, y2)
        })
        .collect();
    let lock = WIDGET_RECTS.get_or_init(|| Mutex::new(Vec::new()));
    if let Ok(mut guard) = lock.lock() {
        *guard = phys;
    }
    OVERLAY_DIRTY.store(true, Ordering::SeqCst);
}

#[cfg(target_os = "windows")]
pub fn start_global_cursor_tracker(app: AppHandle) {
    std::thread::spawn(move || {
        use windows::Win32::Foundation::{HWND, POINT, RECT};
        use windows::Win32::UI::Input::KeyboardAndMouse::{
            GetAsyncKeyState, VK_LBUTTON, VK_RBUTTON,
        };
        use windows::Win32::UI::WindowsAndMessaging::{
            GetClassNameW, GetCursorPos, GetForegroundWindow, GetSystemMetrics, GetWindowRect,
            SetWindowPos, HWND_TOPMOST, SM_CXSCREEN, SM_CYSCREEN, SM_SWAPBUTTON, SWP_NOACTIVATE,
            SWP_NOMOVE, SWP_NOSIZE,
        };

        let mut last_x = -9999i32;
        let mut last_y = -9999i32;
        let mut last_ignoring: Option<bool> = None;
        let mut last_desktop_focused: Option<bool> = None;
        let mut last_non_tb_was_desktop = true;
        let mut last_fg_raw: isize = 0;
        let mut prev_lbtn_down = false;
        let mut click_history: Vec<(Instant, i32, i32)> = Vec::with_capacity(4);

        loop {
            unsafe {
                let mut pt = POINT::default();
                if GetCursorPos(&mut pt).is_ok() {
                    let sw = GetSystemMetrics(SM_CXSCREEN).max(1);
                    let sh = GetSystemMetrics(SM_CYSCREEN).max(1);

                    let fg = GetForegroundWindow();
                    let fg_raw = fg.0 as isize;
                    let wp_raw = WALLPAPER_HWND.load(Ordering::Relaxed);
                    let tb_raw = TASKBAR_HWND.load(Ordering::Relaxed);
                    let interactive = OVERLAY_INTERACTIVE.load(Ordering::Relaxed);

                    // Crucial fix (Issue 8): clicking Quick Settings / taskbar while Edge or VS Code
                    // is focused must NEVER treat tb_raw as "desktop_focused = true"!
                    let desktop_focused = if fg_raw == tb_raw && tb_raw != 0 {
                        last_non_tb_was_desktop && !interactive
                    } else {
                        let mut is_desk = fg.0.is_null() || fg_raw == wp_raw;
                        if !is_desk {
                            let mut cls_buf = [0u16; 64];
                            let len = GetClassNameW(fg, &mut cls_buf);
                            let cls = String::from_utf16_lossy(&cls_buf[..len as usize]);
                            is_desk = matches!(
                                cls.as_str(),
                                "Progman" | "WorkerW" | "SHELLDLL_DefView"
                            );
                        }
                        last_non_tb_was_desktop = is_desk;
                        is_desk
                    };

                    // Keep taskbar overlay reliably HWND_TOPMOST whenever foreground changes (unless fullscreen app!)
                    if fg_raw != last_fg_raw {
                        last_fg_raw = fg_raw;
                        if tb_raw != 0
                            && fg_raw != tb_raw
                            && !crate::win32::fullscreen_guard::is_fullscreen_app_active()
                        {
                            let mut is_fullscreen = false;
                            if !desktop_focused && !fg.0.is_null() {
                                let mut r = RECT::default();
                                if GetWindowRect(fg, &mut r).is_ok() {
                                    is_fullscreen =
                                        r.left <= 0 && r.top <= 0 && r.right >= sw && r.bottom >= sh;
                                }
                            }
                            if !is_fullscreen {
                                let _ = SetWindowPos(
                                    HWND(tb_raw as *mut _),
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

                    if last_desktop_focused != Some(desktop_focused) {
                        last_desktop_focused = Some(desktop_focused);
                        let _ = app.emit("win12://desktop-focus", desktop_focused);
                    }

                    let hit_h = TASKBAR_HIT_HEIGHT.load(Ordering::Relaxed);

                    // 1. Check primary mouse button state first (also expands taskbar drop zone while dragging files!)
                    let primary_vk = if GetSystemMetrics(SM_SWAPBUTTON) != 0 {
                        VK_RBUTTON.0 as i32
                    } else {
                        VK_LBUTTON.0 as i32
                    };
                    let lbtn_down = (GetAsyncKeyState(primary_vk) as u16 & 0x8000) != 0;
                    let eff_hit_h = if lbtn_down { hit_h + 64 } else { hit_h };
                    let in_taskbar_zone = pt.y >= (sh - eff_hit_h);
                    if lbtn_down && !prev_lbtn_down {
                        if desktop_focused && !in_taskbar_zone && !interactive {
                            let now = Instant::now();
                            click_history.retain(|&(t, cx, cy)| {
                                now.duration_since(t) <= Duration::from_millis(650)
                                    && (pt.x - cx).abs() <= 52
                                    && (pt.y - cy).abs() <= 52
                            });
                            click_history.push((now, pt.x, pt.y));
                            if click_history.len() >= 3 {
                                click_history.clear();
                                let _ = app.emit("win12://toggle-widget-mode", ());
                            }
                        } else {
                            click_history.clear();
                        }
                    }
                    prev_lbtn_down = lbtn_down;

                    // 2. Only react 3D wallpaper to mouse when Desktop is focused!
                    if pt.x != last_x || pt.y != last_y {
                        last_x = pt.x;
                        last_y = pt.y;
                        if desktop_focused {
                            let nx = (pt.x as f64 / sw as f64) * 2.0 - 1.0;
                            let ny = -((pt.y as f64 / sh as f64) * 2.0 - 1.0);
                            let _ = app
                                .emit("win12://global-cursor", GlobalCursorEvent { x: nx, y: ny });
                        }
                    }

                    // 3. Smart click-through for full-screen transparent taskbar overlay
                    let drag_out = crate::win32::native_drag::is_drag_out_active();
                    let in_widget_zone = if desktop_focused && !interactive && !drag_out {
                        WIDGET_RECTS
                            .get()
                            .and_then(|m| m.lock().ok())
                            .map(|rects| {
                                rects.iter().any(|&(x1, y1, x2, y2)| {
                                    pt.x >= x1 && pt.x <= x2 && pt.y >= y1 && pt.y <= y2
                                })
                            })
                            .unwrap_or(false)
                    } else {
                        false
                    };

                    // During OLE drag-out from Smart Bar, force click-through so drop targets underneath receive the file!
                    let should_ignore = if drag_out {
                        true
                    } else {
                        !(interactive || in_taskbar_zone || in_widget_zone)
                    };
                    let dirty = OVERLAY_DIRTY.swap(false, Ordering::Relaxed);

                    if dirty || last_ignoring != Some(should_ignore) {
                        if let Some(win) = app.get_webview_window("taskbar") {
                            if win.set_ignore_cursor_events(should_ignore).is_ok() {
                                last_ignoring = Some(should_ignore);
                            }
                        }
                    }
                }
            }
            std::thread::sleep(Duration::from_millis(16));
        }
    });
}

#[cfg(not(target_os = "windows"))]
pub fn start_global_cursor_tracker(_app: AppHandle) {}
