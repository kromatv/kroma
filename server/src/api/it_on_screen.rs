use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{demo_item_id, household_where_the_viewer_only_sees_films, test_app};
use crate::db;
use crate::model::SongHeard;
use crate::model::flags::{Audience, Flag};
use crate::services::flags;

fn hear(pool: &db::Pool, item_id: &str) {
    let item = db::get_item(pool, item_id).unwrap().unwrap();
    let song = SongHeard {
        title: "Mean to Me".into(),
        artist: Some("Annette Hanshaw".into()),
        start_ms: 20_000,
        end_ms: 80_000,
    };
    db::set_file_songs(pool, &item.default_file_id.unwrap(), &[song]).unwrap();
}

#[tokio::test]
async fn a_viewer_gets_the_songs_of_a_title_with_when_each_plays() {
    let h = household_where_the_viewer_only_sees_films();
    flags::choose(&h.app.state, Flag::OnScreen, &Audience::Everyone);
    let movie = demo_item_id("Blade Runner 2049");
    hear(&h.app.state.db, &movie);

    let (status, body) =
        h.app.signed_in(&h.viewer).get(&format!("/api/items/{movie}/on-screen")).await;

    assert_eq!(status, StatusCode::OK);
    let song = json!({
        "title": "Mean to Me", "artist": "Annette Hanshaw", "startMs": 20_000, "endMs": 80_000,
    });
    assert_eq!(body, json!({ "songs": [song] }));
}

#[tokio::test]
async fn a_title_nobody_listened_to_says_nothing_of_its_songs() {
    let t = test_app();
    flags::choose(&t.state, Flag::OnScreen, &Audience::Everyone);
    let movie = demo_item_id("Blade Runner 2049");

    let answer = t.owner().get(&format!("/api/items/{movie}/on-screen")).await;

    assert_eq!(answer, (StatusCode::OK, json!({})));
}

#[tokio::test]
async fn a_title_outside_the_grant_is_refused_like_its_detail() {
    let h = household_where_the_viewer_only_sees_films();
    flags::choose(&h.app.state, Flag::OnScreen, &Audience::Everyone);
    let viewer = h.app.signed_in(&h.viewer);
    let detail = viewer.get(&format!("/api/items/{}", h.episode)).await;

    let on_screen = viewer.get(&format!("/api/items/{}/on-screen", h.episode)).await;

    assert_eq!(on_screen.0, StatusCode::NOT_FOUND);
    assert_eq!(on_screen, detail);
}

#[tokio::test]
async fn nobody_is_told_what_is_on_screen_while_it_is_off() {
    let t = test_app();
    flags::choose(&t.state, Flag::OnScreen, &Audience::Nobody);
    let movie = demo_item_id("Blade Runner 2049");

    let (status, _) = t.owner().get(&format!("/api/items/{movie}/on-screen")).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}
