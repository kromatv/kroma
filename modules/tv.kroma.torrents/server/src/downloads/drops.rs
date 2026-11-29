use std::sync::Arc;
use std::time::Duration;

use kroma_module_sdk::host::HostCtx;
#[cfg(not(target_family = "wasm"))]
use kroma_module_sdk::host::run_blocking;

use crate::db::{self, DownloadRow};

use super::DownloadManager;

impl DownloadManager {
    /// Drops the engine torrent and its data but KEEPS the ledger row. A drop
    /// the engine refuses stays owed in this module's own database until it
    /// runs, so a restart does not lose it.
    async fn drop_data(&self, row: &DownloadRow) {
        if row.client_ref.is_empty() {
            self.forget_drop(&row.id);
            return;
        }
        match self.drop_now(row).await {
            Ok(()) => self.forget_drop(&row.id),
            Err(why) => tracing::debug!(id = %row.id, why = %why, "delete-after-import still deferred"),
        }
    }

    /// Record cleanup before marking the import done.
    pub fn drop_later(&self, id: &str) -> anyhow::Result<()> {
        if db::defer_drop(self.store(), id)? {
            tracing::info!(id, "delete-after-import deferred");
        }
        Ok(())
    }

    pub(super) async fn cleanup_loop(self: Arc<Self>, host: Arc<dyn HostCtx>) {
        loop {
            if host.module_enabled(crate::MODULE_ID) {
                self.retry_deferred_drops().await;
            }
            tokio::time::sleep(Duration::from_secs(5)).await;
        }
    }

    async fn retry_deferred_drops(&self) {
        for id in self.deferred_drops() {
            match self
                .core()
                .get()
                .and_then(|c| Ok(db::get_download(&c, &id)?))
            {
                Ok(Some(row)) if row.status == "imported" => self.drop_data(&row).await,
                Ok(Some(row)) if row.status == "completed" => {}
                Ok(_) => self.forget_drop(&id),
                Err(e) => {
                    tracing::warn!(id, error = %format!("{e:#}"), "could not read the ledger for a deferred drop")
                }
            }
        }
    }

    async fn drop_now(&self, row: &DownloadRow) -> anyhow::Result<()> {
        let client = self
            .store()
            .get()
            .ok()
            .and_then(|c| db::get_download_client(&c, &row.client_id).ok().flatten())
            .ok_or_else(|| anyhow::anyhow!("the download client is gone"))?;
        let engine = self.engine_for(&client)?;
        #[cfg(not(target_family = "wasm"))]
        {
            let client_ref = row.client_ref.clone();
            run_blocking(move || engine.remove(&client_ref, true)).await??;
        }
        #[cfg(target_family = "wasm")]
        engine.cleanup_request(&row.client_ref)?.send(&self.state_dir).await?;

        db::clear_cleaned_ref(self.core(), &row.id, &row.client_ref)?;
        tracing::info!(release = %row.release_title, "deleted torrent + data after import");
        Ok(())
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
mod tests {
    use super::super::test_support::{added, manager_over, restarted};

    #[test]
    fn a_drop_owed_again_every_tick_says_why_only_the_first_time() {
        let (_host, manager) = manager_over("torrents-drops-quiet", &[added("d1")]);

        let first = crate::db::defer_drop(manager.store(), "d1").unwrap();
        let again = crate::db::defer_drop(manager.store(), "d1").unwrap();

        assert!(first, "the first time a drop is owed");
        assert!(!again, "and every retry after it");
    }

    #[test]
    fn a_deferred_drop_survives_the_module_restarting() {
        let (host, manager) = manager_over("torrents-drops-restart", &[added("d1")]);
        crate::db::mark_download_imported(manager.core(), "d1", &[], 0).unwrap();
        manager.drop_later("d1").unwrap();

        let after_restart = restarted(&host);

        assert_eq!(after_restart.deferred_drops(), ["d1"]);
    }

    #[tokio::test]
    async fn a_drop_the_engine_could_not_take_is_still_owed_after_a_retry() {
        let (_host, manager) = manager_over("torrents-drops-engineless", &[added("d1")]);
        crate::db::mark_download_imported(manager.core(), "d1", &[], 0).unwrap();
        manager.drop_later("d1").unwrap();

        manager.retry_deferred_drops().await;

        assert_eq!(manager.deferred_drops(), ["d1"]);
    }

    #[tokio::test]
    async fn a_drop_stops_being_owed_once_the_torrent_has_left_the_engine() {
        let (_host, manager) = manager_over("torrents-drops-settled", &[added("d1")]);
        crate::db::mark_download_imported(manager.core(), "d1", &[], 0).unwrap();
        manager.drop_later("d1").unwrap();

        crate::db::set_download_ref(manager.core(), "d1", "").unwrap();
        manager.retry_deferred_drops().await;

        assert!(manager.deferred_drops().is_empty());
    }

    #[tokio::test]
    async fn cleanup_waits_for_the_import_to_be_recorded() {
        let (_host, manager) = manager_over("torrents-drops-pending-import", &[added("d1")]);
        crate::db::set_download_status(manager.core(), "d1", "completed", None).unwrap();
        manager.drop_later("d1").unwrap();

        manager.retry_deferred_drops().await;

        assert_eq!(manager.deferred_drops(), ["d1"]);
    }

    #[tokio::test]
    async fn a_drop_owed_for_a_row_that_left_the_ledger_is_forgotten() {
        let (_host, manager) = manager_over("torrents-drops-erased", &[added("d1")]);
        crate::db::mark_download_imported(manager.core(), "d1", &[], 0).unwrap();
        manager.drop_later("d1").unwrap();

        manager.remove("d1", false).unwrap();
        manager.retry_deferred_drops().await;

        assert!(manager.deferred_drops().is_empty());
    }
}
