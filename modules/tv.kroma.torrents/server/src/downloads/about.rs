//! What a ledger row is about, as a person knows it: the title the request
//! named rather than the release, its poster, and the catalog entry it already
//! answers to.

use rusqlite::Connection;

use crate::db::{self, DownloadRow};

pub struct About {
    pub title: String,
    pub poster_url: Option<String>,
    pub local_id: Option<String>,
}

impl About {
    /// The title page of the catalog entry, once the library holds one.
    pub fn page(&self, kind: &str) -> Option<String> {
        let shelf = if kind == "movie" { "movies" } else { "shows" };
        self.local_id.as_ref().map(|id| format!("/{shelf}/{id}"))
    }
}

/// Reads the request the row was grabbed for once, and the catalog by TMDB id.
pub fn about(conn: &Connection, row: &DownloadRow) -> About {
    let request = row
        .request_id
        .as_deref()
        .and_then(|id| db::get_request(conn, id).ok().flatten());
    About {
        title: display_title(row, request.as_ref().map(|r| r.title.as_str())),
        poster_url: request.as_ref().and_then(|r| r.poster_url.clone()),
        local_id: local_id(conn, row, request.as_ref().map(|r| r.tmdb_id)),
    }
}

fn display_title(row: &DownloadRow, request_title: Option<&str>) -> String {
    request_title
        .map(str::to_string)
        .or_else(|| {
            row.title
                .as_ref()
                .filter(|t| !t.trim().is_empty())
                .cloned()
                .filter(|_| row.tmdb_id.is_some())
        })
        .unwrap_or_else(|| row.release_title.clone())
}

fn local_id(conn: &Connection, row: &DownloadRow, request_tmdb: Option<u64>) -> Option<String> {
    let tmdb = request_tmdb.or(row.tmdb_id).filter(|id| *id != 0)?;
    if row.kind == "movie" {
        db::movie_item_by_tmdb(conn, tmdb).ok().flatten()
    } else {
        db::show_by_tmdb(conn, tmdb).ok().flatten()
    }
}

#[cfg(test)]
mod tests;
