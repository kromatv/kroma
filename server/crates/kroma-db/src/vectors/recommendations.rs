//! Search results as render-ready items.

use crate::{genre_guard, items_by_ids, items_by_ids_ordered, recently_added_ids, Pool};
use anyhow::Result;

use kroma_domain::MediaItem;

fn hydrate(pool: &Pool, ids: &[&str], n: usize) -> Result<Vec<MediaItem>> {
    let mut items = items_by_ids_ordered(&*pool.get()?, ids)?;
    items.truncate(n);
    Ok(items)
}

fn ids_of(ranked: &[(String, f32)]) -> Vec<&str> {
    ranked.iter().map(|(id, _)| id.as_str()).collect()
}

fn fill<'a>(ids: &mut Vec<&'a str>, spare: impl IntoIterator<Item = &'a str>, n: usize) {
    for id in spare {
        if ids.len() >= n {
            break;
        }
        if !ids.contains(&id) {
            ids.push(id);
        }
    }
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
    hydrate(pool, &ids_of(ranked), n)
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
    let mut ranked = ids_of(&guarded);
    // The guard can leave too few: few neighbours may share a genre.
    fill(&mut ranked, ids_of(&raw), n);
    let mut items = hydrate(pool, &ranked, n)?;
    if items.len() == n {
        return Ok(items);
    }
    // A fresh library has no vector yet and an episode never has one, so the
    // rail is topped up with the newest titles, the seed left out.
    let recent = recently_added_ids(pool, n * 3)?;
    let mut shown: Vec<&str> = std::iter::once(id)
        .chain(items.iter().map(|item| item.id.as_str()))
        .collect();
    let held = shown.len();
    fill(&mut shown, recent.iter().map(String::as_str), n + 1);
    let newest = items_by_ids(pool, &shown[held..])?;
    items.extend(newest);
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
        let themed = themed_items_from(&p, near, 5, 0.8).unwrap();

        assert_eq!(ids(similar), ["b", "c"]);
        assert_eq!(ids(shelf), ["b", "c"]);
        assert_eq!(ids(themed), ["b"]);
    }

    #[test]
    fn a_ranking_looks_past_what_the_row_shows() {
        assert_eq!(ranking_depth(10), 18);
        assert_eq!((similar_depth(10), similar_depth(60)), (48, 68));
    }

    #[test]
    fn the_newest_titles_only_fill_what_is_left_of_the_rail() {
        let p = seeded();

        let rail = similar_items_from(&p, "a", ranked(&[("c", 0.0)]), 1).unwrap();
        let topped_up = similar_items_from(&p, "a", ranked(&[("c", 0.0)]), 2).unwrap();
        let fresh = similar_items_from(&p, "a", Vec::new(), 1).unwrap();

        assert_eq!(ids(rail), ["c"]);
        assert_eq!(ids(topped_up), ["c", "b"]);
        assert_eq!(fresh.len(), 1);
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
