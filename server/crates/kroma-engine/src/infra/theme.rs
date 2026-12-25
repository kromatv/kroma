//! Local MP3 cache for TV theme songs, from the community "tvthemes" archive
//! (`https://tvthemes.plexapp.com/<tvdb>.mp3`, keyed by TheTVDB series id).
//! Best-effort: a 404, no network or no `curl` leaves `theme_url` unset.

use std::path::{Path, PathBuf};

use kroma_media::tmp_file::publish;

use crate::model::Metadata;

pub const PUBLIC_PREFIX: &str = "/api/themes/";

const ARCHIVE: &str = "https://tvthemes.plexapp.com";

// Anything smaller is an error body, not a theme.
const MIN_BYTES: usize = 8 * 1024;
const MP3_STARTS: [&[u8]; 3] = [b"ID3", &[0xff, 0xfb], &[0xff, 0xf3]];
const MAX_THEME_BYTES: u64 = 30 * 1024 * 1024;
const MAX_TIME_SECS: u32 = 25;
const MAX_REDIRECTS: u8 = 2;

pub fn themes_dir(data_dir: &Path) -> PathBuf {
    data_dir.join("themes")
}

/// Rewrites `meta.theme_url` to a locally-cached MP3, or leaves the metadata
/// unchanged when there is no `tvdb_id`, a theme already, or no download.
pub fn localize(data_dir: &Path, mut meta: Metadata) -> Metadata {
    if meta.theme_url.is_some() {
        return meta;
    }
    if let Some(tvdb_id) = meta.tvdb_id {
        if let Some(local) = cache(data_dir, tvdb_id) {
            meta.theme_url = Some(local);
        }
    }
    meta
}

fn cache(data_dir: &Path, tvdb_id: u64) -> Option<String> {
    // `tvdb_id` is numeric, so the filename is path-safe by construction.
    let name = format!("{tvdb_id}.mp3");
    let out = themes_dir(data_dir).join(&name);
    let held = out.exists() || publish(&out, |tmp| download(tvdb_id, tmp));
    held.then(|| format!("{PUBLIC_PREFIX}{name}"))
}

fn download(tvdb_id: u64, to: &Path) -> bool {
    let url = format!("{ARCHIVE}/{tvdb_id}.mp3");
    // https only, redirects included: in plain HTTP the library's series ids
    // travel readable, and a redirect could aim the fetch at an internal host.
    let fetched = kroma_http::Fetch::new()
        .purpose("themes")
        .https_only()
        .max_redirects(MAX_REDIRECTS)
        .max_time(MAX_TIME_SECS)
        .max_bytes(MAX_THEME_BYTES)
        .download(&url, to);
    fetched.is_ok_and(|response| response.ensure_ok().is_ok()) && is_a_theme(to)
}

// The archive serves MP3s; a redirected body that is not one (an HTML error
// page, or whatever an internal host returned to a redirected fetch) is not
// stored and never reaches a client.
fn is_a_theme(path: &Path) -> bool {
    std::fs::read(path).is_ok_and(|bytes| {
        bytes.len() >= MIN_BYTES && MP3_STARTS.iter().any(|start| bytes.starts_with(start))
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_theme_is_an_mp3_of_eight_kilobytes_or_more() {
        let dir = kroma_testing::temp_dir("theme-magic");
        let held = dir.path().join("a.mp3");
        let theme = |start: &[u8], len: usize| {
            std::fs::write(&held, [start, &vec![0; len - start.len()]].concat()).unwrap();
            is_a_theme(&held)
        };

        for start in MP3_STARTS {
            assert!(theme(start, 8 * 1024));
            assert!(!theme(start, 8 * 1024 - 1));
        }
        assert!(!theme(b"<html>", 9 * 1024));
        assert!(!is_a_theme(&dir.path().join("gone.mp3")));
    }

    #[test]
    fn a_theme_held_already_is_not_fetched_again() {
        let dir = kroma_testing::temp_dir("theme-held");
        std::fs::create_dir_all(themes_dir(dir.path())).unwrap();
        std::fs::write(themes_dir(dir.path()).join("121361.mp3"), b"ID3").unwrap();

        let held = cache(dir.path(), 121_361);

        assert_eq!(held.as_deref(), Some("/api/themes/121361.mp3"));
    }
}
