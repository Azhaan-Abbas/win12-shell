use crate::db::DbState;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use std::collections::HashMap;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::State;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TagRecord {
    pub id: String,
    pub name: String,
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CollectionItemRecord {
    pub file_path: String,
    pub file_name: String,
    pub is_dir: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VirtualCollectionRecord {
    pub id: String,
    pub name: String,
    pub items: Vec<CollectionItemRecord>,
}

#[tauri::command]
pub fn list_tags(db: State<'_, DbState>) -> Result<Vec<TagRecord>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, color FROM tags ORDER BY rowid ASC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(TagRecord {
                id: row.get(0)?,
                name: row.get(1)?,
                color: row.get(2)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut out = Vec::new();
    for r in rows {
        out.push(r.map_err(|e| e.to_string())?);
    }
    Ok(out)
}

#[tauri::command]
pub fn create_tag(db: State<'_, DbState>, name: String, color: String) -> Result<TagRecord, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let clean = name.trim();
    if clean.is_empty() {
        return Err("Tag name cannot be empty".to_string());
    }
    let id = format!(
        "tag-{}",
        SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .map(|d| d.as_millis())
            .unwrap_or(0)
    );
    conn.execute(
        "INSERT INTO tags (id, name, color) VALUES (?1, ?2, ?3)",
        params![id, clean, color],
    )
    .map_err(|e| e.to_string())?;
    Ok(TagRecord {
        id,
        name: clean.to_string(),
        color,
    })
}

#[tauri::command]
pub fn toggle_file_tag(
    db: State<'_, DbState>,
    file_path: String,
    tag_id: String,
) -> Result<bool, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let exists: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM file_tags WHERE file_path = ?1 AND tag_id = ?2",
            params![file_path, tag_id],
            |r| r.get(0),
        )
        .unwrap_or(0);

    if exists > 0 {
        conn.execute(
            "DELETE FROM file_tags WHERE file_path = ?1 AND tag_id = ?2",
            params![file_path, tag_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(false)
    } else {
        conn.execute(
            "INSERT INTO file_tags (file_path, tag_id) VALUES (?1, ?2)",
            params![file_path, tag_id],
        )
        .map_err(|e| e.to_string())?;
        Ok(true)
    }
}

#[tauri::command]
pub fn get_all_file_tags(db: State<'_, DbState>) -> Result<HashMap<String, Vec<String>>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT file_path, tag_id FROM file_tags")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))
        .map_err(|e| e.to_string())?;

    let mut map: HashMap<String, Vec<String>> = HashMap::new();
    for r in rows {
        let (path, tag_id) = r.map_err(|e| e.to_string())?;
        map.entry(path).or_default().push(tag_id);
    }
    Ok(map)
}

#[tauri::command]
pub fn list_collections(db: State<'_, DbState>) -> Result<Vec<VirtualCollectionRecord>, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name FROM collections ORDER BY created_at DESC")
        .map_err(|e| e.to_string())?;

    let cols: Vec<(String, String)> = stmt
        .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
        .map_err(|e| e.to_string())?
        .filter_map(|r| r.ok())
        .collect();

    let mut out = Vec::new();
    for (id, name) in cols {
        let mut item_stmt = conn
            .prepare(
                "SELECT file_path, file_name, is_dir FROM collection_items WHERE collection_id = ?1",
            )
            .map_err(|e| e.to_string())?;
        let items: Vec<CollectionItemRecord> = item_stmt
            .query_map(params![id], |row| {
                Ok(CollectionItemRecord {
                    file_path: row.get(0)?,
                    file_name: row.get(1)?,
                    is_dir: row.get::<_, i64>(2)? != 0,
                })
            })
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();

        out.push(VirtualCollectionRecord { id, name, items });
    }
    Ok(out)
}

#[tauri::command]
pub fn create_collection(
    db: State<'_, DbState>,
    name: String,
    items: Vec<CollectionItemRecord>,
) -> Result<VirtualCollectionRecord, String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    let clean = name.trim();
    if clean.is_empty() {
        return Err("Collection name cannot be empty".to_string());
    }
    let ts = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs() as i64)
        .unwrap_or(0);
    let id = format!("col-{}", ts);

    conn.execute(
        "INSERT INTO collections (id, name, created_at) VALUES (?1, ?2, ?3)",
        params![id, clean, ts],
    )
    .map_err(|e| e.to_string())?;

    for it in &items {
        conn.execute(
            "INSERT OR IGNORE INTO collection_items (collection_id, file_path, file_name, is_dir) VALUES (?1, ?2, ?3, ?4)",
            params![id, it.file_path, it.file_name, if it.is_dir { 1 } else { 0 }],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(VirtualCollectionRecord {
        id,
        name: clean.to_string(),
        items,
    })
}

#[tauri::command]
pub fn delete_collection(db: State<'_, DbState>, id: String) -> Result<(), String> {
    let conn = db.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM collection_items WHERE collection_id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM collections WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
