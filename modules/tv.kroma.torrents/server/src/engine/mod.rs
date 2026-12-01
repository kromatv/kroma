//! What this module needs of a download client, and how it reaches one.

pub mod remote;

pub const EMBEDDED_KIND: &str = "rqbit";

/// The protocol of a download a magnet or a `.torrent` starts, and of any grab
/// that names none.
pub const TORRENT: &str = "torrent";

/// `protocol` with the empty name read as [`TORRENT`], the only one there was
/// before grabs named theirs.
pub fn protocol_or_torrent(protocol: &str) -> &str {
    match protocol.trim() {
        "" => TORRENT,
        named => named,
    }
}

use serde::{Deserialize, Serialize};

pub use crate::points::torrents::{Client as ClientDef, State as TorrentState, Status as TorrentStatus};

#[derive(Debug, Clone)]
pub struct AddTorrentReq<'a> {
    pub magnet_or_url: &'a str,
    pub protocol: &'a str,
    pub name: &'a str,
    pub download_dir: Option<&'a str>,
    pub label: &'a str,
    pub only_files: Option<&'a [usize]>,
    pub torrent_bytes: Option<&'a [u8]>,
}

impl TorrentStatus {
    /// Running with no live peer, whatever it already holds. A torrent still
    /// checking its files on disk is queued, not running.
    pub fn is_starving(&self) -> bool {
        self.state == TorrentState::Downloading && self.peers == 0
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TorrentFileEntry {
    pub index: usize,
    pub path: String,
    pub size_bytes: u64,
}

pub trait DownloadClient: Send + Sync {
    fn kind(&self) -> &'static str;
    // Reachability probe; returns a human-readable version string.
    fn test(&self) -> anyhow::Result<String>;
    // Returns the engine's identifier for the new torrent (`client_ref`).
    fn add(&self, req: &AddTorrentReq) -> anyhow::Result<String>;
    // Metadata-only, no download. `torrent_bytes` are the pre-fetched
    // `.torrent` file; when `None` the engine resolves `magnet_or_url` itself.
    // Not every engine can do this (external clients don't expose a list-only
    // add) - the default reports it as unsupported.
    fn list_files(
        &self,
        _magnet_or_url: &str,
        _torrent_bytes: Option<&[u8]>,
    ) -> anyhow::Result<Vec<TorrentFileEntry>> {
        anyhow::bail!("this download client cannot list a torrent's files before adding it")
    }
    fn protocols(&self) -> Vec<String> {
        vec![TORRENT.to_string()]
    }
    // Whether `add` reads `torrent_bytes`. An engine that does not is handed
    // the link, so nothing fetches the file ahead of it.
    fn takes_torrent_file(&self) -> bool {
        false
    }
    // `Ok(None)` = the engine no longer knows this torrent.
    fn status(&self, client_ref: &str) -> anyhow::Result<Option<TorrentStatus>>;
    /// Every torrent of `client_refs` the engine still knows; one it forgot is
    /// absent. File lists may be left empty.
    fn batch_statuses(&self, _client_refs: &[String]) -> Option<anyhow::Result<Vec<TorrentStatus>>> {
        None
    }
    fn pause(&self, client_ref: &str) -> anyhow::Result<()>;
    fn resume(&self, client_ref: &str) -> anyhow::Result<()>;
    // Force a tracker / DHT re-announce now. Best-effort; the default is a
    // no-op.
    fn reannounce(&self, _client_ref: &str) -> anyhow::Result<()> {
        Ok(())
    }
    fn remove(&self, client_ref: &str, delete_data: bool) -> anyhow::Result<()>;
}

pub fn magnet_info_hash(uri: &str) -> Option<String> {
    let lower = uri.to_ascii_lowercase();
    let idx = lower.find("xt=urn:btih:")?;
    let hash: String = lower[idx + "xt=urn:btih:".len()..]
        .chars()
        .take_while(char::is_ascii_alphanumeric)
        .collect();
    // 40-char hex (v1) or 32-char base32.
    (hash.len() == 40 || hash.len() == 32).then_some(hash)
}

const LINK_SCHEMES: [&str; 3] = ["magnet:", "http://", "https://"];

/// Whether `link` is one an engine is handed: a magnet or a web URL, by scheme.
pub fn is_download_link(link: &str) -> bool {
    LINK_SCHEMES.iter().any(|scheme| {
        link.get(..scheme.len())
            .is_some_and(|start| start.eq_ignore_ascii_case(scheme))
    })
}

#[cfg(test)]
mod tests;
