use std::collections::{BTreeMap, HashMap};

use kroma::host::HostCtx;

use crate::db::{self, DownloadRow};
use crate::{DownloadClient, TorrentStatus};

use super::super::{DownloadManager, LiveStat};
use super::status::is_finished;

#[derive(Default)]
pub(super) struct Polled {
    pub(super) completed_any: bool,
    pub(super) live: HashMap<String, LiveStat>,
}

struct Seen {
    live: LiveStat,
    completed: bool,
}

struct Lookup<'a> {
    engine: &'a dyn DownloadClient,
    batched: Option<HashMap<String, TorrentStatus>>,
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
        let Some(lookup) = Lookup::of(&*engine, rows, client_id) else {
            return polled;
        };
        for row in rows {
            if let Some(seen) = self.record_poll(host, &lookup, row) {
                polled.completed_any |= seen.completed;
                polled.live.insert(row.id.clone(), seen.live);
            }
        }
        polled
    }

    fn record_poll(&self, host: &dyn HostCtx, lookup: &Lookup<'_>, row: &DownloadRow) -> Option<Seen> {
        let status = match lookup.status(row) {
            Ok(Some(status)) => status,
            Ok(None) => {
                self.miss(row);
                return None;
            }
            Err(e) => {
                tracing::debug!(id = %row.id, error = %format!("{e:#}"), "status poll failed");
                return None;
            }
        };
        self.observed.lock().unwrap().missing.found(row);
        let live = LiveStat::from(&status);
        let completed = lookup
            .with_files(row, status)
            .is_some_and(|status| self.apply_status(host, row, &status));
        Some(Seen { live, completed })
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

    fn miss(&self, row: &DownloadRow) {
        if self.observed.lock().unwrap().missing.is_gone(row) {
            self.forget(row);
        } else {
            tracing::debug!(id = %row.id, "the download client does not list this download right now");
        }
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

impl<'a> Lookup<'a> {
    fn of(engine: &'a dyn DownloadClient, rows: &[&DownloadRow], client_id: &str) -> Option<Self> {
        let refs: Vec<String> = rows.iter().map(|row| row.client_ref.clone()).collect();
        let batched = match engine.batch_statuses(&refs) {
            None => None,
            Some(Ok(found)) => Some(keyed(found)),
            Some(Err(e)) => {
                tracing::debug!(client = %client_id, error = %format!("{e:#}"), "status poll failed");
                return None;
            }
        };
        Some(Self { engine, batched })
    }

    fn status(&self, row: &DownloadRow) -> anyhow::Result<Option<TorrentStatus>> {
        match &self.batched {
            Some(found) => Ok(found.get(&row.client_ref.to_ascii_lowercase()).cloned()),
            None => self.engine.status(&row.client_ref),
        }
    }

    fn with_files(&self, row: &DownloadRow, status: TorrentStatus) -> Option<TorrentStatus> {
        if !awaits_its_files(row, &status) {
            return Some(status);
        }
        self.batched.as_ref()?;
        match self.engine.status(&row.client_ref) {
            Ok(Some(details)) if !awaits_its_files(row, &details) => Some(details),
            Ok(_) => None,
            Err(e) => {
                tracing::debug!(id = %row.id, error = %format!("{e:#}"), "torrent files unavailable");
                None
            }
        }
    }
}

fn awaits_its_files(row: &DownloadRow, status: &TorrentStatus) -> bool {
    crate::engine::protocol_or_torrent(&row.protocol) == crate::engine::TORRENT
        && is_finished(&row.protocol, status)
        && status.files.is_empty()
}

fn keyed(found: Vec<TorrentStatus>) -> HashMap<String, TorrentStatus> {
    found
        .into_iter()
        .map(|status| (status.client_ref.to_ascii_lowercase(), status))
        .collect()
}

#[cfg(test)]
mod tests;
