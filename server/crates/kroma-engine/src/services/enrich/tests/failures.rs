use std::collections::BTreeMap;
use std::sync::atomic::{AtomicUsize, Ordering};

use serde_json::json;

use super::super::{enrich_one, run_tracked};
use super::support::*;
use crate::model::Metadata;
use crate::state::SharedState;
use crate::test_support::FakeTmdb;

const THEME: u64 = 81189;

fn refusing_metadata(state: &SharedState, table: &str) {
    state
        .db
        .get()
        .unwrap()
        .execute(
            &format!(
                "CREATE TRIGGER no_writes BEFORE UPDATE ON {table} \
                 BEGIN SELECT RAISE(ABORT, 'read-only'); END"
            ),
            [],
        )
        .unwrap();
}

fn show_with_a_theme(path: &str) -> (u16, serde_json::Value) {
    match path {
        "/search/tv" => (
            200,
            json!({ "results": [{ "id": SHOW_TMDB, "name": "Show s1", "vote_count": 100 }] }),
        ),
        "/tv/1396" => (
            200,
            json!({ "id": SHOW_TMDB, "name": "Show s1", "external_ids": { "tvdb_id": THEME } }),
        ),
        _ => (404, json!({})),
    }
}

fn with_the_theme_on_disk(state: &SharedState) {
    let themes = crate::infra::theme::themes_dir(&state.config.data_dir);
    std::fs::create_dir_all(&themes).unwrap();
    std::fs::write(themes.join(format!("{THEME}.mp3")), b"mp3").unwrap();
}

fn theme_of_the_show(state: &SharedState) -> Option<String> {
    let detail = crate::db::get_show(&state.db, SHOW_ID).unwrap().unwrap();
    detail.show.metadata.and_then(|meta| meta.theme_url)
}

#[test]
fn a_movie_whose_metadata_will_not_store_is_an_error_that_names_it() {
    let _tmdb = tmdb();
    let state = state_with_movie();
    refusing_metadata(&state, "items");

    let refused = enrich_one(&state, MOVIE_ID, false).unwrap_err();

    assert!(refused.to_string().contains(MOVIE_ID), "{refused}");
    assert_eq!(tmdb_id_of_movie(&state), None);
}

#[test]
fn a_show_whose_metadata_will_not_store_is_an_error_and_its_episodes_are_not_asked_for() {
    let tmdb = tmdb();
    let state = state_with_show();
    refusing_metadata(&state, "shows");

    let refused = enrich_one(&state, SHOW_ID, true);

    assert!(refused.is_err());
    assert!(tmdb.requests().iter().all(|r| !r.contains("/season/")));
}

#[test]
fn run_tracked_counts_a_title_it_could_not_store_as_failed() {
    let _tmdb = shared_tmdb();
    let state = state_with_movie();
    refusing_metadata(&state, "items");
    let (items, shows) = catalog(&state);

    let summary = run_tracked(&state, &items, &shows, |_, _| (), || false);

    assert_eq!((summary.total, summary.failed), (1, 1));
    assert_eq!((summary.resolved, summary.missed), (0, 0));
}

#[test]
fn run_tracked_ends_by_reporting_every_title_as_looked_at() {
    let _tmdb = shared_tmdb_with_nothing_found();
    let state = state_with_movie();
    let (items, shows) = catalog(&state);
    let looked_at = AtomicUsize::new(0);

    let summary = run_tracked(
        &state,
        &items,
        &shows,
        |done, _| looked_at.store(done, Ordering::Relaxed),
        || false,
    );

    assert_eq!(looked_at.load(Ordering::Relaxed), summary.total);
}

#[test]
fn a_matched_movie_whose_art_is_gone_is_fetched_by_id_without_a_rename() {
    let tmdb = tmdb();
    let state = state_with_movie();
    let gone = Metadata {
        tmdb_id: MOVIE_TMDB,
        poster_url: Some("/api/images/gone.webp".into()),
        ..Metadata::blank()
    };
    crate::db::set_item_metadata(&state.db, MOVIE_ID, &gone).unwrap();
    crate::db::set_item_title(&state.db, MOVIE_ID, "My own title").unwrap();

    enrich_one(&state, MOVIE_ID, false).unwrap();

    let movie = crate::db::get_item(&state.db, MOVIE_ID).unwrap().unwrap();
    assert_eq!(movie.title, "My own title");
    assert_eq!(movie.metadata.unwrap().poster_url, None);
    assert!(tmdb.requests().iter().all(|r| !r.starts_with("/search")));
}

#[test]
fn a_show_gets_its_theme_song_only_when_the_setting_asks_for_it() {
    let _tmdb = FakeTmdb::start(show_with_a_theme);
    let silent = state_with_show();
    with_the_theme_on_disk(&silent);
    let singing = state_with_show();
    with_the_theme_on_disk(&singing);
    singing.settings.set_patch(
        &singing.db,
        BTreeMap::from([("themeSongs".to_string(), json!(true))]),
    );

    enrich_one(&silent, SHOW_ID, true).unwrap();
    enrich_one(&singing, SHOW_ID, true).unwrap();

    assert_eq!(theme_of_the_show(&silent), None);
    assert_eq!(
        theme_of_the_show(&singing),
        Some(format!("/api/themes/{THEME}.mp3"))
    );
}
