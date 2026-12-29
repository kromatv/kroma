use std::sync::Arc;

use kroma_engine::point::Point;
use serde_json::{Value, json};

use crate::api::test_support::{
    TestApp, demo_item_id, demo_library_ids, demo_show_id, grant_libraries, rate_item,
    seed_session, test_app, test_app_with_embedder,
};
use crate::db;
use crate::model::Permission;

const BY_MEANING: &str = "/api/search?q=robots%20dreaming%20awake";

fn an_app_that_reads_meaning(floor: f32) -> TestApp {
    an_app_that_reads(floor, json!([1.0, 0.0]))
}

fn an_app_that_reads(floor: f32, meaning: Value) -> TestApp {
    let answer = move |method: &str, _: &Value| match method {
        "meta" => Some(json!({ "dim": 2, "relevance_floor": floor })),
        "embed" => Some(meaning.clone()),
        _ => None,
    };
    let t = test_app_with_embedder(Point::stubs(
        "embedder",
        vec![("tv.x.vector", Arc::new(answer))],
    ));
    let near = [
        (demo_item_id("The Matrix"), [1.0, 0.0]),
        (demo_show_id("Planet Earth II"), [0.8, 0.6]),
        (demo_item_id("Blade Runner 2049"), [0.0, 1.0]),
    ];
    for (id, vector) in near {
        db::set_item_vector(&t.state.db, &id, &vector).unwrap();
    }
    t
}

fn found(body: &Value) -> Vec<(String, String)> {
    let results = body["results"].as_array().unwrap();
    let named = |hit: &Value| {
        let kind = hit["type"].as_str().unwrap().to_string();
        let title = hit.get("item").unwrap_or(&hit["show"]);
        (kind, title["title"].as_str().unwrap().to_string())
    };
    results.iter().map(named).collect()
}

fn hit(kind: &str, title: &str) -> (String, String) {
    (kind.to_string(), title.to_string())
}

#[tokio::test]
async fn search_answers_cards_when_asked_and_whole_titles_otherwise() {
    let t = test_app();

    let (_, whole) = t.owner().get("/api/search?q=matrix").await;
    let (_, cards) = t.owner().get("/api/search?q=matrix&view=card").await;

    assert_eq!(whole["results"][0]["type"], json!("movie"));
    assert!(whole["results"][0]["item"]["files"].is_array());
    assert_eq!(cards["results"][0]["type"], json!("movie"));
    assert_eq!(cards["results"][0]["item"].get("files"), None);
    assert_eq!(
        cards["results"][0]["item"]["id"],
        whole["results"][0]["item"]["id"]
    );
}

#[tokio::test]
async fn the_card_of_an_episode_says_which_one_it_is() {
    let t = test_app();

    let (_, whole) = t.owner().get("/api/search?q=islands").await;
    let (_, cards) = t.owner().get("/api/search?q=islands&view=card").await;

    let (whole, card) = (&whole["results"][0], &cards["results"][0]);
    assert_eq!((&whole["type"], &card["type"]), (&json!("episode"), &json!("episode")));
    assert_eq!(card["item"]["episodeTitle"], json!("Islands"));
    for said in ["showId", "showTitle", "season", "episode"] {
        assert!(!card["item"][said].is_null(), "{said}");
        assert_eq!(card["item"][said], whole["item"][said], "{said}");
    }
}

#[tokio::test]
async fn a_card_reads_the_same_and_wears_the_readers_badge_whether_the_list_is_held_or_not() {
    let t = test_app();
    let reader = t.member("reader").1;
    let film = demo_item_id("The Matrix");
    rate_item(&t.state.db, &film, &[("FR", "12"), ("US", "R")]);
    let french = Some(json!({ "country": "fr" }));
    t.signed_in(&reader).put("/api/auth/me/ratings", french).await;

    let (_, read) = t.signed_in(&reader).get("/api/search?q=matrix&view=card").await;
    t.owner().get("/api/movies?view=card").await;
    let (_, held) = t.signed_in(&reader).get("/api/search?q=matrix&view=card").await;
    let (_, theirs) = t.owner().get("/api/search?q=matrix&view=card").await;

    let badge = |body: &Value| body["results"][0]["item"]["metadata"]["ageRating"]["label"].clone();
    assert_eq!(read, held);
    assert_eq!((badge(&held), badge(&theirs)), (json!("12"), json!("R")));
}

#[tokio::test]
async fn a_blank_search_finds_nothing() {
    let t = test_app();

    let (_, body) = t.owner().get("/api/search?q=%20").await;

    assert_eq!(body, json!({ "query": "", "results": [] }));
}

#[tokio::test]
async fn words_no_title_holds_find_the_titles_close_in_meaning_closest_first() {
    let t = an_app_that_reads_meaning(0.5);

    let (_, body) = t.owner().get(BY_MEANING).await;

    assert_eq!(
        found(&body),
        [hit("movie", "The Matrix"), hit("show", "Planet Earth II")]
    );
}

#[tokio::test]
async fn a_single_word_no_title_holds_is_not_searched_by_meaning() {
    let t = an_app_that_reads_meaning(0.5);

    let (_, body) = t.owner().get("/api/search?q=zzzzqqqq").await;

    assert_eq!(found(&body), []);
}

#[tokio::test]
async fn words_the_model_reads_nothing_in_are_not_searched_by_meaning() {
    let t = an_app_that_reads(0.5, json!([]));

    let (_, body) = t.owner().get(BY_MEANING).await;

    assert_eq!(found(&body), []);
}

#[tokio::test]
async fn a_title_in_a_library_the_viewer_cannot_see_is_not_found_by_its_meaning() {
    let t = an_app_that_reads_meaning(0.5);
    let (id, viewer) = seed_session(&t.state, "v@t.dev", "v", &[Permission::Playback]);
    let (_, shows) = demo_library_ids();
    grant_libraries(&t.state, &id, &[shows]);

    let (_, body) = t.signed_in(&viewer).get(BY_MEANING).await;

    assert_eq!(found(&body), [hit("show", "Planet Earth II")]);
}

#[tokio::test]
async fn without_a_module_that_reads_meaning_only_the_words_count() {
    let t = test_app();

    let (_, body) = t.owner().get(BY_MEANING).await;

    assert_eq!(found(&body), []);
}

#[tokio::test]
async fn a_search_kept_to_one_library_reads_meaning_in_that_library_only() {
    let t = an_app_that_reads_meaning(0.5);
    let (movies, _) = demo_library_ids();

    let (_, body) = t
        .owner()
        .get(&format!("{BY_MEANING}&library={movies}"))
        .await;

    assert_eq!(found(&body), [hit("movie", "The Matrix")]);
}

#[tokio::test]
async fn a_title_the_words_found_is_not_found_again_by_its_meaning() {
    let t = an_app_that_reads_meaning(0.8);

    let (_, body) = t.owner().get("/api/search?q=the%20matrix").await;

    assert_eq!(
        found(&body),
        [hit("movie", "The Matrix"), hit("show", "Planet Earth II")]
    );
}

#[tokio::test]
async fn a_search_answers_at_least_one_title_and_no_meaning_past_a_floor_of_one() {
    let t = an_app_that_reads_meaning(1.0);

    let (_, one) = t.owner().get("/api/search?q=matrix&limit=0").await;
    let (_, none) = t.owner().get(BY_MEANING).await;

    assert_eq!(found(&one).len(), 1);
    assert_eq!(found(&none), []);
}
