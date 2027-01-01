//! Native Windows OLE drag-out (from Smart Bar Stash to any Windows app) and clipboard write.

use std::sync::atomic::{AtomicBool, Ordering};
use tauri::AppHandle;

static DRAG_OUT_ACTIVE: AtomicBool = AtomicBool::new(false);

pub fn is_drag_out_active() -> bool {
    DRAG_OUT_ACTIVE.load(Ordering::Relaxed)
}

#[cfg(target_os = "windows")]
mod imp {
    use super::DRAG_OUT_ACTIVE;
    use std::sync::atomic::Ordering;
    use tauri::{AppHandle, Emitter, Manager};
    use windows::core::{implement, Result, HRESULT, HSTRING};
    use windows::Win32::Foundation::{
        BOOL, DRAGDROP_S_CANCEL, DRAGDROP_S_DROP, DRAGDROP_S_USEDEFAULTCURSORS, E_FAIL,
        E_OUTOFMEMORY, HANDLE, HWND, LPARAM, S_OK, WPARAM,
    };
    use windows::Win32::System::Com::{
        IDataObject, DVASPECT_CONTENT, FORMATETC, STGMEDIUM, STGMEDIUM_0, TYMED_HGLOBAL,
    };
    use windows::Win32::System::DataExchange::{
        CloseClipboard, EmptyClipboard, OpenClipboard, SetClipboardData,
    };
    use windows::Win32::System::Memory::{GlobalAlloc, GlobalLock, GlobalUnlock, GMEM_MOVEABLE};
    use windows::Win32::System::Ole::{
        DoDragDrop, IDropSource, IDropSource_Impl, OleInitialize, OleUninitialize, CF_HDROP,
        CF_UNICODETEXT, DROPEFFECT, DROPEFFECT_COPY, DROPEFFECT_LINK, DROPEFFECT_NONE,
    };
    use windows::Win32::System::SystemServices::{
        MK_LBUTTON, MK_MBUTTON, MK_RBUTTON, MODIFIERKEYS_FLAGS,
    };
    use windows::Win32::UI::Input::KeyboardAndMouse::{
        GetAsyncKeyState, ReleaseCapture, VK_LBUTTON, VK_RBUTTON,
    };
    use windows::Win32::UI::Shell::Common::ITEMIDLIST;
    use windows::Win32::UI::Shell::{
        BHID_DataObject, ILCreateFromPathW, ILFree, SHCreateDataObject,
        SHCreateShellItemArrayFromIDLists,
    };
    use windows::Win32::UI::WindowsAndMessaging::{
        GetSystemMetrics, PostMessageW, SM_SWAPBUTTON, WM_CANCELMODE,
    };

    #[implement(IDropSource)]
    struct DropSourceImpl;

    #[allow(non_snake_case)]
    impl IDropSource_Impl for DropSourceImpl_Impl {
        fn QueryContinueDrag(&self, esc: BOOL, keys: MODIFIERKEYS_FLAGS) -> HRESULT {
            if esc.as_bool() || keys.contains(MK_RBUTTON) || keys.contains(MK_MBUTTON) {
                DRAGDROP_S_CANCEL
            } else if !keys.contains(MK_LBUTTON) {
                DRAGDROP_S_DROP
            } else {
                S_OK
            }
        }

        fn GiveFeedback(&self, _effect: DROPEFFECT) -> HRESULT {
            DRAGDROP_S_USEDEFAULTCURSORS
        }
    }

    fn build_dropfiles_bytes(paths: &[String]) -> Vec<u8> {
        // DROPFILES struct: 20-byte header with pFiles=20, fWide=1, double-null UTF-16 paths
        let mut buf = vec![0u8; 20];
        buf[0] = 20;
        buf[16] = 1;
        for p in paths {
            let win_p = p.replace('/', "\\");
            for u in win_p.encode_utf16().chain(std::iter::once(0)) {
                buf.extend_from_slice(&u.to_le_bytes());
            }
        }
        buf.extend_from_slice(&[0u8, 0u8]);
        buf
    }

    unsafe fn files_data_object(paths: &[String]) -> Result<IDataObject> {
        // Primary: Shell Item Array DataObject (supports Explorer, Edge, Chrome, WhatsApp, Discord, etc.)
        let ids: Vec<*const ITEMIDLIST> = paths
            .iter()
            .map(|p| {
                let win_path = p.replace('/', "\\");
                ILCreateFromPathW(&HSTRING::from(win_path)) as *const ITEMIDLIST
            })
            .filter(|p| !p.is_null())
            .collect();

        if !ids.is_empty() {
            let arr = SHCreateShellItemArrayFromIDLists(&ids);
            for p in ids {
                ILFree(Some(p));
            }
            if let Ok(array) = arr {
                if let Ok(obj) = array.BindToHandler::<_, IDataObject>(None, &BHID_DataObject) {
                    return Ok(obj);
                }
            }
        }

        // Fallback: Direct CF_HDROP DataObject
        let data: IDataObject = SHCreateDataObject(None, None, None)?;
        let bytes = build_dropfiles_bytes(paths);
        let g = GlobalAlloc(GMEM_MOVEABLE, bytes.len())?;
        let ptr = GlobalLock(g) as *mut u8;
        if ptr.is_null() {
            return Err(E_OUTOFMEMORY.into());
        }
        std::ptr::copy_nonoverlapping(bytes.as_ptr(), ptr, bytes.len());
        let _ = GlobalUnlock(g);

        let fmt = FORMATETC {
            cfFormat: CF_HDROP.0,
            ptd: std::ptr::null_mut(),
            dwAspect: DVASPECT_CONTENT.0,
            lindex: -1,
            tymed: TYMED_HGLOBAL.0 as u32,
        };
        let med = STGMEDIUM {
            tymed: TYMED_HGLOBAL.0 as u32,
            u: STGMEDIUM_0 { hGlobal: g },
            pUnkForRelease: std::mem::ManuallyDrop::new(None),
        };
        data.SetData(&fmt, &med, true)?;
        Ok(data)
    }

    unsafe fn text_data_object(text: &str) -> Result<IDataObject> {
        let data: IDataObject = SHCreateDataObject(None, None, None)?;
        let wide: Vec<u16> = text.encode_utf16().chain(std::iter::once(0)).collect();
        let g = GlobalAlloc(GMEM_MOVEABLE, wide.len() * 2)?;
        let ptr = GlobalLock(g) as *mut u16;
        if ptr.is_null() {
            return Err(E_OUTOFMEMORY.into());
        }
        std::ptr::copy_nonoverlapping(wide.as_ptr(), ptr, wide.len());
        let _ = GlobalUnlock(g);

        let fmt = FORMATETC {
            cfFormat: CF_UNICODETEXT.0,
            ptd: std::ptr::null_mut(),
            dwAspect: DVASPECT_CONTENT.0,
            lindex: -1,
            tymed: TYMED_HGLOBAL.0 as u32,
        };
        let med = STGMEDIUM {
            tymed: TYMED_HGLOBAL.0 as u32,
            u: STGMEDIUM_0 { hGlobal: g },
            pUnkForRelease: std::mem::ManuallyDrop::new(None),
        };
        data.SetData(&fmt, &med, true)?;
        Ok(data)
    }

    pub fn start_native_drag(
        app: AppHandle,
        paths: Vec<String>,
        text: Option<String>,
    ) -> Result<bool> {
        if DRAG_OUT_ACTIVE.swap(true, Ordering::SeqCst) {
            return Ok(false);
        }

        // 1. Immediately make the full-screen transparent taskbar overlay click-through so Windows
        //    hit-tests real apps underneath (Edge, WhatsApp, Explorer, Desktop) as drop targets!
        if let Some(win) = app.get_webview_window("taskbar") {
            let _ = win.set_ignore_cursor_events(true);
        }
        let tb_raw = crate::win32::cursor::get_taskbar_hwnd();
        if tb_raw != 0 {
            unsafe {
                let _ = PostMessageW(
                    HWND(tb_raw as *mut _),
                    WM_CANCELMODE,
                    WPARAM(0),
                    LPARAM(0),
                );
            }
        }
        let _ = app.emit("win12://drag-out-state", true);

        std::thread::spawn(move || unsafe {
            let _ = ReleaseCapture();
            // Brief settle so WebView2 processes WM_CANCELMODE and drops its mouse capture
            std::thread::sleep(std::time::Duration::from_millis(24));

            let ole = OleInitialize(None);
            let btn = if GetSystemMetrics(SM_SWAPBUTTON) != 0 {
                VK_RBUTTON
            } else {
                VK_LBUTTON
            };
            if (GetAsyncKeyState(btn.0 as i32) as u16 & 0x8000) != 0 {
                let data_res = if !paths.is_empty() {
                    files_data_object(&paths)
                } else if let Some(ref t) = text {
                    text_data_object(t)
                } else {
                    Err(E_FAIL.into())
                };
                if let Ok(data) = data_res {
                    let source: IDropSource = DropSourceImpl.into();
                    let mut effect = DROPEFFECT_NONE;
                    let _ = DoDragDrop(
                        &data,
                        &source,
                        DROPEFFECT_COPY | DROPEFFECT_LINK,
                        &mut effect,
                    );
                }
            }
            if ole.is_ok() {
                OleUninitialize();
            }

            DRAG_OUT_ACTIVE.store(false, Ordering::SeqCst);
            crate::win32::cursor::mark_overlay_dirty();
            let _ = app.emit("win12://drag-out-state", false);
        });
        Ok(true)
    }

    unsafe fn put_clip(format: u32, data: &[u8]) -> bool {
        let Ok(g) = GlobalAlloc(GMEM_MOVEABLE, data.len()) else {
            return false;
        };
        let p = GlobalLock(g) as *mut u8;
        if p.is_null() {
            return false;
        }
        std::ptr::copy_nonoverlapping(data.as_ptr(), p, data.len());
        let _ = GlobalUnlock(g);
        SetClipboardData(format, HANDLE(g.0)).is_ok()
    }

    pub fn copy_stash_to_clipboard(paths: Vec<String>, text: Option<String>) -> bool {
        // Suppress clipboard watcher so copying from Stash NEVER creates a duplicate in Stash!
        crate::win32::smart_watcher::suppress_clipboard_watcher(1800);
        unsafe {
            let mut opened = false;
            for _ in 0..8 {
                if OpenClipboard(HWND::default()).is_ok() {
                    opened = true;
                    break;
                }
                std::thread::sleep(std::time::Duration::from_millis(5));
            }
            if !opened {
                return false;
            }
            let _ = EmptyClipboard();
            let ok = if !paths.is_empty() {
                let buf = build_dropfiles_bytes(&paths);
                put_clip(CF_HDROP.0 as u32, &buf)
            } else if let Some(ref t) = text {
                let bytes: Vec<u8> = t
                    .encode_utf16()
                    .chain(std::iter::once(0))
                    .flat_map(u16::to_le_bytes)
                    .collect();
                put_clip(CF_UNICODETEXT.0 as u32, &bytes)
            } else {
                false
            };
            let _ = CloseClipboard();
            crate::win32::smart_watcher::suppress_clipboard_watcher(1800);
            ok
        }
    }
}

#[cfg(not(target_os = "windows"))]
mod imp {
    use tauri::AppHandle;
    pub fn start_native_drag(
        _app: AppHandle,
        _paths: Vec<String>,
        _text: Option<String>,
    ) -> Result<bool, String> {
        Ok(false)
    }
    pub fn copy_stash_to_clipboard(_paths: Vec<String>, _text: Option<String>) -> bool {
        false
    }
}

pub fn start_native_drag(
    app: AppHandle,
    paths: Vec<String>,
    text: Option<String>,
) -> Result<bool, String> {
    #[cfg(target_os = "windows")]
    {
        imp::start_native_drag(app, paths, text).map_err(|e| e.to_string())
    }
    #[cfg(not(target_os = "windows"))]
    {
        imp::start_native_drag(app, paths, text)
    }
}

pub fn copy_stash_to_clipboard(paths: Vec<String>, text: Option<String>) -> bool {
    imp::copy_stash_to_clipboard(paths, text)
}
