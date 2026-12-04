//! The Hue bridge the admin paired: found on the network or typed, then kept
//! with the key its certificate showed and the app key it gave this server.

use std::net::IpAddr;
use std::time::Duration;

use kroma::host::lan::{self, LanReply};
use kroma::prelude::*;
use kroma::primitives::now_ms;

use crate::hue::{self, HueGroup, Link, Pairing};

const SEARCH_TARGET: &str = "upnp:rootdevice";
const SEARCH_WINDOW: Duration = Duration::from_secs(3);

#[kroma::dto]
pub struct Bridge {
    id: String,
    name: String,
    address: String,
}

#[kroma::dto]
pub struct Found {
    id: String,
    address: String,
}

#[kroma::dto]
pub struct Groups {
    reachable: bool,
    groups: Vec<HueGroup>,
}

#[kroma::dto]
pub struct Address {
    address: String,
}

#[kroma::post("/hue/search", requires = "settings.manage")]
pub async fn search() -> Vec<Found> {
    let searched = kroma::blocking(|| {
        lan::search(SEARCH_TARGET, SEARCH_WINDOW)
            .map_err(|refused| kroma::anyhow::anyhow!(refused).into())
    })
    .await;
    searched.map_or_else(
        |failed| {
            tracing::warn!(error = %failed, "the search for a Hue bridge failed");
            Vec::new()
        },
        |replies| found_in(&replies),
    )
}

pub fn found_in(replies: &[LanReply]) -> Vec<Found> {
    let mut found: Vec<Found> = Vec::new();
    for reply in replies {
        let Some(id) = bridge_id(reply) else {
            continue;
        };
        if found.iter().all(|seen| seen.id != id) {
            found.push(Found {
                id,
                address: reply.source.clone(),
            });
        }
    }
    found
}

fn bridge_id(reply: &LanReply) -> Option<String> {
    reply
        .headers
        .iter()
        .find(|(name, _)| name.trim().eq_ignore_ascii_case("hue-bridgeid"))
        .map(|(_, id)| id.trim().to_ascii_lowercase())
        .filter(|id| !id.is_empty())
}

/// `https://` and the address, when it is an IP or a host name and nothing
/// else: no port, no path, no credentials.
pub fn origin_of(address: &str) -> Option<String> {
    match address.parse::<IpAddr>() {
        Ok(IpAddr::V4(ip)) => Some(format!("https://{ip}")),
        Ok(IpAddr::V6(ip)) => Some(format!("https://[{ip}]")),
        Err(_) => is_host_name(address).then(|| format!("https://{address}")),
    }
}

fn is_host_name(text: &str) -> bool {
    (1..=253).contains(&text.len())
        && text.split('.').all(|label| {
            !label.is_empty()
                && label
                    .bytes()
                    .all(|byte| byte.is_ascii_alphanumeric() || byte == b'-')
        })
}

#[kroma::post("/hue/bridge", requires = "settings.manage")]
pub async fn pair(ctx: Ctx, at: Address) -> Result<Bridge> {
    let address = at.address.trim().to_string();
    let origin = origin_of(&address).ok_or_else(|| Error::bad_request("lights.badAddress"))?;
    let pairing = kroma::blocking(move || hue::pair(&origin)).await?;
    keep(&ctx, address, pairing).await
}

pub async fn keep(ctx: &Ctx, address: String, pairing: Pairing) -> Result<Bridge> {
    let sql = "INSERT OR REPLACE INTO bridge \
               (slot, id, name, address, origin, peer_key, app_key, paired_at) \
               VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7)";
    let Pairing { id, name, link } = pairing;
    let row = (
        id.clone(),
        name.clone(),
        address.clone(),
        link.origin,
        link.peer_key.to_string(),
        link.app_key,
        now_ms(),
    );
    ctx.store().execute(sql, row).await?;
    Ok(Bridge { id, name, address })
}

#[kroma::get("/hue/bridge", requires = "settings.manage")]
pub async fn bridge(ctx: Ctx) -> Result<Option<Bridge>> {
    ctx.store()
        .optional("SELECT id, name, address FROM bridge", ())
        .await
}

#[kroma::delete("/hue/bridge", requires = "settings.manage")]
pub async fn unpair(ctx: Ctx) -> Result {
    ctx.store().execute("DELETE FROM rules", ()).await?;
    ctx.store().execute("DELETE FROM bridge", ()).await?;
    Ok(())
}

pub async fn link(ctx: &Ctx) -> Result<Option<Link>> {
    ctx.store()
        .optional("SELECT origin, peer_key, app_key FROM bridge", ())
        .await
}

#[kroma::get("/hue/groups", requires = "settings.manage")]
pub async fn groups(ctx: Ctx) -> Result<Groups> {
    let Some(link) = link(&ctx).await? else {
        return Ok(Groups::default());
    };
    let read = kroma::blocking(move || link.groups()).await;
    Ok(Groups {
        reachable: read.is_ok(),
        groups: read.unwrap_or_default(),
    })
}
