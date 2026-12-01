//! A [`DownloadClient`](super::DownloadClient) that lives in another process.
//!
//! This module defines the `client` point and answers it itself with the
//! embedded engine. Every other engine is a module that answers the same point
//! under its own kind, so a download client nobody here has written can be
//! installed at runtime, and neither the core nor this module is edited to
//! accept it.

use kroma::host::HostCtx;

use crate::points::torrents::client::Peer;
use crate::points::torrents::{AddArgs, AddCall, Caps, ClientCall, Ref, RefCall, Refs, RefsCall, Removal, RemoveCall};

use crate::port::answered;

use super::{AddTorrentReq, ClientDef, DownloadClient, TorrentFileEntry, TorrentStatus, TORRENT};

pub use crate::points::torrents::client::POINT as DOWNLOAD_CLIENT;

/// An engine reached over the point. `kind` is both the client kind and the
/// instance to resolve, so two engines can answer at once and a download goes to
/// the one its client row names.
pub struct RemoteEngine {
    def: ClientDef,
    peer: Peer,
}

impl RemoteEngine {
    /// `None` when no installed, enabled module answers under `def.kind`, so an
    /// absent engine reads as absent rather than failing on the first grab.
    ///
    /// The endpoint is pinned for this engine's lifetime, which is one call: the
    /// caller builds one per operation, and the monitor does that per active
    /// download every few seconds, so re-resolving per method would double the
    /// callbacks on a hot path to learn the same answer twice.
    pub fn new(host: &dyn HostCtx, def: ClientDef) -> Option<Self> {
        let peer = Peer::named(host, &def.kind).ok()?;
        Some(Self { def, peer })
    }

    fn call(&self) -> ClientCall {
        ClientCall { client: self.def.clone() }
    }

    fn on(&self, client_ref: &str) -> RefCall {
        RefCall {
            client: self.def.clone(),
            args: Ref { client_ref: client_ref.to_owned() },
        }
    }

    fn caps(&self) -> Option<Caps> {
        self.peer.caps(&self.call()).ok()
    }

    fn uploadable<'a>(&self, bytes: Option<&'a [u8]>) -> Option<&'a [u8]> {
        let bytes = bytes.filter(|b| b.len() <= MAX_UPLOAD_BYTES)?;
        self.takes_torrent_file().then_some(bytes)
    }

    fn add_args(&self, req: &AddTorrentReq) -> AddArgs {
        let file = self.uploadable(req.torrent_bytes);
        AddArgs {
            magnet_or_url: req.magnet_or_url.to_owned(),
            protocol: req.protocol.to_owned(),
            name: req.name.to_owned(),
            download_dir: req.download_dir.map(str::to_owned),
            label: req.label.to_owned(),
            torrent_b64: file.map(base64_of),
            info_hash: file.and_then(crate::torrent_file::v1_info_hash),
        }
    }
}

impl DownloadClient for RemoteEngine {
    fn kind(&self) -> &'static str {
        DOWNLOAD_CLIENT
    }

    fn test(&self) -> anyhow::Result<String> {
        answered(self.peer.test(&self.call()))
    }

    fn protocols(&self) -> Vec<String> {
        match self.caps() {
            Some(caps) if !caps.protocols.is_empty() => caps.protocols,
            _ => vec![TORRENT.to_string()],
        }
    }

    fn takes_torrent_file(&self) -> bool {
        self.caps().is_some_and(|caps| caps.torrent_file)
    }

    fn add(&self, req: &AddTorrentReq) -> anyhow::Result<String> {
        let ask = AddCall {
            client: self.def.clone(),
            args: self.add_args(req),
        };
        answered(self.peer.add(&ask))
    }

    fn list_files(
        &self,
        _magnet_or_url: &str,
        _torrent_bytes: Option<&[u8]>,
    ) -> anyhow::Result<Vec<TorrentFileEntry>> {
        anyhow::bail!("this download client cannot list a torrent's files before adding it")
    }

    fn status(&self, client_ref: &str) -> anyhow::Result<Option<TorrentStatus>> {
        answered(self.peer.status(&self.on(client_ref)))
    }

    fn batch_statuses(&self, client_refs: &[String]) -> Option<anyhow::Result<Vec<TorrentStatus>>> {
        let ask = RefsCall {
            client: self.def.clone(),
            args: Refs { client_refs: client_refs.to_vec() },
        };
        self.caps()
            .is_some_and(|caps| caps.batch_status)
            .then(|| answered(self.peer.statuses(&ask)))
    }

    fn pause(&self, client_ref: &str) -> anyhow::Result<()> {
        answered(self.peer.pause(&self.on(client_ref)))
    }

    fn resume(&self, client_ref: &str) -> anyhow::Result<()> {
        answered(self.peer.resume(&self.on(client_ref)))
    }

    fn reannounce(&self, client_ref: &str) -> anyhow::Result<()> {
        answered(self.peer.reannounce(&self.on(client_ref)))
    }

    fn remove(&self, client_ref: &str, delete_data: bool) -> anyhow::Result<()> {
        let ask = RemoveCall {
            client: self.def.clone(),
            args: Removal {
                client_ref: client_ref.to_owned(),
                delete_data,
            },
        };
        answered(self.peer.remove(&ask))
    }
}

const MAX_UPLOAD_BYTES: usize = 8 * 1024 * 1024;

fn base64_of(bytes: &[u8]) -> String {
    use base64::Engine as _;
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

#[cfg(test)]
mod tests;
