use std::collections::{BTreeMap, HashMap};

use kroma_module_sdk::host::HostCtx;

use crate::db::{self, DownloadRow};
use crate::{DownloadClient, TorrentStatus};

use super::super::{DownloadManager, LiveStat};
use super::status::is_finished;

#[derive(Default)]
pub(super) struct Polled {
    pub(super) completed_any: bool,
    pub(super) live: HashMap<String, LiveStat>,
}

impl DownloadManager {
    pub(super) fn poll_rows(&self, host: &dyn HostCtx, rows: &[DownloadRow]) -> Polled {
        let mut by_client: BTreeMap<&str, Vec<&DownloadRow>> = BTreeMap::new();
        for row in rows.iter().filter(|row| !row.client_ref.is_empty()) {
            by_client
                .entry(row.client_id.as_str())
                .or_default()
                .push(row);
        }
        let mut polled = Polled::default();
        for (client_id, rows) in by_client {
            let one = self.poll_client(host, client_id, &rows);
            polled.completed_any |= one.completed_any;
            polled.live.extend(one.live);
        }
        polled
    }

    fn poll_client(&self, host: &dyn HostCtx, client_id: &str, rows: &[&DownloadRow]) -> Polled {
        let mut polled = Polled::default();
        let Some(engine) = self.polled_engine(client_id, rows) else {
            return polled;
        };
        let refs: Vec<String> = rows.iter().map(|row| row.client_ref.clone()).collect();
        let by_ref = match engine.batch_statuses(&refs) {
            Some(Ok(found)) => Some(keyed(found)),
            Some(Err(e)) => {
                tracing::debug!(client = %client_id, error = %format!("{e:#}"), "status poll failed");
                return polled;
            }
            None => None,
        };
        for row in rows {
            let status = match &by_ref {
                Some(found) => Ok(found.get(&row.client_ref.to_ascii_lowercase()).cloned()),
                None => engine.status(&row.client_ref),
            };
            self.record_poll(host, &*engine, row, status, by_ref.is_some(), &mut polled);
        }
        polled
    }

    fn record_poll(
        &self,
        host: &dyn HostCtx,
        engine: &dyn DownloadClient,
        row: &DownloadRow,
        status: anyhow::Result<Option<TorrentStatus>>,
        batched: bool,
        polled: &mut Polled,
    ) {
        let status = match status {
            Ok(Some(status)) => status,
            Ok(None) => return self.forget(row),
            Err(e) => {
                tracing::debug!(id = %row.id, error = %format!("{e:#}"), "status poll failed");
                return;
            }
        };
        polled.live.insert(row.id.clone(), LiveStat::from(&status));
        if let Some(status) = with_files(engine, row, status, batched) {
            polled.completed_any |= self.apply_status(host, row, &status);
        }
    }

    fn polled_engine(
        &self,
        client_id: &str,
        rows: &[&DownloadRow],
    ) -> Option<Box<dyn DownloadClient>> {
        let client = self
            .store()
            .get()
            .ok()
            .and_then(|conn| db::get_download_client(&conn, client_id).ok().flatten());
        let Some(client) = client else {
            for row in rows {
                let _ = db::set_download_status(
                    self.core(),
                    &row.id,
                    "failed",
                    Some("download client removed"),
                );
            }
            return None;
        };
        self.engine_for(&client)
            .map_err(|e| tracing::debug!(client = %client_id, error = %format!("{e:#}"), "engine unavailable"))
            .ok()
    }

    fn forget(&self, row: &DownloadRow) {
        let _ = db::set_download_status(
            self.core(),
            &row.id,
            "failed",
            Some("torrent disappeared from the download client"),
        );
    }
}

fn keyed(found: Vec<TorrentStatus>) -> HashMap<String, TorrentStatus> {
    found
        .into_iter()
        .map(|status| (status.client_ref.to_ascii_lowercase(), status))
        .collect()
}

fn with_files(
    engine: &dyn DownloadClient,
    row: &DownloadRow,
    status: TorrentStatus,
    batched: bool,
) -> Option<TorrentStatus> {
    let torrent = crate::engine::protocol_or_torrent(&row.protocol) == crate::engine::TORRENT;
    if !torrent || !is_finished(&row.protocol, &status) || !status.files.is_empty() {
        return Some(status);
    }
    let details = if batched { engine.status(&row.client_ref) } else { Ok(None) };
    match details {
        Ok(Some(details)) if !is_finished(&row.protocol, &details) || !details.files.is_empty() => {
            Some(details)
        }
        Ok(_) => None,
        Err(e) => {
            tracing::debug!(id = %row.id, error = %format!("{e:#}"), "torrent files unavailable");
            None
        }
    }
}

#[cfg(test)]
mod tests;
