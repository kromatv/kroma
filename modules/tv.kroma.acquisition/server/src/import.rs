//! Import: move completed downloads into the library with the configured
//! Sonarr/Radarr-style naming (see the `kroma-naming` library), so the
//! regular scan/enrich/pipeline takes over. Hardlink first (the torrent keeps
//! seeding from its download folder for free), copy across filesystems.

use anyhow::Result;

use crate::points::torrents::DownloadRow;
use kroma::host::HostStorage;

mod canonical;
mod content;
mod download;
mod episodes;
mod filing;
mod ledger;
mod library;
mod naming;
mod place;
mod record;
mod recycle;
mod replace;
mod save_path;
mod series_home;
mod shelf;
mod subtitles;

pub use recycle::empty_recycle_bin;

use download::import_download;
use record::record_import;

#[derive(Debug, Default)]
pub struct ImportSummary {
    pub imported: usize,
    pub files: usize,
    pub failed: usize,
}

/// Import every `completed` download. Failures land on the row's `error`
/// (visible in the queue) without blocking the others. One pass runs at a time:
/// a pass that finds another still running leaves the queue to it.
pub fn import_pass<S: HostStorage>(state: &S, log: &dyn Fn(String)) -> Result<ImportSummary> {
    let mut lock = crate::lease::import_lock(state.store())?;
    let Some(_slot) = crate::lease::claim_import(&mut lock)? else {
        log("an earlier import is still running; this one leaves the queue to it".to_string());
        return Ok(ImportSummary::default());
    };
    let summary = import_queue(state, log)?;
    if summary.imported > 0 {
        state.trigger_job("library.scan", "acquisition-import");
    }
    Ok(summary)
}

fn import_queue<S: HostStorage>(state: &S, log: &dyn Fn(String)) -> Result<ImportSummary> {
    let mut summary = ImportSummary::default();
    for row in crate::peers::downloads::completed(state)? {
        match import_row(state, &row, log)? {
            Some(files) => {
                summary.imported += 1;
                summary.files += files;
            }
            None => summary.failed += 1,
        }
    }
    Ok(summary)
}

fn import_row<S: HostStorage>(
    state: &S,
    row: &DownloadRow,
    log: &dyn Fn(String),
) -> Result<Option<usize>> {
    let title = &row.release_title;
    match import_download(state, row) {
        Ok(paths) => {
            log(format!("imported \"{title}\" ({} files)", paths.len()));
            settle_import(state, row, &paths);
            Ok(Some(paths.len()))
        }
        Err(e) => {
            log(format!("import failed for \"{title}\": {e:#}"));
            ledger::fail(state, &row.id, &e)?;
            Ok(None)
        }
    }
}

fn settle_import<S: HostStorage>(state: &S, row: &DownloadRow, paths: &[String]) {
    match ledger::mark_imported(state, &row.id, paths) {
        Ok(()) => record_import(state, row, paths),
        Err(e) => {
            tracing::warn!(download = %row.id, error = %format!("{e:#}"), "could not mark the download imported")
        }
    }
}

#[cfg(test)]
mod tests;
