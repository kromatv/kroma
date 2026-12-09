//! The Hue bridge of each account's home: found on the server's network or
//! typed, then kept with the key its certificate showed and the app key it gave
//! this server. Only an account that manages the server reaches the server's
//! network; any other reaches its bridge through one of its own televisions.

use std::net::IpAddr;

use kroma::prelude::*;
use kroma::primitives::now_ms;

use crate::hue::{self, HueGroup, Link, Pairing};
use crate::reach::Reach;
use crate::televisions::own_televisions;

#[kroma::dto]
pub struct Bridge {
    id: String,
    name: String,
    address: String,
    television: Option<String>,
    television_name: Option<String>,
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

#[kroma::post("/hue/bridge")]
pub async fn pair(ctx: Ctx, user: User, at: Address) -> Result<Bridge> {
    let address = at.address.trim().to_string();
    let origin = origin_of(&address).ok_or_else(|| Error::bad_request("lights.badAddress"))?;
    let television = at.television.filter(|id| !id.trim().is_empty());
    allowed(&ctx, &user, television.as_deref()).await?;
    let reach = reach_of(&ctx, television.clone());
    let mut pairing = kroma::blocking(move || hue::pair(&reach, &origin)).await?;
    pairing.link.television = television;
    keep(&ctx, &user.id, address, pairing).await?;
    bridge(ctx, user)
        .await?
        .ok_or_else(|| Error::not_found("lights.pairFailed"))
}

async fn allowed(ctx: &Ctx, user: &User, television: Option<&str>) -> Result {
    let Some(television) = television else {
        return user.require(Permission::SettingsManage);
    };
    let listening = own_televisions(ctx, &user.id).await?;
    if listening.iter().any(|own| own == television) {
        Ok(())
    } else {
        Err(Error::new(StatusCode::CONFLICT, "lights.televisionAbsent"))
    }
}

pub async fn keep(ctx: &Ctx, account: &str, address: String, pairing: Pairing) -> Result {
    let sql = "INSERT OR REPLACE INTO bridges \
               (account, id, name, address, origin, peer_key, app_key, television, paired_at) \
               VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9)";
    let Pairing { id, name, link } = pairing;
    let row = (
        account.to_string(),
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

/// The account's bridge. The first account that manages the server to ask
/// takes over the one bridge and the rules this module kept before it kept
/// them per account, when it has none of its own.
#[kroma::get("/hue/bridge")]
pub async fn bridge(ctx: Ctx, user: User) -> Result<Option<Bridge>> {
    if user.can(Permission::SettingsManage) {
        adopt(&ctx, &user.id).await?;
    }
    let sql = "SELECT bridges.id, bridges.name, bridges.address, bridges.television, \
               devices.name AS television_name \
               FROM bridges LEFT JOIN devices ON devices.id = bridges.television \
               WHERE bridges.account = ?1";
    ctx.store().optional(sql, (user.id.clone(),)).await
}

async fn adopt(ctx: &Ctx, account: &str) -> Result {
    let account = account.to_string();
    ctx.store()
        .run(move |conn| {
            let held = conn.transaction()?;
            let adopted = held.execute(
                "UPDATE bridges SET account = ?1 WHERE account = '' \
                 AND NOT EXISTS (SELECT 1 FROM bridges WHERE account = ?1)",
                (&account,),
            )?;
            if adopted > 0 {
                held.execute("UPDATE rules SET account = ?1 WHERE account = ''", (&account,))?;
            }
            held.commit()?;
            Ok(())
        })
        .await
}

#[kroma::delete("/hue/bridge")]
pub async fn unpair(ctx: Ctx, user: User) -> Result {
    let account = (user.id.clone(),);
    ctx.store()
        .execute("DELETE FROM rules WHERE account = ?1", account.clone())
        .await?;
    ctx.store()
        .execute("DELETE FROM bridges WHERE account = ?1", account)
        .await?;
    Ok(())
}

pub async fn link(ctx: &Ctx, account: &str) -> Result<Option<Link>> {
    ctx.store()
        .optional(
            "SELECT origin, peer_key, app_key, television FROM bridges WHERE account = ?1",
            (account.to_string(),),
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

/// How a rule for a title `account` plays on `playing` reaches the bridge:
/// through that television when the bridge is in a television's home and it
/// listens, else through the one the bridge was paired through.
pub fn reach_while(ctx: &Ctx, link: &Link, account: &str, playing: Option<&str>) -> Reach {
    let listening = |device: &&str| {
        ctx.lan_televisions_of(account)
            .iter()
            .any(|listed| listed == device)
    };
    let television = link
        .television
        .as_deref()
        .map(|paired| playing.filter(listening).unwrap_or(paired).to_string());
    reach_of(ctx, television)
}

#[kroma::get("/hue/groups")]
pub async fn groups(ctx: Ctx, user: User) -> Result<Groups> {
    let Some(link) = link(&ctx, &user.id).await? else {
        return Ok(Groups::default());
    };
    let reach = reach_of(&ctx, link.television.clone());
    let read = kroma::blocking(move || link.through(&reach).groups()).await;
    Ok(Groups {
        reachable: read.is_ok(),
        groups: read.unwrap_or_default(),
    })
}
