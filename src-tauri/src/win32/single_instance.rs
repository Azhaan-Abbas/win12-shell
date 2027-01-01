use crate::win32::logger;

#[cfg(target_os = "windows")]
mod imp {
    use super::logger;
    use std::sync::OnceLock;
    use windows::core::w;
    use windows::Win32::Foundation::{GetLastError, ERROR_ALREADY_EXISTS};
    use windows::Win32::System::Threading::CreateMutexW;

    static MUTEX_HANDLE: OnceLock<isize> = OnceLock::new();

    /// Acquires a process-wide Windows named mutex so two Win12 Shell instances never overlap.
    /// Returns `true` if this is the primary instance, `false` if another instance is already running.
    pub fn acquire_single_instance_lock() -> bool {
        unsafe {
            match CreateMutexW(None, false, w!("Local\\Win12ShellDesktopSingleInstanceMutex")) {
                Ok(handle) => {
                    if GetLastError() == ERROR_ALREADY_EXISTS {
                        logger::log_line(
                            "single_instance",
                            "Another Win12 Shell instance is already running; exiting duplicate.",
                        );
                        return false;
                    }
                    let _ = MUTEX_HANDLE.set(handle.0 as isize);
                    logger::log_line("single_instance", "Acquired primary Win12 Shell instance lock.");
                    true
                }
                Err(e) => {
                    logger::log_line(
                        "single_instance",
                        &format!("CreateMutexW warning ({e}); continuing startup."),
                    );
                    true
                }
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    pub fn acquire_single_instance_lock() -> bool {
        true
    }
}

pub use imp::acquire_single_instance_lock;
