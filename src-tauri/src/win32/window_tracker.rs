use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct NativeWindowInfo {
    pub hwnd: isize,
    pub title: String,
    pub process_name: String,
}

#[cfg(target_os = "windows")]
mod imp {
    use super::NativeWindowInfo;
    use std::ffi::c_void;
    use windows::core::PWSTR;
    use windows::Win32::Foundation::{CloseHandle, BOOL, HWND, LPARAM};
    use windows::Win32::Graphics::Dwm::{DwmGetWindowAttribute, DWMWA_CLOAKED};
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        EnumWindows, GetSystemMetrics, GetWindowLongPtrW, GetWindowTextLengthW, GetWindowTextW,
        GetWindowThreadProcessId, IsWindowVisible, SetForegroundWindow, SetWindowPos, ShowWindow,
        GWL_EXSTYLE, HWND_TOP, SM_CXSCREEN, SM_CYSCREEN, SWP_SHOWWINDOW, SW_RESTORE,
        WS_EX_TOOLWINDOW,
    };

    unsafe fn get_process_name(hwnd: HWND) -> String {
        let mut pid: u32 = 0;
        GetWindowThreadProcessId(hwnd, Some(&mut pid));
        if pid == 0 {
            return String::new();
        }
        let Ok(handle) = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid) else {
            return String::new();
        };
        let mut buf = [0u16; 260];
        let mut size = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut size,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if !ok || size == 0 {
            return String::new();
        }
        let full = String::from_utf16_lossy(&buf[..size as usize]);
        full.rsplit('\\')
            .next()
            .unwrap_or(&full)
            .to_lowercase()
    }

    unsafe extern "system" fn collect_proc(hwnd: HWND, lparam: LPARAM) -> BOOL {
        let list = &mut *(lparam.0 as *mut Vec<NativeWindowInfo>);
        if !IsWindowVisible(hwnd).as_bool() {
            return BOOL(1);
        }

        // Skip floating tool windows (like our own overlay or tooltips)
        let ex_style = GetWindowLongPtrW(hwnd, GWL_EXSTYLE);
        if (ex_style & (WS_EX_TOOLWINDOW.0 as isize)) != 0 {
            return BOOL(1);
        }

        // Skip cloaked UWP background windows
        let mut cloaked: u32 = 0;
        let _ = DwmGetWindowAttribute(
            hwnd,
            DWMWA_CLOAKED,
            &mut cloaked as *mut u32 as *mut c_void,
            std::mem::size_of::<u32>() as u32,
        );
        if cloaked != 0 {
            return BOOL(1);
        }

        let len = GetWindowTextLengthW(hwnd);
        if len <= 0 {
            return BOOL(1);
        }
        let mut buf = vec![0u16; (len + 1) as usize];
        let copied = GetWindowTextW(hwnd, &mut buf);
        let title = String::from_utf16_lossy(&buf[..copied as usize])
            .trim()
            .to_string();

        if !title.is_empty()
            && !title.starts_with("Win12 Shell")
            && title != "Program Manager"
            && title != "Windows Input Experience"
        {
            let process_name = get_process_name(hwnd);
            list.push(NativeWindowInfo {
                hwnd: hwnd.0 as isize,
                title,
                process_name,
            });
        }
        BOOL(1)
    }

    pub fn list_running_windows() -> Vec<NativeWindowInfo> {
        let mut list: Vec<NativeWindowInfo> = Vec::new();
        unsafe {
            let ptr = &mut list as *mut Vec<NativeWindowInfo> as isize;
            let _ = EnumWindows(Some(collect_proc), LPARAM(ptr));
        }
        list
    }

    pub fn focus_native_window(hwnd_raw: isize) -> Result<(), String> {
        unsafe {
            let hwnd = HWND(hwnd_raw as *mut _);
            let _ = ShowWindow(hwnd, SW_RESTORE);
            let _ = SetForegroundWindow(hwnd);
            Ok(())
        }
    }

    pub fn snap_native_split_pair(left_hwnd: isize, right_hwnd: isize) -> Result<(), String> {
        unsafe {
            let sw = GetSystemMetrics(SM_CXSCREEN);
            let sh = GetSystemMetrics(SM_CYSCREEN) - 72;
            let half = sw / 2;

            let left = HWND(left_hwnd as *mut _);
            let right = HWND(right_hwnd as *mut _);
            let _ = ShowWindow(left, SW_RESTORE);
            let _ = ShowWindow(right, SW_RESTORE);

            let _ = SetWindowPos(left, HWND_TOP, 8, 8, half - 12, sh - 16, SWP_SHOWWINDOW);
            let _ = SetWindowPos(right, HWND_TOP, half + 4, 8, half - 12, sh - 16, SWP_SHOWWINDOW);
            Ok(())
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::NativeWindowInfo;
    pub fn list_running_windows() -> Vec<NativeWindowInfo> {
        Vec::new()
    }
    pub fn focus_native_window(_hwnd_raw: isize) -> Result<(), String> {
        Ok(())
    }
    pub fn snap_native_split_pair(_left_hwnd: isize, _right_hwnd: isize) -> Result<(), String> {
        Ok(())
    }
}

pub use imp::{focus_native_window, list_running_windows, snap_native_split_pair};
