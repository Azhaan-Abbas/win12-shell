use serde::Serialize;

#[derive(Debug, Clone, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct LiveMediaEvent {
    pub active: bool,
    pub title: String,
    pub artist: String,
    pub app: String,
    pub playing: bool,
    pub progress_sec: u32,
    pub duration_sec: u32,
    pub thumbnail_url: Option<String>,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveNotificationEvent {
    pub id: String,
    pub app: String,
    pub title: String,
    pub body: String,
    pub is_initial: bool,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LiveStashEvent {
    pub id: String,
    pub kind: String, // "screenshot" | "file" | "text"
    pub name: String,
    pub file_paths: Vec<String>,
    pub text: Option<String>,
    pub preview_url: Option<String>,
    pub is_cut: bool,
    pub timestamp: u64,
}

#[cfg(target_os = "windows")]
mod imp {
    use super::{LiveMediaEvent, LiveNotificationEvent, LiveStashEvent};
    use base64::Engine as _;
    use std::collections::HashSet;
    use std::path::PathBuf;
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
    use std::time::{Duration, SystemTime, UNIX_EPOCH};
    use tauri::{AppHandle, Emitter};
    use windows::core::w;
    use windows::Media::Control::{
        GlobalSystemMediaTransportControlsSession,
        GlobalSystemMediaTransportControlsSessionManager,
        GlobalSystemMediaTransportControlsSessionPlaybackStatus,
    };
    use windows::Storage::Streams::{DataReader, IRandomAccessStreamReference};
    use windows::UI::Notifications::Management::{
        UserNotificationListener, UserNotificationListenerAccessStatus,
    };
    use windows::UI::Notifications::{NotificationKinds, UserNotification};
    use windows::Win32::Foundation::{HANDLE, HGLOBAL, HINSTANCE, HWND, LPARAM, LRESULT, WPARAM};
    use windows::Win32::Graphics::Gdi::BITMAPINFOHEADER;
    use windows::Win32::System::Com::{CoInitializeEx, COINIT_MULTITHREADED};
    use windows::Win32::System::DataExchange::{
        CloseClipboard, GetClipboardData, GetClipboardSequenceNumber, IsClipboardFormatAvailable,
        OpenClipboard, RegisterClipboardFormatW,
    };
    use windows::Win32::System::Memory::{GlobalLock, GlobalSize, GlobalUnlock};
    use windows::Win32::System::Ole::{CF_DIB, CF_HDROP, CF_UNICODETEXT};
    use windows::Win32::System::Threading::{
        GetCurrentThread, SetThreadPriority, THREAD_PRIORITY_TIME_CRITICAL,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        SendInput, INPUT, INPUT_0, INPUT_KEYBOARD, KEYBDINPUT, KEYEVENTF_KEYUP, VIRTUAL_KEY,
        VK_LWIN, VK_RWIN,
    };
    use windows::Win32::UI::Shell::{DragQueryFileW, HDROP};
    use windows::Win32::UI::WindowsAndMessaging::{
        CallNextHookEx, GetMessageW, SetWindowsHookExW, HHOOK, KBDLLHOOKSTRUCT, MSG,
        WH_KEYBOARD_LL, WM_KEYDOWN, WM_KEYUP, WM_SYSKEYDOWN, WM_SYSKEYUP,
    };

    const OURS_EXTRA: usize = 0x5731_3253; // "W12S"
    const TICKS_PER_SEC: f64 = 10_000_000.0;

    fn extract_xml_texts(xml: &str) -> Vec<String> {
        let mut out = Vec::new();
        let mut rest = xml;
        while let Some(start) = rest.find("<text") {
            let after_open = &rest[start..];
            let Some(gt) = after_open.find('>') else {
                break;
            };
            let content_start = &after_open[gt + 1..];
            let Some(end) = content_start.find("</text>") else {
                break;
            };
            let raw = content_start[..end]
                .replace("&amp;", "&")
                .replace("&lt;", "<")
                .replace("&gt;", ">")
                .replace("&quot;", "\"")
                .replace("&apos;", "'")
                .trim()
                .to_string();
            if !raw.is_empty() {
                out.push(raw);
            }
            rest = &content_start[end + 7..];
        }
        out
    }

    fn pretty_sender(raw: &str) -> String {
        let base = raw.split('!').next().unwrap_or(raw);
        let seg = base.rsplit(['.', '\\', '/']).next().unwrap_or(base);
        let clean = seg.split('_').next().unwrap_or(seg).trim();
        let clean = clean.strip_suffix(".exe").unwrap_or(clean);
        if clean.is_empty() {
            "Windows".to_string()
        } else {
            clean.to_string()
        }
    }

    fn read_thumbnail_data_url(thumb: &IRandomAccessStreamReference) -> Option<String> {
        let stream = thumb.OpenReadAsync().ok()?.get().ok()?;
        let size = stream.Size().ok()?;
        if size == 0 || size > 2_500_000 {
            return None;
        }
        let input = stream.GetInputStreamAt(0).ok()?;
        let reader = DataReader::CreateDataReader(&input).ok()?;
        reader.LoadAsync(size as u32).ok()?.get().ok()?;
        let mut buf = vec![0u8; size as usize];
        reader.ReadBytes(&mut buf).ok()?;
        let mime = if buf.starts_with(b"\x89PNG\r\n\x1a\n") {
            "image/png"
        } else if buf.starts_with(b"RIFF") {
            "image/webp"
        } else {
            "image/jpeg"
        };
        let b64 = base64::engine::general_purpose::STANDARD.encode(&buf);
        Some(format!("data:{mime};base64,{b64}"))
    }

    /// Picks the best active GSMTC media session across all apps (Chrome/YouTube, Edge, Spotify, VLC, etc.).
    /// Always prefers a session that is currently Playing, falling back to CurrentSession or any session with a title.
    fn pick_best_session(
        mgr: &GlobalSystemMediaTransportControlsSessionManager,
    ) -> Option<GlobalSystemMediaTransportControlsSession> {
        let sessions: Vec<GlobalSystemMediaTransportControlsSession> = mgr
            .GetSessions()
            .map(|list| list.into_iter().collect())
            .unwrap_or_default();

        // 1. Prefer any session currently Playing (fixes Chrome/Edge YouTube behind paused Spotify!)
        for s in &sessions {
            let is_playing = s
                .GetPlaybackInfo()
                .ok()
                .and_then(|p| p.PlaybackStatus().ok())
                .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
                .unwrap_or(false);
            if is_playing {
                return Some(s.clone());
            }
        }

        // 2. Fall back to Windows' current session
        if let Ok(cur) = mgr.GetCurrentSession() {
            return Some(cur);
        }

        // 3. Fall back to first available session
        sessions.into_iter().next()
    }

    /// Direct GSMTC media playback control (same mechanism as Smooth's media.rs).
    pub fn control_media(action: &str) -> bool {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let Ok(mgr) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.get())
        else {
            return false;
        };
        let Some(session) = pick_best_session(&mgr) else {
            return false;
        };
        let res = match action {
            "next" => session.TrySkipNextAsync().and_then(|op| op.get()),
            "prev" => session.TrySkipPreviousAsync().and_then(|op| op.get()),
            _ => session.TryTogglePlayPauseAsync().and_then(|op| op.get()),
        };
        res.unwrap_or(false)
    }

    /// Direct GSMTC media seek control (in seconds).
    pub fn seek_media(seconds: f64) -> bool {
        unsafe {
            let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
        }
        let Ok(mgr) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.get())
        else {
            return false;
        };
        let Some(session) = pick_best_session(&mgr) else {
            return false;
        };
        let start_ticks = session
            .GetTimelineProperties()
            .ok()
            .and_then(|tl| tl.StartTime().ok())
            .map(|t| t.Duration)
            .unwrap_or(0);
        let target_ticks = start_ticks + (seconds.max(0.0) * TICKS_PER_SEC) as i64;
        session
            .TryChangePlaybackPositionAsync(target_ticks)
            .and_then(|op| op.get())
            .unwrap_or(false)
    }

    fn read_current_media(prev_key: &mut String, prev_thumb: &mut Option<String>) -> LiveMediaEvent {
        let empty = LiveMediaEvent {
            active: false,
            title: String::new(),
            artist: String::new(),
            app: String::new(),
            playing: false,
            progress_sec: 0,
            duration_sec: 1,
            thumbnail_url: None,
        };
        let Ok(mgr) = GlobalSystemMediaTransportControlsSessionManager::RequestAsync()
            .and_then(|op| op.get())
        else {
            return empty;
        };
        let Some(session) = pick_best_session(&mgr) else {
            return empty;
        };
        let Ok(props) = session.TryGetMediaPropertiesAsync().and_then(|op| op.get()) else {
            return empty;
        };
        let title = props
            .Title()
            .ok()
            .map(|s| s.to_string().trim().to_string())
            .unwrap_or_default();
        if title.is_empty() {
            return empty;
        }
        let artist = props
            .Artist()
            .ok()
            .map(|s| s.to_string().trim().to_string())
            .unwrap_or_default();
        let app = session
            .SourceAppUserModelId()
            .ok()
            .map(|s| pretty_sender(&s.to_string()))
            .unwrap_or_else(|| "Media".to_string());
        let playing = session
            .GetPlaybackInfo()
            .ok()
            .and_then(|p| p.PlaybackStatus().ok())
            .map(|st| st == GlobalSystemMediaTransportControlsSessionPlaybackStatus::Playing)
            .unwrap_or(false);
        let (progress_sec, duration_sec) = session
            .GetTimelineProperties()
            .ok()
            .map(|tl| {
                let start = tl.StartTime().map(|d| d.Duration as f64 / TICKS_PER_SEC).unwrap_or(0.0);
                let end = tl.EndTime().map(|d| d.Duration as f64 / TICKS_PER_SEC).unwrap_or(0.0);
                let raw_pos = tl.Position().map(|d| d.Duration as f64 / TICKS_PER_SEC).unwrap_or(0.0);
                // Match Smooth's live elapsed offset from LastUpdatedTime so seek bar stays accurate
                let stamp = tl
                    .LastUpdatedTime()
                    .map(|t| t.UniversalTime as f64 / TICKS_PER_SEC - 11_644_473_600.0)
                    .unwrap_or(0.0);
                let now_unix = SystemTime::now()
                    .duration_since(UNIX_EPOCH)
                    .map(|d| d.as_secs_f64())
                    .unwrap_or(0.0);
                let age = if playing && stamp > 1e9 {
                    (now_unix - stamp).clamp(0.0, 6.0 * 3600.0)
                } else {
                    0.0
                };
                let dur = (end - start).max(1.0);
                let pos = ((raw_pos - start) + age).clamp(0.0, dur);
                (pos.round() as u32, dur.round() as u32)
            })
            .unwrap_or((0, 180));

        let key = format!("{app}::{title}::{artist}");
        if *prev_key != key {
            *prev_key = key;
            *prev_thumb = props
                .Thumbnail()
                .ok()
                .and_then(|t| read_thumbnail_data_url(&t));
        }

        LiveMediaEvent {
            active: true,
            title,
            artist: if artist.is_empty() { app.clone() } else { artist },
            app,
            playing,
            progress_sec,
            duration_sec,
            thumbnail_url: prev_thumb.clone(),
        }
    }

    // ---- 1. Solo Windows Key Interception (Atomic 0xE8 + WinUp batch & non-blocking emitter!) ----
    static WIN_TAP_PENDING: AtomicBool = AtomicBool::new(false);
    static WIN_EMITTER_THREAD: std::sync::OnceLock<std::thread::Thread> = std::sync::OnceLock::new();
    static WIN_DOWN: AtomicBool = AtomicBool::new(false);
    static WIN_COMBO: AtomicBool = AtomicBool::new(false);
    static SUPPRESS_CLIP_UNTIL_MS: AtomicU64 = AtomicU64::new(0);

    fn now_epoch_ms() -> u64 {
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis() as u64)
            .unwrap_or(0)
    }

    pub fn suppress_clipboard_watcher(duration_ms: u64) {
        SUPPRESS_CLIP_UNTIL_MS.store(now_epoch_ms().saturating_add(duration_ms), Ordering::SeqCst);
    }

    fn make_key_input(vk: VIRTUAL_KEY, key_up: bool) -> INPUT {
        INPUT {
            r#type: INPUT_KEYBOARD,
            Anonymous: INPUT_0 {
                ki: KEYBDINPUT {
                    wVk: vk,
                    wScan: 0,
                    dwFlags: if key_up {
                        KEYEVENTF_KEYUP
                    } else {
                        Default::default()
                    },
                    time: 0,
                    dwExtraInfo: OURS_EXTRA,
                },
            },
        }
    }

    /// Atomically injects [0xE8 down, 0xE8 up, Win up] so Windows is mathematically guaranteed
    /// to see 0xE8 BEFORE Win keyup — preventing Windows 11 Start Menu from EVER opening on solo tap!
    unsafe fn send_mask_and_release_win(win_vk: VIRTUAL_KEY) {
        const MASK_VK: VIRTUAL_KEY = VIRTUAL_KEY(0xE8);
        let inputs = [
            make_key_input(MASK_VK, false),
            make_key_input(MASK_VK, true),
            make_key_input(win_vk, true),
        ];
        let _ = SendInput(&inputs, std::mem::size_of::<INPUT>() as i32);
    }

    unsafe extern "system" fn win_key_hook_proc(
        code: i32,
        wparam: WPARAM,
        lparam: LPARAM,
    ) -> LRESULT {
        if code >= 0 {
            let kb = &*(lparam.0 as *const KBDLLHOOKSTRUCT);
            if kb.dwExtraInfo != OURS_EXTRA {
                let msg = wparam.0 as u32;
                let vk = kb.vkCode;
                let is_win = vk == VK_LWIN.0 as u32 || vk == VK_RWIN.0 as u32;

                if msg == WM_KEYDOWN || msg == WM_SYSKEYDOWN {
                    if is_win {
                        if !WIN_DOWN.load(Ordering::Relaxed) {
                            WIN_DOWN.store(true, Ordering::Relaxed);
                            WIN_COMBO.store(false, Ordering::Relaxed);
                        }
                    } else if WIN_DOWN.load(Ordering::Relaxed) && vk != 0xE8 {
                        WIN_COMBO.store(true, Ordering::Relaxed);
                    }
                } else if (msg == WM_KEYUP || msg == WM_SYSKEYUP) && is_win {
                    let was_down = WIN_DOWN.swap(false, Ordering::Relaxed);
                    let had_combo = WIN_COMBO.swap(false, Ordering::Relaxed);
                    if was_down && !had_combo {
                        // Swallow raw Win keyup and atomically emit [0xE8 down, 0xE8 up, Win up]
                        send_mask_and_release_win(VIRTUAL_KEY(vk as u16));
                        WIN_TAP_PENDING.store(true, Ordering::SeqCst);
                        if let Some(t) = WIN_EMITTER_THREAD.get() {
                            t.unpark();
                        }
                        return LRESULT(1);
                    }
                }
            }
        }
        CallNextHookEx(HHOOK::default(), code, wparam, lparam)
    }

    // ---- 2. Smooth-style WinRT UserNotification Fallback Reader ----
    fn ask_user_notification(n: &UserNotification) -> Option<(i64, String, String, String)> {
        let id = n.Id().ok()? as i64;
        let info = n.AppInfo().ok();
        let app = info
            .as_ref()
            .and_then(|i| i.DisplayInfo().ok()?.DisplayName().ok())
            .map(|s| s.to_string().trim().to_string())
            .filter(|s| !s.is_empty())
            .or_else(|| {
                info.and_then(|i| i.AppUserModelId().ok())
                    .map(|s| pretty_sender(&s.to_string()))
            })
            .unwrap_or_else(|| "Windows".to_string());

        let mut texts = Vec::new();
        if let Ok(notif) = n.Notification() {
            if let Ok(vis) = notif.Visual() {
                if let Ok(bindings) = vis.Bindings() {
                    for b in bindings {
                        if let Ok(els) = b.GetTextElements() {
                            for el in els {
                                if let Ok(t) = el.Text() {
                                    let s = t.to_string().trim().to_string();
                                    if !s.is_empty() {
                                        texts.push(s);
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
        if texts.is_empty() {
            return None;
        }
        let title = texts.remove(0);
        let body = texts.join(" — ");
        Some((id, app, title, body))
    }

    // ---- 3. Clipboard / Stash Helpers (Screenshots, Copied/Cut Files, Copied Text) ----
    unsafe fn copy_hglobal_bytes(h: HANDLE) -> Option<Vec<u8>> {
        let g = HGLOBAL(h.0);
        let ptr = GlobalLock(g) as *const u8;
        if ptr.is_null() {
            return None;
        }
        let sz = GlobalSize(g);
        let bytes = if sz > 0 {
            std::slice::from_raw_parts(ptr, sz).to_vec()
        } else {
            Vec::new()
        };
        let _ = GlobalUnlock(g);
        Some(bytes)
    }

    fn dib_to_png_bytes(dib: &[u8]) -> Option<Vec<u8>> {
        if dib.len() < std::mem::size_of::<BITMAPINFOHEADER>() {
            return None;
        }
        let hdr = unsafe { std::ptr::read_unaligned(dib.as_ptr() as *const BITMAPINFOHEADER) };
        let w = hdr.biWidth;
        let h_signed = hdr.biHeight;
        let h = h_signed.unsigned_abs();
        let bpp = hdr.biBitCount;
        if hdr.biSize < 40 || w <= 0 || h == 0 || w > 12000 || h > 12000 {
            return None;
        }
        if bpp != 24 && bpp != 32 {
            return None;
        }
        let colors = if hdr.biClrUsed > 0 {
            hdr.biClrUsed.min(256) as usize
        } else {
            0
        };
        let masks = if hdr.biCompression == 3 && hdr.biSize == 40 {
            12
        } else {
            0
        };
        let offset = hdr.biSize as usize + masks + colors * 4;
        let stride = ((w as usize * bpp as usize + 31) / 32) * 4;
        if dib.len() < offset + stride * (h as usize) {
            return None;
        }

        let mut rgba = vec![0u8; (w as usize) * (h as usize) * 4];
        let bottom_up = h_signed > 0;
        let bytes_per_px = (bpp / 8) as usize;

        for row in 0..(h as usize) {
            let src_row = if bottom_up {
                (h as usize) - 1 - row
            } else {
                row
            };
            let src_base = offset + src_row * stride;
            let dst_base = row * (w as usize) * 4;
            for col in 0..(w as usize) {
                let s = src_base + col * bytes_per_px;
                let d = dst_base + col * 4;
                rgba[d] = dib[s + 2];
                rgba[d + 1] = dib[s + 1];
                rgba[d + 2] = dib[s];
                rgba[d + 3] = 255;
            }
        }

        let mut out = Vec::new();
        {
            let mut encoder = png::Encoder::new(&mut out, w as u32, h);
            encoder.set_color(png::ColorType::Rgba);
            encoder.set_depth(png::BitDepth::Eight);
            encoder.set_compression(png::Compression::Fast);
            let mut writer = encoder.write_header().ok()?;
            writer.write_image_data(&rgba).ok()?;
        }
        Some(out)
    }

    unsafe fn read_clipboard_stash_event() -> Option<LiveStashEvent> {
        let mut opened = false;
        for _ in 0..8 {
            if OpenClipboard(HWND::default()).is_ok() {
                opened = true;
                break;
            }
            std::thread::sleep(Duration::from_millis(8));
        }
        if !opened {
            return None;
        }

        let result = (|| -> Option<LiveStashEvent> {
            let has = |f: u32| IsClipboardFormatAvailable(f).is_ok();

            let excl1 = RegisterClipboardFormatW(w!("ExcludeClipboardContentFromMonitorProcessing"));
            let excl2 = RegisterClipboardFormatW(w!("Clipboard Viewer Ignore"));
            if has(excl1) || has(excl2) {
                return None;
            }
            let hist_fmt = RegisterClipboardFormatW(w!("CanIncludeInClipboardHistory"));
            if has(hist_fmt) {
                if let Ok(h) = GetClipboardData(hist_fmt) {
                    if let Some(b) = copy_hglobal_bytes(h) {
                        if b.first() == Some(&0) {
                            return None;
                        }
                    }
                }
            }

            let ts = SystemTime::now()
                .duration_since(UNIX_EPOCH)
                .map(|d| d.as_secs())
                .unwrap_or(0);

            // 1. Copied or Cut Files (CF_HDROP)
            if has(CF_HDROP.0 as u32) {
                if let Ok(h) = GetClipboardData(CF_HDROP.0 as u32) {
                    let hdrop = HDROP(h.0);
                    let count = DragQueryFileW(hdrop, u32::MAX, None).min(50);
                    let mut paths = Vec::new();
                    for i in 0..count {
                        let len = DragQueryFileW(hdrop, i, None);
                        if len > 0 {
                            let mut buf = vec![0u16; (len + 1) as usize];
                            let copied = DragQueryFileW(hdrop, i, Some(&mut buf));
                            let p = String::from_utf16_lossy(&buf[..copied as usize]);
                            if !p.is_empty() {
                                paths.push(p);
                            }
                        }
                    }
                    if !paths.is_empty() {
                        let drop_eff_fmt = RegisterClipboardFormatW(w!("Preferred DropEffect"));
                        let mut is_cut = false;
                        if has(drop_eff_fmt) {
                            if let Ok(eh) = GetClipboardData(drop_eff_fmt) {
                                if let Some(b) = copy_hglobal_bytes(eh) {
                                    if b.len() >= 4 {
                                        let eff = u32::from_le_bytes([b[0], b[1], b[2], b[3]]);
                                        is_cut = (eff & 2) != 0;
                                    }
                                }
                            }
                        }
                        let first_name = paths[0]
                            .rsplit(['\\', '/'])
                            .next()
                            .unwrap_or(&paths[0])
                            .to_string();
                        let name = if paths.len() > 1 {
                            format!("{first_name} (+{} more)", paths.len() - 1)
                        } else {
                            first_name
                        };
                        return Some(LiveStashEvent {
                            id: format!("file-{ts}"),
                            kind: "file".into(),
                            name,
                            file_paths: paths,
                            text: None,
                            preview_url: None,
                            is_cut,
                            timestamp: ts,
                        });
                    }
                }
            }

            // 2. Screenshots / Copied Images (PNG format or CF_DIB)
            let png_fmt = RegisterClipboardFormatW(w!("PNG"));
            let mut png_bytes: Option<Vec<u8>> = None;
            if has(png_fmt) {
                if let Ok(h) = GetClipboardData(png_fmt) {
                    if let Some(b) = copy_hglobal_bytes(h) {
                        if b.starts_with(b"\x89PNG\r\n\x1a\n") {
                            png_bytes = Some(b);
                        }
                    }
                }
            }
            if png_bytes.is_none() && has(CF_DIB.0 as u32) {
                if let Ok(h) = GetClipboardData(CF_DIB.0 as u32) {
                    if let Some(dib) = copy_hglobal_bytes(h) {
                        png_bytes = dib_to_png_bytes(&dib);
                    }
                }
            }
            if let Some(bytes) = png_bytes {
                let stash_dir = std::env::temp_dir().join("win12-stash");
                let _ = std::fs::create_dir_all(&stash_dir);
                let file_path = stash_dir.join(format!("screenshot_{ts}.png"));
                let _ = std::fs::write(&file_path, &bytes);
                let preview_url = if bytes.len() <= 2_500_000 {
                    let b64 = base64::engine::general_purpose::STANDARD.encode(&bytes);
                    Some(format!("data:image/png;base64,{b64}"))
                } else {
                    None
                };
                return Some(LiveStashEvent {
                    id: format!("shot-{ts}"),
                    kind: "screenshot".into(),
                    name: "Screenshot".into(),
                    file_paths: vec![file_path.to_string_lossy().to_string()],
                    text: None,
                    preview_url,
                    is_cut: false,
                    timestamp: ts,
                });
            }

            // 3. Copied Text (CF_UNICODETEXT)
            if has(CF_UNICODETEXT.0 as u32) {
                if let Ok(h) = GetClipboardData(CF_UNICODETEXT.0 as u32) {
                    if let Some(b) = copy_hglobal_bytes(h) {
                        if b.len() >= 2 && b.len() <= 120_000 {
                            let u16s: Vec<u16> = b
                                .chunks_exact(2)
                                .map(|c| u16::from_le_bytes([c[0], c[1]]))
                                .take_while(|&u| u != 0)
                                .collect();
                            let txt = String::from_utf16_lossy(&u16s).trim().to_string();
                            if !txt.is_empty() {
                                let first_line = txt.lines().next().unwrap_or(&txt).trim();
                                let label: String = first_line.chars().take(64).collect();
                                return Some(LiveStashEvent {
                                    id: format!("txt-{ts}"),
                                    kind: "text".into(),
                                    name: label,
                                    file_paths: Vec::new(),
                                    text: Some(txt),
                                    preview_url: None,
                                    is_cut: false,
                                    timestamp: ts,
                                });
                            }
                        }
                    }
                }
            }

            None
        })();

        let _ = CloseClipboard();
        result
    }

    pub fn start_smart_watchers(app: AppHandle) {
        // 1. Solo Windows key tap hook -> opens Win12 Start Menu & suppresses Win11 Start!
        let app_start_emit = app.clone();
        let emitter_handle = std::thread::spawn(move || loop {
            std::thread::park();
            if WIN_TAP_PENDING.swap(false, Ordering::SeqCst) {
                let _ = app_start_emit.emit("win12://toggle-start", ());
            }
        });
        let _ = WIN_EMITTER_THREAD.set(emitter_handle.thread().clone());
        std::thread::spawn(move || unsafe {
            let _ = SetThreadPriority(GetCurrentThread(), THREAD_PRIORITY_TIME_CRITICAL);
            let _hook = SetWindowsHookExW(
                WH_KEYBOARD_LL,
                Some(win_key_hook_proc),
                HINSTANCE::default(),
                0,
            );
            let mut msg = MSG::default();
            while GetMessageW(&mut msg, HWND::default(), 0, 0).as_bool() {}
        });

        // 2. Live Multi-Session GSMTC Now Playing watcher (YouTube/Chrome, Edge, Spotify, VLC, etc.)
        let app_media = app.clone();
        std::thread::spawn(move || {
            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }
            let mut last: Option<LiveMediaEvent> = None;
            let mut prev_key = String::new();
            let mut prev_thumb: Option<String> = None;
            loop {
                let ev = read_current_media(&mut prev_key, &mut prev_thumb);
                if last.as_ref() != Some(&ev) {
                    last = Some(ev.clone());
                    let _ = app_media.emit("win12://media-update", ev);
                }
                std::thread::sleep(Duration::from_millis(700));
            }
        });

        // 3. Smooth Dual-Engine Windows 11 Notification listener
        //    Engine A: WinRT UserNotificationListener (instant live toasts, same as Smooth's notify.rs)
        //    Engine B: Read-only wpndatabase.db polling fallback (works even if unpackaged exe has no listener access)
        let app_notify = app.clone();
        std::thread::spawn(move || {
            unsafe {
                let _ = CoInitializeEx(None, COINIT_MULTITHREADED);
            }

            let listener = UserNotificationListener::Current().ok();
            if let Some(ref l) = listener {
                let allowed = l
                    .GetAccessStatus()
                    .map(|s| s == UserNotificationListenerAccessStatus::Allowed)
                    .unwrap_or(false);
                if !allowed {
                    let _ = l.RequestAccessAsync().and_then(|op| op.get());
                }
            }

            let db_path = std::env::var_os("LOCALAPPDATA").map(|d| {
                PathBuf::from(d).join(r"Microsoft\Windows\Notifications\wpndatabase.db")
            });
            let mut seen_ids: HashSet<i64> = HashSet::new();
            let mut initialized = false;

            loop {
                let is_init = !initialized;

                // Engine A: WinRT UserNotificationListener
                if let Some(ref l) = listener {
                    let allowed = l
                        .GetAccessStatus()
                        .map(|s| s == UserNotificationListenerAccessStatus::Allowed)
                        .unwrap_or(false);
                    if allowed {
                        if let Ok(list) = l
                            .GetNotificationsAsync(NotificationKinds::Toast)
                            .and_then(|op| op.get())
                        {
                            let mut fresh_winrt = Vec::new();
                            for n in list {
                                if let Ok(raw_id) = n.Id() {
                                    let id = raw_id as i64;
                                    if !seen_ids.contains(&id) {
                                        if let Some(parsed) = ask_user_notification(&n) {
                                            seen_ids.insert(id);
                                            fresh_winrt.push(parsed);
                                        }
                                    }
                                }
                            }
                            for (id, sender_app, title, body) in fresh_winrt {
                                let _ = app_notify.emit(
                                    "win12://notification-received",
                                    LiveNotificationEvent {
                                        id: format!("win-{id}"),
                                        app: sender_app,
                                        title,
                                        body,
                                        is_initial: is_init,
                                    },
                                );
                            }
                        }
                    }
                }

                // Engine B: wpndatabase.db read-only fallback (catches notifications even when WinRT access is denied)
                if let Some(ref path) = db_path {
                    if path.exists() {
                        if let Ok(conn) = rusqlite::Connection::open_with_flags(
                            path,
                            rusqlite::OpenFlags::SQLITE_OPEN_READ_ONLY
                                | rusqlite::OpenFlags::SQLITE_OPEN_NO_MUTEX,
                        ) {
                            let _ = conn.busy_timeout(Duration::from_millis(200));
                            if let Ok(mut stmt) = conn.prepare(
                                "SELECT n.Id, n.Payload, h.PrimaryId FROM Notification n \
                                 LEFT JOIN NotificationHandler h ON h.RecordId = n.HandlerId \
                                 ORDER BY n.ArrivalTime DESC LIMIT 20",
                            ) {
                                let rows = stmt.query_map([], |row| {
                                    let id: i64 = row.get(0)?;
                                    let payload_bytes: Vec<u8> = row.get(1).unwrap_or_default();
                                    let payload =
                                        String::from_utf8_lossy(&payload_bytes).to_string();
                                    let sender: String = row.get(2).unwrap_or_default();
                                    Ok((id, payload, sender))
                                });
                                if let Ok(iter) = rows {
                                    let mut fresh = Vec::new();
                                    for item in iter.flatten() {
                                        if !seen_ids.contains(&item.0) {
                                            seen_ids.insert(item.0);
                                            fresh.push(item);
                                        }
                                    }
                                    for (id, xml, sender) in fresh.into_iter().rev() {
                                        let mut texts = extract_xml_texts(&xml);
                                        if texts.is_empty() {
                                            continue;
                                        }
                                        let title = texts.remove(0);
                                        let body = texts.join(" — ");
                                        let _ = app_notify.emit(
                                            "win12://notification-received",
                                            LiveNotificationEvent {
                                                id: format!("win-{id}"),
                                                app: pretty_sender(&sender),
                                                title,
                                                body,
                                                is_initial: is_init,
                                            },
                                        );
                                    }
                                }
                            }
                        }
                    }
                }

                initialized = true;
                std::thread::sleep(Duration::from_millis(1200));
            }
        });

        // 4. Live Clipboard / Screenshot / Copied & Cut Files Watcher
        let app_clip = app;
        std::thread::spawn(move || {
            let mut last_seq = unsafe { GetClipboardSequenceNumber() };
            loop {
                let seq = unsafe { GetClipboardSequenceNumber() };
                if seq != last_seq && seq != 0 {
                    last_seq = seq;
                    if now_epoch_ms() < SUPPRESS_CLIP_UNTIL_MS.load(Ordering::SeqCst) {
                        continue;
                    }
                    std::thread::sleep(Duration::from_millis(90));
                    if now_epoch_ms() < SUPPRESS_CLIP_UNTIL_MS.load(Ordering::SeqCst) {
                        continue;
                    }
                    if let Some(ev) = unsafe { read_clipboard_stash_event() } {
                        let _ = app_clip.emit("win12://stash-added", ev);
                    }
                }
                std::thread::sleep(Duration::from_millis(350));
            }
        });
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use tauri::AppHandle;
    pub fn start_smart_watchers(_app: AppHandle) {}
    pub fn control_media(_action: &str) -> bool {
        false
    }
    pub fn seek_media(_seconds: f64) -> bool {
        false
    }
    pub fn suppress_clipboard_watcher(_duration_ms: u64) {}
}

pub use imp::{control_media, seek_media, start_smart_watchers, suppress_clipboard_watcher};
