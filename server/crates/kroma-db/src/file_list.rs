use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::{Pool, Result, params};

/// A list kept for each file, as JSON, in `column` of its own `table`.
pub(crate) struct FileList {
    pub table: &'static str,
    pub column: &'static str,
}

impl FileList {
    /// Keeps `list` for `file_id`, in place of the one kept before.
    pub fn set<T: Serialize>(&self, pool: &Pool, file_id: &str, list: &[T]) -> Result<()> {
        let Self { table, column } = self;
        pool.write(
            &format!("INSERT OR REPLACE INTO {table} (file_id, {column}) VALUES (?1, ?2)"),
            params![file_id, serde_json::to_string(list)?],
        )
    }

    /// The list kept for `file_id`, if one is and it still parses.
    pub fn of<T: DeserializeOwned>(&self, pool: &Pool, file_id: &str) -> Result<Option<Vec<T>>> {
        let Self { table, column } = self;
        let json: Option<String> = pool.optional_value(
            &format!("SELECT {column} FROM {table} WHERE file_id = ?1"),
            params![file_id],
        )?;
        Ok(json.and_then(|json| serde_json::from_str(&json).ok()))
    }
}
