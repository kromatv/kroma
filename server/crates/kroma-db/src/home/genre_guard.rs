//! Keeping a row to the titles of its genres.

use anyhow::Result;
use rusqlite::params_from_iter;

use crate::{placeholders, Pool};

const CATALOGUE_GENRES: &str = "SELECT DISTINCT g.value FROM translations t, json_each(t.data -> '$.genres') g \
    WHERE t.lang = 'en' AND t.subject_kind IN ('item','show') ORDER BY g.value";

/// Every genre the catalogue actually holds, in English, sorted.
pub fn catalogue_genres(pool: &Pool) -> Result<Vec<String>> {
    pool.column(CATALOGUE_GENRES, [])
}

/// Of `candidates`, those carrying at least one of `genres`.
///
/// Matched against the ENGLISH catalogue, because that is the vocabulary TMDB
/// genre names come from and the one a model names a row's subject in; the blob
/// holds whatever language the household enriched in, so matching there would
/// work on a French server and silently keep nothing on an English one.
///
/// `None` when there is nothing to guard on, so the caller keeps its list.
pub fn ids_with_genres(
    pool: &Pool,
    candidates: &[String],
    genres: &[String],
    kinds: &[&str],
) -> Result<Option<std::collections::HashSet<String>>> {
    if candidates.is_empty() || genres.is_empty() || kinds.is_empty() {
        return Ok(None);
    }
    let cand_ph = placeholders(candidates.len());
    let genre_ph = placeholders(genres.len());
    let kind_ph = placeholders(kinds.len());
    let sql = format!(
        "SELECT DISTINCT t.subject_id FROM translations t, json_each(t.data -> '$.genres') g \
         WHERE t.lang = 'en' AND t.subject_kind IN ({kind_ph}) \
         AND t.subject_id IN ({cand_ph}) AND g.value IN ({genre_ph})"
    );
    let args = kinds
        .iter()
        .copied()
        .chain(candidates.iter().map(String::as_str))
        .chain(genres.iter().map(String::as_str));
    let kept = pool.column(&sql, params_from_iter(args))?;
    Ok(Some(kept))
}

/// Drop from a ranked list everything that does not carry one of `genres`
/// (order preserved), even when that leaves nothing.
pub fn keep_shelf(
    pool: &Pool,
    ranked: Vec<(String, f32)>,
    genres: &[String],
    kinds: &[&str],
) -> Vec<(String, f32)> {
    let ids: Vec<String> = ranked.iter().map(|(id, _)| id.clone()).collect();
    let Ok(Some(keep)) = ids_with_genres(pool, &ids, genres, kinds) else {
        return ranked;
    };
    ranked
        .into_iter()
        .filter(|(id, _)| keep.contains(id))
        .collect()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::home::test_support::*;

    fn with_english_genres(p: &crate::Pool, id: &str, kind: &str, genres: &[&str]) {
        crate::translations::put(
            p,
            kind,
            id,
            "en",
            crate::translations::TMDB,
            &crate::translations::TransData {
                genres: genres.iter().map(|g| (*g).to_string()).collect(),
                ..Default::default()
            },
        )
        .unwrap();
    }

    #[test]
    fn a_shelf_keeps_only_what_carries_one_of_its_genres() {
        let p = seeded();
        with_english_genres(&p, "c1", "item", &["Horror", "Thriller"]);
        with_english_genres(&p, "c2", "item", &["Comedy"]);

        let ranked = vec![("c1".to_string(), 1.0), ("c2".to_string(), 0.9)];
        let kept = keep_shelf(&p, ranked, &["Horror".to_string()], &["item"]);

        assert_eq!(
            kept.iter().map(|(id, _)| id.as_str()).collect::<Vec<_>>(),
            ["c1"]
        );
    }

    #[test]
    fn a_shelf_of_films_does_not_keep_a_show() {
        let p = seeded();
        with_english_genres(&p, "c1", "item", &["Horror"]);
        with_english_genres(&p, "s1", "show", &["Horror"]);

        let ranked = vec![("c1".to_string(), 1.0), ("s1".to_string(), 0.9)];
        let kept = keep_shelf(&p, ranked, &["Horror".to_string()], &["item"]);

        assert_eq!(
            kept.iter().map(|(id, _)| id.as_str()).collect::<Vec<_>>(),
            ["c1"]
        );
    }

    #[test]
    fn a_translation_holding_one_genre_as_a_name_is_still_kept_by_it() {
        let p = seeded();
        p.sql(
            "INSERT INTO translations (subject_kind,subject_id,lang,source,data,updated_at) \
                 VALUES ('item','c2','en','tmdb','{\"genres\":\"Horror\"}',1)",
        );

        let kept = ids_with_genres(&p, &["c2".to_string()], &["Horror".to_string()], &["item"]);

        assert_eq!(kept.unwrap(), Some(["c2".to_string()].into()));
    }

    #[test]
    fn a_shelf_that_names_no_genre_is_left_for_the_caller_to_drop() {
        let p = seeded();
        with_english_genres(&p, "c1", "item", &["Horror"]);

        let ranked = vec![("c1".to_string(), 1.0)];
        let kept = keep_shelf(&p, ranked, &[], &["item"]);

        assert_eq!(kept.len(), 1);
    }

    #[test]
    fn the_genres_offered_are_the_ones_the_library_actually_has() {
        let p = seeded();
        with_english_genres(&p, "c1", "item", &["Horror", "Thriller"]);
        with_english_genres(&p, "s1", "show", &["Sci-Fi & Fantasy"]);

        let got = catalogue_genres(&p).unwrap();

        assert_eq!(got, ["Horror", "Sci-Fi & Fantasy", "Thriller"]);
    }

    #[test]
    fn an_empty_catalogue_offers_nothing_rather_than_guessing() {
        let p = crate::testing::temp_pool("home-empty");

        assert!(catalogue_genres(&p).unwrap().is_empty());
        assert!(ids_with_genres(&p, &[], &["Horror".to_string()], &["item"])
            .unwrap()
            .is_none());
    }
}
