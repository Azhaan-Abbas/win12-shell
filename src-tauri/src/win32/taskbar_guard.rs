use crate::win32::logger;
use std::sync::atomic::{AtomicBool, AtomicI32, Ordering};

static KEEP_NATIVE_TASKBAR_HIDDEN: AtomicBool = AtomicBool::new(true);
static WORK_AREA_MODIFIED: AtomicBool = AtomicBool::new(false);
static LAST_MARGIN_PX: AtomicI32 = AtomicI32::new(0);

pub fn should_keep_native_taskbar_hidden() -> bool {
    KEEP_NATIVE_TASKBAR_HIDDEN.load(Ordering::Relaxed)
}

#[cfg(target_os = "windows")]
mod imp {
    use super::{logger, KEEP_NATIVE_TASKBAR_HIDDEN, LAST_MARGIN_PX, WORK_AREA_MODIFIED};
    use std::sync::atomic::Ordering;
    use std::sync::OnceLock;
    use windows::core::{w, PCWSTR};
    use windows::Win32::Foundation::{HWND, RECT};
    use windows::Win32::UI::WindowsAndMessaging::{
        FindWindowW, GetSystemMetrics, GetWindowLongPtrW, SetWindowLongPtrW, SetWindowPos,
        ShowWindow, SystemParametersInfoW, GWL_EXSTYLE, GWL_STYLE, HWND_TOPMOST, SM_CXSCREEN,
        SM_CYSCREEN, SPIF_SENDCHANGE, SPI_GETWORKAREA, SPI_SETWORKAREA, SWP_FRAMECHANGED,
        SWP_NOACTIVATE, SWP_NOMOVE, SWP_NOSIZE, SW_HIDE, SW_SHOW, WS_BORDER, WS_CAPTION,
        WS_DLGFRAME, WS_EX_APPWINDOW, WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_THICKFRAME,
    };

    static ORIGINAL_WORK_AREA: OnceLock<(i32, i32, i32, i32)> = OnceLock::new();

    fn capture_original_work_area() -> (i32, i32, i32, i32) {
        *ORIGINAL_WORK_AREA.get_or_init(|| unsafe {
            let mut rect = RECT::default();
            if SystemParametersInfoW(
                SPI_GETWORKAREA,
                0,
                Some(&mut rect as *mut RECT as *mut _),
                Default::default(),
            )
            .is_ok()
                && rect.right > rect.left
                && rect.bottom > rect.top
            {
                (rect.left, rect.top, rect.right, rect.bottom)
            } else {
                let sw = GetSystemMetrics(SM_CXSCREEN).max(800);
                let sh = GetSystemMetrics(SM_CYSCREEN).max(600);
                (0, 0, sw, sh.saturating_sub(48))
            }
        })
    }

    /// Reserves space at the bottom of the primary monitor so maximized Windows apps
    /// stop cleanly above the floating Win12 taskbar pills at any DPI scale.
    pub fn set_work_area_bottom_margin(phys_margin: i32) -> Result<(), String> {
        let clamped = phys_margin.clamp(48, 220);
        if WORK_AREA_MODIFIED.load(Ordering::Relaxed)
            && LAST_MARGIN_PX.load(Ordering::Relaxed) == clamped
        {
            return Ok(());
        }
        let _ = capture_original_work_area();
        unsafe {
            let sw = GetSystemMetrics(SM_CXSCREEN).max(800);
            let sh = GetSystemMetrics(SM_CYSCREEN).max(600);
            let rect = RECT {
                left: 0,
                top: 0,
                right: sw,
                bottom: (sh - clamped).max(sh / 2),
            };
            let _ = SystemParametersInfoW(
                SPI_SETWORKAREA,
                0,
                Some(&rect as *const RECT as *mut _),
                SPIF_SENDCHANGE,
            );
            WORK_AREA_MODIFIED.store(true, Ordering::SeqCst);
            LAST_MARGIN_PX.store(clamped, Ordering::SeqCst);
            logger::log_line(
                "taskbar_guard",
                &format!("Set work area bottom margin={clamped}px (screen={sw}x{sh})"),
            );
        }
        Ok(())
    }

    /// Restores the original Windows Desktop Work Area on exit / panic / emergency restore.
    pub fn restore_work_area() {
        if !WORK_AREA_MODIFIED.swap(false, Ordering::SeqCst) {
            return;
        }
        LAST_MARGIN_PX.store(0, Ordering::SeqCst);
        let (l, t, r, b) = capture_original_work_area();
        unsafe {
            let rect = RECT {
                left: l,
                top: t,
                right: r,
                bottom: b,
            };
            let _ = SystemParametersInfoW(
                SPI_SETWORKAREA,
                0,
                Some(&rect as *const RECT as *mut _),
                SPIF_SENDCHANGE,
            );
            logger::log_line(
                "taskbar_guard",
                &format!("Restored original work area=({l},{t},{r},{b})"),
            );
        }
    }

    pub fn set_native_taskbar_visible(visible: bool) -> Result<(), String> {
        KEEP_NATIVE_TASKBAR_HIDDEN.store(!visible, Ordering::SeqCst);
        if visible {
            restore_work_area();
        }
        unsafe {
            let cmd = if visible { SW_SHOW } else { SW_HIDE };
            if let Ok(primary) = FindWindowW(w!("Shell_TrayWnd"), PCWSTR::null()) {
                if !primary.0.is_null() {
                    let _ = ShowWindow(primary, cmd);
                }
            }
            if let Ok(secondary) = FindWindowW(w!("Shell_SecondaryTrayWnd"), PCWSTR::null()) {
                if !secondary.0.is_null() {
                    let _ = ShowWindow(secondary, cmd);
                }
            }
            logger::log_line(
                "taskbar_guard",
                &format!("Set native Windows taskbar visible={visible}"),
            );
            Ok(())
        }
    }

    /// Strips titlebar/borders, hides from Alt+Tab (WS_EX_TOOLWINDOW), and sets WS_EX_NOACTIVATE
    /// so Win+D never minimizes the floating taskbar overlay.
    pub fn configure_taskbar_overlay_hwnd(hwnd_raw: isize) {
        if hwnd_raw == 0 {
            return;
        }
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            let style = GetWindowLongPtrW(hwnd, GWL_STYLE);
            let clean_style = style
                & !(WS_CAPTION.0 as isize)
                & !(WS_THICKFRAME.0 as isize)
                & !(WS_BORDER.0 as isize)
                & !(WS_DLGFRAME.0 as isize);
            SetWindowLongPtrW(hwnd, GWL_STYLE, clean_style);

            let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
            let clean_ex = (ex_style & !(WS_EX_APPWINDOW.0 as isize))
                | (WS_EX_TOOLWINDOW.0 as isize)
                | (WS_EX_NOACTIVATE.0 as isize);
            SetWindowLongPtrW(hwnd, GWL_EXSTYLE, clean_ex);

            let _ = SetWindowPos(
                hwnd,
                HWND_TOPMOST,
                0,
                0,
                0,
                0,
                SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE | SWP_FRAMECHANGED,
            );
            logger::log_line(
                "taskbar_guard",
                &format!("Configured taskbar overlay hwnd={hwnd_raw} (TOOLWINDOW|NOACTIVATE)"),
            );
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::KEEP_NATIVE_TASKBAR_HIDDEN;
    use std::sync::atomic::Ordering;

    pub fn set_work_area_bottom_margin(_phys_margin: i32) -> Result<(), String> {
        Ok(())
    }

    pub fn restore_work_area() {}

    pub fn set_native_taskbar_visible(visible: bool) -> Result<(), String> {
        KEEP_NATIVE_TASKBAR_HIDDEN.store(!visible, Ordering::SeqCst);
        Ok(())
    }

    pub fn configure_taskbar_overlay_hwnd(_hwnd_raw: isize) {}
}

pub use imp::{
    configure_taskbar_overlay_hwnd, restore_work_area, set_native_taskbar_visible,
    set_work_area_bottom_margin,
};

/// Installs a Rust panic hook that ALWAYS restores the native Windows taskbar & work area if anything crashes.
pub fn install_crash_safe_hook() {
    let default_hook = std::panic::take_hook();
    std::panic::set_hook(Box::new(move |panic_info| {
        logger::log_line("panic", &format!("Panic triggered safe restore: {panic_info}"));
        restore_work_area();
        let _ = set_native_taskbar_visible(true);
        default_hook(panic_info);
    }));
}
