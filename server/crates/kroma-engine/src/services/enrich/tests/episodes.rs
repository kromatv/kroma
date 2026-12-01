use serde_json::json;

use super::super::engine::engine_for;
use super::super::episodes::{enrich_episodes, still_gone};
use super::support::*;
use crate::db;
use crate::db::art_beside::SEASON;

fn asked_on_a_second_pass(tmdb: &crate::test_support::FakeTmdb, langs: &[&str]) -> Vec<String> {
    let state = state_with_show();
    with_a_still(&state);
    enrich_show(&state, langs);
    let first = tmdb.requests().len();

    enrich_show(&state, langs);

    tmdb.requests()[first..].to_vec()
}

#[test]
fn enrich_episodes_stores_text_in_every_language_and_the_guide() {
    let _tmdb = tmdb();
    let state = state_with_show();

    let eng = engine_for(&state, "key".into());
    let langs: Vec<&str> = crate::i18n::SUPPORTED_LOCALES.to_vec();
    enrich_episodes(
        &eng.pool,
        &eng.api_key,
        &eng.language,
        &langs,
        &eng.data_dir,
        &eng.bus,
        SHOW_ID,
        SHOW_TMDB,
    );

    let stale = db::translations::any_stale(&state.db, "episode", &[EPISODE_ID], &langs).unwrap();
    assert!(!stale);
    assert!(!db::episode_guide_stale(&state.db, SHOW_ID, 1).unwrap());
    assert_eq!(db::season_casts(&state.db, SHOW_ID).unwrap()[&1].len(), 1);
    assert!(!db::translations::any_stale(&state.db, SEASON, &["s1:1"], &langs).unwrap());
}

#[test]
fn a_script_locale_is_asked_under_the_tag_tmdb_knows_and_stored_under_its_own() {
    let tmdb = tmdb();
    let state = state_with_show();
    let eng = engine_for(&state, "key".into());

    enrich_episodes(
        &eng.pool,
        "key",
        "en-US",
        &["zh-Hant"],
        &eng.data_dir,
        &eng.bus,
        SHOW_ID,
        SHOW_TMDB,
    );

    let stored = db::translations::languages_for(&state.db, "episode", EPISODE_ID).unwrap();
    let asked = tmdb.requests();
    assert_eq!(stored, ["zh-Hant"]);
    assert!(asked.iter().any(|r| r.contains("language=zh-TW")));
    assert!(asked.iter().all(|r| !r.contains("Hant")));
}

#[test]
fn enrich_episodes_on_an_unknown_show_does_nothing() {
    let tmdb = tmdb();
    let state = state();
    let eng = engine_for(&state, "key".into());

    enrich_episodes(
        &eng.pool,
        "key",
        "en-US",
        &["en"],
        &eng.data_dir,
        &eng.bus,
        "ghost",
        1,
    );

    assert!(tmdb.requests().is_empty());
}

#[test]
fn enrich_episodes_skips_a_season_tmdb_has_nothing_for() {
    let _tmdb = tmdb_with_nothing_found();
    let state = state_with_show();
    let eng = engine_for(&state, "key".into());

    enrich_episodes(
        &eng.pool,
        "key",
        "en-US",
        &["en"],
        &eng.data_dir,
        &eng.bus,
        SHOW_ID,
        SHOW_TMDB,
    );

    assert!(db::episode_guide_stale(&state.db, SHOW_ID, 1).unwrap());
}

#[test]
fn an_episode_without_a_still_counts_as_gone() {
    let state = state_with_show();
    let detail = db::get_show(&state.db, SHOW_ID).unwrap().unwrap();
    let episode = &detail.seasons[0].episodes[0];

    assert!(still_gone(&state.config.data_dir, episode));
}

#[test]
fn a_season_tmdb_lists_no_cast_for_is_not_asked_about_again() {
    let tmdb = tmdb_answering_season(json!({
        "episodes": [{ "episode_number": 1, "name": "Pilot", "air_date": "2008-01-20" }],
    }));

    let asked = asked_on_a_second_pass(&tmdb, &["en", "fr"]);

    assert_eq!(asked, Vec::<String>::new());
}

#[test]
fn a_file_tmdb_does_not_list_is_not_asked_about_again() {
    let tmdb = tmdb_answering_season(json!({
        "episodes": [{ "episode_number": 2, "name": "Cat in the Bag", "air_date": "2008-01-27" }],
        "credits": { "cast": [{ "id": 7, "name": "Bryan", "character": "Walter", "order": 0 }] },
    }));

    let asked = asked_on_a_second_pass(&tmdb, &["en", "fr"]);

    assert_eq!(asked, Vec::<String>::new());
}

#[test]
fn an_episode_tmdb_has_no_still_for_is_not_asked_about_again() {
    let tmdb = tmdb();
    let state = state_with_show();
    enrich_show(&state, &["en", "fr"]);
    let first = tmdb.requests().len();

    enrich_show(&state, &["en", "fr"]);

    assert_eq!(tmdb.requests()[first..], [] as [String; 0]);
}

#[test]
fn a_language_added_since_is_the_only_one_asked_for() {
    let tmdb = tmdb();
    let state = state_with_show();
    with_a_still(&state);
    enrich_show(&state, &["en"]);
    let first = tmdb.requests().len();

    enrich_show(&state, &["en", "fr"]);

    let asked = &tmdb.requests()[first..];
    assert_eq!(asked.len(), 1, "{asked:?}");
    assert!(asked[0].contains("language=fr"), "{asked:?}");
}

#[test]
fn a_language_added_since_gets_its_text_its_gaps_and_the_season_s_characters() {
    let _tmdb = tmdb();
    let state = state_with_show();
    with_a_still(&state);
    enrich_show(&state, &["en"]);

    enrich_show(&state, &["en", "fr"]);

    let cast = db::translations::resolve_one(&state.db, "season_cast", "s1:1", "fr").unwrap();
    let stale = db::translations::any_stale(&state.db, "episode", &[EPISODE_ID], &["en", "fr"]);
    let gap = db::translations::languages_for(&state.db, "episode_guide", "s1:1:2").unwrap();
    assert_eq!(cast.unwrap().characters, [Some("Walter".to_string())]);
    assert!(!stale.unwrap());
    assert!(gap.contains(&"fr".to_string()), "{gap:?}");
}
