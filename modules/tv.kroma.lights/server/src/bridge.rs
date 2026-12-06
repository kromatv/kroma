//! The Hue bridge the admin paired: found on the network or typed, then kept
//! with the key its certificate showed and the app key it gave this server.

use std::net::IpAddr;
use std::time::Duration;

use kroma::host::lan::{self, LanReply};
use kroma::prelude::*;
use kroma::primitives::now_ms;

use crate::hue::{self, HueGroup, Link, Pairing};
use crate::reach::Reach;

const SEARCH_TARGET: &str = "upnp:rootdevice";
const SEARCH_WINDOW: Duration = Duration::from_secs(3);

#[kroma::dto]
pub struct Bridge {
    id: String,
    name: String,
    address: String,
    television: Option<String>,
    television_name: Option<String>,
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
    television: Option<String>,
}

#[kroma::dto]
pub struct Television {
    id: String,
    name: String,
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
    let television = at.television.filter(|id| !id.trim().is_empty());
    let reach = reach_of(&ctx, television.clone());
    let mut pairing = kroma::blocking(move || hue::pair(&reach, &origin)).await?;
    pairing.link.television = television;
    keep(&ctx, address, pairing).await?;
    bridge(ctx)
        .await?
        .ok_or_else(|| Error::not_found("lights.pairFailed"))
}

pub async fn keep(ctx: &Ctx, address: String, pairing: Pairing) -> Result {
    let sql = "INSERT OR REPLACE INTO bridge \
               (slot, id, name, address, origin, peer_key, app_key, television, paired_at) \
               VALUES (1, ?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)";
    let Pairing { id, name, link } = pairing;
    let row = (
        id,
        name,
        address,
        link.origin,
        link.peer_key.to_string(),
        link.app_key,
        link.television,
        now_ms(),
    );
    ctx.store().execute(sql, row).await?;
    Ok(())
}

#[kroma::get("/hue/bridge", requires = "settings.manage")]
pub async fn bridge(ctx: Ctx) -> Result<Option<Bridge>> {
    let sql = "SELECT bridge.id, bridge.name, bridge.address, bridge.television, \
               devices.name AS television_name \
               FROM bridge LEFT JOIN devices ON devices.id = bridge.television";
    ctx.store().optional(sql, ()).await
}

#[kroma::delete("/hue/bridge", requires = "settings.manage")]
pub async fn unpair(ctx: Ctx) -> Result {
    ctx.store().execute("DELETE FROM rules", ()).await?;
    ctx.store().execute("DELETE FROM bridge", ()).await?;
    Ok(())
}

pub async fn link(ctx: &Ctx) -> Result<Option<Link>> {
    ctx.store()
        .optional(
            "SELECT origin, peer_key, app_key, television FROM bridge",
            (),
        )
        .await
}

/// From the server when `television` is none, otherwise through it.
pub fn reach_of(ctx: &Ctx, television: Option<String>) -> Reach {
    television.map_or(Reach::Server, |television| Reach::Through {
        ctx: ctx.clone(),
        television,
    })
}

/// How a rule for a title playing on `playing` reaches the bridge: through that
/// television when the bridge is in a television's home and it listens, else
/// through the one the bridge was paired through.
pub fn reach_while(ctx: &Ctx, link: &Link, playing: Option<&str>) -> Reach {
    let listening = |device: &&str| ctx.lan_televisions().iter().any(|listed| listed == device);
    let television = link
        .television
        .as_deref()
        .map(|paired| playing.filter(listening).unwrap_or(paired).to_string());
    reach_of(ctx, television)
}

#[kroma::get("/hue/groups", requires = "settings.manage")]
pub async fn groups(ctx: Ctx) -> Result<Groups> {
    let Some(link) = link(&ctx).await? else {
        return Ok(Groups::default());
    };
    let reach = reach_of(&ctx, link.television.clone());
    let read = kroma::blocking(move || link.through(&reach).groups()).await;
    Ok(Groups {
        reachable: read.is_ok(),
        groups: read.unwrap_or_default(),
    })
}

#[kroma::get("/hue/televisions", requires = "settings.manage")]
pub async fn televisions(ctx: Ctx) -> Result<Vec<Television>> {
    let asked = ctx.clone();
    let listening = kroma::blocking(move || Ok(asked.lan_televisions())).await?;
    let known: Vec<Television> = ctx.store().all("SELECT id, name FROM devices", ()).await?;
    Ok(listening
        .into_iter()
        .map(|id| {
            let name = known
                .iter()
                .find(|device| device.id == id)
                .map_or_else(|| id.clone(), |device| device.name.clone());
            Television { id, name }
        })
        .collect())
}
