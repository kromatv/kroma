//! The `grab` and `db` points this module answers: the grab spec a consumer
//! hands over, the ledger row it gets back, and the reads and writes an import
//! pass needs.

use kroma::host::HostStorage;
use kroma::{blocking, Ctx, Result, Router};

use super::{manager, rewire};
use crate::db::{DownloadClientRow, DownloadRow};
use crate::points::torrents::{self as wire, db, grab};
use crate::points::torrents::{FileEntry, GrabSpec, IdAsk, Imported, MagnetAsk, StatusChange};
use crate::DownloadDb;

/// The download ledger, answering the `grab` and `db` points.
pub struct Ledger;

/// Both points' routes.
pub fn routes() -> Router {
    grab::provide(Ledger).merge(db::provide(Ledger))
}

fn ledger(ctx: &Ctx) -> DownloadDb {
    DownloadDb::new((**ctx).db().clone())
}

impl grab::Provider for Ledger {
    async fn grab(&self, ctx: Ctx, ask: GrabSpec) -> Result<wire::DownloadRow> {
        blocking(move || Ok(rewire(&manager(&*ctx)?.grab(&*ctx, ask)?)?)).await
    }

    async fn list_files(&self, ctx: Ctx, ask: MagnetAsk) -> Result<Vec<FileEntry>> {
        blocking(move || {
            let files = manager(&*ctx)?.list_files(&*ctx, &ask.magnet_or_url)?;
            Ok(rewire(&files)?)
        })
        .await
    }

    async fn gate_open(&self, ctx: Ctx) -> Result<bool> {
        let open = blocking(move || Ok(manager(&*ctx).is_ok_and(|m| m.takes_grabs())));
        Ok(open.await.unwrap_or(false))
    }

    async fn held(&self, ctx: Ctx) -> Result<Vec<String>> {
        Ok(manager(&*ctx)
            .map(|m| m.held_protocols())
            .unwrap_or_default())
    }

    async fn activate(&self, ctx: Ctx, ask: IdAsk) -> Result<bool> {
        blocking(move || {
            let manager = manager(&*ctx)?;
            let Some(row) = ledger(&ctx).get(&ask.id)? else {
                return Ok(false);
            };
            manager.activate(&*ctx, &row);
            Ok(true)
        })
        .await
    }

    async fn drop_data(&self, ctx: Ctx, ask: IdAsk) -> Result<bool> {
        blocking(move || {
            let manager = manager(&*ctx)?;
            let Some(row) = ledger(&ctx).get(&ask.id)? else {
                return Ok(false);
            };
            manager.drop_later(&row.id)?;
            Ok(true)
        })
        .await
    }
}

impl db::Provider for Ledger {
    async fn completed(&self, ctx: Ctx) -> Result<Vec<wire::DownloadRow>> {
        blocking(move || {
            let rows = ledger(&ctx).completed()?;
            let clients = crate::db::list_download_clients(&*(**ctx).store().get()?)?;
            let handed = rows
                .iter()
                .filter_map(|row| handed_over(&ctx, row, &clients).transpose());
            Ok(handed.collect::<anyhow::Result<_>>()?)
        })
        .await
    }

    async fn mark_imported(&self, ctx: Ctx, ask: Imported) -> Result<()> {
        blocking(move || Ok(ledger(&ctx).mark_imported(&ask.id, &ask.paths, ask.now_ms)?)).await
    }

    async fn set_status(&self, ctx: Ctx, ask: StatusChange) -> Result<bool> {
        blocking(move || {
            let changed = ledger(&ctx).set_status(&ask.id, &ask.status, ask.error.as_deref());
            Ok(changed?)
        })
        .await
    }
}

fn handed_over(
    ctx: &Ctx,
    row: &DownloadRow,
    clients: &[DownloadClientRow],
) -> anyhow::Result<Option<wire::DownloadRow>> {
    let Some(content_rel_paths) = completed_contents(&**ctx, row)? else {
        return Ok(None);
    };
    let handed: wire::DownloadRow = rewire(row)?;
    Ok(Some(wire::DownloadRow {
        content_rel_paths,
        save_path: saved_here(row, clients),
        ..handed
    }))
}

fn saved_here(row: &DownloadRow, clients: &[DownloadClientRow]) -> Option<String> {
    let reported = row.save_path.as_deref()?;
    let client = clients.iter().find(|client| client.id == row.client_id);
    Some(client.map_or_else(
        || reported.to_string(),
        |client| client.folders.here(reported),
    ))
}

fn completed_contents(
    host: &impl HostStorage,
    row: &DownloadRow,
) -> anyhow::Result<Option<Vec<String>>> {
    let paths = crate::db::download_contents(host.store(), &row.id)?;
    if !paths.is_empty() || !lists_its_files(row) {
        return Ok(Some(paths));
    }
    Ok(manager(host)
        .ok()
        .and_then(|manager| manager.recover_contents(row)))
}

fn lists_its_files(row: &DownloadRow) -> bool {
    !row.client_ref.is_empty()
        && crate::engine::protocol_or_torrent(&row.protocol) == crate::engine::TORRENT
}

#[cfg(test)]
mod tests;
