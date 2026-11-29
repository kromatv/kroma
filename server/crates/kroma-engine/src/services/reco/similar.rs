//! What TMDB recommends beside the titles a viewer liked, kept to the ones the
//! library holds.

use std::collections::HashMap;

use super::catalog::Catalog;
use super::rank::to_top;

const LISTED: usize = 20;

/// The library's titles TMDB lists beside what the viewer liked, on 0..1. Each
/// liked title lends its weight to its list, less the lower a title sits on it.
pub fn recommended(catalog: &Catalog, liked: &[(String, f32)]) -> HashMap<String, f32> {
    let mut scores: HashMap<String, f32> = HashMap::new();
    for (id, weight) in liked {
        let Some(title) = catalog.get(id) else { continue };
        for (place, tmdb) in title.facts.also_liked.iter().take(LISTED).enumerate() {
            if let Some(other) = catalog.by_provider(title.facts.show, *tmdb) {
                *scores.entry(other.facts.id.clone()).or_default() += weight * (1.0 - place as f32 / LISTED as f32);
            }
        }
    }
    to_top(scores)
}

#[cfg(test)]
mod tests;
