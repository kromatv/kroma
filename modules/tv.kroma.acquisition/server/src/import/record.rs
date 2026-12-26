//! What the module remembers of a download once its files are in the library.

use kroma::db;
use kroma::host::HostStorage;
use kroma::primitives::now_ms;
use kroma_module_sdk::requests::lifecycle::{Imported, on_download_imported};

use super::canonical::canonical;
use super::ledger::{BUSY_BACKOFF, until_it_lands};
use crate::points::torrents::DownloadRow;

pub(super) fn record_import<S: HostStorage>(state: &S, row: &DownloadRow, written: &[String]) {
    // The scanner keys its files by canonical path, so the enrichment join lines
    // up whatever title each side parsed.
    let files: Vec<String> = written.iter().map(|path| canonical(path)).collect();
    if row.tmdb_id != 0 {
        settle_wanted(state, row);
        record_title(state, row.tmdb_id, &files);
    }
    record_releases(state, &row.release_title, &files);
}

fn settle_wanted<S: HostStorage>(state: &S, row: &DownloadRow) {
    let imported = Imported {
        kind: crate::auto::title_kind(&row.kind),
        tmdb_id: row.tmdb_id,
        season: row.season,
        episodes: row.episodes.as_deref(),
        request_id: row.request_id.as_deref(),
    };
    let settled = until_it_lands(&BUSY_BACKOFF, "post-import ledger update", || {
        on_download_imported(state, &imported)
    });
    if let Err(e) = settled {
        tracing::warn!(download = %row.id, error = %format!("{e:#}"), "post-import ledger update failed");
    }
}

fn record_title<S: HostStorage>(state: &S, tmdb_id: u64, files: &[String]) {
    for path in files {
        if let Err(e) = db::set_file_tmdb(state.db(), path, tmdb_id) {
            tracing::debug!(path = %path, error = %format!("{e:#}"), "could not record file tmdbId");
        }
    }
}

fn record_releases<S: HostStorage>(state: &S, release_title: &str, files: &[String]) {
    for path in files {
        let recorded =
            crate::rules::store::record_release(state.store(), path, release_title, now_ms());
        if let Err(e) = recorded {
            tracing::debug!(path = %path, error = %format!("{e:#}"), "could not record the release name");
        }
    }
}
