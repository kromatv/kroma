//! The `client` point for the embedded engine, so it resolves like any other:
//! `module.json` contributes it under `rqbit`. This module's own code takes the
//! in-process path and never comes through here.

use kroma::{blocking, Ctx, Result};

use super::manager;
use crate::engine::{AddTorrentReq, DownloadClient, TorrentStatus, TORRENT};
use crate::points::torrents::client::Provider;
use crate::points::torrents::{AddCall, Caps, ClientCall, RefCall, RemoveCall};

/// The embedded rqbit engine, answering the `client` point.
pub struct Embedded;

impl Provider for Embedded {
    async fn caps(&self, _ctx: Ctx, _ask: ClientCall) -> Result<Caps> {
        let mut caps = Caps::default();
        caps.protocols.push(TORRENT.to_owned());
        Ok(caps)
    }

    async fn test(&self, ctx: Ctx, _ask: ClientCall) -> Result<String> {
        on_engine(ctx, |engine| engine.test()).await
    }

    async fn add(&self, ctx: Ctx, ask: AddCall) -> Result<String> {
        on_engine(ctx, move |engine| {
            let args = &ask.args;
            engine.add(&AddTorrentReq {
                magnet_or_url: &args.magnet_or_url,
                protocol: &args.protocol,
                name: &args.name,
                download_dir: args.download_dir.as_deref(),
                label: &args.label,
                only_files: None,
                torrent_bytes: None,
            })
        })
        .await
    }

    async fn status(&self, ctx: Ctx, ask: RefCall) -> Result<Option<TorrentStatus>> {
        on_engine(ctx, move |engine| engine.status(&ask.args.client_ref)).await
    }

    async fn pause(&self, ctx: Ctx, ask: RefCall) -> Result<()> {
        on_engine(ctx, move |engine| engine.pause(&ask.args.client_ref)).await
    }

    async fn resume(&self, ctx: Ctx, ask: RefCall) -> Result<()> {
        on_engine(ctx, move |engine| engine.resume(&ask.args.client_ref)).await
    }

    async fn reannounce(&self, ctx: Ctx, ask: RefCall) -> Result<()> {
        on_engine(ctx, move |engine| engine.reannounce(&ask.args.client_ref)).await
    }

    async fn remove(&self, ctx: Ctx, ask: RemoveCall) -> Result<()> {
        let removal = ask.args;
        on_engine(ctx, move |engine| {
            engine.remove(&removal.client_ref, removal.delete_data)
        })
        .await
    }
}

async fn on_engine<T, F>(ctx: Ctx, work: F) -> Result<T>
where
    T: Send + 'static,
    F: FnOnce(Box<dyn DownloadClient>) -> anyhow::Result<T> + Send + 'static,
{
    blocking(move || Ok(work(embedded(&ctx)?)?)).await
}

fn embedded(ctx: &Ctx) -> anyhow::Result<Box<dyn DownloadClient>> {
    let engine = manager(&**ctx)?
        .rqbit()
        .ok_or_else(|| anyhow::anyhow!("the embedded engine is not started"))?;
    Ok(engine.client())
}
