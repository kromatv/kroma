use crate::db::{self, DownloadRow};

use super::DownloadManager;

const CLIENT_GONE: &str = "the download client was removed before it listed this torrent's files";
const TORRENT_GONE: &str = "the download client no longer holds this torrent and never listed its files";

enum Asked {
    Files(Vec<String>),
    Gone(&'static str),
}

impl DownloadManager {
    /// The files a completed torrent holds, asked of its client when the ledger
    /// never recorded them, and recorded once known. `None` while they cannot be
    /// known yet. A torrent its client no longer holds, or whose client was
    /// removed, is marked removed, so its title is searched again.
    pub fn recover_contents(&self, row: &DownloadRow) -> Option<Vec<String>> {
        match self.ask_files(row) {
            Ok(Asked::Files(files)) => self.keep_contents(row, files),
            Ok(Asked::Gone(why)) => {
                let _ = db::set_download_status(self.core(), &row.id, "removed", Some(why));
                None
            }
            Err(e) => {
                tracing::debug!(id = %row.id, error = %format!("{e:#}"), "completed torrent files unavailable");
                None
            }
        }
    }

    fn ask_files(&self, row: &DownloadRow) -> anyhow::Result<Asked> {
        let Some(client) = self.configured_client(row)? else {
            return Ok(Asked::Gone(CLIENT_GONE));
        };
        let status = self.engine_for(&client)?.status(&row.client_ref)?;
        Ok(status.map_or(Asked::Gone(TORRENT_GONE), |status| Asked::Files(status.files)))
    }

    fn keep_contents(&self, row: &DownloadRow, files: Vec<String>) -> Option<Vec<String>> {
        if files.is_empty() {
            return None;
        }
        if let Err(e) = db::set_download_contents(self.store(), &row.id, &files) {
            tracing::warn!(id = %row.id, error = %format!("{e:#}"), "could not record the files a torrent holds");
        }
        Some(files)
    }
}

#[cfg(test)]
mod tests;
