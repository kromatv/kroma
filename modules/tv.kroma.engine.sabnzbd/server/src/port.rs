//! The `tv.kroma.torrents/client` point this module answers, under the
//! instance `sabnzbd`. Every method carries the client it is for, so this
//! process keeps nothing about the operator's configured clients.

use kroma::{Ctx, Result, blocking};

use crate::torrents::client::Provider;
use crate::torrents::{AddCall, Caps, Client, ClientCall, RefCall, RemoveCall, Status};
use crate::{ClientDef, Sabnzbd, USENET};

pub struct ClientPoint;

impl Provider for ClientPoint {
    async fn caps(&self, _ctx: Ctx, _ask: ClientCall) -> Result<Caps> {
        Ok(Caps {
            protocols: vec![USENET.to_owned()],
            ..Caps::default()
        })
    }

    async fn test(&self, _ctx: Ctx, ask: ClientCall) -> Result<String> {
        blocking(move || Ok(engine(&ask.client).test()?)).await
    }

    async fn add(&self, _ctx: Ctx, ask: AddCall) -> Result<String> {
        blocking(move || Ok(engine(&ask.client).add(&ask.args)?)).await
    }

    async fn status(&self, _ctx: Ctx, ask: RefCall) -> Result<Option<Status>> {
        blocking(move || Ok(engine(&ask.client).status(&ask.args.client_ref)?)).await
    }

    async fn pause(&self, _ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(engine(&ask.client).pause(&ask.args.client_ref)?)).await
    }

    async fn resume(&self, _ctx: Ctx, ask: RefCall) -> Result<()> {
        blocking(move || Ok(engine(&ask.client).resume(&ask.args.client_ref)?)).await
    }

    async fn reannounce(&self, _ctx: Ctx, _ask: RefCall) -> Result<()> {
        Ok(())
    }

    async fn remove(&self, _ctx: Ctx, ask: RemoveCall) -> Result<()> {
        blocking(move || Ok(engine(&ask.client).remove(&ask.args)?)).await
    }
}

fn engine(client: &Client) -> Sabnzbd {
    let api_key = client.settings.get("apiKey").cloned().unwrap_or_default();
    Sabnzbd::new(&ClientDef {
        url: client.url.clone(),
        api_key,
    })
}

#[cfg(test)]
mod tests;
