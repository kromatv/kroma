//! Search results as render-ready items.

use crate::{items_by_ids_ordered, Pool};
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

/// How many neighbours a "For You" or themed row ranks before hydration drops
/// the ids that are not movies.
pub fn ranking_depth(n: usize) -> usize {
    n + 8
}

/// "For You" as render-ready movies, from a ranking already computed, nearest
/// first, trimmed to `n`.
pub fn recommended_from(pool: &Pool, ranked: &[(String, f32)], n: usize) -> Result<Vec<MediaItem>> {
    hydrate(pool, &ids_of(ranked), n)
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
    fn render_ready_rows_hydrate() {
        let p = seeded();
        let near = ranked(&[("b", 0.8), ("c", 0.0)]);

        let shelf = recommended_from(&p, &near, 2).unwrap();
        let themed = themed_items_from(&p, near, 5, 0.8).unwrap();

        assert_eq!(ids(shelf), ["b", "c"]);
        assert_eq!(ids(themed), ["b"]);
    }

    #[test]
    fn a_ranking_looks_past_what_the_row_shows() {
        assert_eq!(ranking_depth(10), 18);
    }
}
