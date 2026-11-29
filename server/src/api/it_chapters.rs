use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{
    demo_item_id, get, household_where_the_viewer_only_sees_films, test_app,
};
use crate::db;
use crate::infra::probe::Chapter;
use crate::services::chapters;

fn probed(start_ms: u64, end_ms: u64, title: &str) -> Chapter {
    Chapter {
        start_ms,
        end_ms,
        title: Some(title.into()),
    }
}

fn keep_for_default_file(pool: &db::Pool, item_id: &str, probed: &[Chapter]) {
    let item = db::get_item(pool, item_id).unwrap().unwrap();
    let file_id = item.default_file_id.unwrap();
    chapters::store(pool, &file_id, probed).unwrap();
}

#[tokio::test]
async fn a_viewer_gets_the_chapters_kept_for_the_default_file() {
    let h = household_where_the_viewer_only_sees_films();
    let movie = demo_item_id("Blade Runner 2049");
    let probed = [probed(96_000, 2_760_000, " "), probed(0, 96_000, "Opening")];
    keep_for_default_file(&h.app.state.db, &movie, &probed);

    let (status, body) = get(
        &h.app.app,
        &format!("/api/items/{movie}/chapters"),
        Some(&h.viewer),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({"chapters": [
            {"startMs": 0, "endMs": 96_000, "title": "Opening"},
            {"startMs": 96_000, "endMs": 2_760_000},
        ]})
    );
}

#[tokio::test]
async fn a_title_with_no_file_on_disk_answers_no_chapters() {
    let t = test_app();
    let movie = demo_item_id("Blade Runner 2049");

    let (status, body) = get(
        &t.app,
        &format!("/api/items/{movie}/chapters"),
        Some(&t.token),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({"chapters": []}));
}

#[tokio::test]
async fn a_title_outside_the_grant_is_refused_like_its_detail() {
    let h = household_where_the_viewer_only_sees_films();
    let detail = get(
        &h.app.app,
        &format!("/api/items/{}", h.episode),
        Some(&h.viewer),
    )
    .await;

    let chapters = get(
        &h.app.app,
        &format!("/api/items/{}/chapters", h.episode),
        Some(&h.viewer),
    )
    .await;

    assert_eq!(chapters.0, StatusCode::NOT_FOUND);
    assert_eq!(chapters, detail);
}
