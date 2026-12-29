//! Integration tests for the person lookup and details handlers (`people.rs`).

use axum::http::StatusCode;
use kroma_requests::testing::FakeTmdb;
use serde_json::json;

use crate::api::test_support::{
    demo_item_id, demo_library_ids, demo_show_id, hold_at, test_app, test_app_with_tmdb,
};
use crate::model::MaturityLevel;
use crate::services::remote_art;
use serde_json::Value;

#[tokio::test]
async fn people_lookup_accepts_a_library_scope() {
    let t = test_app();
    let (status, body): (StatusCode, Value) =
        t.owner().get("/api/people?name=Nobody&library=ghost").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!("Nobody"));
    assert_eq!(body["results"].as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn people_lookup_with_a_blank_name_is_an_empty_envelope() {
    let t = test_app();
    let (status, body): (StatusCode, Value) = t.owner().get("/api/people").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!(""));
    assert_eq!(body["results"].as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn people_lookup_merges_movie_and_show_credits() {
    let t = test_app();
    let movie = demo_item_id("The Matrix");
    let show = demo_show_id("The Office");
    let cast = r#"{"tmdbId":1,"tmdbUrl":"","genres":[],"cast":[{"name":"Ada Lovelace"}]}"#;
    {
        let conn = t.state.db.get().unwrap();
        conn.execute(
            "UPDATE items SET metadata = ?2 WHERE id = ?1",
            (movie.as_str(), cast),
        )
        .unwrap();
        conn.execute(
            "UPDATE shows SET metadata = ?2 WHERE id = ?1",
            (show.as_str(), cast),
        )
        .unwrap();
    }

    let (status, body): (StatusCode, Value) =
        t.owner().get("/api/people?name=Ada%20Lovelace").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!("Ada Lovelace"));
    let results = body["results"].as_array().expect("results");
    assert_eq!(results.len(), 2, "both the movie and show credit surface");
    assert!(results.iter().any(|r| r["type"] == json!("movie")));
    assert!(results.iter().any(|r| r["type"] == json!("show")));

    let matrix_lib = demo_library_ids().0;
    let (_, scoped): (StatusCode, Value) = t
        .owner()
        .get(&format!(
            "/api/people?name=Ada%20Lovelace&library={matrix_lib}"
        ))
        .await;
    assert_eq!(scoped["results"].as_array().map(Vec::len), Some(1));
    assert_eq!(scoped["results"][0]["type"], json!("movie"));
}

#[tokio::test]
async fn a_person_slug_resolves_to_the_credit_it_was_folded_from() {
    let t = test_app();
    let movie = demo_item_id("The Matrix");
    let cast = r#"{"tmdbId":1,"tmdbUrl":"","genres":[],"cast":[{"name":"Timothée Chalamet"}]}"#;
    t.state
        .db
        .execute(
            "UPDATE items SET metadata = ?2 WHERE id = ?1",
            (movie.as_str(), cast),
        )
        .unwrap();

    let (status, body): (StatusCode, Value) =
        t.owner().get("/api/people?name=timothee-chalamet").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!("Timothée Chalamet"));
    assert_eq!(body["results"].as_array().map(Vec::len), Some(1));
}

#[tokio::test]
async fn a_person_id_answers_ahead_of_any_name() {
    let t = test_app();
    let movie = demo_item_id("The Matrix");
    let cast =
        r#"{"tmdbId":1,"tmdbUrl":"","genres":[],"cast":[{"name":"Keanu Reeves","tmdbId":6384}]}"#;
    t.state
        .db
        .execute(
            "UPDATE items SET metadata = ?2 WHERE id = ?1",
            (movie.as_str(), cast),
        )
        .unwrap();

    let (status, body): (StatusCode, Value) = t.owner().get("/api/people?name=6384").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!("Keanu Reeves"));
    assert_eq!(body["results"].as_array().map(Vec::len), Some(1));
}

#[tokio::test]
async fn person_details_are_a_soft_miss_without_a_provider() {
    let t = test_app(); // no TMDB key configured
    let (status, body): (StatusCode, Value) = t
        .owner()
        .get("/api/people/details?name=Ada%20Lovelace")
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!("Ada Lovelace"));
    assert_eq!(body["person"], Value::Null);
}

#[tokio::test]
async fn person_details_with_a_blank_name_never_reaches_the_provider() {
    let t = test_app_with_tmdb();
    let (status, body): (StatusCode, Value) = t.owner().get("/api/people/details").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!(""));
    assert_eq!(body["person"], Value::Null);
}

fn credit_on(t: &crate::api::test_support::TestApp, title: &str, cast: &str) {
    t.state
        .db
        .execute(
            "UPDATE items SET metadata = ?2 WHERE id = ?1",
            (demo_item_id(title).as_str(), cast),
        )
        .unwrap();
}

#[tokio::test]
async fn two_spellings_of_one_slug_answer_with_the_first_and_keep_its_titles() {
    let t = test_app();
    credit_on(
        &t,
        "The Matrix",
        r#"{"tmdbId":1,"tmdbUrl":"","genres":[],"cast":[{"name":"Jose Garcia"}]}"#,
    );
    credit_on(
        &t,
        "Spirited Away",
        r#"{"tmdbId":2,"tmdbUrl":"","genres":[],"cast":[{"name":"José García"}]}"#,
    );

    let (status, body): (StatusCode, Value) = t.owner().get("/api/people?name=jose-garcia").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!("Jose Garcia"));
    assert_eq!(body["results"].as_array().map(Vec::len), Some(1));
}

#[tokio::test]
async fn person_details_ask_the_provider_for_the_id_the_credits_hold() {
    let t = test_app_with_tmdb();
    let tmdb = FakeTmdb::start_shared(|_| (404, json!({})));
    credit_on(
        &t,
        "The Matrix",
        r#"{"tmdbId":1,"tmdbUrl":"","genres":[],"cast":[{"name":"Ada Lovelace","tmdbId":4242}]}"#,
    );

    let (status, body): (StatusCode, Value) =
        t.owner().get("/api/people/details?name=ada-lovelace").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], json!("Ada Lovelace"));
    assert!(tmdb
        .requests()
        .iter()
        .any(|asked| asked.contains("/person/4242")));
}

fn person_with_one_credit(id: u64) -> FakeTmdb {
    FakeTmdb::start_shared(move |path| {
        if path.ends_with(&format!("/person/{id}")) {
            let credit = json!({"id": 7, "title": "The Analytical Engine", "media_type": "movie"});
            let person = json!({
                "id": id, "name": "Ada Lovelace", "profile_path": "/ada.jpg",
                "combined_credits": {"cast": [credit]},
            });
            (200, person)
        } else {
            (404, json!({}))
        }
    })
}

fn credit_ada(t: &crate::api::test_support::TestApp, tmdb_id: u64) {
    let cast = json!([{"name": "Ada Lovelace", "tmdbId": tmdb_id}]);
    credit_on(
        t,
        "The Matrix",
        &json!({"tmdbId": 1, "tmdbUrl": "", "genres": [], "cast": cast}).to_string(),
    );
}

#[tokio::test]
async fn person_details_bring_the_person_and_their_filmography_in_one_ask() {
    let t = test_app_with_tmdb();
    let tmdb = person_with_one_credit(4343);
    credit_ada(&t, 4343);
    let path = "/api/people/details?name=ada-lovelace";

    let (status, body): (StatusCode, Value) = t.owner().get(path).await;
    let (_, again): (StatusCode, Value) = t.owner().get(path).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["person"]["tmdbId"], json!(4343));
    assert_eq!(body["credits"][0]["title"], json!("The Analytical Engine"));
    assert_eq!(again, body);
    let asked = tmdb.requests();
    let about_ada = asked.iter().filter(|path| path.contains("/person/4343"));
    assert_eq!(about_ada.count(), 1);
}

#[tokio::test]
async fn a_person_s_portrait_is_named_by_this_server_and_not_fetched_with_the_page() {
    let t = test_app_with_tmdb();
    let _tmdb = person_with_one_credit(4545);
    credit_ada(&t, 4545);

    let (_, body): (StatusCode, Value) =
        t.owner().get("/api/people/details?name=ada-lovelace").await;

    assert_eq!(
        body["person"]["profileUrl"].as_str(),
        remote_art::served(
            &t.state.media_ticket_key,
            "https://image.tmdb.org/t/p/w342/ada.jpg"
        )
        .as_deref()
    );
}

#[tokio::test]
async fn a_held_viewer_s_person_details_leave_the_filmography_out() {
    let t = test_app_with_tmdb();
    let _tmdb = person_with_one_credit(4444);
    credit_ada(&t, 4444);
    let (kid_id, kid) = t.member("kid");
    hold_at(&t.state.db, &kid_id, MaturityLevel::Ten);

    let (status, body): (StatusCode, Value) = t
        .signed_in(&kid)
        .get("/api/people/details?name=ada-lovelace")
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["person"]["tmdbId"], json!(4444));
    assert_eq!(body["credits"], Value::Null);
}

#[tokio::test]
async fn a_person_s_titles_asked_for_as_cards_are_the_same_ones_without_their_credits() {
    let t = test_app();
    let known = |id: u64, rating: f64| {
        format!(
            r#"{{"tmdbId":{id},"tmdbUrl":"","genres":[],"rating":{rating},"cast":[{{"name":"Ada Lovelace"}}]}}"#
        )
    };
    credit_on(&t, "The Matrix", &known(1, 7.0));
    credit_on(&t, "Big Buck Bunny", &known(2, 8.5));
    t.state
        .db
        .execute(
            "UPDATE shows SET metadata = ?2 WHERE id = ?1",
            (demo_show_id("The Office").as_str(), known(3, 8.0).as_str()),
        )
        .unwrap();
    let ids = |body: &Value| -> Vec<Value> {
        let results = body["results"].as_array().unwrap();
        let title = |hit: &Value| hit.get("item").or(hit.get("show")).unwrap()["id"].clone();
        results.iter().map(title).collect()
    };

    let (_, whole): (StatusCode, Value) = t.owner().get("/api/people?name=Ada%20Lovelace").await;
    let (status, cards): (StatusCode, Value) = t
        .owner()
        .get("/api/people?name=Ada%20Lovelace&view=card")
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(ids(&cards).len(), 3);
    assert_eq!(ids(&cards), ids(&whole));
    assert_eq!(
        whole["results"][0]["item"]["metadata"]["cast"][0]["name"],
        json!("Ada Lovelace")
    );
    assert!(
        cards["results"][0]["item"]["metadata"]
            .get("cast")
            .is_none()
    );
    assert!(cards["results"][0]["item"].get("files").is_none());
}
