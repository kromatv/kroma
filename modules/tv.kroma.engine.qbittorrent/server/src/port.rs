//! The `tv.kroma.torrents/client` point this module answers, under the
//! instance `qbittorrent`. Every method carries the client it is for: an
//! operator may run two qBittorrents, and the credentials belong to the row.

use kroma::blocking;
use kroma::prelude::*;

use crate::torrents::client::Provider;
use crate::torrents::{AddCall, Caps, Client, ClientCall, RefCall, RefsCall, RemoveCall, Status};
use crate::{QBittorrent, cookie_jar_path};

const TORRENT: &str = "torrent";

pub struct ClientPoint;

impl Provider for ClientPoint {
    async fn caps(&self, _ctx: Ctx, _ask: ClientCall) -> Result<Caps> {
        Ok(Caps {
            protocols: vec![TORRENT.to_owned()],
            torrent_file: true,
            batch_status: true,
        })
    }

    async fn test(&self, ctx: Ctx, ask: ClientCall) -> Result<String> {
        blocking(move || Ok(engine(&ctx, &ask.client).test()?)).await
    }

    async fn add(&self, ctx: Ctx, ask: AddCall) -> Result<String> {
        blocking(move || Ok(engine(&ctx, &ask.client).add(&ask.args)?)).await
    }

    async fn status(&self, ctx: Ctx, ask: RefCall) -> Result<Option<Status>> {
        blocking(move || Ok(engine(&ctx, &ask.client).status(&ask.args.client_ref)?)).await
    }

    async fn statuses(&self, ctx: Ctx, ask: RefsCall) -> Result<Vec<Status>> {
        blocking(move || Ok(engine(&ctx, &ask.client).statuses(&ask.args.client_refs)?)).await
    }

    async fn pause(&self, ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(engine(&ctx, &ask.client).pause(&ask.args.client_ref)?)).await
    }

    async fn resume(&self, ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(engine(&ctx, &ask.client).resume(&ask.args.client_ref)?)).await
    }

    async fn reannounce(&self, ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(engine(&ctx, &ask.client).reannounce(&ask.args.client_ref)?)).await
    }

    async fn remove(&self, ctx: Ctx, ask: RemoveCall) -> Result<()> {
        blocking(move || Ok(engine(&ctx, &ask.client).remove(&ask.args)?)).await
    }
}

fn engine(ctx: &Ctx, client: &Client) -> QBittorrent {
    let state_dir = ctx.data_dir().join("qbittorrent");
    std::fs::create_dir_all(&state_dir).ok();
    QBittorrent::new(client, cookie_jar_path(&state_dir, client))
}

#[cfg(test)]
mod tests;
