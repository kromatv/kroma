use serde_json::{Value, json};

use super::*;
use crate::db;
use crate::services::jobs::{JobManager, register_all};
use crate::test_support::{FakeTmdb, seed_movie, seed_show_episode, test_state_with_tmdb};

fn legacy(tmdb_id: u64, certification: &str) -> Metadata {
    let mut meta: Metadata = serde_json::from_value(json!({
        "tmdbId": tmdb_id,
        "title": "En eaux très troubles",
        "overview": null,
        "genres": [],
        "tmdbUrl": "",
    }))
    .unwrap();
    meta.certification = Some(certification.into());
    meta
}

fn meg_2_rated() -> Value {
    json!({
        "id": 615656,
        "genres": [{ "id": 28, "name": "Action" }, { "id": 27, "name": "Horreur" }],
        "release_dates": { "results": [
            { "iso_3166_1": "FR", "release_dates": [{ "certification": "TP" }] },
            { "iso_3166_1": "CH", "release_dates": [{ "certification": "12" }] },
            { "iso_3166_1": "US", "release_dates": [{ "certification": "PG-13" }] },
        ]},
    })
}

fn context(state: &SharedState) -> JobContext {
    JobContext::for_test(state.clone())
}

#[test]
fn only_a_title_missing_its_countries_its_genre_ids_its_studios_or_its_taste_facts_is_queued() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "old");
    seed_movie(&state, "new");
    db::set_item_metadata(&state.db, "old", &legacy(615656, "TP")).unwrap();
    let mut rated = legacy(603, "R");
    rated.ratings.insert("US".into(), "R".into());
    rated.tmdb_genre_ids = vec![878];
    rated.studios = vec!["Warner Bros. Pictures".into()];
    rated.taste.votes = Some(26_000);
    db::set_item_metadata(&state.db, "new", &rated).unwrap();

    let queued = enumerate(&state).unwrap();

    assert_eq!(queued, vec![("old".to_string(), "tmdb:615656".to_string())]);
}

#[test]
fn a_title_enriched_before_every_country_was_kept_gains_them() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "meg");
    db::set_item_metadata(&state.db, "meg", &legacy(615656, "TP")).unwrap();
    let _tmdb = FakeTmdb::start(|path| match path {
        "/movie/615656" => (200, meg_2_rated()),
        _ => (404, json!({})),
    });

    process(&context(&state), "meg").unwrap();

    let stored = db::get_item(&state.db, "meg")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap();
    assert_eq!(stored.ratings.get("CH").map(String::as_str), Some("12"));
    assert_eq!(stored.ratings.len(), 3);
}

#[test]
fn a_show_gains_every_countrys_label_from_its_content_ratings() {
    let state = test_state_with_tmdb("test-key");
    seed_show_episode(&state, "show", "ep");
    db::set_show_metadata(&state.db, "show", &legacy(1396, "TV-MA")).unwrap();
    let _tmdb = FakeTmdb::start(|path| match path {
        "/tv/1396" => (
            200,
            json!({
                "id": 1396,
                "genres": [{ "id": 80, "name": "Crime" }],
                "content_ratings": { "results": [{ "iso_3166_1": "CH", "rating": "16" }] },
            }),
        ),
        _ => (404, json!({})),
    });

    process(&context(&state), "show").unwrap();

    let stored = db::show_metadata(&state.db, "show").unwrap().unwrap();
    assert_eq!(stored.ratings.get("CH").map(String::as_str), Some("16"));
}

#[test]
fn a_title_nobody_rated_keeps_what_it_had() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "home");
    db::set_item_metadata(&state.db, "home", &legacy(42, "TP")).unwrap();
    let _tmdb = FakeTmdb::start(|_| (200, json!({ "id": 42, "genres": [] })));

    process(&context(&state), "home").unwrap();

    let stored = db::get_item(&state.db, "home")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap();
    assert!(stored.ratings.is_empty());
    assert_eq!(stored.certification.as_deref(), Some("TP"));
}

#[test]
fn a_provider_that_does_not_answer_leaves_the_title_for_the_next_try() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "meg");
    db::set_item_metadata(&state.db, "meg", &legacy(615656, "TP")).unwrap();
    let _tmdb = FakeTmdb::start(|_| (500, json!({ "status_message": "boom" })));

    let failed = process(&context(&state), "meg");

    assert!(failed.is_err());
    assert!(enumerate(&state).unwrap().iter().any(|(id, _)| id == "meg"));
}

#[test]
fn a_server_without_a_metadata_key_and_a_title_never_matched_ask_nothing() {
    let keyless = crate::test_support::test_state();
    seed_movie(&keyless, "meg");
    db::set_item_metadata(&keyless.db, "meg", &legacy(615656, "TP")).unwrap();
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "bare");

    process(&context(&keyless), "meg").unwrap();
    process(&context(&state), "bare").unwrap();

    let stored = db::get_item(&keyless.db, "meg")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap();
    assert!(stored.ratings.is_empty());
    assert!(enumerate(&state).unwrap().is_empty());
}

#[test]
fn a_title_rated_before_its_genre_ids_were_kept_is_queued_and_gains_them() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "meg");
    let mut rated = legacy(615656, "TP");
    rated.ratings.insert("FR".into(), "TP".into());
    rated.genres = vec!["Action".into()];
    db::set_item_metadata(&state.db, "meg", &rated).unwrap();
    let _tmdb = FakeTmdb::start(|path| match path {
        "/movie/615656" => (200, meg_2_rated()),
        _ => (404, json!({})),
    });

    let queued = enumerate(&state).unwrap();
    process(&context(&state), "meg").unwrap();

    assert_eq!(queued, vec![("meg".to_string(), "tmdb:615656".to_string())]);
    let stored = db::get_item(&state.db, "meg")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap();
    assert_eq!(stored.tmdb_genre_ids, vec![28, 27]);
    assert_eq!(
        stored.genres,
        vec!["Action".to_string(), "Horreur".to_string()]
    );
    assert_eq!(stored.ratings.len(), 1);
}

#[test]
fn a_rated_title_gains_its_keywords_saga_votes_and_what_tmdb_recommends_beside_it() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "dune");
    let mut rated = legacy(438631, "12");
    rated.ratings.insert("FR".into(), "12".into());
    rated.tmdb_genre_ids = vec![878];
    db::set_item_metadata(&state.db, "dune", &rated).unwrap();
    let _tmdb = FakeTmdb::start(|path| match path {
        "/movie/438631" => (
            200,
            json!({
                "id": 438631,
                "vote_count": 12418,
                "production_companies": [{ "name": "Legendary Pictures" }],
                "belongs_to_collection": { "id": 726871, "name": "Dune" },
                "keywords": { "keywords": [{ "id": 1, "name": "desert" }] },
                "recommendations": { "results": [{ "id": 693134 }, { "id": 335984 }] },
            }),
        ),
        _ => (404, json!({})),
    });

    process(&context(&state), "dune").unwrap();

    let stored = db::get_item(&state.db, "dune").unwrap().unwrap().metadata.unwrap();
    assert_eq!(stored.taste.keywords, ["desert"]);
    assert_eq!((stored.taste.collection, stored.taste.votes), (Some(726871), Some(12418)));
    assert_eq!(stored.taste.also_liked, [693134, 335984]);
    assert!(enumerate(&state).unwrap().is_empty());
}

#[test]
fn a_collection_name_missing_from_tmdb_is_retried() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "dune");
    let mut rated = legacy(438631, "12");
    rated.ratings.insert("FR".into(), "12".into());
    rated.tmdb_genre_ids = vec![878];
    rated.taste.collection = Some(726871);
    rated.taste.votes = Some(12_418);
    db::set_item_metadata(&state.db, "dune", &rated).unwrap();
    assert_eq!(
        enumerate(&state).unwrap(),
        vec![("dune".into(), "tmdb:438631:collection".into())]
    );

    {
        let _tmdb = FakeTmdb::start(|_| {
            (
                200,
                json!({
                    "id": 438631,
                    "belongs_to_collection": { "id": 726871 },
                    "production_companies": [{ "name": "Legendary Pictures" }]
                }),
            )
        });
        assert!(process(&context(&state), "dune").is_err());
    }

    let stored = db::get_item(&state.db, "dune")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap();
    assert!(stored.collection.is_none());
    assert_eq!(stored.studios, ["Legendary Pictures"]);

    let _tmdb = FakeTmdb::start(|_| {
        (
            200,
            json!({
                "id": 438631,
                "belongs_to_collection": { "id": 726871, "name": "Dune Collection" }
            }),
        )
    });
    process(&context(&state), "dune").unwrap();

    let stored = db::get_item(&state.db, "dune")
        .unwrap()
        .unwrap()
        .metadata
        .unwrap();
    assert_eq!(stored.collection.unwrap().name, "Dune Collection");
    assert_eq!(stored.taste, rated.taste);
    assert!(enumerate(&state).unwrap().is_empty());
}

#[test]
fn a_film_and_a_show_enriched_before_studios_were_kept_gain_their_studios_and_networks() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "dune");
    seed_show_episode(&state, "show", "ep");
    db::set_item_metadata(&state.db, "dune", &legacy(438631, "12")).unwrap();
    db::set_show_metadata(&state.db, "show", &legacy(1396, "TV-MA")).unwrap();
    let _tmdb = FakeTmdb::start(|path| match path {
        "/movie/438631" => (
            200,
            json!({ "id": 438631, "production_companies": [{ "name": "Legendary Pictures" }] }),
        ),
        "/tv/1396" => (
            200,
            json!({
                "id": 1396,
                "production_companies": [{ "name": "Sony Pictures Television" }],
                "networks": [{ "name": "AMC" }],
            }),
        ),
        _ => (404, json!({})),
    });

    process(&context(&state), "dune").unwrap();
    process(&context(&state), "show").unwrap();

    let film = db::get_item(&state.db, "dune").unwrap().unwrap().metadata.unwrap();
    let show = db::show_metadata(&state.db, "show").unwrap().unwrap();
    assert_eq!(film.studios, ["Legendary Pictures"]);
    assert_eq!(show.studios, ["AMC"]);
}

#[test]
fn a_title_that_already_names_its_studios_keeps_them() {
    let state = test_state_with_tmdb("test-key");
    seed_movie(&state, "dune");
    let mut named = legacy(438631, "12");
    named.studios = vec!["Villeneuve Films".into()];
    db::set_item_metadata(&state.db, "dune", &named).unwrap();
    let _tmdb = FakeTmdb::start(|_| {
        (200, json!({ "id": 438631, "production_companies": [{ "name": "Legendary Pictures" }] }))
    });

    process(&context(&state), "dune").unwrap();

    let stored = db::get_item(&state.db, "dune").unwrap().unwrap().metadata.unwrap();
    assert_eq!(stored.studios, ["Villeneuve Films"]);
}

#[test]
fn a_tmdb_enrichment_run_by_hand_is_followed_by_the_age_ratings() {
    let mut jobs = JobManager::default();
    register_all(&mut jobs);

    let next = jobs.jobs_for_trigger(Trigger::AfterJob(JobKey("metadata.enrich")));

    assert!(next.contains(&JobKey("pipeline.ratings")));
}
