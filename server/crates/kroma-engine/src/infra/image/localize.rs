use std::path::Path;

use crate::model::Metadata;

use super::cache::{cache, cache_verbatim};

/// Rewrites a [`Metadata`]'s poster/backdrop URLs to locally-cached WebP.
/// Leaves any image unchanged that can't be cached.
pub fn localize(data_dir: &Path, mut meta: Metadata) -> Metadata {
    keep_local(&mut meta.poster_url, |url| cache(data_dir, url));
    keep_local(&mut meta.backdrop_url, |url| cache(data_dir, url));
    // Logo kept as PNG, not transcoded: transparency must survive.
    keep_local(&mut meta.logo_url, |url| {
        cache_verbatim(data_dir, url, "png")
    });
    for member in &mut meta.cast {
        keep_local(&mut member.profile_url, |url| cache(data_dir, url));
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
    // A download that failed leaves the remote URL in hand. Kept, it is stored
    // as this language's art and served to every viewer straight from TMDB,
    // bypassing the cache and announcing them to it. Dropped, the language
    // simply has no art of its own and reads the core's, which is right.
    meta.poster_url = meta
        .poster_url
        .as_deref()
        .and_then(|url| cache(data_dir, url));
    // Logo kept as PNG, not transcoded: transparency must survive.
    meta.logo_url = meta
        .logo_url
        .as_deref()
        .and_then(|url| cache_verbatim(data_dir, url, "png"));
    meta
}
