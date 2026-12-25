use std::collections::HashMap;
use std::str::FromStr;

use crate::category;
use crate::definition::{Definition, TextEncoding};
use crate::filters::{published_at, url_encode};
use crate::{IndexerConfig, Release};

use super::size::parse_size;
use super::url::join_url;

/// Map an extracted field set to a [`Release`], resolving relative URLs and
/// parsing sizes/numbers.
pub fn to_release(def: &Definition, cfg: &IndexerConfig, r: &HashMap<String, String>) -> Release {
    let fields = Fields(r);
    let title = fields.get("title").unwrap_or_default().to_string();
    let details_url = fields.get("details").map(|d| join_url(&cfg.base_url, d));
    let (link, magnet) = download_of(def, cfg, &fields);
    let category = fields.get("category").unwrap_or_default();
    Release {
        guid: fields
            .owned("guid")
            .or_else(|| details_url.clone())
            .unwrap_or_else(|| title.clone()),
        title,
        protocol: crate::TORRENT.to_string(),
        link,
        magnet,
        info_hash: fields.owned("infohash"),
        size_bytes: fields.get("size").and_then(parse_size),
        seeders: fields.count("seeders"),
        leechers: fields.count("leechers"),
        grabs: fields.count("grabs"),
        imdb_id: fields.get("imdbid").map(prefixed_imdb_id),
        tmdb_id: fields.parsed("tmdbid"),
        published_at: fields.get("date").and_then(published_at),
        details_url,
        categories: Vec::from_iter(category::newznab_for_tracker_id(def, category)),
        download_volume_factor: fields.parsed("downloadvolumefactor"),
        upload_volume_factor: fields.parsed("uploadvolumefactor"),
    }
}

struct Fields<'a>(&'a HashMap<String, String>);

impl Fields<'_> {
    fn get(&self, name: &str) -> Option<&str> {
        self.0
            .get(name)
            .map(String::as_str)
            .filter(|value| !value.is_empty())
    }

    fn owned(&self, name: &str) -> Option<String> {
        self.get(name).map(str::to_string)
    }

    fn parsed<T: FromStr>(&self, name: &str) -> Option<T> {
        self.get(name)?.parse().ok()
    }

    fn count(&self, name: &str) -> Option<u32> {
        parse_int(self.get(name)?)
    }
}

fn download_of(
    def: &Definition,
    cfg: &IndexerConfig,
    fields: &Fields,
) -> (Option<String>, Option<String>) {
    let magnet = fields.owned("magnet");
    match fields.get("download") {
        Some(url) if url.starts_with("magnet:") => (None, magnet.or_else(|| Some(url.to_string()))),
        Some(url) => (Some(join_url(&cfg.base_url, url)), magnet),
        None => (None, magnet.or_else(|| public_magnet(def, fields))),
    }
}

// Public trackers (e.g. The Pirate Bay) return an infohash but no magnet link in
// their search results. Jackett/Prowlarr synthesize one before returning XML;
// doing the same makes the release grabbable without a details-page round-trip.
fn public_magnet(def: &Definition, fields: &Fields) -> Option<String> {
    let hash = fields.get("infohash").filter(|_| def.kind == "public")?;
    Some(magnet_link(hash, fields.get("title").unwrap_or_default()))
}

/// The magnet link of the torrent whose infohash is `hash`, shown as `title`.
pub fn magnet_link(hash: &str, title: &str) -> String {
    let name = url_encode(title, TextEncoding::default());
    format!("magnet:?xt=urn:btih:{hash}&dn={name}")
}

fn prefixed_imdb_id(id: &str) -> String {
    format!("tt{}", id.trim_start_matches("tt"))
}

// Strips everything but digits, so thousands separators and trailing labels
// (e.g. "12 seeders") are tolerated rather than rejected.
fn parse_int(s: &str) -> Option<u32> {
    let cleaned: String = s.chars().filter(char::is_ascii_digit).collect();
    cleaned.parse().ok()
}

#[cfg(test)]
mod tests;
