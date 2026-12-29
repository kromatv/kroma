use super::*;
use crate::db::art_beside::{LOGO, POSTER, STILL};
use crate::db::art_chosen::{choose, Slot};
use crate::db::translations::{self, TransData};
use crate::state::SharedState;
use crate::test_support::{seed_movie, seed_show_episode, test_state};

const ENGLISH: &str = "en";

fn fetched(name: &str) -> Metadata {
    let url = |role: &str| Some(format!("/api/images/{name}-{role}.webp"));
    Metadata {
        poster_url: url("poster"),
        backdrop_url: url("backdrop"),
        logo_url: url("logo"),
        ..Metadata::blank()
    }
}

fn pick(state: &SharedState, (kind, id, role): (&str, &str, &str), url: &str) {
    choose(&state.db, Slot { kind, id, role }, url).unwrap();
}

#[test]
fn a_film_shows_its_fetched_pictures_logo_included() {
    let state = test_state();
    seed_movie(&state, "m1");
    db::set_item_metadata(&state.db, "m1", &fetched("film")).unwrap();

    let shown = shown(&state.db, (ITEM, "m1"), ENGLISH).unwrap();

    assert_eq!(
        shown,
        Shown {
            poster: Some("/api/images/film-poster.webp".into()),
            backdrop: Some("/api/images/film-backdrop.webp".into()),
            logo: Some("/api/images/film-logo.webp".into()),
            ..Shown::default()
        }
    );
}

#[test]
fn a_chosen_picture_is_the_one_shown() {
    let state = test_state();
    seed_show_episode(&state, "sh1", "e1");
    db::set_show_metadata(&state.db, "sh1", &fetched("show")).unwrap();
    pick(&state, (SHOW, "sh1", LOGO), "/api/images/chosen-a.webp");

    let shown = shown(&state.db, (SHOW, "sh1"), ENGLISH).unwrap();

    assert_eq!(shown.logo.as_deref(), Some("/api/images/chosen-a.webp"));
    assert_eq!(
        shown.poster.as_deref(),
        Some("/api/images/show-poster.webp")
    );
}

#[test]
fn a_reader_is_shown_the_logo_of_their_language() {
    let state = test_state();
    seed_movie(&state, "m1");
    db::set_item_metadata(&state.db, "m1", &fetched("film")).unwrap();
    let french = TransData {
        logo_url: Some("/api/images/logo-fr.png".into()),
        ..TransData::default()
    };
    translations::put(&state.db, ITEM, "m1", "fr", translations::TMDB, &french).unwrap();

    let shown = shown(&state.db, (ITEM, "m1"), "fr").unwrap();

    assert_eq!(shown.logo.as_deref(), Some("/api/images/logo-fr.png"));
}

#[test]
fn a_film_never_recognized_shows_only_the_poster_kept_for_it() {
    let state = test_state();
    seed_movie(&state, "m1");
    pick(&state, (ITEM, "m1", POSTER), "/api/images/chosen-p.webp");

    let shown = shown(&state.db, (ITEM, "m1"), ENGLISH).unwrap();

    assert_eq!(
        shown,
        Shown {
            poster: Some("/api/images/chosen-p.webp".into()),
            ..Shown::default()
        }
    );
}

#[test]
fn a_season_shows_its_own_poster_or_its_shows() {
    let state = test_state();
    seed_show_episode(&state, "sh1", "e1");
    db::set_show_metadata(&state.db, "sh1", &fetched("show")).unwrap();

    let before = shown(&state.db, (SEASON, "sh1:1"), ENGLISH).unwrap();
    pick(
        &state,
        (SEASON, "sh1:1", POSTER),
        "/api/images/chosen-s.webp",
    );
    let after = shown(&state.db, (SEASON, "sh1:1"), ENGLISH).unwrap();

    assert_eq!(
        before,
        Shown {
            poster: Some("/api/images/show-poster.webp".into()),
            ..Shown::default()
        }
    );
    assert_eq!(after.poster.as_deref(), Some("/api/images/chosen-s.webp"));
}

#[test]
fn an_episode_shows_its_still_alone() {
    let state = test_state();
    seed_show_episode(&state, "sh1", "e1");
    db::set_show_metadata(&state.db, "sh1", &fetched("show")).unwrap();
    pick(&state, (ITEM, "e1", STILL), "/api/images/chosen-e.webp");

    let shown = shown(&state.db, (ITEM, "e1"), ENGLISH).unwrap();

    assert_eq!(
        shown,
        Shown {
            still: Some("/api/images/chosen-e.webp".into()),
            ..Shown::default()
        }
    );
}

#[test]
fn a_title_that_does_not_exist_shows_nothing() {
    let state = test_state();
    let titles = [
        (ITEM, "ghost"),
        (SHOW, "ghost"),
        (SEASON, "ghost:1"),
        (SEASON, "ghost"),
    ];

    for title in titles {
        assert_eq!(
            shown(&state.db, title, ENGLISH).unwrap(),
            Shown::default(),
            "{title:?}"
        );
    }
}
