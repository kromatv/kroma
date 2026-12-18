use std::time::Duration;

use axum::http::StatusCode;
use kroma_requests::testing::FakeTmdb;
use serde_json::{json, Value};

use crate::api::test_support::{
    demo_show_id, get, seed_playable_item, seed_session, send, test_app, test_app_with_tmdb,
    TestApp,
};
use crate::db;
use crate::model::Permission;

fn heat() -> Value {
    json!({
        "title": " Heat (director's cut) ",
        "originalTitle": "Heat",
        "sortTitle": "Heat 2",
        "tagline": "A Los Angeles crime saga",
        "overview": "A thief and a detective.",
        "released": "1995-12-15",
        "genres": ["Crime", " "],
        "directors": ["Michael Mann"],
        "contentRating": " Rated R ",
        "cast": [{ "name": " Al Pacino ", "role": "Vincent Hanna" }, { "name": " " }],
        "studios": [" Forward Pass ", ""],
        "countries": ["US", " "],
        "originalLanguage": " en ",
        "runtime": 170,
        "tags": [" Christmas ", "christmas", "Seen at Cannes"],
    })
}

async fn edit(t: &TestApp, uri: &str, token: &str, body: Value) -> (StatusCode, Value) {
    send(&t.app, "PUT", uri, Some(token), Some(body)).await
}

#[tokio::test]
async fn what_an_admin_writes_about_a_film_is_what_its_page_shows_after_a_refresh() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "heat.1995", b"film");
    let uri = format!("/api/edits/item/{film}");

    let (status, kept) = edit(&t, &uri, &t.token, heat()).await;
    let fetched = json!({ "tmdbId": 949, "genres": ["Drama"], "tmdbUrl": "", "title": "Heat" });
    let meta = serde_json::from_value(fetched).expect("metadata literal");
    db::set_item_metadata(&t.state.db, &film, &meta).expect("refresh the metadata");
    let (_, shown) = get(&t.app, &format!("/api/items/{film}"), Some(&t.token)).await;
    let (_, read) = get(&t.app, &uri, Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(kept["title"], json!("Heat (director's cut)"));
    assert_eq!(kept["genres"], json!(["Crime"]));
    assert_eq!(kept["year"], json!(1995));
    assert_eq!(kept["contentRating"], json!("Rated R"));
    assert_eq!(read, kept);
    assert_eq!(shown["title"], json!("Heat (director's cut)"));
    assert_eq!(shown["year"], json!(1995));
    assert_eq!(shown["metadata"]["releaseDate"], json!("1995-12-15"));
    assert_eq!(shown["metadata"]["originalTitle"], json!("Heat"));
    assert_eq!(shown["metadata"]["sortTitle"], json!("Heat 2"));
    assert_eq!(
        shown["metadata"]["tagline"],
        json!("A Los Angeles crime saga")
    );
    assert_eq!(
        shown["metadata"]["overview"],
        json!("A thief and a detective.")
    );
    assert_eq!(shown["metadata"]["genres"], json!(["Crime"]));
    assert_eq!(shown["metadata"]["crew"][0]["name"], json!("Michael Mann"));
    assert_eq!(shown["metadata"]["crew"][0]["job"], json!("Director"));
    assert_eq!(shown["metadata"]["ageRating"]["label"], json!("R"));
    assert_eq!(shown["metadata"]["certification"], json!("R"));
    assert_eq!(
        kept["cast"],
        json!([{ "name": "Al Pacino", "role": "Vincent Hanna" }])
    );
    assert_eq!(shown["metadata"]["cast"][0]["name"], json!("Al Pacino"));
    assert_eq!(
        shown["metadata"]["cast"][0]["character"],
        json!("Vincent Hanna")
    );
    assert_eq!(kept["studios"], json!(["Forward Pass"]));
    assert_eq!(shown["metadata"]["studios"], json!(["Forward Pass"]));
    assert_eq!(kept["countries"], json!(["US"]));
    assert_eq!(kept["originalLanguage"], json!("en"));
    assert_eq!(shown["metadata"]["countries"], json!(["US"]));
    assert_eq!(shown["metadata"]["originalLanguage"], json!("en"));
    assert_eq!(shown["metadata"]["runtime"], json!(170));
    assert_eq!(kept["tags"], json!(["Christmas", "Seen at Cannes"]));
    assert_eq!(shown["metadata"]["tags"], json!(["Christmas", "Seen at Cannes"]));
}

#[tokio::test]
async fn an_edit_that_does_not_fit_a_title_is_refused() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", b"film");
    let uri = format!("/api/edits/item/{film}");
    let long = json!({ "title": "a".repeat(301) });
    let no_day = json!({ "released": "1995-02-30" });
    let unknown = json!({ "contentRating": "FSK 16" });
    let crowded = json!({ "cast": vec![json!({ "name": "Al Pacino" }); 51] });
    let unspoken = json!({ "originalLanguage": "Japanese" });
    let endless = json!({ "runtime": 1441 });
    let tagged = json!({ "tags": (0..51).map(|n| format!("t{n}")).collect::<Vec<_>>() });

    let (status, body) = edit(&t, &uri, &t.token, long).await;
    let (undated, _) = edit(&t, &uri, &t.token, no_day).await;
    let (unrated, why) = edit(&t, &uri, &t.token, unknown).await;
    let (overcast, _) = edit(&t, &uri, &t.token, crowded).await;
    let (wordy, _) = edit(&t, &uri, &t.token, unspoken).await;
    let (long_run, _) = edit(&t, &uri, &t.token, endless).await;
    let (overtagged, _) = edit(&t, &uri, &t.token, tagged).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], json!("error.titleEditTooLong"));
    assert_eq!(undated, StatusCode::BAD_REQUEST);
    assert_eq!(unrated, StatusCode::BAD_REQUEST);
    assert_eq!(why["code"], json!("error.ageRatingUnknown"));
    assert_eq!(overcast, StatusCode::BAD_REQUEST);
    assert_eq!(wordy, StatusCode::BAD_REQUEST);
    assert_eq!(long_run, StatusCode::BAD_REQUEST);
    assert_eq!(overtagged, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_member_who_cannot_manage_the_library_cannot_edit_a_title() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", b"film");
    let (_, member) = seed_session(&t.state, "ana@test.dev", "ana", &[Permission::Playback]);
    let uri = format!("/api/edits/item/{film}");

    let (wrote, _) = edit(&t, &uri, &member, heat()).await;
    let (read, _) = get(&t.app, &uri, Some(&member)).await;

    assert_eq!(wrote, StatusCode::FORBIDDEN);
    assert_eq!(read, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn an_edit_for_no_known_title_is_not_found() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", b"film");

    let (ghost, _) = edit(&t, "/api/edits/show/ghost", &t.token, heat()).await;
    let (person, _) = edit(&t, &format!("/api/edits/person/{film}"), &t.token, heat()).await;

    assert_eq!(ghost, StatusCode::NOT_FOUND);
    assert_eq!(person, StatusCode::NOT_FOUND);
}

async fn shown_once_matched(t: &TestApp, film: &str) -> Value {
    let uri = format!("/api/items/{film}");
    for _ in 0..100 {
        let (_, shown) = get(&t.app, &uri, Some(&t.token)).await;
        if shown["metadata"]["cast"][0]["tmdbId"].is_u64() {
            return shown;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    panic!("the actor written was never matched");
}

#[tokio::test]
async fn an_actor_written_by_hand_gets_the_page_tmdb_has_for_the_name() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|path| match path {
        "/search/person" => (
            200,
            json!({ "results": [{ "id": 42, "name": "Jane Doe", "profile_path": null }] }),
        ),
        _ => (404, json!({})),
    });
    let film = seed_playable_item(&t.state, "Heat", b"film");
    let fetched = json!({ "tmdbId": 949, "genres": [], "tmdbUrl": "", "title": "Heat" });
    let meta = serde_json::from_value(fetched).expect("metadata literal");
    db::set_item_metadata(&t.state.db, &film, &meta).expect("metadata");
    let cast = json!({ "cast": [{ "name": "Jane Doe" }] });

    edit(&t, &format!("/api/edits/item/{film}"), &t.token, cast).await;
    let shown = shown_once_matched(&t, &film).await;
    let (_, page) = get(&t.app, "/api/people?name=42", Some(&t.token)).await;

    assert_eq!(shown["metadata"]["cast"][0]["tmdbId"], json!(42));
    assert_eq!(page["name"], json!("Jane Doe"));
    assert_eq!(page["results"].as_array().map(Vec::len), Some(1));
}

#[tokio::test]
async fn a_season_shows_the_name_and_summary_an_admin_writes_and_nothing_else() {
    let t = test_app();
    let id = demo_show_id("The Office");
    let show = format!("/api/shows/{id}");
    let (_, before) = get(&t.app, &show, Some(&t.token)).await;
    let season = format!("/api/edits/season/{id}:{}", before["seasons"][0]["number"]);
    let body = json!({ "title": " The Merger ", "overview": "Two branches.", "genres": ["Drama"] });

    let (status, kept) = edit(&t, &season, &t.token, body).await;
    let (away, _) = edit(&t, &format!("/api/edits/season/{id}:99"), &t.token, heat()).await;
    let (_, detail) = get(&t.app, &show, Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(kept["title"], json!("The Merger"));
    assert_eq!(kept["genres"], Value::Null);
    assert_eq!(away, StatusCode::NOT_FOUND);
    assert_eq!(detail["seasons"][0]["name"], json!("The Merger"));
    assert_eq!(detail["seasons"][0]["overview"], json!("Two branches."));
}
