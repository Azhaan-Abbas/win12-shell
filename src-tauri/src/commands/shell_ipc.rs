use crate::win32::audio;
use serde::{Deserialize, Serialize};
use tauri::{AppHandle, Emitter};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct NormalizedWidgetBounds {
    pub id: String,
    pub x: f64,
    pub y: f64,
    pub half_width: f64,
    pub half_height: f64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WidgetBoundsEvent {
    pub widgets_active: bool,
    pub widgets: Vec<NormalizedWidgetBounds>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct BluetoothToastEvent {
    pub device_name: String,
    pub connected: bool,
}

#[tauri::command]
pub fn set_active_scene(app: AppHandle, scene: String) -> Result<(), String> {
    app.emit("win12://scene-changed", scene)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_widget_bounds(
    app: AppHandle,
    widgets_active: bool,
    widgets: Vec<NormalizedWidgetBounds>,
) -> Result<(), String> {
    app.emit(
        "win12://widget-bounds",
        WidgetBoundsEvent {
            widgets_active,
            widgets,
        },
    )
    .map_err(|e| e.to_string())
}

/// Controls real Windows 11 master system audio via Core Audio (IAudioEndpointVolume).
#[tauri::command]
pub fn set_system_volume(app: AppHandle, level: u8) -> Result<(), String> {
    let clamped = level.min(100);
    let _ = audio::set_master_volume(clamped);
    app.emit("win12://volume-changed", clamped)
        .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn notify_bluetooth_toggle(
    app: AppHandle,
    device_name: String,
    connected: bool,
) -> Result<(), String> {
    app.emit(
        "win12://bluetooth-changed",
        BluetoothToastEvent {
            device_name,
            connected,
        },
    )
    .map_err(|e| e.to_string())
}
