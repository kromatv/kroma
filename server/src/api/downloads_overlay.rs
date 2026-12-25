//! The live-grab overlay for request / discover list views: derives the
//! transient `downloading` / `importing` status + progress for a request from the
//! shared `downloads` table, read directly so the core names no module crate.
//! Tolerates the table's absence when the Downloads module isn't installed.

use std::collections::HashMap;

use rusqlite::Connection;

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

/// The active-download rows keyed by request id. Empty (not an error) when the
/// `downloads` table is absent -- i.e. the Downloads module isn't installed.
pub fn active_downloads(conn: &Connection) -> HashMap<String, ActiveDownload> {
    let Ok(mut stmt) = conn.prepare(
        "SELECT request_id, MAX(status = 'completed'), AVG(progress) FROM downloads \
         WHERE request_id IS NOT NULL \
           AND status IN ('queued', 'downloading', 'seeding', 'completed', 'paused') \
         GROUP BY request_id",
    ) else {
        return HashMap::new();
    };
    let rows = stmt.query_map([], |r| {
        let live = ActiveDownload {
            importing: r.get::<_, i64>(1)? != 0,
            progress: r.get::<_, Option<f64>>(2)?.unwrap_or(0.0),
        };
        Ok((r.get(0)?, live))
    });
    rows.map(|rows| rows.flatten().collect())
        .unwrap_or_default()
}
