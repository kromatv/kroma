//! The recommendation rows a title page and the "For You" shelf draw, ranked
//! from the in-memory vector snapshot the home sections already keep.

use std::collections::{HashMap, HashSet};

use anyhow::{Context as _, Result};
use kroma_primitives::now_secs;

use crate::db::{self, Pool, TitleFacts};
use crate::model::MediaItem;
use crate::services::embeddings;
use crate::services::reco::{history, Nearness, Seed, Title, Viewer};
use crate::services::sections;
use crate::services::settings::played_percent;
use crate::state::SharedState;

/// The row one viewer is shown: who it is for, and how many titles it holds.
#[derive(Debug, Clone, Copy)]
pub struct Row<'a> {
    pub viewer: &'a str,
    pub len: usize,
}

/// "More like this" for `id`, and what the end of a film offers: the rest of
/// its saga, then the films nearest to it, what the viewer has seen after what
/// they have not, and never one they turned down. The newest films when the
/// library knows nothing of `id`.
pub fn similar(state: &SharedState, id: &str, row: Row<'_>) -> Result<Vec<MediaItem>> {
    let ids = similar_ids(state, id, row)?;
    db::items_by_ids(&state.db, &ids.iter().map(String::as_str).collect::<Vec<_>>())
}

/// The ids of the films [`similar`] lists, in its order.
#[tracing::instrument(level = "trace", skip_all)]
pub fn similar_ids(state: &SharedState, id: &str, row: Row<'_>) -> Result<Vec<String>> {
    let whose = (row.viewer.to_string(), played_percent(&state.settings));
    let history = state.listings.histories.of(&state.db, &whose)?;
    let refused = history::refused(&history);
    let catalog = state.home.catalog.beside(state, &state.db);
    let mut ids: Vec<String> = match catalog.get(id) {
        Some(title) => {
            let vectors = vectors_beside(state, title)?;
            let seed = Seed { title, vectors: &vectors, seen: &history::begun(&history) };
            let read = seed.read(&catalog, |other| !other.facts.show && !refused.contains(&other.facts.id));
            let offered = seed.offer(&read, &Nearness::RAIL);
            offered.into_iter().map(|title| title.facts.id.clone()).collect()
        }
        None => db::recently_added_ids(&state.db, row.len + refused.len() + 1)?,
    };
    ids.retain(|other| other != id && !refused.contains(other));
    ids.truncate(row.len);
    Ok(ids)
}

/// The `len` titles nearest to `id`, films and series alike and for nobody in
/// particular: the rest of its saga, then the nearest first. None when the
/// library knows nothing of `id`.
pub fn nearest(state: &SharedState, id: &str, len: usize) -> Result<Vec<TitleFacts>> {
    let catalog = state.home.catalog.beside(state, &state.db);
    let Some(title) = catalog.get(id) else {
        return Ok(Vec::new());
    };
    let vectors = vectors_beside(state, title)?;
    let seed = Seed { title, vectors: &vectors, seen: &HashSet::new() };
    let offered = seed.offer(&seed.read(&catalog, |_| true), &Nearness::RAIL);
    Ok(offered.into_iter().take(len).map(|title| title.facts.clone()).collect())
}

fn vectors_beside(state: &SharedState, title: &Title) -> Result<HashMap<String, f32>> {
    state.vectors.refresh_if_stale(&state.db)?;
    Ok(state.vectors.nearest_to_any(std::slice::from_ref(&title.facts.id)))
}

/// "For You" with films alone, as [`sections::for_you`] ranks them for `viewer`.
pub fn for_you(state: &SharedState, viewer: &str) -> Result<Vec<MediaItem>> {
    let films = sections::for_you(state, &state.db, viewer).context("the films for a viewer could not be ranked")?;
    db::items_by_ids(&state.db, &films.iter().map(String::as_str).collect::<Vec<_>>())
}

/// The one of `titles` that suits `viewer` most, as their home would rank them.
/// `None` when they have touched or turned down every one of them.
pub fn suits_most(state: &SharedState, viewer: &str, titles: &[&str]) -> Result<Option<String>> {
    state.vectors.refresh_if_stale(&state.db)?;
    let catalog = state.home.catalog.get(state, &state.db);
    let viewer = Viewer::read(state, &state.db, &catalog, viewer, now_secs());
    let open = titles.iter().filter_map(|id| catalog.get(id));
    let ranked = viewer.rank(open.filter(|title| !viewer.taste.seen.contains(&title.facts.id)));
    Ok(ranked.first().map(|best| best.title.facts.id.clone()))
}

/// The titles nearest to a free-text `phrase`, keeping only the matches above
/// the embedder's relevance floor.
pub fn themed(state: &SharedState, pool: &Pool, phrase: &str, n: usize) -> Result<Vec<MediaItem>> {
    let query = embeddings::embed(&state.embedder, phrase);
    state.vectors.refresh_if_stale(pool)?;
    let ranked = state
        .vectors
        .nearest(&query, db::ranking_depth(n), &HashSet::new());
    db::themed_items_from(pool, ranked, n, embeddings::relevance_floor(&state.embedder))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::point::Point;
    use crate::test_support::tables::tables_read;
    use crate::test_support::{seed_play, test_state, test_state_with_embedder};
    use kroma_primitives::now_secs;

    fn seed_catalog(state: &SharedState) {
        state.sql(
            "INSERT OR IGNORE INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t')",
        );
        for (tmdb, (id, genre, vector)) in CATALOG.into_iter().enumerate() {
            state.sql(
                &format!(
                    "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
                     VALUES ('{id}','movie','{id}','mkv','lib','t','{{\"tmdbId\":{tmdb},\"tmdbUrl\":\"x\",\"genres\":[\"{genre}\"]}}')"
                ),
            );
            db::set_item_vector(&state.db, id, vector).unwrap();
        }
    }

    fn seed_show(state: &SharedState) {
        state.sql(
            "INSERT INTO shows (id,title,library,added_at,metadata) \
             VALUES ('s','The Terror','lib','t','{\"tmdbId\":9,\"tmdbUrl\":\"x\",\"genres\":[\"Horror\"]}')",
        );
        state.sql(
            "INSERT INTO items (id,kind,title,container,library,added_at,show_id) \
             VALUES ('s-1','episode','One','mkv','lib','t','s')",
        );
    }

    const CATALOG: [(&str, &str, &[f32]); 5] = [
        ("a", "Horror", &[1.0, 0.0]),
        ("b", "Horror", &[0.8, 0.6]),
        ("c", "Comedy", &[0.6, 0.8]),
        ("d", "Horror", &[0.0, 1.0]),
        ("e", "Comedy", &[0.7, 0.71]),
    ];

    fn ids(items: Vec<MediaItem>) -> Vec<String> {
        items.into_iter().map(|item| item.id).collect()
    }

    fn pointing_at_a() -> Point {
        Point::stub("embedder", |method, _| match method {
            "meta" => Some(serde_json::json!({ "dim": 2, "relevance_floor": 0.5 })),
            _ => Some(serde_json::json!([1.0, 0.0])),
        })
    }

    fn row(len: usize) -> Row<'static> {
        Row { viewer: "u1", len }
    }

    fn turned_down_by(state: &SharedState, name: &str, title: &str) -> String {
        let user = db::create_user(&state.db, &format!("{name}@t.dev"), name, "h", &[])
            .unwrap()
            .id;
        db::mark_not_interested(&state.db, &user, title).unwrap();
        user
    }

    #[test]
    fn what_suits_a_viewer_most_is_never_a_film_they_started_or_turned_down() {
        let state = test_state();
        seed_catalog(&state);
        let viewer = turned_down_by(&state, "ana", "a");
        seed_play(&state, &viewer, "b", now_secs());

        let pick = |titles: &[&str]| suits_most(&state, &viewer, titles).unwrap();

        assert_eq!(pick(&["a", "b", "c"]), Some("c".to_string()));
        assert_eq!(pick(&["a", "b", "gone"]), None);
    }

    #[test]
    fn similar_ranks_the_films_made_of_the_same_things_first_then_the_nearest_others() {
        let state = test_state();
        seed_catalog(&state);

        let rail = similar(&state, "a", row(3)).unwrap();

        assert_eq!(ids(rail), ["b", "d", "e"]);
    }

    #[test]
    fn a_similar_row_asked_for_again_reads_no_card_of_the_catalogue() {
        kroma_perf::install();
        let state = test_state();
        seed_catalog(&state);
        state.listings.movie_cards(&state.db, "en").unwrap();
        similar_ids(&state, "a", row(3)).unwrap();

        let read = tables_read(&state.db, "recommend.test.similar", || {
            let ids = similar_ids(&state, "a", row(3)).unwrap();
            let cards = state.listings.picked_cards(&state.db, "en", &ids).unwrap();
            assert_eq!(cards.len(), 3);
        });

        let of_the_catalog = ["shows", "files", "libraries", "title_edits", "text_beside"];
        assert!(read.iter().all(|table| !of_the_catalog.contains(&table.as_str())), "{read:?}");
    }

    #[test]
    fn similar_gives_no_place_of_its_row_to_a_series() {
        let state = test_state();
        seed_catalog(&state);
        seed_show(&state);

        let rail = similar(&state, "a", row(3)).unwrap();

        assert_eq!(ids(rail), ["b", "d", "e"]);
    }

    #[test]
    fn similar_puts_a_film_the_viewer_has_started_after_the_others() {
        let state = test_state();
        seed_catalog(&state);
        seed_play(&state, "u1", "b", now_secs());

        let mine = similar(&state, "a", row(4)).unwrap();
        let theirs = similar(&state, "a", Row { viewer: "u2", len: 4 }).unwrap();

        assert_eq!(ids(mine).last().unwrap(), "b");
        assert_eq!(ids(theirs).first().unwrap(), "b");
    }

    #[test]
    fn nearest_lists_series_too_whatever_anybody_saw_or_turned_down() {
        let state = test_state();
        seed_catalog(&state);
        seed_play(&state, "u1", "b", now_secs());
        turned_down_by(&state, "nope", "d");
        seed_show(&state);

        let near = nearest(&state, "a", 3).unwrap();
        let all = nearest(&state, "a", 9).unwrap();

        let titles = |facts: Vec<TitleFacts>| facts.into_iter().map(|one| one.title).collect::<Vec<_>>();
        assert_eq!(titles(near), ["b", "The Terror", "d"]);
        assert_eq!(all.len(), 5);
        assert!(nearest(&state, "an-episode", 9).unwrap().is_empty());
    }

    #[test]
    fn similar_offers_the_newest_films_beside_a_title_the_library_does_not_rank() {
        let state = test_state();
        seed_catalog(&state);
        let user = turned_down_by(&state, "nope", "b");

        let rail = similar(&state, "an-episode", Row { viewer: &user, len: 4 }).unwrap();

        let mut rail = ids(rail);
        rail.sort();
        assert_eq!(rail, ["a", "c", "d", "e"]);
    }

    #[test]
    fn similar_never_offers_a_title_the_viewer_turned_down() {
        let state = test_state();
        seed_catalog(&state);
        let user = turned_down_by(&state, "nope", "b");

        let mut rail = ids(similar(&state, "a", Row { viewer: &user, len: 4 }).unwrap());

        rail.sort();
        assert_eq!(rail, ["c", "d", "e"]);
    }

    #[test]
    fn similar_still_offers_a_title_somebody_else_turned_down() {
        let state = test_state();
        seed_catalog(&state);
        turned_down_by(&state, "other", "b");

        let rail = similar(&state, "a", row(4)).unwrap();

        assert!(ids(rail).contains(&"b".to_string()));
    }

    #[test]
    fn for_you_leads_with_what_is_nearest_to_what_was_watched_and_leaves_that_out() {
        let state = test_state();
        seed_catalog(&state);
        seed_play(&state, "u1", "a", now_secs());

        let shelf = ids(for_you(&state, "u1").unwrap());

        assert_eq!((shelf[0].as_str(), shelf.len()), ("b", 4));
        assert!(!shelf.contains(&"a".to_string()));
    }

    #[test]
    fn for_you_never_offers_a_title_the_viewer_turned_down() {
        let state = test_state();
        seed_catalog(&state);
        let user = turned_down_by(&state, "nope", "b");
        seed_play(&state, &user, "a", now_secs());

        let mut shelf = ids(for_you(&state, &user).unwrap());

        shelf.sort();
        assert_eq!(shelf, ["c", "d", "e"]);
    }

    #[test]
    fn for_you_never_offers_a_title_the_viewer_already_loves() {
        let state = test_state();
        seed_catalog(&state);
        let user = db::create_user(&state.db, "fan@t.dev", "fan", "h", &[]).unwrap().id;
        db::react(&state.db, &user, ("c", crate::model::Reaction::Love)).unwrap();
        seed_play(&state, &user, "a", now_secs());

        let mut shelf = ids(for_you(&state, &user).unwrap());

        shelf.sort();
        assert_eq!(shelf, ["b", "d", "e"]);
    }

    #[test]
    fn for_you_offers_somebody_new_what_the_library_holds_and_never_a_show() {
        let state = test_state();
        seed_catalog(&state);
        for show in 0..12 {
            state.sql(&format!(
                "INSERT INTO shows (id,title,library,added_at) VALUES ('s{show}','s','lib','t')"
            ));
        }

        let mut shelf = ids(for_you(&state, "u1").unwrap());

        shelf.sort();
        assert_eq!(shelf, ["a", "b", "c", "d", "e"]);
    }

    #[test]
    fn for_you_offers_a_film_held_twice_once() {
        let state = test_state();
        seed_catalog(&state);
        state.sql("UPDATE items SET metadata = json_set(metadata, '$.tmdbId', 1) WHERE id = 'c'");

        let shelf = ids(for_you(&state, "u1").unwrap());

        assert_eq!(shelf.len(), 4);
        assert!(shelf.contains(&"b".to_string()) != shelf.contains(&"c".to_string()));
    }

    #[test]
    fn themed_keeps_only_the_matches_above_the_floor() {
        let state = test_state_with_embedder(pointing_at_a());
        seed_catalog(&state);

        let row = themed(&state, &state.db, "slasher", 5).unwrap();

        assert_eq!(ids(row), ["a", "b", "e", "c"]);
    }
}
