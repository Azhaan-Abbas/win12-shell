use std::fs::OpenOptions;
use std::io::Write;
use std::path::PathBuf;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};

static LOG_LOCK: Mutex<()> = Mutex::new(());

pub fn log_path() -> PathBuf {
    std::env::temp_dir().join("win12-shell-startup.log")
}

pub fn log_line(scope: &str, message: &str) {
    let _guard = LOG_LOCK.lock();
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Ok(mut file) = OpenOptions::new()
        .create(true)
        .append(true)
        .open(log_path())
    {
        let _ = writeln!(file, "[{ts}] [{scope}] {message}");
    }
}

pub fn init_session_log() {
    let _guard = LOG_LOCK.lock();
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    if let Ok(mut file) = OpenOptions::new()
        .create(true)
        .write(true)
        .truncate(true)
        .open(log_path())
    {
        let _ = writeln!(
            file,
            "=== Win12 Shell Startup Diagnostics (epoch={ts}) ==="
        );
    }
}
