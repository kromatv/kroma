use crate::{Release, TORRENT, USENET};

pub(super) type Apply = fn(&mut Release, &str);

const FIELDS: &[(&str, Apply)] = &[
    ("title", |release, text| release.title = text.to_string()),
    ("guid", apply_guid),
    ("link", apply_link),
    ("comments", apply_comments),
    ("size", |release, text| {
        release.size_bytes = text.parse().ok()
    }),
    ("pubDate", |release, text| {
        release.published_at = Some(text.to_string());
    }),
];

const ATTRS: &[(&str, Apply)] = &[
    ("seeders", |release, value| {
        release.seeders = value.parse().ok()
    }),
    ("peers", apply_peers),
    ("infohash", |release, value| {
        release.info_hash = Some(value.to_string());
    }),
    ("magneturl", |release, value| {
        release.magnet = Some(value.to_string());
    }),
    ("imdbid", apply_imdb),
    ("imdb", apply_imdb),
    ("grabs", |release, value| release.grabs = value.parse().ok()),
    ("tmdbid", |release, value| {
        release.tmdb_id = value.parse().ok()
    }),
    ("size", |release, value| {
        release.size_bytes = release.size_bytes.or_else(|| value.parse().ok());
    }),
    ("downloadvolumefactor", |release, value| {
        release.download_volume_factor = value.parse().ok();
    }),
    ("uploadvolumefactor", |release, value| {
        release.upload_volume_factor = value.parse().ok();
    }),
];

pub(super) fn field_named(element: &str) -> Option<Apply> {
    named(FIELDS, element)
}

pub(super) fn apply_attr(release: &mut Release, name: &str, value: &str) {
    if let Some(apply) = named(ATTRS, name) {
        apply(release, value);
    }
}

fn named(rules: &[(&str, Apply)], name: &str) -> Option<Apply> {
    rules
        .iter()
        .find_map(|(known, apply)| (*known == name).then_some(*apply))
}

// Many trackers set `<guid>` to the details page: it stands in for a missing
// `<comments>`.
fn apply_guid(release: &mut Release, text: &str) {
    release.guid = text.to_string();
    if text.starts_with("http") {
        release.details_url.get_or_insert_with(|| text.to_string());
    }
}

fn apply_comments(release: &mut Release, text: &str) {
    if text.starts_with("http") {
        release.details_url = Some(text.to_string());
    }
}

// Some indexers write the magnet itself in `<link>`.
fn apply_link(release: &mut Release, text: &str) {
    let slot = if text.starts_with("magnet:") {
        &mut release.magnet
    } else {
        &mut release.link
    };
    slot.get_or_insert_with(|| text.to_string());
}

// Torznab counts the seeders among the peers.
fn apply_peers(release: &mut Release, value: &str) {
    if let Ok(peers) = value.parse::<u32>() {
        release.leechers = Some(peers.saturating_sub(release.seeders.unwrap_or(0)));
    }
}

fn apply_imdb(release: &mut Release, value: &str) {
    release.imdb_id = Some(value.to_string());
}

pub(super) fn apply_enclosure(release: &mut Release, name: &str, value: String) {
    match name {
        "url" => {
            release.link.get_or_insert(value);
        }
        "type" => {
            if let Some(protocol) = protocol_of(&value) {
                release.protocol = protocol.to_string();
            }
        }
        _ => {}
    }
}

fn protocol_of(mime: &str) -> Option<&'static str> {
    match mime.trim().to_ascii_lowercase().as_str() {
        "application/x-bittorrent" => Some(TORRENT),
        "application/x-nzb" => Some(USENET),
        _ => None,
    }
}

pub(super) fn settle(mut release: Release) -> Release {
    if release.magnet.is_some() || release.protocol.is_empty() {
        release.protocol = TORRENT.to_string();
    }
    if release.protocol == TORRENT {
        release.seeders.get_or_insert(0);
    }
    release
}
