//! The `client` point for the embedded engine, so it resolves like any other:
//! `module.json` contributes it under `rqbit`. This module's own code takes the
//! in-process path and never comes through here.

use kroma::{blocking, Ctx, Result};

use super::manager;
use crate::engine::{AddTorrentReq, DownloadClient, TorrentStatus, TORRENT};
use crate::points::torrents::client::Provider;
use crate::points::torrents::{AddArgs, AddCall, Caps, ClientCall, RefCall, Removal, RemoveCall};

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
        on_engine(ctx, move |engine| engine.add(&request_of(&ask.args))).await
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
        let Removal {
            client_ref,
            delete_data,
        } = ask.args;
        on_engine(ctx, move |engine| engine.remove(&client_ref, delete_data)).await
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
    let client = manager(&**ctx)?.rqbit().map(|engine| engine.client());
    client.ok_or_else(|| anyhow::anyhow!("the embedded engine is not started"))
}

fn request_of(args: &AddArgs) -> AddTorrentReq<'_> {
    AddTorrentReq {
        magnet_or_url: &args.magnet_or_url,
        protocol: &args.protocol,
        name: &args.name,
        download_dir: args.download_dir.as_deref(),
        label: &args.label,
        only_files: None,
        torrent_bytes: None,
    }
}

#[cfg(test)]
mod tests {
    use kroma::host::testing::StubHost;

    use super::*;

    #[test]
    fn an_add_through_the_point_hands_the_engine_every_field_but_a_file() {
        let args = AddArgs {
            magnet_or_url: "magnet:?xt=urn:btih:AB".into(),
            protocol: TORRENT.into(),
            name: "The.Matrix.1999.1080p".into(),
            download_dir: Some("/downloads".into()),
            label: "kroma".into(),
            torrent_b64: Some("ZA==".into()),
            info_hash: None,
        };

        let req = request_of(&args);

        assert_eq!(
            (req.magnet_or_url, req.protocol, req.name),
            ("magnet:?xt=urn:btih:AB", TORRENT, "The.Matrix.1999.1080p")
        );
        assert_eq!((req.download_dir, req.label), (Some("/downloads"), "kroma"));
        assert!(req.only_files.is_none() && req.torrent_bytes.is_none());
    }

    #[test]
    fn the_point_says_so_while_the_embedded_engine_has_not_started() {
        let host = StubHost::with_core(kroma::db::testing::temp_pool("torrents-embedded"));
        let ctx = kroma::testing::ctx(kroma::testing::with_state(&crate::DownloadsModule, host));

        let refused = embedded(&ctx).err().unwrap();

        assert_eq!(refused.to_string(), "the embedded engine is not started");
    }
}
