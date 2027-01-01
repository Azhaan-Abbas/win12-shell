use crate::win32::logger;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BackdropStyle {
    AcrylicLight,
    AcrylicDark,
    MicaLight,
    MicaDark,
    None,
}

impl BackdropStyle {
    pub fn from_str(mode: &str) -> Self {
        match mode.to_lowercase().as_str() {
            "acrylic-light" | "light" => Self::AcrylicLight,
            "acrylic-dark" | "dark" => Self::AcrylicDark,
            "mica-light" => Self::MicaLight,
            "mica-dark" => Self::MicaDark,
            _ => Self::None,
        }
    }
}

#[cfg(target_os = "windows")]
mod imp {
    use super::{logger, BackdropStyle};
    use std::ffi::c_void;
    use std::mem::size_of;
    use windows::core::{s, PCSTR};
    use windows::Win32::Foundation::{BOOL, HWND};
    use windows::Win32::Graphics::Dwm::{
        DwmSetWindowAttribute, DWMWA_SYSTEMBACKDROP_TYPE, DWMWA_USE_IMMERSIVE_DARK_MODE,
        DWMWA_WINDOW_CORNER_PREFERENCE, DWMWCP_ROUND,
    };
    use windows::Win32::System::LibraryLoader::{GetModuleHandleA, GetProcAddress};

    #[repr(C)]
    struct AccentPolicy {
        accent_state: u32,
        accent_flags: u32,
        gradient_color: u32, // ABGR
        animation_id: u32,
    }

    #[repr(C)]
    struct WindowCompositionAttribData {
        attrib: u32,
        pv_data: *mut c_void,
        cb_data: usize,
    }

    type SetWindowCompositionAttributeFn =
        unsafe extern "system" fn(HWND, *mut WindowCompositionAttribData) -> BOOL;

    const WCA_ACCENT_POLICY: u32 = 19;
    const ACCENT_DISABLED: u32 = 0;
    const ACCENT_ENABLE_ACRYLICBLURBEHIND: u32 = 4;

    // DWM_SYSTEMBACKDROP_TYPE values (Windows 11 22H2+)
    const DWMSBT_NONE: i32 = 1;
    const DWMSBT_MAINWINDOW: i32 = 2; // Mica
    const DWMSBT_TRANSIENTWINDOW: i32 = 3; // Acrylic

    unsafe fn apply_swca_acrylic(hwnd: HWND, enable: bool, abgr_tint: u32) -> bool {
        let Ok(user32) = GetModuleHandleA(s!("user32.dll")) else {
            return false;
        };
        let Some(proc_addr) = GetProcAddress(user32, PCSTR(b"SetWindowCompositionAttribute\0".as_ptr())) else {
            return false;
        };
        let swca: SetWindowCompositionAttributeFn = std::mem::transmute(proc_addr);
        let mut policy = AccentPolicy {
            accent_state: if enable {
                ACCENT_ENABLE_ACRYLICBLURBEHIND
            } else {
                ACCENT_DISABLED
            },
            accent_flags: 2,
            gradient_color: abgr_tint,
            animation_id: 0,
        };
        let mut data = WindowCompositionAttribData {
            attrib: WCA_ACCENT_POLICY,
            pv_data: (&mut policy as *mut AccentPolicy).cast::<c_void>(),
            cb_data: size_of::<AccentPolicy>(),
        };
        swca(hwnd, &mut data).as_bool()
    }

    pub fn apply_window_backdrop(
        hwnd_raw: isize,
        style: BackdropStyle,
        rounded: bool,
    ) -> Result<(), String> {
        if hwnd_raw == 0 {
            return Err("Invalid window handle (0)".to_string());
        }
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);

            if rounded {
                let pref = DWMWCP_ROUND;
                let _ = DwmSetWindowAttribute(
                    hwnd,
                    DWMWA_WINDOW_CORNER_PREFERENCE,
                    std::ptr::from_ref(&pref).cast::<c_void>(),
                    size_of::<i32>() as u32,
                );
            }

            let is_dark: BOOL = BOOL(matches!(
                style,
                BackdropStyle::AcrylicDark | BackdropStyle::MicaDark
            ) as i32);
            let _ = DwmSetWindowAttribute(
                hwnd,
                DWMWA_USE_IMMERSIVE_DARK_MODE,
                (&is_dark as *const BOOL).cast::<c_void>(),
                size_of::<BOOL>() as u32,
            );

            let backdrop_type: i32 = match style {
                BackdropStyle::AcrylicLight | BackdropStyle::AcrylicDark => DWMSBT_TRANSIENTWINDOW,
                BackdropStyle::MicaLight | BackdropStyle::MicaDark => DWMSBT_MAINWINDOW,
                BackdropStyle::None => DWMSBT_NONE,
            };

            let dwm_res = DwmSetWindowAttribute(
                hwnd,
                DWMWA_SYSTEMBACKDROP_TYPE,
                (&backdrop_type as *const i32).cast::<c_void>(),
                size_of::<i32>() as u32,
            );

            // Also apply tuned acrylic blur via SetWindowCompositionAttribute for acrylic modes
            // ABGR hex: Light frosted white = 0xB8FCF8F8, Dark plum-charcoal = 0xBC1E101A
            let swca_ok = match style {
                BackdropStyle::AcrylicLight => apply_swca_acrylic(hwnd, true, 0xB8FCF8F8),
                BackdropStyle::AcrylicDark => apply_swca_acrylic(hwnd, true, 0xBC1E101A),
                BackdropStyle::None => apply_swca_acrylic(hwnd, false, 0),
                _ => true,
            };

            logger::log_line(
                "dwm",
                &format!(
                    "hwnd={hwnd_raw} style={style:?} rounded={rounded} dwm_ok={} swca_ok={swca_ok}",
                    dwm_res.is_ok()
                ),
            );
            Ok(())
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::{logger, BackdropStyle};

    pub fn apply_window_backdrop(
        hwnd_raw: isize,
        style: BackdropStyle,
        rounded: bool,
    ) -> Result<(), String> {
        logger::log_line(
            "dwm",
            &format!("non-windows noop hwnd={hwnd_raw} style={style:?} rounded={rounded}"),
        );
        Ok(())
    }
}

pub use imp::apply_window_backdrop;
