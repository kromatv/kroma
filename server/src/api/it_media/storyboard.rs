use std::time::Duration;

use axum::http::{header, StatusCode};

use crate::api::it_offline_downloads::clip_with;
use crate::api::test_support::{demo_item_id, fetch, seed_playable_item, test_app};

#[tokio::test]
async fn a_storyboard_is_promised_while_it_is_drawn_then_sent_with_its_sheet() {
    let t = test_app();
    let film = seed_playable_item(&t.state, "Heat", &clip_with(1, 0));
    let uri = format!("/api/items/{film}/storyboard");
    let sheet_uri = format!("{uri}.img");

    let (promised, pending) = t.owner().get(&uri).await;
    let (too_early, _) = t.owner().get(&sheet_uri).await;
    let mut drawn = (promised, pending.clone());
    while drawn.0 == StatusCode::ACCEPTED {
        tokio::time::sleep(Duration::from_millis(20)).await;
        drawn = t.owner().get(&uri).await;
    }
    let token = Some(t.token.as_str());
    let (sent, headers, sheet) = fetch(&t.app, &sheet_uri, token, &[]).await;

    assert_eq!(
        (promised, &pending["status"]),
        (StatusCode::ACCEPTED, &"pending".into())
    );
    assert_eq!(too_early, StatusCode::NOT_FOUND);
    assert_eq!(drawn.0, StatusCode::OK, "{}", drawn.1);
    assert_eq!((sent, sheet.is_empty()), (StatusCode::OK, false));
    assert!(headers[header::CONTENT_TYPE]
        .to_str()
        .unwrap()
        .starts_with("image/"));
}

#[tokio::test]
async fn a_title_with_no_file_has_no_storyboard() {
    let t = test_app();
    let uri = format!("/api/items/{}/storyboard", demo_item_id("The Matrix"));

    let (status, _) = t.owner().get(&uri).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}
