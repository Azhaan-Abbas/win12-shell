use serde::{Deserialize, Serialize};
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct FsEntry {
    pub name: String,
    pub path: String,
    pub is_dir: bool,
    pub size: u64,
    pub ext: String,
    pub modified_ms: u64,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DriveInfo {
    pub label: String,
    pub path: String,
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct KnownFolders {
    pub home: String,
    pub desktop: String,
    pub documents: String,
    pub downloads: String,
    pub pictures: String,
    pub drives: Vec<DriveInfo>,
}

fn path_to_entry(path: &Path) -> Option<FsEntry> {
    let meta = fs::metadata(path).ok()?;
    let name = path.file_name()?.to_string_lossy().to_string();
    let is_dir = meta.is_dir();
    let size = if is_dir { 0 } else { meta.len() };
    let ext = if is_dir {
        String::new()
    } else {
        path.extension()
            .map(|e| e.to_string_lossy().to_uppercase())
            .unwrap_or_default()
    };
    let modified_ms = meta
        .modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0);

    Some(FsEntry {
        name,
        path: path.to_string_lossy().to_string(),
        is_dir,
        size,
        ext,
        modified_ms,
    })
}

#[tauri::command]
pub fn get_known_folders() -> KnownFolders {
    let to_s = |opt: Option<PathBuf>| {
        opt.map(|p| p.to_string_lossy().to_string())
            .unwrap_or_default()
    };

    let mut drives = Vec::new();
    #[cfg(target_os = "windows")]
    {
        for letter in b'A'..=b'Z' {
            let root = format!("{}:\\", letter as char);
            if Path::new(&root).exists() {
                drives.push(DriveInfo {
                    label: format!("Local Disk ({}:)", letter as char),
                    path: root,
                });
            }
        }
    }
    #[cfg(not(target_os = "windows"))]
    {
        drives.push(DriveInfo {
            label: "Root (/)".to_string(),
            path: "/".to_string(),
        });
    }

    KnownFolders {
        home: to_s(dirs::home_dir()),
        desktop: to_s(dirs::desktop_dir()),
        documents: to_s(dirs::document_dir()),
        downloads: to_s(dirs::download_dir()),
        pictures: to_s(dirs::picture_dir()),
        drives,
    }
}

#[tauri::command]
pub fn list_directory(path: String) -> Result<Vec<FsEntry>, String> {
    let read_dir = fs::read_dir(&path).map_err(|e| format!("Cannot open {}: {}", path, e))?;
    let mut entries: Vec<FsEntry> = read_dir
        .filter_map(|res| res.ok())
        .filter_map(|e| path_to_entry(&e.path()))
        .collect();

    entries.sort_by(|a, b| {
        b.is_dir
            .cmp(&a.is_dir)
            .then_with(|| a.name.to_lowercase().cmp(&b.name.to_lowercase()))
    });

    Ok(entries)
}

#[tauri::command]
pub fn create_folder(parent: String, name: String) -> Result<FsEntry, String> {
    let target = PathBuf::from(&parent).join(name.trim());
    fs::create_dir_all(&target).map_err(|e| e.to_string())?;
    path_to_entry(&target).ok_or_else(|| "Folder created but could not read metadata".to_string())
}

#[tauri::command]
pub fn create_text_file(parent: String, name: String) -> Result<FsEntry, String> {
    let clean = if name.trim().is_empty() {
        "New Document.txt".to_string()
    } else {
        name.trim().to_string()
    };
    let target = PathBuf::from(&parent).join(clean);
    fs::write(&target, "").map_err(|e| e.to_string())?;
    path_to_entry(&target).ok_or_else(|| "File created but could not read metadata".to_string())
}

#[tauri::command]
pub fn rename_entry(old_path: String, new_name: String) -> Result<String, String> {
    let src = PathBuf::from(&old_path);
    let parent = src.parent().ok_or("Invalid source path")?;
    let dst = parent.join(new_name.trim());
    fs::rename(&src, &dst).map_err(|e| e.to_string())?;
    Ok(dst.to_string_lossy().to_string())
}

#[tauri::command]
pub fn delete_to_trash(paths: Vec<String>) -> Result<(), String> {
    trash::delete_all(paths).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn copy_or_move_entries(
    sources: Vec<String>,
    dest_dir: String,
    is_cut: bool,
) -> Result<usize, String> {
    let dest_root = PathBuf::from(&dest_dir);
    let mut count = 0usize;

    for s in sources {
        let src = PathBuf::from(&s);
        let Some(fname) = src.file_name() else {
            continue;
        };
        let dst = dest_root.join(fname);
        if src == dst {
            continue;
        }
        if is_cut {
            fs::rename(&src, &dst).map_err(|e| e.to_string())?;
            count += 1;
        } else if src.is_file() {
            fs::copy(&src, &dst).map_err(|e| e.to_string())?;
            count += 1;
        }
    }
    Ok(count)
}

#[tauri::command]
pub fn open_file_default(path: String) -> Result<(), String> {
    open::that_detached(&path).map_err(|e| e.to_string())
}
