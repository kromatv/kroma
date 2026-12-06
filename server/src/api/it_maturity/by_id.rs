use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{
    FILM, HeldHousehold, byte_routes, get, hold_at, household_where_the_viewer_is_held_at_ten,
    rate_item, raw, seed_playable_item, seed_session, send, ticketed,
};
use crate::model::{MaturityLevel, Permission};

const UNKNOWN: &str = "no-such-title";

async fn answer(
    h: &HeldHousehold,
    (method, uri): (&str, &str),
    body: Option<Value>,
) -> (StatusCode, Value) {
    send(&h.app.app, method, uri, Some(&h.viewer), body).await
}

async fn answer_for(
    h: &HeldHousehold,
    (method, route): (&str, &str),
    id: &str,
) -> (StatusCode, Value) {
    let body = route
        .contains("ping")
        .then(|| json!({ "sessionId": "s1", "positionMs": 0, "itemId": id }));
    answer(h, (method, &route.replace("{id}", id)), body).await
}

async fn refused_like_an_unknown_id(h: &HeldHousehold, (method, route): (&str, &str), kept: &str) {
    let kept_answer = answer_for(h, (method, route), kept).await;
    let unknown_answer = answer_for(h, (method, route), UNKNOWN).await;

    assert_eq!(
        kept_answer.0,
        StatusCode::NOT_FOUND,
        "{method} {route} for {kept}"
    );
    assert_eq!(
        kept_answer, unknown_answer,
        "{method} {route} told the two apart"
    );
}

#[tokio::test]
async fn a_title_above_the_ceiling_is_refused_by_its_id_as_an_unknown_one_is() {
    let h = household_where_the_viewer_is_held_at_ten();

    for (method, route) in [
        ("GET", "/api/items/{id}"),
        ("GET", "/api/items/{id}/metadata"),
        ("GET", "/api/items/{id}/similar"),
        ("GET", "/api/items/{id}/next"),
        ("GET", "/api/items/{id}/following"),
        ("GET", "/api/items/{id}/download"),
        ("GET", "/api/items/{id}/chapters"),
        ("GET", "/api/items/{id}/subtitles/downloaded"),
        ("GET", "/api/progress/{id}"),
        ("DELETE", "/api/progress/{id}"),
        ("PUT", "/api/watched/{id}"),
        ("PUT", "/api/my-list/{id}"),
        ("POST", "/api/playback/ping"),
    ] {
        for kept in [&h.old_film, &h.unrated_film, &h.old_episode] {
            refused_like_an_unknown_id(&h, (method, route), kept).await;
        }
    }
}

#[tokio::test]
async fn a_show_above_the_ceiling_is_refused_by_its_id_as_an_unknown_one_is() {
    let h = household_where_the_viewer_is_held_at_ten();

    for route in [
        "/api/shows/{id}",
        "/api/shows/{id}/metadata",
        "/api/shows/{id}/up-next",
    ] {
        refused_like_an_unknown_id(&h, ("GET", route), &h.old_show).await;
    }
}

#[tokio::test]
async fn a_title_that_passes_is_reached_by_its_id_and_its_episode_by_its_shows_rating() {
    let h = household_where_the_viewer_is_held_at_ten();

    for uri in [
        format!("/api/items/{}", h.young_film),
        format!("/api/items/{}", h.young_episode),
        format!("/api/shows/{}", h.young_show),
    ] {
        let (status, _) = get(&h.app.app, &uri, Some(&h.viewer)).await;
        assert_eq!(status, StatusCode::OK, "{uri}");
    }
}

#[tokio::test]
async fn the_byte_routes_refuse_a_title_above_the_ceiling_by_ticket_and_by_bearer() {
    let h = household_where_the_viewer_is_held_at_ten();
    let kept = seed_playable_item(&h.app.state, "Kept", FILM);
    rate_item(&h.app.state.db, &kept, &[("US", "R")]);

    for uri in byte_routes(&kept) {
        let by_ticket = bytes(&h, &ticketed(&uri, &h.ticket), None).await;
        let by_bearer = bytes(&h, &uri, Some(&h.viewer)).await;
        let unknown = bytes(&h, &ticketed(&uri.replace(&kept, UNKNOWN), &h.ticket), None).await;

        assert_eq!(by_ticket.0, StatusCode::NOT_FOUND, "{uri}");
        assert_eq!(by_ticket, unknown, "{uri}");
        assert_eq!(by_bearer, unknown, "{uri}");
    }
}

async fn bytes(h: &HeldHousehold, uri: &str, bearer: Option<&str>) -> (StatusCode, Value) {
    let (status, _headers, body) = raw(&h.app.app, "GET", uri, bearer, None, &[]).await;
    (status, body)
}

#[tokio::test]
async fn the_bytes_of_a_title_that_passes_still_stream() {
    let h = household_where_the_viewer_is_held_at_ten();
    let young = seed_playable_item(&h.app.state, "Young", FILM);
    rate_item(&h.app.state.db, &young, &[("US", "G")]);

    let (status, _headers, _) = raw(
        &h.app.app,
        "GET",
        &ticketed(&format!("/api/items/{young}/stream"), &h.ticket),
        None,
        None,
        &[],
    )
    .await;

    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_report_on_a_title_above_the_ceiling_is_refused() {
    let h = household_where_the_viewer_is_held_at_ten();

    let (status, _) = answer(
        &h,
        ("POST", "/api/reports"),
        Some(json!({
            "subjectKind": "movie",
            "subjectId": h.old_film,
            "category": "audio",
        })),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_persons_page_lists_only_the_titles_left() {
    let h = household_where_the_viewer_is_held_at_ten();
    credit(&h, (&h.young_film, 10), &[("US", "PG")]);
    credit(&h, (&h.old_film, 11), &[("US", "R")]);

    let (status, person) = get(
        &h.app.app,
        "/api/people?name=Ada%20Lovelace",
        Some(&h.viewer),
    )
    .await;
    let (_, everyone) = get(
        &h.app.app,
        "/api/people?name=Ada%20Lovelace",
        Some(&h.app.token),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let found: Vec<&Value> = person["results"]
        .as_array()
        .expect("results")
        .iter()
        .map(|hit| &hit["item"]["id"])
        .collect();
    assert_eq!(found, [&json!(h.young_film)]);
    assert_eq!(everyone["results"].as_array().map(Vec::len), Some(2));
}

fn credit(h: &HeldHousehold, (item_id, tmdb_id): (&str, u64), ratings: &[(&str, &str)]) {
    let ratings: serde_json::Map<String, Value> = ratings
        .iter()
        .map(|(country, label)| (country.to_string(), json!(label)))
        .collect();
    let meta = serde_json::from_value(json!({
        "tmdbId": tmdb_id,
        "title": null,
        "overview": null,
        "genres": [],
        "tmdbUrl": "",
        "cast": [{ "name": "Ada Lovelace" }],
        "ratings": ratings,
        "tmdbGenreIds": [16],
    }))
    .expect("a credited metadata blob");
    crate::db::set_item_metadata(&h.app.state.db, item_id, &meta).expect("credit the title");
}

#[tokio::test]
async fn a_request_for_a_film_above_the_ceiling_is_refused_as_one_for_an_unknown_film() {
    let h = household_where_the_viewer_is_held_at_ten();
    let (asker_id, asker) = seed_session(
        &h.app.state,
        "asker@test.dev",
        "asker",
        &[Permission::Playback, Permission::RequestsCreate],
    );
    hold_at(&h.app.state.db, &asker_id, MaturityLevel::Ten);
    credit(&h, (&h.old_film, 78), &[("US", "R")]);
    let ask = |tmdb_id: u64| Some(json!({ "kind": "movie", "tmdbId": tmdb_id }));

    let kept = send(&h.app.app, "POST", "/api/requests", Some(&asker), ask(78)).await;
    let unknown = send(
        &h.app.app,
        "POST",
        "/api/requests",
        Some(&asker),
        ask(999_999),
    )
    .await;

    assert_eq!(kept.0, StatusCode::NOT_FOUND);
    assert_eq!(kept, unknown);
}
