use std::collections::HashMap;

use super::super::seasons::Known;
use super::support::*;
use crate::db;
use crate::db::art_beside::SEASON;
use crate::db::translations::{self, TransData};
use crate::infra::metadata::SeasonData;
use crate::state::SharedState;

fn known<'a>(state: &'a SharedState, langs: &'a [&'a str]) -> Known<'a> {
    Known {
        pool: &state.db,
        data_dir: &state.config.data_dir,
        show_id: SHOW_ID,
        langs,
        casts: db::season_casts(&state.db, SHOW_ID).unwrap(),
        gaps: db::season_gaps(&state.db, SHOW_ID).unwrap(),
    }
}

fn enriched_with_a_still(state: &SharedState) {
    with_a_still(state);
    enrich_show(state, &["en"]);
}

#[test]
fn a_season_whose_stills_cast_guide_and_text_are_kept_is_not_fetched_again() {
    let _tmdb = tmdb();
    let state = state_with_show();
    enriched_with_a_still(&state);
    let detail = db::get_show(&state.db, SHOW_ID).unwrap().unwrap();

    let needs = known(&state, &["en"]).needs(&detail.seasons[0]);

    assert!(needs.missing.is_empty());
    assert!(!needs.cast);
    assert!(needs.asked.is_empty());
}

#[test]
fn a_language_added_since_is_the_only_one_a_kept_season_asks_for() {
    let _tmdb = tmdb();
    let state = state_with_show();
    enriched_with_a_still(&state);
    let detail = db::get_show(&state.db, SHOW_ID).unwrap().unwrap();

    let needs = known(&state, &["en", "fr"]).needs(&detail.seasons[0]);

    assert!(needs.missing.is_empty());
    assert!(!needs.primary);
    assert_eq!(needs.asked, ["fr"]);
}

#[test]
fn a_season_s_poster_is_kept_in_each_language_tmdb_answered() {
    let state = state_with_show();
    let poster = SeasonData {
        poster_url: Some("/api/images/fr.webp".into()),
        ..SeasonData::default()
    };
    let per_lang = HashMap::from([("fr".into(), poster), ("en".into(), SeasonData::default())]);

    known(&state, &["en", "fr"]).store_faces(1, &per_lang);

    let fr = db::translations::resolve_one(&state.db, SEASON, "s1:1", "fr").unwrap();
    let stale = db::translations::any_stale(&state.db, SEASON, &["s1:1"], &["en", "fr"]).unwrap();
    assert_eq!(
        fr.unwrap().poster_url.as_deref(),
        Some("/api/images/fr.webp")
    );
    assert!(!stale);
}

#[test]
fn a_season_s_name_and_summary_are_kept_in_each_language_tmdb_answered() {
    let state = state_with_show();
    let named = SeasonData {
        name: Some("Livre 1 - L'eau".into()),
        overview: Some("Un garçon sort de la glace.".into()),
        ..SeasonData::default()
    };
    let per_lang = HashMap::from([("fr".into(), named)]);

    known(&state, &["fr"]).store_faces(1, &per_lang);

    let fr = db::translations::resolve_one(&state.db, SEASON, "s1:1", "fr")
        .unwrap()
        .unwrap();
    assert_eq!(
        (fr.title.as_deref(), fr.overview.as_deref()),
        (Some("Livre 1 - L'eau"), Some("Un garçon sort de la glace."))
    );
}

#[test]
fn a_season_kept_before_its_name_was_asks_for_it_in_every_language() {
    let _tmdb = tmdb();
    let state = state_with_show();
    enriched_with_a_still(&state);
    let unnamed = TransData {
        poster_url: Some("/api/images/en.webp".into()),
        rev: translations::REV,
        ..TransData::default()
    };
    db::translations::put(
        &state.db,
        SEASON,
        "s1:1",
        "en",
        translations::TMDB,
        &unnamed,
    )
    .unwrap();
    let detail = db::get_show(&state.db, SHOW_ID).unwrap().unwrap();

    let needs = known(&state, &["en"]).needs(&detail.seasons[0]);

    assert_eq!(needs.asked, ["en"]);
}
