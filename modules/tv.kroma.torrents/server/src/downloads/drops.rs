use crate::db::{self, DownloadRow};

use super::DownloadManager;

impl DownloadManager {
    /// Owes the drop of a download's engine torrent and its data, in this
    /// module's own database so a restart does not lose it. The monitor runs it
    /// once the ledger records the import, and the ledger row stays.
    pub fn drop_later(&self, id: &str) -> anyhow::Result<()> {
        if db::defer_drop(self.store(), id)? {
            tracing::info!(id, "delete-after-import deferred");
        }
        Ok(())
    }

    pub(super) fn retry_deferred_drops(&self) {
        for id in self.deferred_drops() {
            match self
                .core()
                .get()
                .and_then(|c| Ok(db::get_download(&c, &id)?))
            {
                Ok(Some(row)) => self.settle_drop(&row),
                Ok(None) => self.forget_drop(&id),
                Err(e) => {
                    tracing::warn!(id, error = %format!("{e:#}"), "could not read the ledger for a deferred drop")
                }
            }
        }
    }

    fn settle_drop(&self, row: &DownloadRow) {
        match row.status.as_str() {
            "completed" => {}
            "imported" if !row.client_ref.is_empty() => self.drop_data(row),
            _ => self.forget_drop(&row.id),
        }
    }

    fn drop_data(&self, row: &DownloadRow) {
        let dropped = self
            .client_of(row)
            .and_then(|client| self.engine_for(&client))
            .and_then(|engine| engine.remove(&row.client_ref, true));
        if let Err(e) = dropped {
            tracing::debug!(id = %row.id, error = %format!("{e:#}"), "delete-after-import still deferred");
            return;
        }
        let _ = db::set_download_ref(self.core(), &row.id, "");
        tracing::info!(release = %row.release_title, "deleted torrent + data after import");
        self.forget_drop(&row.id);
    }

    fn deferred_drops(&self) -> Vec<String> {
        self.store()
            .get()
            .and_then(|c| Ok(db::deferred_drops(&c)?))
            .unwrap_or_else(|e| {
                tracing::warn!(error = %format!("{e:#}"), "could not read the deferred drops");
                Vec::new()
            })
    }

    fn forget_drop(&self, id: &str) {
        if let Err(e) = db::forget_drop(self.store(), id) {
            tracing::warn!(id, error = %format!("{e:#}"), "could not clear a settled drop");
        }
    }
}

#[cfg(test)]
mod tests;
