import { invoke } from "@tauri-apps/api/core";
import type { BluetoothDevice, NormalizedWidgetBounds, SceneId, WifiNetwork } from "./events";

export interface NativeWindowInfo {
  hwnd: number;
  title: string;
  processName?: string;
}

export interface SystemTelemetry {
  battery_percent: number;
  is_charging: boolean;
  is_windows: boolean;
}

export interface SystemSearchHit {
  id: string;
  name: string;
  kind: "system" | "app" | "folder" | "file" | string;
  target: string;
  subtitle: string;
}

export interface LiveNetSpeed {
  down_kbps: number;
  up_kbps: number;
}

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export async function setTaskbarOverlayHeight(height: number): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_taskbar_overlay_height", { height });
  } catch {
    // ignore
  }
}

export async function broadcastShellState(payload: Record<string, unknown>): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("broadcast_shell_state", { payload });
  } catch {
    // ignore
  }
}

export async function quitWin12Shell(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("quit_win12_shell");
}

export async function syncSceneToShell(scene: SceneId): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_active_scene", { scene });
  } catch (err) {
    console.warn("[Win12 IPC] set_active_scene skipped:", err);
  }
}

export async function syncWidgetBoundsToShell(
  widgetsActive: boolean,
  widgets: NormalizedWidgetBounds[]
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("update_widget_bounds", { widgetsActive, widgets });
  } catch (err) {
    console.warn("[Win12 IPC] update_widget_bounds skipped:", err);
  }
}

export async function getNativeVolume(): Promise<number | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<number>("get_native_volume");
  } catch {
    return null;
  }
}

export async function setSystemVolume(level: number): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_system_volume", { level });
  } catch (err) {
    console.warn("[Win12 IPC] set_system_volume skipped:", err);
  }
}

export async function getRealWifiNetworks(): Promise<WifiNetwork[]> {
  if (!isTauriRuntime()) return [];
  try {
    return await invoke<WifiNetwork[]>("get_real_wifi_networks");
  } catch {
    return [];
  }
}

export async function connectRealWifi(ssid: string): Promise<string> {
  if (!isTauriRuntime()) return `Connected to ${ssid}`;
  return await invoke<string>("connect_real_wifi", { ssid });
}

export async function setRealWifiEnabled(enabled: boolean): Promise<string> {
  if (!isTauriRuntime()) return enabled ? "Wi-Fi enabled" : "Wi-Fi disabled";
  return await invoke<string>("set_real_wifi_enabled", { enabled });
}

export async function getRealBluetoothDevices(): Promise<BluetoothDevice[]> {
  if (!isTauriRuntime()) return [];
  try {
    return await invoke<BluetoothDevice[]>("get_real_bluetooth_devices");
  } catch {
    return [];
  }
}

export async function setRealBluetoothEnabled(enabled: boolean): Promise<string> {
  if (!isTauriRuntime()) return enabled ? "Bluetooth on" : "Bluetooth off";
  return await invoke<string>("set_real_bluetooth_enabled", { enabled });
}

export async function setRealBrightness(level: number): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_real_brightness", { level });
  } catch {
    // ignore
  }
}

export async function sendMediaKey(key: "play_pause" | "next" | "prev"): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("send_media_key", { key });
  } catch {
    // ignore
  }
}

export async function setWindowsPowerMode(mode: "efficiency" | "balanced" | "performance"): Promise<string> {
  if (!isTauriRuntime()) return `Power mode: ${mode}`;
  return await invoke<string>("set_windows_power_mode", { mode });
}

export async function toggleWindowsTheme(dark: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("toggle_windows_theme", { dark });
  } catch {
    // ignore
  }
}

export async function notifyBluetoothToggle(deviceName: string, connected: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("notify_bluetooth_toggle", { deviceName, connected });
  } catch (err) {
    console.warn("[Win12 IPC] notify_bluetooth_toggle skipped:", err);
  }
}

export async function attachWallpaperWorkerW(): Promise<void> {
  if (!isTauriRuntime()) throw new Error("Run the Windows 11 .exe to attach WorkerW");
  await invoke("attach_wallpaper_workerw");
}

export async function detachWallpaperWorkerW(): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("detach_wallpaper_workerw");
}

export async function setNativeTaskbarHidden(hidden: boolean): Promise<void> {
  if (!isTauriRuntime()) throw new Error("Run the Windows 11 .exe to control Shell_TrayWnd");
  await invoke("set_native_taskbar_hidden", { hidden });
}

export async function listNativeWindows(): Promise<NativeWindowInfo[]> {
  if (!isTauriRuntime()) return [];
  try {
    return await invoke<NativeWindowInfo[]>("list_native_windows");
  } catch {
    return [];
  }
}

export async function focusNativeWindow(hwnd: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("focus_native_window", { hwnd });
}

export async function closeNativeWindow(hwnd: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("close_native_window", { hwnd });
}

export async function snapNativeSplitPair(leftHwnd: number, rightHwnd: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("snap_native_split_pair", { leftHwnd, rightHwnd });
}

export async function launchNativeApp(appId: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return await invoke<string>("launch_native_app", { appId });
}

export async function searchWindowsSystem(query: string): Promise<SystemSearchHit[]> {
  const q = query.trim();
  if (!q) return [];
  if (!isTauriRuntime()) {
    const mockBuiltins: SystemSearchHit[] = [
      { id: "sys-rb", name: "Recycle Bin", kind: "system", target: "shell:RecycleBinFolder", subtitle: "System Folder" },
      { id: "sys-cp", name: "Control Panel", kind: "system", target: "control.exe", subtitle: "Windows System" },
      { id: "sys-tm", name: "Task Manager", kind: "system", target: "taskmgr.exe", subtitle: "Windows System" },
      { id: "sys-dm", name: "Device Manager", kind: "system", target: "devmgmt.msc", subtitle: "Windows System" },
      { id: "sys-cmd", name: "Command Prompt", kind: "system", target: "cmd.exe", subtitle: "Developer Tool" },
      { id: "sys-wt", name: "Windows Terminal", kind: "system", target: "wt", subtitle: "Developer Tool" },
      { id: "sys-ps", name: "PowerShell", kind: "system", target: "powershell.exe", subtitle: "Developer Tool" },
      { id: "sys-np", name: "Notepad", kind: "system", target: "notepad.exe", subtitle: "Windows App" },
      { id: "sys-calc", name: "Calculator", kind: "system", target: "calc.exe", subtitle: "Windows App" },
      { id: "sys-snip", name: "Snipping Tool", kind: "system", target: "ms-screenclip:", subtitle: "Windows App" },
    ];
    const lower = q.toLowerCase();
    return mockBuiltins.filter(
      (b) => b.name.toLowerCase().includes(lower) || b.subtitle.toLowerCase().includes(lower)
    );
  }
  try {
    return await invoke<SystemSearchHit[]>("search_windows_system", { query: q });
  } catch {
    return [];
  }
}

export async function launchAppAction(
  target: string,
  action: "open" | "run_admin" | "open_location" | "uninstall"
): Promise<string> {
  if (!isTauriRuntime()) return `Preview: ${action} -> ${target}`;
  return await invoke<string>("launch_app_action", { target, action });
}

export async function openWithDialog(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("open_with_dialog", { path });
}

export async function compressToZip(path: string): Promise<string> {
  if (!isTauriRuntime()) return `Compressed ${path}.zip`;
  return await invoke<string>("compress_to_zip", { path });
}

export async function extractZipArchive(path: string): Promise<string> {
  if (!isTauriRuntime()) return `Extracted ${path}`;
  return await invoke<string>("extract_zip_archive", { path });
}

export async function getLiveNetworkSpeed(): Promise<LiveNetSpeed | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<LiveNetSpeed>("get_live_network_speed");
  } catch {
    return null;
  }
}

export async function openWindowsSettingsPage(page: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("open_windows_settings_page", { page });
}

export async function runPowerAction(action: "lock" | "sleep" | "restart" | "shutdown"): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  return await invoke<string>("run_power_action", { action });
}

export async function createRestorePoint(label = "Win12 Shell Safe Backup"): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error("Run the Windows 11 .exe to create a real Windows System Restore Point.");
  }
  return await invoke<string>("create_restore_point", { label });
}

export async function openSystemRestoreUi(): Promise<string> {
  if (!isTauriRuntime()) {
    throw new Error("Run the Windows 11 .exe to launch Windows System Restore (rstrui.exe).");
  }
  return await invoke<string>("open_system_restore_ui");
}

export async function emergencyRestoreShell(): Promise<string> {
  if (!isTauriRuntime()) {
    return "Preview mode: on Windows 11 .exe this immediately restores Shell_TrayWnd & detaches WorkerW.";
  }
  return await invoke<string>("emergency_restore_shell");
}

export async function getSystemTelemetry(): Promise<SystemTelemetry | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<SystemTelemetry>("get_system_telemetry");
  } catch {
    return null;
  }
}

export async function connectRealWifiWithPassword(
  ssid: string,
  password?: string
): Promise<string> {
  if (!isTauriRuntime()) return `Connected to ${ssid}`;
  return invoke<string>("connect_real_wifi_with_password", {
    ssid,
    password: password ?? null,
  });
}

export async function disconnectRealWifi(): Promise<string> {
  if (!isTauriRuntime()) return "Disconnected from Wi-Fi";
  return invoke<string>("disconnect_real_wifi");
}

export async function forgetRealWifi(ssid: string): Promise<string> {
  if (!isTauriRuntime()) return `Forgot ${ssid}`;
  return invoke<string>("forget_real_wifi", { ssid });
}

export async function setWindowsNightLight(enabled: boolean): Promise<string> {
  if (!isTauriRuntime()) return enabled ? "Night Light ON" : "Night Light OFF";
  return invoke<string>("set_windows_night_light", { enabled });
}


export interface AudioOutputDevice {
  id: string;
  name: string;
  isDefault: boolean;
  isHeadphones: boolean;
}

export async function listAudioOutputs(): Promise<AudioOutputDevice[]> {
  if (!isTauriRuntime()) {
    return [{ id: "preview-spk", name: "Speakers (System Audio)", isDefault: true, isHeadphones: false }];
  }
  try {
    return await invoke<AudioOutputDevice[]>("list_audio_outputs");
  } catch {
    return [];
  }
}

export async function setDefaultAudioOutput(deviceId: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke("set_default_audio_output", { deviceId });
}

export async function connectRealBluetoothDevice(
  id: string,
  name: string,
  paired: boolean
): Promise<string> {
  if (!isTauriRuntime()) return `Connecting to ${name}`;
  return await invoke<string>("connect_real_bluetooth_device", { id, name, paired });
}

export async function startNativeDrag(paths: string[], text?: string | null): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    return await invoke<boolean>("start_native_drag", { paths, text: text ?? null });
  } catch {
    return false;
  }
}

export async function copyStashToClipboard(paths: string[], text?: string | null): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    return await invoke<boolean>("copy_stash_to_clipboard", { paths, text: text ?? null });
  } catch {
    return false;
  }
}

export async function setWidgetHitRects(
  rects: { x: number; y: number; width: number; height: number }[]
): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_widget_hit_rects", { rects });
  } catch {
    // ignore
  }
}

export async function getWindowsUsername(): Promise<string> {
  if (!isTauriRuntime()) return "Azhaan";
  try {
    const u = await invoke<string>("get_windows_username");
    return u && u.trim().length > 0 ? u.trim() : "User";
  } catch {
    return "User";
  }
}

export async function seekMediaPosition(seconds: number): Promise<boolean> {
  if (!isTauriRuntime()) return false;
  try {
    return await invoke<boolean>("seek_media_position", { seconds });
  } catch {
    return false;
  }
}

export async function readImagePreviewBase64(path: string): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<string | null>("read_image_preview_base64", { path });
  } catch {
    return null;
  }
}

export interface RadioStates {
  wifiEnabled: boolean;
  bluetoothEnabled: boolean;
}

export async function getRadioStates(): Promise<RadioStates | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<RadioStates>("get_radio_states");
  } catch {
    return null;
  }
}

export async function setDesktopWorkArea(bottomMarginLogical: number): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_desktop_work_area", { bottomMarginLogical });
  } catch {
    // ignore
  }
}

export async function getAudioMute(): Promise<boolean | null> {
  if (!isTauriRuntime()) return null;
  try {
    return await invoke<boolean>("get_audio_mute");
  } catch {
    return null;
  }
}

export async function setAudioMute(muted: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_audio_mute", { muted });
  } catch {
    // ignore
  }
}

export interface AudioAppSession {
  pid: number;
  name: string;
  volume: number;
  muted: boolean;
  isSystemSounds: boolean;
}

export async function listAudioSessions(): Promise<AudioAppSession[]> {
  if (!isTauriRuntime()) {
    return [
      { pid: 1001, name: "Spotify", volume: 85, muted: false, isSystemSounds: false },
      { pid: 1002, name: "Google Chrome", volume: 64, muted: false, isSystemSounds: false },
      { pid: 0, name: "System Sounds", volume: 50, muted: false, isSystemSounds: true },
    ];
  }
  try {
    return await invoke<AudioAppSession[]>("list_audio_sessions");
  } catch {
    return [];
  }
}

export async function setAudioSessionVolume(pid: number, level: number): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_audio_session_volume", { pid, level });
  } catch {
    // ignore
  }
}

export async function setAudioSessionMute(pid: number, muted: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  try {
    await invoke("set_audio_session_mute", { pid, muted });
  } catch {
    // ignore
  }
}

export interface DeviceInfo {
  computerName: string;
  username: string;
  osVersion: string;
  cpuName: string;
  ramGb: number;
}

export async function getDeviceInfo(): Promise<DeviceInfo> {
  if (!isTauriRuntime()) {
    return {
      computerName: "AZHAAN-BOOK",
      username: "Azhaan",
      osVersion: "Windows 11 Pro (24H2)",
      cpuName: "Intel Core Ultra 7",
      ramGb: 16,
    };
  }
  try {
    return await invoke<DeviceInfo>("get_device_info");
  } catch {
    return {
      computerName: "WIN12-PC",
      username: "User",
      osVersion: "Windows 11",
      cpuName: "x64 Processor",
      ramGb: 16,
    };
  }
}

export interface TerminalExecResult {
  stdout: string;
  stderr: string;
  cwd: string;
  exitCode: number;
}

export async function runTerminalCommand(
  shell: "cmd" | "powershell",
  command: string,
  cwd: string
): Promise<TerminalExecResult> {
  if (!isTauriRuntime()) {
    const low = command.trim().toLowerCase();
    if (low === "ver") {
      return {
        stdout: "Microsoft Windows [Version 10.0.26100.Win12]",
        stderr: "",
        cwd,
        exitCode: 0,
      };
    }
    if (low === "whoami") {
      return { stdout: "azhaan-book\\azhaan", stderr: "", cwd, exitCode: 0 };
    }
    if (low === "dir" || low === "ls") {
      return {
        stdout: "Desktop   Documents   Downloads   Pictures   Projects",
        stderr: "",
        cwd,
        exitCode: 0,
      };
    }
    return {
      stdout: `[Preview mode] Ran "${command}" in ${shell}`,
      stderr: "",
      cwd,
      exitCode: 0,
    };
  }
  return await invoke<TerminalExecResult>("run_terminal_command", { shell, command, cwd });
}

export async function syncWindowsTerminalTheme(dark: boolean): Promise<string> {
  if (!isTauriRuntime()) {
    return "Preview mode: Windows Terminal frosted theme sync runs in the Windows 11 .EXE.";
  }
  return await invoke<string>("sync_windows_terminal_theme", { dark });
}
