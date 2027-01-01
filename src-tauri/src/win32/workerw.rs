use crate::win32::logger;

#[cfg(target_os = "windows")]
mod imp {
    use super::logger;
    use std::sync::atomic::{AtomicIsize, Ordering};
    use windows::core::{w, PCWSTR};
    use windows::Win32::Foundation::{BOOL, HWND, LPARAM, WPARAM};
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, FindWindowExW, FindWindowW, GetSystemMetrics, GetWindowLongPtrW,
        SendMessageTimeoutW, SetParent, SetWindowLongPtrW, SetWindowPos, ShowWindow, GWL_EXSTYLE,
        GWL_STYLE, HWND_BOTTOM, HWND_TOP, SM_CXSCREEN, SM_CYSCREEN, SMTO_NORMAL, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_SHOW, WS_BORDER, WS_CAPTION, WS_CHILD,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_OVERLAPPEDWINDOW, WS_THICKFRAME,
    };

    static FOUND_WORKERW: AtomicIsize = AtomicIsize::new(0);

    unsafe extern "system" fn enum_windows_proc(hwnd: HWND, _lparam: LPARAM) -> BOOL {
        let def_view = FindWindowExW(hwnd, HWND::default(), w!("SHELLDLL_DefView"), PCWSTR::null());
        if let Ok(dv) = def_view {
            if !dv.0.is_null() {
                // Classic Windows 10 / Windows 11 22H2-23H2 sibling WorkerW behind SHELLDLL_DefView
                if let Ok(worker) =
                    FindWindowExW(HWND::default(), hwnd, w!("WorkerW"), PCWSTR::null())
                {
                    if !worker.0.is_null() {
                        FOUND_WORKERW.store(worker.0 as isize, Ordering::SeqCst);
                        return BOOL(0);
                    }
                }
            }
        }
        BOOL(1)
    }

    pub fn attach_behind_desktop_icons(hwnd_raw: isize) -> Result<(), String> {
        unsafe {
            let child = HWND(hwnd_raw as *mut _);
            let progman = FindWindowW(w!("Progman"), PCWSTR::null())
                .map_err(|e| format!("Progman not found: {e}"))?;

            // Ask Windows Progman to spawn the WorkerW layer behind desktop icons
            let _ = SendMessageTimeoutW(
                progman,
                0x052C,
                WPARAM(0xD),
                LPARAM(0x1),
                SMTO_NORMAL,
                1000,
                None,
            );

            // 1. Try classic Win11 22H2/23H2 sibling WorkerW
            FOUND_WORKERW.store(0, Ordering::SeqCst);
            let _ = EnumWindows(Some(enum_windows_proc), LPARAM(0));
            let sibling_worker = FOUND_WORKERW.load(Ordering::SeqCst);

            // 2. Fallback for Windows 11 24H2/25H2+ raised desktop: WorkerW child directly inside Progman
            let (parent, mode_label, z_order) = if sibling_worker != 0 {
                (HWND(sibling_worker as *mut _), "win11-classic-sibling-workerw", HWND_TOP)
            } else if let Ok(child_worker) =
                FindWindowExW(progman, HWND::default(), w!("WorkerW"), PCWSTR::null())
            {
                if !child_worker.0.is_null() {
                    (child_worker, "win11-24h2-progman-child-workerw", HWND_TOP)
                } else {
                    (progman, "win11-24h2-progman-direct-bottom", HWND_BOTTOM)
                }
            } else {
                (progman, "win11-24h2-progman-direct-bottom", HWND_BOTTOM)
            };

            // Strip titlebar & borders, switch to child window, and mark TOOLWINDOW|NOACTIVATE for Win+D safety
            let style = GetWindowLongPtrW(child, GWL_STYLE);
            let clean_style = (style
                & !(WS_CAPTION.0 as isize)
                & !(WS_THICKFRAME.0 as isize)
                & !(WS_BORDER.0 as isize))
                | (WS_CHILD.0 as isize);
            SetWindowLongPtrW(child, GWL_STYLE, clean_style);

            let ex_style = GetWindowLongPtrW(child, GWL_EXSTYLE);
            let clean_ex =
                ex_style | (WS_EX_TOOLWINDOW.0 as isize) | (WS_EX_NOACTIVATE.0 as isize);
            SetWindowLongPtrW(child, GWL_EXSTYLE, clean_ex);

            let _ = SetParent(child, parent);

            let screen_w = GetSystemMetrics(SM_CXSCREEN);
            let screen_h = GetSystemMetrics(SM_CYSCREEN);
            let _ = SetWindowPos(
                child,
                z_order,
                0,
                0,
                screen_w,
                screen_h,
                SWP_FRAMECHANGED | SWP_NOACTIVATE | SWP_SHOWWINDOW,
            );
            let _ = ShowWindow(child, SW_SHOW);

            logger::log_line(
                "workerw",
                &format!(
                    "Attached wallpaper hwnd={hwnd_raw} via {mode_label} (parent={:?}, size={}x{})",
                    parent.0, screen_w, screen_h
                ),
            );
            Ok(())
        }
    }

    pub fn detach_from_desktop(hwnd_raw: isize) -> Result<(), String> {
        unsafe {
            let child = HWND(hwnd_raw as *mut _);
            let _ = SetParent(child, HWND::default());

            let style = GetWindowLongPtrW(child, GWL_STYLE);
            let normal_style =
                (style & !(WS_CHILD.0 as isize)) | (WS_OVERLAPPEDWINDOW.0 as isize);
            SetWindowLongPtrW(child, GWL_STYLE, normal_style);

            let _ = SetWindowPos(
                child,
                HWND_TOP,
                120,
                80,
                1440,
                900,
                SWP_FRAMECHANGED | SWP_SHOWWINDOW,
            );
            let _ = ShowWindow(child, SW_SHOW);
            logger::log_line("workerw", &format!("Detached wallpaper hwnd={hwnd_raw}"));
            Ok(())
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::logger;

    pub fn attach_behind_desktop_icons(_hwnd_raw: isize) -> Result<(), String> {
        logger::log_line("workerw", "Non-Windows build: WorkerW attachment skipped.");
        Err("WorkerW wallpaper injection is only available on Windows 11".to_string())
    }
    pub fn detach_from_desktop(_hwnd_raw: isize) -> Result<(), String> {
        Ok(())
    }
}

pub use imp::{attach_behind_desktop_icons, detach_from_desktop};
