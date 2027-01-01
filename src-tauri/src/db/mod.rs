use rusqlite::{params, Connection};
use std::path::PathBuf;
use std::sync::Mutex;

pub struct DbState(pub Mutex<Connection>);

pub fn init_database(app_data_dir: PathBuf) -> Result<DbState, String> {
    std::fs::create_dir_all(&app_data_dir).map_err(|e| e.to_string())?;
    let db_path = app_data_dir.join("win12_shell.db");
    let conn = Connection::open(db_path).map_err(|e| e.to_string())?;

    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        CREATE TABLE IF NOT EXISTS tags (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            color TEXT NOT NULL
        );
        CREATE TABLE IF NOT EXISTS file_tags (
            file_path TEXT NOT NULL,
            tag_id TEXT NOT NULL,
            PRIMARY KEY (file_path, tag_id)
        );
        CREATE TABLE IF NOT EXISTS collections (
            id TEXT PRIMARY KEY,
            name TEXT NOT NULL,
            created_at INTEGER NOT NULL
        );
        CREATE TABLE IF NOT EXISTS collection_items (
            collection_id TEXT NOT NULL,
            file_path TEXT NOT NULL,
            file_name TEXT NOT NULL,
            is_dir INTEGER NOT NULL,
            PRIMARY KEY (collection_id, file_path)
        );
        ",
    )
    .map_err(|e| e.to_string())?;

    // Seed the 7 Avdan Windows 12 Concept tags if empty
    let count: i64 = conn
        .query_row("SELECT COUNT(*) FROM tags", [], |r| r.get(0))
        .unwrap_or(0);

    if count == 0 {
        let defaults = [
            ("work", "Work", "#FB7185"),
            ("important", "Important", "#E91E8C"),
            ("project", "Project", "#F59E0B"),
            ("design", "Design", "#A855F7"),
            ("family", "Family", "#14B8A6"),
            ("trips", "Trips", "#EF4444"),
            ("finance", "Finance", "#38BDF8"),
        ];
        for (id, name, color) in defaults {
            let _ = conn.execute(
                "INSERT OR IGNORE INTO tags (id, name, color) VALUES (?1, ?2, ?3)",
                params![id, name, color],
            );
        }
    }

    Ok(DbState(Mutex::new(conn)))
}
