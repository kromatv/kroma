//! What one poll of one torrent means for its ledger row.

use crate::db;
use kroma::host::{Event, HostCtx};
use kroma::primitives::now_ms;
use serde_json::json;

use super::super::about::{about, About};
use super::super::DownloadManager;
use super::notice;

fn human_bytes(n: u64) -> String {
    const U: [&str; 4] = ["B", "KB", "MB", "GB"];
    let (mut v, mut i) = (n as f64, 0);
    while v >= 1024.0 && i < U.len() - 1 {
        v /= 1024.0;
        i += 1;
    }
    format!("{v:.1} {}", U[i])
}

impl DownloadManager {
    pub(super) fn apply_status(
        &self,
        host: &dyn HostCtx,
        row: &db::DownloadRow,
        status: &crate::TorrentStatus,
    ) -> bool {
        let finished = is_finished(&row.protocol, status);
        let new_status = ledger_status(status, finished);
        let moved = progress_moved(row, status, new_status);
        if moved || finished {
            log_tick(row, status);
        }
        self.record_counters(row, status);
        if finished {
            return self.record_completion(host, row, status);
        }
        if moved {
            let _ = db::update_download_progress(
                self.core(),
                &row.id,
                new_status,
                status.progress,
                status.save_path.as_deref(),
                status.error.as_deref(),
            );
        }
        host.publish(progress_event(row, status, new_status));
        false
    }

    fn record_counters(&self, row: &db::DownloadRow, status: &crate::TorrentStatus) {
        if bytes_moved(row, status) {
            let _ = db::update_download_bytes(
                self.core(),
                &row.id,
                status.lifetime_downloaded_bytes,
                status.lifetime_uploaded_bytes,
            );
        }
        if let (None, Some(hash)) = (row.info_hash.as_deref(), status.info_hash.as_deref()) {
            let _ = db::set_download_info_hash(self.core(), &row.id, hash);
        }
    }

    fn record_completion(
        &self,
        host: &dyn HostCtx,
        row: &db::DownloadRow,
        status: &crate::TorrentStatus,
    ) -> bool {
        let done = db::Completion {
            at_ms: now_ms(),
            save_path: status.save_path.as_deref(),
        };
        let recorded = db::set_download_contents(self.store(), &row.id, &status.files)
            .and_then(|()| db::mark_download_completed(self.core(), &row.id, &done));
        if let Err(e) = recorded {
            tracing::warn!(id = %row.id, error = %format!("{e:#}"), "could not record completion");
            return false;
        }
        host.publish(progress_event(row, status, "completed"));
        host.publish(Event::new(
            "download.completed",
            json!({ "id": row.id, "title": row.release_title }),
        ));
        host.notify(&notice::audience(), &notice::completed(row, &self.about(row)));
        true
    }

    fn about(&self, row: &db::DownloadRow) -> About {
        match self.core().get() {
            Ok(conn) => about(&conn, row),
            Err(_) => About {
                title: row.release_title.clone(),
                poster_url: None,
                local_id: None,
            },
        }
    }
}

fn log_tick(row: &db::DownloadRow, status: &crate::TorrentStatus) {
    tracing::info!(
        release = %row.release_title,
        state = ?status.state,
        progress = format!("{:.1}%", status.progress * 100.0),
        peers = status.peers,
        peers_seen = status.peers_seen,
        down = format!("{}/s", human_bytes(status.down_bps)),
        "download tick"
    );
}

fn progress_event(row: &db::DownloadRow, status: &crate::TorrentStatus, state: &str) -> Event {
    Event::new(
        "download.progress",
        json!({
            "id": row.id,
            "requestId": row.request_id,
            "progress": status.progress,
            "downBps": status.down_bps,
            "upBps": status.up_bps,
            "peers": status.peers,
            "peersSeen": status.peers_seen,
            "state": state,
        }),
    )
}

pub(super) fn is_finished(protocol: &str, status: &crate::TorrentStatus) -> bool {
    use crate::TorrentState::{Completed, Failed, Processing, Seeding};
    match status.state {
        Completed | Seeding => true,
        Processing | Failed => false,
        _ => crate::engine::protocol_or_torrent(protocol) == crate::engine::TORRENT && status.progress >= 1.0,
    }
}

fn ledger_status(status: &crate::TorrentStatus, finished: bool) -> &'static str {
    if finished {
        return "completed";
    }
    match status.state {
        crate::TorrentState::Paused => "paused",
        crate::TorrentState::Queued => "queued",
        crate::TorrentState::Failed => "failed",
        // Error included: transient tracker/disk errors recover, so keep
        // polling with the error visible.
        _ => "downloading",
    }
}

fn bytes_moved(row: &db::DownloadRow, status: &crate::TorrentStatus) -> bool {
    row.lifetime_downloaded_bytes != status.lifetime_downloaded_bytes
        || row.lifetime_uploaded_bytes != status.lifetime_uploaded_bytes
}

fn progress_moved(row: &db::DownloadRow, status: &crate::TorrentStatus, new_status: &str) -> bool {
    row.status != new_status
        || row.progress != status.progress
        || row.error != status.error
        || (status.save_path.is_some() && row.save_path != status.save_path)
}

#[cfg(test)]
mod tests;
