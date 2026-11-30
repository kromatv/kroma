//! The `tv.kroma.torrents/client` point this module answers, under the
//! instance `nzbget`.

use kroma::{Ctx, Result, blocking};

use crate::torrents::client::Provider;
use crate::torrents::{AddCall, Caps, ClientCall, RefCall, RemoveCall, Status};
use crate::{NzbGet, PROTOCOL};

pub struct ClientPoint;

impl Provider for ClientPoint {
    async fn caps(&self, _ctx: Ctx, _ask: ClientCall) -> Result<Caps> {
        Ok(Caps {
            protocols: vec![PROTOCOL.to_owned()],
            ..Caps::default()
        })
    }

    async fn test(&self, _ctx: Ctx, ask: ClientCall) -> Result<String> {
        blocking(move || Ok(NzbGet::new(&ask.client).test()?)).await
    }

    async fn add(&self, _ctx: Ctx, ask: AddCall) -> Result<String> {
        blocking(move || Ok(NzbGet::new(&ask.client).add(&ask.args)?)).await
    }

    async fn status(&self, _ctx: Ctx, ask: RefCall) -> Result<Option<Status>> {
        blocking(move || Ok(NzbGet::new(&ask.client).status(&ask.args.client_ref)?)).await
    }

    async fn pause(&self, _ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(NzbGet::new(&ask.client).pause(&ask.args.client_ref)?)).await
    }

    async fn resume(&self, _ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(NzbGet::new(&ask.client).resume(&ask.args.client_ref)?)).await
    }

    async fn reannounce(&self, _ctx: Ctx, _ask: RefCall) -> Result<()> {
        Ok(())
    }

    async fn remove(&self, _ctx: Ctx, ask: RemoveCall) -> Result<()> {
        blocking(move || Ok(NzbGet::new(&ask.client).remove(&ask.args)?)).await
    }
}

#[cfg(test)]
mod tests;
