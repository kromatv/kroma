//! Calls out to the engine point this module DEFINES, for the indexer rows that
//! are served by a plugged-in engine rather than a Cardigann definition.
//!
//! A row's `kind` is the instance name, so a module contributing a protocol
//! nobody here has heard of is reached with nothing changed on this side.

use kroma::host::{HostCtx, NetworkSeal};
use kroma::http::address::web_target;
use kroma::point::Unanswered;

use crate::contract::engine::{Peer, POINT as ENGINE};
use crate::contract::{Endpoint, EngineQuery, EngineSearchAsk};
use crate::db::IndexerRow;
use crate::{Caps, Query, Release};

const VPN_NOT_RUNNING: &str =
    "indexers are set to go through the VPN, and no VPN is running: nothing is sent directly";

const SEALED_BY_THE_HOST: &str = "sealed-by-the-host";

/// The proxy a request to `url` must take: `None` when indexers are not routed
/// through the VPN or the host is on the local network. An error when the VPN
/// is asked for and not running, so a search never goes out directly.
pub fn route_for(host: &dyn HostCtx, url: &str) -> anyhow::Result<Option<String>> {
    if !host.setting_bool("acqIndexersUseVpn", false) {
        return Ok(None);
    }
    if web_target(url).is_some_and(|target| target.is_local()) {
        return Ok(None);
    }
    proxy_url(host)
        .map(Some)
        .ok_or_else(|| anyhow::anyhow!(VPN_NOT_RUNNING))
}

fn proxy_url(host: &dyn HostCtx) -> Option<String> {
    (host.network_seal() == NetworkSeal::Up).then(|| SEALED_BY_THE_HOST.to_string())
}

/// The endpoint fields of an indexer row, with the proxy [`route_for`] chose.
pub fn endpoint_of(host: &dyn HostCtx, row: &IndexerRow) -> anyhow::Result<Endpoint> {
    Ok(Endpoint {
        url: row.url.clone(),
        api_key: row.api_key.clone(),
        categories: row.categories.clone(),
        proxy: route_for(host, &row.url)?,
    })
}

/// Probe an endpoint's capabilities, which is also the admin test-connection
/// call. `kind` selects the engine.
pub fn caps(host: &dyn HostCtx, kind: &str, endpoint: &Endpoint) -> anyhow::Result<Caps> {
    let answered = engine_named(host, kind)?.caps(endpoint);
    answered.map_err(|why| unanswered(kind, why))
}

/// Run one query against one configured endpoint.
pub fn search(
    host: &dyn HostCtx,
    kind: &str,
    endpoint: &Endpoint,
    query: &Query,
    caps: &Caps,
) -> anyhow::Result<Vec<Release>> {
    let ask = EngineSearchAsk {
        endpoint: endpoint.clone(),
        query: engine_query(query)?,
        caps: caps.clone(),
    };
    let answered = engine_named(host, kind)?.search(&ask);
    answered.map_err(|why| unanswered(kind, why))
}

fn engine_named(host: &dyn HostCtx, kind: &str) -> anyhow::Result<Peer> {
    Peer::named(host, kind).map_err(|why| unanswered(kind, why))
}

fn unanswered(kind: &str, why: Unanswered) -> anyhow::Error {
    match why {
        Unanswered::Absent { .. } => anyhow::anyhow!("no module answers {ENGINE} as {kind}"),
        Unanswered::Refused(why) => anyhow::anyhow!(why),
        other => other.into(),
    }
}

fn engine_query(query: &Query) -> anyhow::Result<EngineQuery> {
    if let Query::Text { query } = query {
        return Ok(EngineQuery::Movie {
            tmdb_id: None,
            imdb_id: None,
            title: query.clone(),
            year: None,
        });
    }
    Ok(serde_json::from_value(serde_json::to_value(query)?)?)
}

#[cfg(test)]
mod tests;
