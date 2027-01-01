// Prevents additional console window on Windows in release, DO NOT REMOVE!!
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
    // Phase 5 will register the crash-safe Shell_TrayWnd restoration panic hook here.
    win12_shell_lib::run()
}
