use anyhow::Result;
use serde_json::Value;

use crate::{QBittorrent, TorrentState, TorrentStatus};

impl QBittorrent {
    /// One torrent with its file list, or `None` when qBittorrent no longer
    /// holds it.
    pub fn status(&self, client_ref: &str) -> Result<Option<TorrentStatus>> {
        let torrents = self.torrents_info(&[("hashes", client_ref)])?;
        let Some(torrent) = torrents.first() else {
            return Ok(None);
        };
        Ok(Some(status_of(
            client_ref,
            torrent,
            self.files_of(client_ref),
        )))
    }

    /// Every torrent of `client_refs` that qBittorrent still holds, in one call
    /// and without file lists. A ref it no longer holds is absent.
    pub fn statuses(&self, client_refs: &[String]) -> Result<Vec<TorrentStatus>> {
        if client_refs.is_empty() {
            return Ok(Vec::new());
        }
        let hashes = client_refs.join("|");
        let torrents = self.torrents_info(&[("hashes", &hashes)])?;
        Ok(torrents
            .iter()
            .filter_map(|torrent| {
                let hash = torrent.get("hash").and_then(Value::as_str)?;
                Some(status_of(hash, torrent, Vec::new()))
            })
            .collect())
    }

    fn files_of(&self, client_ref: &str) -> Vec<String> {
        self.get("/api/v2/torrents/files", &[("hash", client_ref)])
            .and_then(|r| r.json::<Vec<Value>>())
            .map(|files| {
                files
                    .iter()
                    .filter_map(|f| f.get("name").and_then(Value::as_str))
                    .map(str::to_string)
                    .collect()
            })
            .unwrap_or_default()
    }
}

fn status_of(client_ref: &str, torrent: &Value, files: Vec<String>) -> TorrentStatus {
    let progress = torrent
        .get("progress")
        .and_then(Value::as_f64)
        .unwrap_or(0.0);
    let qstate = text(torrent, "state");
    TorrentStatus {
        client_ref: client_ref.to_string(),
        name: text(torrent, "name").to_string(),
        info_hash: Some(client_ref.to_string()),
        progress,
        state: state_of(qstate, progress),
        down_bps: count(torrent, "dlspeed"),
        up_bps: count(torrent, "upspeed"),
        peers: (count(torrent, "num_leechs") + count(torrent, "num_seeds")) as u32,
        peers_seen: (count(torrent, "num_incomplete") + count(torrent, "num_complete")) as u32,
        size_bytes: count(torrent, "size"),
        save_path: torrent
            .get("save_path")
            .and_then(Value::as_str)
            .map(str::to_string),
        files,
        error: matches!(qstate, "error" | "missingFiles").then(|| format!("state: {qstate}")),
        lifetime_downloaded_bytes: count(torrent, "downloaded"),
        lifetime_uploaded_bytes: count(torrent, "uploaded"),
    }
}

fn text<'a>(torrent: &'a Value, key: &str) -> &'a str {
    torrent.get(key).and_then(Value::as_str).unwrap_or_default()
}

fn count(torrent: &Value, key: &str) -> u64 {
    torrent.get(key).and_then(Value::as_u64).unwrap_or(0)
}

pub(crate) fn state_of(qbit_state: &str, progress: f64) -> TorrentState {
    match qbit_state {
        "error" | "missingFiles" => TorrentState::Error,
        "pausedDL" | "stoppedDL" => TorrentState::Paused,
        "pausedUP" | "stoppedUP" => TorrentState::Completed,
        "uploading" | "stalledUP" | "queuedUP" | "forcedUP" => TorrentState::Seeding,
        "checkingDL" | "checkingUP" | "checkingResumeData" | "metaDL" | "queuedDL"
        | "allocating" => TorrentState::Queued,
        _ if progress >= 1.0 => TorrentState::Seeding,
        _ => TorrentState::Downloading,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_torrent_listed_without_its_counters_reads_as_zero() {
        let torrent = serde_json::json!({ "name": "Film", "state": "missingFiles" });

        let status = status_of("abc", &torrent, Vec::new());

        assert_eq!(status.client_ref, "abc");
        assert_eq!(status.progress, 0.0);
        assert_eq!((status.down_bps, status.up_bps), (0, 0));
        assert_eq!((status.peers, status.peers_seen), (0, 0));
        assert_eq!(status.size_bytes, 0);
        assert_eq!(status.lifetime_downloaded_bytes, 0);
        assert_eq!(status.lifetime_uploaded_bytes, 0);
        assert_eq!(status.save_path, None);
        assert_eq!(status.error.as_deref(), Some("state: missingFiles"));
    }

    #[test]
    fn state_mapping_covers_every_qbit_state() {
        assert_eq!(state_of("error", 0.5), TorrentState::Error);
        assert_eq!(state_of("missingFiles", 0.5), TorrentState::Error);
        assert_eq!(state_of("pausedDL", 0.3), TorrentState::Paused);
        assert_eq!(state_of("stoppedDL", 0.3), TorrentState::Paused);
        assert_eq!(state_of("pausedUP", 1.0), TorrentState::Completed);
        assert_eq!(state_of("stoppedUP", 1.0), TorrentState::Completed);
        for s in ["uploading", "stalledUP", "queuedUP", "forcedUP"] {
            assert_eq!(state_of(s, 1.0), TorrentState::Seeding, "{s}");
        }
        for s in [
            "checkingDL",
            "checkingUP",
            "checkingResumeData",
            "metaDL",
            "queuedDL",
            "allocating",
        ] {
            assert_eq!(state_of(s, 0.0), TorrentState::Queued, "{s}");
        }
        assert_eq!(state_of("downloading", 0.5), TorrentState::Downloading);
        assert_eq!(state_of("weird", 1.0), TorrentState::Seeding);
        assert_eq!(state_of("weird", 0.99), TorrentState::Downloading);
    }
}
