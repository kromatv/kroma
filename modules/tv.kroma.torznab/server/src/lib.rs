//! Torznab client: the Newznab-derived HTTP/XML API spoken by Jackett and
//! Prowlarr, which is how KROMA searches torrent indexers without knowing any
//! tracker's private dialect. One [`Endpoint`] per configured indexer;
//! [`search`] normalizes the RSS answer into [`Release`]s for the decision
//! engine (`kroma-scene`), and [`caps`] doubles as the test-connection call.

use attempts::attempts;
use indexer::{Caps, Endpoint, EngineQuery, Release};

mod attempts;
mod port;
mod xml;

/// The `tv.kroma.indexer` contract, whose `engine` point this module answers.
pub mod indexer {
    kroma::contract!("tv.kroma.indexer");
}

/// The protocol of a release a magnet or a `.torrent` downloads.
pub const TORRENT: &str = "torrent";

/// The protocol of a release an `.nzb` downloads.
pub const USENET: &str = "usenet";

// Network budget per Torznab call: trackers behind Jackett can be slow.
const MAX_TIME_SECS: u32 = 40;

fn fetch_xml(endpoint: &Endpoint, params: &[(&str, String)]) -> anyhow::Result<Vec<u8>> {
    let mut req = kroma::http::Fetch::new()
        .purpose("torznab")
        .max_time(MAX_TIME_SECS);
    if let Some(proxy) = &endpoint.proxy {
        req = req.socks5(proxy.as_str());
    }
    if !endpoint.api_key.is_empty() {
        req = req.query("apikey", endpoint.api_key.clone());
    }
    for (k, v) in params {
        req = req.query(k, v.clone());
    }
    Ok(req.get(&endpoint.url)?.ensure_ok()?.body)
}

/// Fetch `t=caps` (also the admin test-connection call).
pub fn caps(endpoint: &Endpoint) -> anyhow::Result<Caps> {
    let body = fetch_xml(endpoint, &[("t", "caps".to_string())])?;
    xml::parse_caps(&body)
}

/// Run one query against one indexer and normalize the results.
///
/// Attempts the strongest parameter set the indexer supports first (tmdb id,
/// then imdb id, then a structured `tvsearch`, then free text) and falls back on
/// an empty answer: not every tracker behind Jackett resolves external ids, and
/// an id miss must not hide releases a text query would find.
pub fn search(
    endpoint: &Endpoint,
    query: &EngineQuery,
    caps: &Caps,
) -> anyhow::Result<Vec<Release>> {
    let cats = endpoint
        .categories
        .iter()
        .map(u32::to_string)
        .collect::<Vec<_>>()
        .join(",");
    let mut last_err: Option<anyhow::Error> = None;
    for mut params in attempts(query, caps) {
        if !cats.is_empty() {
            params.push(("cat", cats.clone()));
        }
        match fetch_xml(endpoint, &params).and_then(|body| xml::parse_items(&body)) {
            Ok(items) if !items.is_empty() => return Ok(items),
            Ok(_) => {}
            Err(e) => last_err = Some(e),
        }
    }
    match last_err {
        // Every attempt errored: surface it (auth/network problems must not
        // read as "no releases found").
        Some(e) => Err(e),
        None => Ok(Vec::new()),
    }
}

/// The Torznab engine: no routes of its own, only the `engine` point the
/// indexer module calls for a row of kind `torznab`.
pub struct TorznabModule;

impl kroma::Module for TorznabModule {
    fn points(&self) -> kroma::Router {
        indexer::engine::provide(port::EnginePoint)
    }
}

#[cfg(test)]
mod tests;
