use axum::http::StatusCode;

use crate::api::test_support::{
    household_where_the_viewer_only_sees_films, seed_playable_item, ticketed, FILM,
};

const RECEIVER: &str = "https://www.gstatic.com";

#[tokio::test]
async fn a_cast_receiver_reads_the_bytes_its_url_carries_a_ticket_for() {
    let h = household_where_the_viewer_only_sees_films();
    let film = seed_playable_item(&h.app.state, "Granted", FILM);
    let uri = ticketed(&format!("/api/items/{film}/stream"), &h.ticket);

    let (status, headers, _) = h
        .app
        .signed_out()
        .get_with(&uri, &[("origin", RECEIVER)])
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers["access-control-allow-origin"], RECEIVER);
}

#[tokio::test]
async fn a_cast_receiver_is_told_nothing_without_the_ticket() {
    let h = household_where_the_viewer_only_sees_films();
    let film = seed_playable_item(&h.app.state, "Granted", FILM);
    let uri = format!("/api/items/{film}/stream");

    let (status, headers, _) = h
        .app
        .signed_out()
        .get_with(&uri, &[("origin", RECEIVER)])
        .await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert!(headers.get("access-control-allow-origin").is_none());
}

#[tokio::test]
async fn a_ticket_in_the_url_opens_no_other_route_to_a_page_on_the_web() {
    let h = household_where_the_viewer_only_sees_films();
    let uri = ticketed("/api/health", &h.ticket);

    let (_, headers, _) = h
        .app
        .signed_out()
        .get_with(&uri, &[("origin", RECEIVER)])
        .await;

    assert!(headers.get("access-control-allow-origin").is_none());
}
