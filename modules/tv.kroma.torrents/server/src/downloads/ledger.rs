use anyhow::{anyhow, Result};

use crate::db::{self, DownloadClientRow, DownloadRow};

use super::DownloadManager;

impl DownloadManager {
    /// An empty `client_ref` means the row is still being added: the engine
    /// call is skipped and `activate()` honors the ledger when the add lands.
    pub fn pause(&self, id: &str) -> Result<()> {
        let (row, client) = self.row_and_client(id)?;
        if row.client_ref.is_empty() {
            self.cancel_add(&row);
        } else {
            self.engine_for(&client)?.pause(&row.client_ref)?;
        }
        db::set_download_status(self.core(), id, "paused", None)?;
        Ok(())
    }

    pub fn resume(&self, id: &str) -> Result<()> {
        let (row, client) = self.row_and_client(id)?;
        if row.client_ref.is_empty() {
            db::set_download_status(self.core(), id, "queued", None)?;
            return Ok(());
        }
        self.engine_for(&client)?.resume(&row.client_ref)?;
        db::set_download_status(self.core(), id, "downloading", None)?;
        Ok(())
    }

    /// A download whose client was deleted since is removed from the ledger
    /// alone: no engine is left to tell.
    pub fn remove(&self, id: &str, delete_data: bool) -> Result<()> {
        let row = self.row(id)?;
        if row.client_ref.is_empty() {
            self.cancel_add(&row);
        } else if let Some(engine) = self
            .client_of(&row)
            .ok()
            .and_then(|c| self.engine_for(&c).ok())
        {
            if let Err(e) = engine.remove(&row.client_ref, delete_data) {
                tracing::warn!(id, error = %format!("{e:#}"), "engine remove failed");
            }
        }
        db::delete_download_row(self.core(), id)?;
        db::forget_download_contents(self.store(), id)?;
        Ok(())
    }

    /// Never touches a foreign torrent in a shared external client.
    pub fn pause_all(&self) -> Result<usize> {
        let rows = {
            let conn = self.core().get()?;
            db::active_downloads(&conn)?
        };
        let mut n = 0;
        for row in rows {
            if row.status == "paused" {
                continue;
            }
            match self.pause(&row.id) {
                Ok(()) => n += 1,
                Err(e) => {
                    tracing::warn!(id = %row.id, error = %format!("{e:#}"), "pause_all: skipped a download")
                }
            }
        }
        Ok(n)
    }

    pub fn resume_all(&self) -> Result<usize> {
        let rows = {
            let conn = self.core().get()?;
            db::active_downloads(&conn)?
        };
        let mut n = 0;
        for row in rows {
            if row.status != "paused" {
                continue;
            }
            match self.resume(&row.id) {
                Ok(()) => n += 1,
                Err(e) => {
                    tracing::warn!(id = %row.id, error = %format!("{e:#}"), "resume_all: skipped a download")
                }
            }
        }
        Ok(n)
    }

    pub fn reannounce(&self, id: &str) -> Result<()> {
        let (row, client) = self.row_and_client(id)?;
        if !row.client_ref.is_empty() {
            self.engine_for(&client)?.reannounce(&row.client_ref)?;
        }
        Ok(())
    }

    pub fn reannounce_all(&self) -> Result<usize> {
        let rows = {
            let conn = self.core().get()?;
            db::active_downloads(&conn)?
        };
        let mut n = 0;
        for row in rows {
            if row.client_ref.is_empty() || row.status == "paused" {
                continue;
            }
            match self.reannounce(&row.id) {
                Ok(()) => n += 1,
                Err(e) => {
                    tracing::warn!(id = %row.id, error = %format!("{e:#}"), "reannounce_all: skipped a download")
                }
            }
        }
        Ok(n)
    }

    fn cancel_add(&self, row: &DownloadRow) {
        if let Some(engine) = self.rqbit() {
            engine.cancel_add(&row.magnet_or_url);
        }
    }

    pub(super) fn row_and_client(&self, id: &str) -> Result<(DownloadRow, DownloadClientRow)> {
        let row = self.row(id)?;
        let client = self.client_of(&row)?;
        Ok((row, client))
    }

    fn row(&self, id: &str) -> Result<DownloadRow> {
        let ledger = self.core().get()?;
        db::get_download(&ledger, id)?.ok_or_else(|| anyhow!("download not found"))
    }

    pub(super) fn client_of(&self, row: &DownloadRow) -> Result<DownloadClientRow> {
        self.configured_client(row)?
            .ok_or_else(|| anyhow!("download client no longer configured"))
    }

    pub(super) fn configured_client(&self, row: &DownloadRow) -> Result<Option<DownloadClientRow>> {
        let clients = self.store().get()?;
        Ok(db::get_download_client(&clients, &row.client_id)?)
    }
}

#[cfg(test)]
mod tests;
