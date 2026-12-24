//! Search results as render-ready items.

use crate::{genre_guard, items_by_ids, items_by_ids_ordered, recently_added_ids, Pool};
use anyhow::Result;

use kroma_domain::MediaItem;

fn hydrate(pool: &Pool, ranked: &[(String, f32)]) -> Result<Vec<MediaItem>> {
    let conn = pool.get()?;
    let ids: Vec<&str> = ranked.iter().map(|(id, _)| id.as_str()).collect();
    Ok(items_by_ids_ordered(&conn, &ids)?)
}

/// How many neighbours a "For You" or themed row ranks before hydration drops
/// the ids that are not movies.
pub fn ranking_depth(n: usize) -> usize {
    n + 8
}

/// How many neighbours "More like this" ranks before its genre guard prunes them.
pub fn similar_depth(n: usize) -> usize {
    (n + 8).max(48)
}

/// "For You" as render-ready movies, from a ranking already computed, nearest
/// first, trimmed to `n`.
pub fn recommended_from(pool: &Pool, ranked: &[(String, f32)], n: usize) -> Result<Vec<MediaItem>> {
    let mut items = hydrate(pool, ranked)?;
    items.truncate(n);
    Ok(items)
}

/// "More like this" from neighbours already ranked, nearest first: a
/// genre-overlap guard (the lexical embedder is weakly discriminative
/// item↔item), then hydration.
pub fn similar_items_from(
    pool: &Pool,
    id: &str,
    raw: Vec<(String, f32)>,
    n: usize,
) -> Result<Vec<MediaItem>> {
    let guarded = genre_guard(pool, id, raw.clone());
    // The guard can prune below `n` (few neighbours share a genre); top up from
    // the unguarded neighbours so it still fills when candidates exist.
    let ranked = if guarded.len() >= n {
        guarded
    } else {
        let mut out = guarded;
        let have: std::collections::HashSet<String> =
            out.iter().map(|(id, _)| id.clone()).collect();
        for cand in raw {
            if out.len() >= n {
                break;
            }
            if !have.contains(&cand.0) {
                out.push(cand);
            }
        }
        out
    };
    let mut items = hydrate(pool, &ranked)?;
    items.truncate(n);
    // Embeddings can be sparse or absent (a fresh library before the embed stage
    // runs, an un-embedded title, or - for a series - an episode id, which carries
    // no vector of its own), which would leave the player's "up next" rail nearly
    // empty. Top up with recently-added titles, excluding the seed + what we
    // already have, so the rail always fills when the library has content.
    if items.len() < n {
        let mut have: std::collections::HashSet<String> =
            items.iter().map(|i| i.id.clone()).collect();
        have.insert(id.to_string());
        let recent = recently_added_ids(pool, n * 3)?;
        let mut extra_ids: Vec<&str> = recent
            .iter()
            .filter(|r| !have.contains(r.as_str()))
            .map(String::as_str)
            .collect();
        // Only hydrate what actually fills the rail (each item is a full MediaItem).
        extra_ids.truncate(n - items.len());
        items.extend(items_by_ids(pool, &extra_ids)?);
    }
    Ok(items)
}

/// Themed row as render-ready movies, from a ranking already computed, nearest
/// first. Matches below `floor` cosine are dropped as noise (so an off-library
/// query like "christmas" returns few/none rather than random classics).
pub fn themed_items_from(
    pool: &Pool,
    ranked: Vec<(String, f32)>,
    n: usize,
    floor: f32,
) -> Result<Vec<MediaItem>> {
    let ranked: Vec<(String, f32)> = ranked.into_iter().filter(|(_, s)| *s >= floor).collect();
    recommended_from(pool, &ranked, n)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::vectors::test_support::*;

    fn ranked(neighbours: &[(&str, f32)]) -> Vec<(String, f32)> {
        neighbours
            .iter()
            .map(|(id, score)| (id.to_string(), *score))
            .collect()
    }

    fn ids(items: Vec<MediaItem>) -> Vec<String> {
        items.into_iter().map(|item| item.id).collect()
    }

    #[test]
    fn a_rail_that_the_genre_guard_already_fills_is_not_topped_up() {
        let p = seeded();
        let near = ranked(&[("b", 0.8), ("c", 0.0)]);

        assert_eq!(ids(similar_items_from(&p, "a", near, 1).unwrap()), ["b"]);
    }

    #[test]
    fn a_rail_stops_topping_up_the_moment_it_is_full() {
        let p = seeded();
        p.sql(
            "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
                 VALUES ('d','movie','T','mkv','lib','t','{\"tmdbId\":1,\"tmdbUrl\":\"x\",\"genres\":[\"Comedy\"]}')",
        );
        let near = ranked(&[("b", 0.8), ("d", 0.1), ("c", 0.0)]);

        assert_eq!(
            ids(similar_items_from(&p, "a", near, 2).unwrap()),
            ["b", "d"]
        );
    }

    #[test]
    fn render_ready_rows_hydrate() {
        let p = seeded();
        let near = ranked(&[("b", 0.8), ("c", 0.0)]);

        let similar = similar_items_from(&p, "a", near.clone(), 2).unwrap();
        let shelf = recommended_from(&p, &near, 2).unwrap();
        let themed = themed_items_from(&p, near, 5, 0.5).unwrap();

        assert_eq!(ids(similar), ["b", "c"]);
        assert_eq!(ids(shelf), ["b", "c"]);
        assert_eq!(ids(themed), ["b"]);
    }

    #[test]
    fn similar_items_fills_from_recent_when_no_embedding() {
        let p = seeded();
        p.sql(
            "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
                 VALUES ('z','movie','Z','mkv','lib','z','{\"tmdbId\":1,\"tmdbUrl\":\"x\",\"genres\":[\"SciFi\"]}')",
        );

        let mut rail = ids(similar_items_from(&p, "z", Vec::new(), 3).unwrap());

        rail.sort();
        assert_eq!(rail, ["a", "b", "c"], "never recommends the seed itself");
    }
}
