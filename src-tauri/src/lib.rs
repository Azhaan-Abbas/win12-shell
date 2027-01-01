mod commands;
mod db;
mod win32;

use commands::fs_ops::{
    copy_or_move_entries, create_folder, create_text_file, delete_to_trash, get_known_folders,
    list_directory, open_file_default, rename_entry,
};
use commands::shell_ipc::{
    notify_bluetooth_toggle, set_active_scene, set_system_volume, update_widget_bounds,
};
use commands::system::{
    attach_wallpaper_workerw, broadcast_shell_state, close_native_window, compress_to_zip,
    connect_real_bluetooth_device, connect_real_wifi, connect_real_wifi_with_password,
    copy_stash_to_clipboard, create_restore_point, detach_wallpaper_workerw, disconnect_real_wifi,
    emergency_restore_shell, extract_zip_archive, focus_native_window, forget_real_wifi,
    get_audio_mute, get_device_info, get_live_network_speed, get_native_volume, get_radio_states,
    get_real_bluetooth_devices, get_real_wifi_networks, get_system_telemetry, get_windows_username,
    launch_app_action, launch_native_app, list_audio_outputs, list_audio_sessions, list_native_windows,
    open_system_restore_ui, open_windows_settings_page, open_with_dialog, quit_win12_shell,
    read_image_preview_base64, run_power_action, run_terminal_command, search_windows_system, seek_media_position,
    send_media_key, set_audio_mute, set_audio_session_mute, set_audio_session_volume, set_default_audio_output, set_desktop_work_area,
    set_native_taskbar_hidden, set_real_bluetooth_enabled, set_real_brightness,
    set_real_wifi_enabled, set_taskbar_overlay_height, set_widget_hit_rects,
    set_windows_night_light, set_windows_power_mode, snap_native_split_pair, start_native_drag, sync_windows_terminal_theme,
    toggle_windows_theme,
};
use commands::tags_collections::{
    create_collection, create_tag, delete_collection, get_all_file_tags, list_collections,
    list_tags, toggle_file_tag,
};
use tauri::{DragDropEvent, Emitter, Manager, RunEvent, WindowEvent};

#[tauri::command]
fn apply_window_backdrop(
    app: tauri::AppHandle,
    window_label: String,
    mode: String,
    rounded: bool,
) -> Result<(), String> {
    #[cfg(target_os = "windows")]
    {
        let win = app
            .get_webview_window(&window_label)
            .ok_or_else(|| format!("Window '{window_label}' not found"))?;
        let hwnd = win.hwnd().map_err(|e| e.to_string())?.0 as isize;
        let style = win32::dwm::BackdropStyle::from_str(&mode);
        win32::dwm::apply_window_backdrop(hwnd, style, rounded)
    }
    #[cfg(not(target_os = "windows"))]
    {
        let _ = (app, window_label, mode, rounded);
        Ok(())
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    win32::logger::init_session_log();
    if !win32::single_instance::acquire_single_instance_lock() {
        return;
    }
    win32::taskbar_guard::install_crash_safe_hook();

    let app = tauri::Builder::default()
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("win12-shell"));
            let db_state = db::init_database(data_dir).expect("failed to initialize SQLite DB");
            app.manage(db_state);

            let handle = app.handle().clone();

            #[cfg(target_os = "windows")]
            let wallpaper_hwnd = app
                .get_webview_window("wallpaper")
                .and_then(|w| w.hwnd().ok())
                .map(|h| h.0 as isize)
                .unwrap_or(0);
            #[cfg(not(target_os = "windows"))]
            let wallpaper_hwnd = 0isize;

            #[cfg(target_os = "windows")]
            let taskbar_hwnd = app
                .get_webview_window("taskbar")
                .and_then(|w| w.hwnd().ok())
                .map(|h| h.0 as isize)
                .unwrap_or(0);
            #[cfg(not(target_os = "windows"))]
            let taskbar_hwnd = 0isize;

            #[cfg(target_os = "windows")]
            {
                use tauri::{PhysicalPosition, PhysicalSize};
                use windows::Win32::UI::WindowsAndMessaging::{
                    GetSystemMetrics, SM_CXSCREEN, SM_CYSCREEN,
                };

                // 1. Attach interactive 3D wallpaper behind real desktop icons via WorkerW (22H2-25H2+)
                if wallpaper_hwnd != 0 {
                    let _ = win32::workerw::attach_behind_desktop_icons(wallpaper_hwnd);
                }

                // 2. Configure full-screen transparent taskbar overlay ONCE (never resizes -> zero crashes/clipping)
                if let Some(tb) = app.get_webview_window("taskbar") {
                    let (sw, sh) = unsafe {
                        (
                            GetSystemMetrics(SM_CXSCREEN).max(800) as u32,
                            GetSystemMetrics(SM_CYSCREEN).max(600) as u32,
                        )
                    };
                    let scale = tb.scale_factor().unwrap_or(1.0);
                    win32::logger::log_line(
                        "startup",
                        &format!("Primary monitor={}x{} scale_factor={scale:.2}", sw, sh),
                    );
                    let _ = tb.set_position(PhysicalPosition::new(0i32, 0i32));
                    let _ = tb.set_size(PhysicalSize::new(sw, sh));
                    let _ = tb.set_always_on_top(true);
                    let _ = tb.set_skip_taskbar(true);
                    win32::taskbar_guard::configure_taskbar_overlay_hwnd(taskbar_hwnd);
                    win32::cursor::set_taskbar_hit_height(&handle, 116);
                    win32::cursor::set_overlay_interactive(&handle, false);

                    // Native Rust DragDrop listener on taskbar overlay -> forwards real OS file drops to Smart Bar!
                    let tb_handle = handle.clone();
                    let tb_scale_win = tb.clone();
                    tb.on_window_event(move |event| {
                        if let WindowEvent::DragDrop(ev) = event {
                            let scale = tb_scale_win.scale_factor().unwrap_or(1.0).max(0.5);
                            match ev {
                                DragDropEvent::Enter { position, .. }
                                | DragDropEvent::Over { position } => {
                                    let _ = tb_handle.emit(
                                        "win12://native-drag-over",
                                        serde_json::json!({
                                            "x": position.x / scale,
                                            "y": position.y / scale,
                                        }),
                                    );
                                }
                                DragDropEvent::Leave => {
                                    let _ = tb_handle.emit("win12://native-drag-leave", ());
                                }
                                DragDropEvent::Drop { position, paths } => {
                                    let path_strs: Vec<String> = paths
                                        .iter()
                                        .map(|p| p.to_string_lossy().to_string())
                                        .collect();
                                    let _ = tb_handle.emit(
                                        "win12://native-drag-drop",
                                        serde_json::json!({
                                            "x": position.x / scale,
                                            "y": position.y / scale,
                                            "paths": path_strs,
                                        }),
                                    );
                                }
                                _ => {}
                            }
                        }
                    });
                }

                // 3. Hide native Windows 11 taskbar cleanly & reserve bottom work area (auto-restored on exit/panic)
                let _ = win32::taskbar_guard::set_native_taskbar_visible(false);
                let init_scale = app
                    .get_webview_window("taskbar")
                    .and_then(|w| w.scale_factor().ok())
                    .unwrap_or(1.0);
                let _ = win32::taskbar_guard::set_work_area_bottom_margin(
                    (78.0 * init_scale).round() as i32,
                );
            }

            // Start 60Hz cursor tracker + smart click-through overlay + Smooth-powered media/notify/screenshot watchers
            win32::cursor::register_shell_hwnds(wallpaper_hwnd, taskbar_hwnd);
            win32::cursor::start_global_cursor_tracker(handle.clone());
            win32::smart_watcher::start_smart_watchers(handle.clone());
            win32::fullscreen_guard::start_fullscreen_and_battery_guard(
                handle,
                wallpaper_hwnd,
                taskbar_hwnd,
            );
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            apply_window_backdrop,
            set_active_scene,
            update_widget_bounds,
            set_system_volume,
            notify_bluetooth_toggle,
            get_known_folders,
            list_directory,
            create_folder,
            create_text_file,
            rename_entry,
            delete_to_trash,
            copy_or_move_entries,
            open_file_default,
            list_tags,
            create_tag,
            toggle_file_tag,
            get_all_file_tags,
            list_collections,
            create_collection,
            delete_collection,
            attach_wallpaper_workerw,
            detach_wallpaper_workerw,
            set_native_taskbar_hidden,
            get_native_volume,
            get_audio_mute,
            set_audio_mute,
            list_audio_sessions,
            set_audio_session_volume,
            set_audio_session_mute,
            get_radio_states,
            set_desktop_work_area,
            list_native_windows,
            focus_native_window,
            close_native_window,
            snap_native_split_pair,
            launch_native_app,
            launch_app_action,
            search_windows_system,
            open_with_dialog,
            compress_to_zip,
            extract_zip_archive,
            get_live_network_speed,
            open_windows_settings_page,
            run_power_action,
            run_terminal_command,
            sync_windows_terminal_theme,
            create_restore_point,
            open_system_restore_ui,
            emergency_restore_shell,
            get_system_telemetry,
            get_device_info,
            set_taskbar_overlay_height,
            broadcast_shell_state,
            quit_win12_shell,
            get_real_wifi_networks,
            connect_real_wifi,
            connect_real_wifi_with_password,
            disconnect_real_wifi,
            forget_real_wifi,
            set_real_wifi_enabled,
            get_real_bluetooth_devices,
            set_real_bluetooth_enabled,
            set_real_brightness,
            send_media_key,
            seek_media_position,
            read_image_preview_base64,
            set_windows_night_light,
            set_windows_power_mode,
            connect_real_bluetooth_device,
            copy_stash_to_clipboard,
            get_windows_username,
            list_audio_outputs,
            set_default_audio_output,
            set_widget_hit_rects,
            start_native_drag,
            toggle_windows_theme,
        ])
        .build(tauri::generate_context!())
        .expect("error while building Win12 Shell");

    app.run(|_app_handle, event| {
        if let RunEvent::Exit = event {
            win32::logger::log_line("shutdown", "Clean exit — restoring native Windows 11 taskbar.");
            let _ = win32::taskbar_guard::set_native_taskbar_visible(true);
        }
    });
}
