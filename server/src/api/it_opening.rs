//! Integration tests for the page the web client opens on (`opening.rs`).

use axum::http::StatusCode;
use axum::http::header::{CACHE_CONTROL, CONTENT_LENGTH, CONTENT_TYPE};

use crate::api::test_support::{TestApp, fetch, raw, test_app_with_web};
use crate::services::splash::glimpse::Glimpse;

const NAVIGATION: &[(&str, &str)] = &[("accept", "text/html,application/xhtml+xml,*/*;q=0.8")];

const SHELL: &str = r#"<head><meta charSet="utf-8"/><meta name="opening" content=""><script>"#;

fn app_with_a_glimpse(shell: &str) -> TestApp {
    let t = test_app_with_web(&[("_shell.html", shell)]);
    t.state.glimpses.hold(Glimpse {
        draw: 7,
        picture: "data:image/webp;base64,AAAA".to_string(),
    });
    t
}

async fn page_at(t: &TestApp, path: &str) -> String {
    let (status, headers, body) = fetch(&t.app, path, None, NAVIGATION).await;
    assert_eq!(status, StatusCode::OK, "{path}");
    assert_eq!(headers[CACHE_CONTROL], "no-cache");
    assert!(
        headers[CONTENT_TYPE]
            .to_str()
            .unwrap()
            .starts_with("text/html")
    );
    String::from_utf8(body.to_vec()).unwrap()
}

#[tokio::test]
async fn the_page_a_visitor_opens_first_holds_a_small_copy_of_its_picture() {
    let t = app_with_a_glimpse(SHELL);
    let filled = r#"<head><meta charSet="utf-8"/><meta name="opening" content="data:image/webp;base64,AAAA" data-draw="7"><script>"#;

    for path in ["/", "/login", "/login?redirect=%2F"] {
        assert_eq!(page_at(&t, path).await, filled);
    }
}

#[tokio::test]
async fn any_other_page_is_the_one_on_disk() {
    let t = app_with_a_glimpse(SHELL);

    assert_eq!(page_at(&t, "/movies").await, SHELL);
    let (_, asked_of, _) = raw(&t.app, "HEAD", "/login", None, None, NAVIGATION).await;
    assert_eq!(asked_of[CONTENT_LENGTH], SHELL.len().to_string());
}

#[tokio::test]
async fn a_page_is_the_one_on_disk_until_a_copy_is_made_or_when_it_has_no_place_for_it() {
    let before_any = test_app_with_web(&[("_shell.html", SHELL)]);
    let without_a_place = app_with_a_glimpse("<!doctype html><title>KROMA</title>");

    assert_eq!(page_at(&before_any, "/").await, SHELL);
    assert_eq!(
        page_at(&without_a_place, "/").await,
        "<!doctype html><title>KROMA</title>"
    );
}
