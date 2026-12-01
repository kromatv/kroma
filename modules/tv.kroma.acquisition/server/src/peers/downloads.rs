//! The `tv.kroma.torrents/grab` and `/db` points this module calls: hand over
//! a release to grab, then work the ledger the import pass reads.

use kroma::host::{run_blocking, HostCtx};
use kroma::point::Unanswered;

use crate::points::torrents::{
    db, grab, DownloadRow, FileEntry, GrabSpec, IdAsk, Imported, MagnetAsk, StatusChange,
};

pub fn grab(host: &dyn HostCtx, spec: &GrabSpec) -> Result<DownloadRow, Unanswered> {
    grab::Peer::one(host)?.grab(spec)
}

/// A torrent's files without downloading it, so the admin can select before
/// committing.
pub fn list_files(host: &dyn HostCtx, magnet_or_url: &str) -> Result<Vec<FileEntry>, Unanswered> {
    let ask = MagnetAsk {
        magnet_or_url: magnet_or_url.to_owned(),
    };
    grab::Peer::one(host)?.list_files(&ask)
}

/// The protocols the kill switch holds right now. A release of one is skipped
/// until it opens; nothing held reads as an empty list.
pub fn held_protocols(host: &dyn HostCtx) -> Vec<String> {
    grab::Peer::one(host)
        .and_then(|peer| peer.held())
        .unwrap_or_default()
}

/// Whether any grab can go out right now, the kill switch holding only the
/// protocols it guards. A missing engine reads as closed, because a grab that
/// cannot be handed anywhere is not a grab.
pub fn gate_open(host: &dyn HostCtx) -> bool {
    grab::Peer::one(host)
        .and_then(|peer| peer.gate_open())
        .unwrap_or(false)
}

/// Kick a freshly recorded row into the engine. Best effort: the row is already in
/// the ledger, so the engine picks it up on its next sweep either way.
pub fn activate(host: &dyn HostCtx, id: &str) {
    let ask = IdAsk { id: id.to_owned() };
    if let Err(e) = grab::Peer::one(host).and_then(|peer| peer.activate(&ask)) {
        tracing::warn!(target: "acquisition", download = %id, "could not start the download: {e}");
    }
}

/// [`activate`], once the caller has answered: an engine add is slow. Needs a
/// tokio runtime, which every route and job here runs under.
pub fn activate_later<H: HostCtx + Send + Sync + 'static>(host: H, id: String) {
    kroma::tokio::spawn(async move {
        let _ = run_blocking(move || activate(&host, &id)).await;
    });
}

pub fn queue_cleanup(host: &dyn HostCtx, id: &str) -> anyhow::Result<()> {
    let ask = IdAsk { id: id.to_owned() };
    anyhow::ensure!(
        grab::Peer::one(host)?.drop_data(&ask)?,
        "download {id} disappeared"
    );
    Ok(())
}

/// Rows the engine finished and nothing has imported yet.
pub fn completed(host: &dyn HostCtx) -> Result<Vec<DownloadRow>, Unanswered> {
    db::Peer::one(host)?.completed()
}

/// Record where an import landed a row's files.
pub fn mark_imported(host: &dyn HostCtx, imported: &Imported) -> Result<(), Unanswered> {
    db::Peer::one(host)?.mark_imported(imported)
}

/// Move a row to a status, with the reason when it failed.
pub fn set_status(host: &dyn HostCtx, change: &StatusChange) -> Result<bool, Unanswered> {
    db::Peer::one(host)?.set_status(change)
}

#[cfg(test)]
mod tests;
