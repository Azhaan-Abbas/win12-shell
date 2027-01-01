use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioOutputDevice {
    pub id: String,
    pub name: String,
    pub is_default: bool,
    pub is_headphones: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AudioAppSession {
    pub pid: u32,
    pub name: String,
    pub volume: u8,
    pub muted: bool,
    pub is_system_sounds: bool,
}

#[cfg(target_os = "windows")]
#[allow(non_snake_case)]
mod imp {
    use super::{AudioAppSession, AudioOutputDevice};
    use windows::core::{interface, GUID, HRESULT, HSTRING, Interface, IUnknown, IUnknown_Vtbl, PCWSTR, PWSTR};
    use windows::Win32::Devices::Properties::DEVPKEY_Device_FriendlyName;
    use windows::Win32::Foundation::CloseHandle;
    use windows::Win32::Media::Audio::Endpoints::IAudioEndpointVolume;
    use windows::Win32::Media::Audio::{
        eCommunications, eConsole, eMultimedia, eRender, ERole, IAudioSessionControl2,
        IAudioSessionManager2, IMMDeviceEnumerator, ISimpleAudioVolume, MMDeviceEnumerator,
        DEVICE_STATE_ACTIVE,
    };
    use windows::Win32::System::Com::{
        CoCreateInstance, CoInitializeEx, CoTaskMemFree, CLSCTX_ALL, COINIT_MULTITHREADED,
        STGM_READ,
    };
    use windows::Win32::System::Threading::{
        OpenProcess, QueryFullProcessImageNameW, PROCESS_NAME_WIN32,
        PROCESS_QUERY_LIMITED_INFORMATION,
    };
    use windows::Win32::UI::Shell::PropertiesSystem::PROPERTYKEY;

    #[interface("f8679f50-850a-41cf-9c72-430f290290c8")]
    unsafe trait IPolicyConfig: IUnknown {
        fn a(&self) -> HRESULT;
        fn b(&self) -> HRESULT;
        fn c(&self) -> HRESULT;
        fn d(&self) -> HRESULT;
        fn e(&self) -> HRESULT;
        fn f(&self) -> HRESULT;
        fn g(&self) -> HRESULT;
        fn h(&self) -> HRESULT;
        fn i(&self) -> HRESULT;
        fn j(&self) -> HRESULT;
        fn SetDefaultEndpoint(&self, id: PCWSTR, role: ERole) -> HRESULT;
    }

    const CLSID_POLICY_CONFIG: GUID = GUID::from_u128(0x870af99c_171d_4f9e_af0d_e63df40c2bc9);

    unsafe fn with_endpoint<T, F: FnOnce(&IAudioEndpointVolume) -> Result<T, String>>(
        f: F,
    ) -> Result<T, String> {
        let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        let enumerator: IMMDeviceEnumerator =
            CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                .map_err(|e| format!("MMDeviceEnumerator failed: {e}"))?;
        let device = enumerator
            .GetDefaultAudioEndpoint(eRender, eConsole)
            .map_err(|e| format!("Default audio endpoint failed: {e}"))?;
        let endpoint: IAudioEndpointVolume = device
            .Activate(CLSCTX_ALL, None)
            .map_err(|e| format!("IAudioEndpointVolume activate failed: {e}"))?;
        f(&endpoint)
    }

    unsafe fn resolve_process_friendly_name(pid: u32) -> Option<String> {
        if pid == 0 {
            return Some("System Sounds".to_string());
        }
        let handle = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, false, pid).ok()?;
        let mut buf = [0u16; 260];
        let mut len = buf.len() as u32;
        let ok = QueryFullProcessImageNameW(
            handle,
            PROCESS_NAME_WIN32,
            PWSTR(buf.as_mut_ptr()),
            &mut len,
        )
        .is_ok();
        let _ = CloseHandle(handle);
        if !ok || len == 0 {
            return None;
        }
        let full = String::from_utf16_lossy(&buf[..len as usize]);
        let stem = std::path::Path::new(&full)
            .file_stem()
            .and_then(|s| s.to_str())?
            .to_string();
        if stem.is_empty() {
            return None;
        }
        let friendly = match stem.to_lowercase().as_str() {
            "msedge" => "Microsoft Edge".to_string(),
            "chrome" => "Google Chrome".to_string(),
            "firefox" => "Firefox".to_string(),
            "spotify" => "Spotify".to_string(),
            "discord" => "Discord".to_string(),
            "vlc" => "VLC Media Player".to_string(),
            "code" => "Visual Studio Code".to_string(),
            "explorer" => "File Explorer".to_string(),
            "windowsterminal" => "Windows Terminal".to_string(),
            _ => {
                let mut chars = stem.chars();
                match chars.next() {
                    Some(first) => first.to_uppercase().collect::<String>() + chars.as_str(),
                    None => stem,
                }
            }
        };
        Some(friendly)
    }

    pub fn get_master_volume() -> Result<u8, String> {
        unsafe {
            with_endpoint(|ep| {
                let scalar = ep
                    .GetMasterVolumeLevelScalar()
                    .map_err(|e| format!("GetMasterVolume failed: {e}"))?;
                Ok((scalar.clamp(0.0, 1.0) * 100.0).round() as u8)
            })
        }
    }

    pub fn set_master_volume(level: u8) -> Result<(), String> {
        unsafe {
            with_endpoint(|ep| {
                let scalar = (level.min(100) as f32) / 100.0;
                if level > 0 {
                    let _ = ep.SetMute(false, std::ptr::null());
                }
                ep.SetMasterVolumeLevelScalar(scalar, std::ptr::null())
                    .map_err(|e| format!("SetMasterVolume failed: {e}"))
            })
        }
    }

    pub fn get_mute() -> Result<bool, String> {
        unsafe {
            with_endpoint(|ep| {
                ep.GetMute()
                    .map(|b| b.as_bool())
                    .map_err(|e| format!("GetMute failed: {e}"))
            })
        }
    }

    pub fn set_mute(muted: bool) -> Result<(), String> {
        unsafe {
            with_endpoint(|ep| {
                ep.SetMute(muted, std::ptr::null())
                    .map_err(|e| format!("SetMute failed: {e}"))
            })
        }
    }

    pub fn list_audio_outputs() -> Vec<AudioOutputDevice> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let Ok(enumerator) =
                CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
            else {
                return Vec::new();
            };

            let default_id = enumerator
                .GetDefaultAudioEndpoint(eRender, eMultimedia)
                .ok()
                .and_then(|d| {
                    let p = d.GetId().ok()?;
                    let s = p.to_string().ok();
                    CoTaskMemFree(Some(p.0 as _));
                    s
                })
                .unwrap_or_default();

            let Ok(collection) = enumerator.EnumAudioEndpoints(eRender, DEVICE_STATE_ACTIVE) else {
                return Vec::new();
            };
            let count = collection.GetCount().unwrap_or(0);
            let name_key = PROPERTYKEY {
                fmtid: DEVPKEY_Device_FriendlyName.fmtid,
                pid: DEVPKEY_Device_FriendlyName.pid,
            };

            let mut out = Vec::new();
            for i in 0..count {
                let Ok(dev) = collection.Item(i) else {
                    continue;
                };
                let Ok(id_ptr) = dev.GetId() else {
                    continue;
                };
                let id = id_ptr.to_string().unwrap_or_default();
                CoTaskMemFree(Some(id_ptr.0 as _));
                if id.is_empty() {
                    continue;
                }
                let name = dev
                    .OpenPropertyStore(STGM_READ)
                    .ok()
                    .and_then(|store| store.GetValue(&name_key).ok())
                    .map(|val| val.to_string())
                    .unwrap_or_default();
                if name.is_empty() {
                    continue;
                }
                let low = name.to_lowercase();
                let is_headphones = low.contains("headphone")
                    || low.contains("headset")
                    || low.contains("earbud")
                    || low.contains("buds")
                    || low.contains("airpods")
                    || low.contains("hands-free");
                out.push(AudioOutputDevice {
                    is_default: id == default_id,
                    id,
                    name,
                    is_headphones,
                });
            }
            out.sort_by(|a, b| b.is_default.cmp(&a.is_default).then(a.name.cmp(&b.name)));
            out
        }
    }

    pub fn set_default_audio_output(device_id: String) -> Result<(), String> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let policy: IPolicyConfig =
                CoCreateInstance(&CLSID_POLICY_CONFIG, None, CLSCTX_ALL)
                    .map_err(|e| format!("IPolicyConfig failed: {e}"))?;
            let id_h = HSTRING::from(device_id);
            for role in [eConsole, eMultimedia, eCommunications] {
                let hr = policy.SetDefaultEndpoint(PCWSTR(id_h.as_ptr()), role);
                if hr.is_err() {
                    return Err(format!("SetDefaultEndpoint failed: {hr:?}"));
                }
            }
            Ok(())
        }
    }

    /// Enumerates real per-app Windows audio sessions via WASAPI IAudioSessionManager2.
    pub fn list_audio_sessions() -> Vec<AudioAppSession> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let Ok(enumerator) =
                CoCreateInstance::<_, IMMDeviceEnumerator>(&MMDeviceEnumerator, None, CLSCTX_ALL)
            else {
                return Vec::new();
            };
            let Ok(device) = enumerator.GetDefaultAudioEndpoint(eRender, eMultimedia) else {
                return Vec::new();
            };
            let Ok(mgr) = device.Activate::<IAudioSessionManager2>(CLSCTX_ALL, None) else {
                return Vec::new();
            };
            let Ok(session_enum) = mgr.GetSessionEnumerator() else {
                return Vec::new();
            };
            let count = session_enum.GetCount().unwrap_or(0);
            let mut sessions: Vec<AudioAppSession> = Vec::new();

            for i in 0..count {
                let Ok(ctrl) = session_enum.GetSession(i) else {
                    continue;
                };
                let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() else {
                    continue;
                };

                let is_system_sounds = ctrl2.IsSystemSoundsSession() == HRESULT(0);
                let pid = if is_system_sounds {
                    0
                } else {
                    ctrl2.GetProcessId().unwrap_or(0)
                };

                // Deduplicate by PID (keep first active session per process)
                if sessions.iter().any(|s| s.pid == pid && s.is_system_sounds == is_system_sounds) {
                    continue;
                }

                let display_name = if is_system_sounds {
                    "System Sounds".to_string()
                } else {
                    let raw_disp = ctrl2
                        .GetDisplayName()
                        .ok()
                        .and_then(|p| {
                            let s = p.to_string().ok();
                            CoTaskMemFree(Some(p.0 as _));
                            s
                        })
                        .unwrap_or_default();
                    if !raw_disp.is_empty() && !raw_disp.starts_with('@') {
                        raw_disp
                    } else {
                        resolve_process_friendly_name(pid)
                            .unwrap_or_else(|| format!("App (PID {pid})"))
                    }
                };

                let scalar = vol.GetMasterVolume().unwrap_or(1.0).clamp(0.0, 1.0);
                let muted = vol.GetMute().map(|b| b.as_bool()).unwrap_or(false);

                sessions.push(AudioAppSession {
                    pid,
                    name: display_name,
                    volume: (scalar * 100.0).round() as u8,
                    muted,
                    is_system_sounds,
                });
            }

            // Show user apps first, System Sounds last
            sessions.sort_by(|a, b| {
                a.is_system_sounds
                    .cmp(&b.is_system_sounds)
                    .then(a.name.to_lowercase().cmp(&b.name.to_lowercase()))
            });
            sessions
        }
    }

    pub fn set_audio_session_volume(pid: u32, level: u8) -> Result<(), String> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|e| format!("MMDeviceEnumerator failed: {e}"))?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eRender, eMultimedia)
                .map_err(|e| format!("Default audio endpoint failed: {e}"))?;
            let mgr: IAudioSessionManager2 = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("IAudioSessionManager2 activate failed: {e}"))?;
            let session_enum = mgr
                .GetSessionEnumerator()
                .map_err(|e| format!("GetSessionEnumerator failed: {e}"))?;
            let count = session_enum.GetCount().unwrap_or(0);
            let scalar = (level.min(100) as f32) / 100.0;
            let mut updated = false;

            for i in 0..count {
                let Ok(ctrl) = session_enum.GetSession(i) else {
                    continue;
                };
                let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                let is_sys = ctrl2.IsSystemSoundsSession() == HRESULT(0);
                let spid = if is_sys {
                    0
                } else {
                    ctrl2.GetProcessId().unwrap_or(0)
                };
                if spid == pid {
                    if let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() {
                        if level > 0 {
                            let _ = vol.SetMute(false, std::ptr::null());
                        }
                        vol.SetMasterVolume(scalar, std::ptr::null())
                            .map_err(|e| format!("SetMasterVolume failed: {e}"))?;
                        updated = true;
                    }
                }
            }

            if updated {
                Ok(())
            } else {
                Err(format!("No active audio session for PID {pid}"))
            }
        }
    }

    pub fn set_audio_session_mute(pid: u32, muted: bool) -> Result<(), String> {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            let enumerator: IMMDeviceEnumerator =
                CoCreateInstance(&MMDeviceEnumerator, None, CLSCTX_ALL)
                    .map_err(|e| format!("MMDeviceEnumerator failed: {e}"))?;
            let device = enumerator
                .GetDefaultAudioEndpoint(eRender, eMultimedia)
                .map_err(|e| format!("Default audio endpoint failed: {e}"))?;
            let mgr: IAudioSessionManager2 = device
                .Activate(CLSCTX_ALL, None)
                .map_err(|e| format!("IAudioSessionManager2 activate failed: {e}"))?;
            let session_enum = mgr
                .GetSessionEnumerator()
                .map_err(|e| format!("GetSessionEnumerator failed: {e}"))?;
            let count = session_enum.GetCount().unwrap_or(0);
            let mut updated = false;

            for i in 0..count {
                let Ok(ctrl) = session_enum.GetSession(i) else {
                    continue;
                };
                let Ok(ctrl2) = ctrl.cast::<IAudioSessionControl2>() else {
                    continue;
                };
                let is_sys = ctrl2.IsSystemSoundsSession() == HRESULT(0);
                let spid = if is_sys {
                    0
                } else {
                    ctrl2.GetProcessId().unwrap_or(0)
                };
                if spid == pid {
                    if let Ok(vol) = ctrl.cast::<ISimpleAudioVolume>() {
                        vol.SetMute(muted, std::ptr::null())
                            .map_err(|e| format!("SetMute failed: {e}"))?;
                        updated = true;
                    }
                }
            }

            if updated {
                Ok(())
            } else {
                Err(format!("No active audio session for PID {pid}"))
            }
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use super::{AudioAppSession, AudioOutputDevice};

    pub fn get_master_volume() -> Result<u8, String> {
        Ok(72)
    }
    pub fn set_master_volume(_level: u8) -> Result<(), String> {
        Ok(())
    }
    pub fn get_mute() -> Result<bool, String> {
        Ok(false)
    }
    pub fn set_mute(_muted: bool) -> Result<(), String> {
        Ok(())
    }
    pub fn list_audio_outputs() -> Vec<AudioOutputDevice> {
        vec![AudioOutputDevice {
            id: "preview-speakers".into(),
            name: "Speakers (System Audio)".into(),
            is_default: true,
            is_headphones: false,
        }]
    }
    pub fn set_default_audio_output(_device_id: String) -> Result<(), String> {
        Ok(())
    }
    pub fn list_audio_sessions() -> Vec<AudioAppSession> {
        vec![
            AudioAppSession {
                pid: 1001,
                name: "Spotify".into(),
                volume: 85,
                muted: false,
                is_system_sounds: false,
            },
            AudioAppSession {
                pid: 1002,
                name: "Google Chrome".into(),
                volume: 64,
                muted: false,
                is_system_sounds: false,
            },
            AudioAppSession {
                pid: 0,
                name: "System Sounds".into(),
                volume: 50,
                muted: false,
                is_system_sounds: true,
            },
        ]
    }
    pub fn set_audio_session_volume(_pid: u32, _level: u8) -> Result<(), String> {
        Ok(())
    }
    pub fn set_audio_session_mute(_pid: u32, _muted: bool) -> Result<(), String> {
        Ok(())
    }
}

pub use imp::{
    get_master_volume, get_mute, list_audio_outputs, list_audio_sessions, set_audio_session_mute,
    set_audio_session_volume, set_default_audio_output, set_master_volume, set_mute,
};
