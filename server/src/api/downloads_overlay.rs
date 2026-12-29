//! The live-grab overlay for request / discover list views: derives the
//! transient `downloading` / `importing` status + progress for a request from the
//! shared `downloads` table, read directly so the core names no module crate.

use std::collections::HashMap;

use rusqlite::{Connection, Row};

use crate::model::RequestStatus;

/// What a request with a live grab is at.
#[derive(Debug, Clone)]
pub struct ActiveDownload {
    importing: bool,
    /// From 0 to 1, the mean of its rows.
    pub progress: f64,
}

impl ActiveDownload {
    /// A completed grab is being imported.
    pub fn status(&self) -> RequestStatus {
        if self.importing {
            RequestStatus::Importing
        } else {
            RequestStatus::Downloading
        }
    }
}

const LIVE: &str = "SELECT request_id, MAX(status = 'completed'), AVG(progress) FROM downloads \
     WHERE request_id IS NOT NULL \
       AND status IN ('queued', 'downloading', 'seeding', 'completed', 'paused') \
     GROUP BY request_id";

/// The active-download rows keyed by request id. Empty (not an error) when the
/// `downloads` table cannot be read.
pub fn active_downloads(conn: &Connection) -> HashMap<String, ActiveDownload> {
    let read = conn
        .prepare(LIVE)
        .and_then(|mut stmt| stmt.query_map([], live)?.collect());
    read.unwrap_or_default()
}

fn live(row: &Row) -> rusqlite::Result<(String, ActiveDownload)> {
    let live = ActiveDownload {
        importing: row.get(1)?,
        progress: row.get(2)?,
    };
    Ok((row.get(0)?, live))
}
