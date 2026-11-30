use kroma::axum;
use axum::http::StatusCode;

use super::*;

#[test]
fn a_bad_request_carries_its_reason() {
    let error = bad("nope");

    assert_eq!(error.status(), StatusCode::BAD_REQUEST);
    assert_eq!(error.to_string(), "400 Bad Request nope");
}

#[tokio::test]
async fn blocking_work_that_succeeds_hands_back_its_value() {
    let out = run(|| Ok(7)).await;

    assert_eq!(out.unwrap(), 7);
}

#[tokio::test]
async fn blocking_work_that_fails_answers_a_bad_request_with_the_chain() {
    let out: kroma::Result<()> = run(|| Err(anyhow::anyhow!("inner").context("outer"))).await;

    let error = out.unwrap_err();
    assert_eq!(error.status(), StatusCode::BAD_REQUEST);
    assert!(error.to_string().contains("outer: inner"), "{error}");
}

#[tokio::test]
#[cfg_attr(target_family = "wasm", ignore = "a component aborts on a panic instead of unwinding it")]
async fn blocking_work_that_panics_answers_a_server_error() {
    let out: kroma::Result<()> = run(|| panic!("boom")).await;

    assert_eq!(out.unwrap_err().status(), StatusCode::INTERNAL_SERVER_ERROR);
}

#[test]
fn a_reader_role_or_settings_lets_a_caller_in_and_nothing_else_does() {
    let librarian = User::fixture().with(Permission::LibraryManage);
    let admin = User::fixture().with(Permission::SettingsManage);
    let viewer = User::fixture();

    assert!(require_any(&librarian, READERS).is_ok());
    assert!(require_any(&admin, ACQUIRERS).is_ok());
    assert_eq!(
        require_any(&viewer, READERS).unwrap_err().status(),
        StatusCode::FORBIDDEN
    );
    assert!(require_any(&librarian, ACQUIRERS).is_err());
}
