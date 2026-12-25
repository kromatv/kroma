use std::path::Path;

use crate::model::Metadata;

use super::cache::{cache_logo, cache_remote};

/// Rewrites a [`Metadata`]'s poster/backdrop URLs to locally-cached WebP.
/// Leaves any image unchanged that can't be cached.
pub fn localize(data_dir: &Path, mut meta: Metadata) -> Metadata {
    keep_local(&mut meta.poster_url, |url| cache_remote(data_dir, url));
    keep_local(&mut meta.backdrop_url, |url| cache_remote(data_dir, url));
    keep_local(&mut meta.logo_url, |url| cache_logo(data_dir, url));
    for member in &mut meta.cast {
        keep_local(&mut member.profile_url, |url| cache_remote(data_dir, url));
    }
    meta
}

fn keep_local(url: &mut Option<String>, cached: impl Fn(&str) -> Option<String>) {
    if let Some(local) = url.as_deref().and_then(cached) {
        *url = Some(local);
    }
}

/// Caches only the artwork that carries the title as printed art for one
/// language: the poster and the logo.
pub fn localize_title_art(data_dir: &Path, mut meta: Metadata) -> Metadata {
    // Kept, the remote URL would be served to every viewer straight from TMDB, past the cache.
    meta.poster_url = meta
        .poster_url
        .as_deref()
        .and_then(|url| cache_remote(data_dir, url));
    meta.logo_url = meta
        .logo_url
        .as_deref()
        .and_then(|url| cache_logo(data_dir, url));
    meta
}
