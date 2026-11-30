//! The `tv.kroma.torrents/client` point this module answers, under the
//! instance `transmission`. Every method carries the client it is for.

use kroma::{Ctx, Result, blocking};

use crate::Transmission;
use crate::torrents::client::Provider;
use crate::torrents::{AddCall, Caps, ClientCall, RefCall, RemoveCall, Status};

const TORRENT: &str = "torrent";

pub struct ClientPoint;

impl Provider for ClientPoint {
    async fn caps(&self, _ctx: Ctx, _ask: ClientCall) -> Result<Caps> {
        Ok(Caps {
            protocols: vec![TORRENT.to_owned()],
            ..Caps::default()
        })
    }

    async fn test(&self, _ctx: Ctx, ask: ClientCall) -> Result<String> {
        blocking(move || Ok(Transmission::new(&ask.client).test()?)).await
    }

    async fn add(&self, _ctx: Ctx, ask: AddCall) -> Result<String> {
        blocking(move || Ok(Transmission::new(&ask.client).add(&ask.args)?)).await
    }

    async fn status(&self, _ctx: Ctx, ask: RefCall) -> Result<Option<Status>> {
        blocking(move || Ok(Transmission::new(&ask.client).status(&ask.args.client_ref)?)).await
    }

    async fn pause(&self, _ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(Transmission::new(&ask.client).pause(&ask.args.client_ref)?)).await
    }

    async fn resume(&self, _ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(Transmission::new(&ask.client).resume(&ask.args.client_ref)?)).await
    }

    async fn reannounce(&self, _ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(Transmission::new(&ask.client).reannounce(&ask.args.client_ref)?)).await
    }

    async fn remove(&self, _ctx: Ctx, ask: RemoveCall) -> Result<()> {
        blocking(move || Ok(Transmission::new(&ask.client).remove(&ask.args)?)).await
    }
}

#[cfg(test)]
mod tests;
