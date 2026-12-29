use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::test_app;

use super::{change_password, patch_me};

#[tokio::test]
async fn a_new_password_needs_the_current_one_and_a_length_and_then_replaces_it() {
    let t = test_app();
    let (_, session) = t.member_with("ana", "hunter2");

    for (from_to, answer) in [
        (["nope", "whatever"], StatusCode::UNAUTHORIZED),
        (["hunter2", "no"], StatusCode::BAD_REQUEST),
        (["hunter2", "hunter3!"], StatusCode::NO_CONTENT),
        (["hunter2", "again123"], StatusCode::UNAUTHORIZED),
    ] {
        assert_eq!(
            change_password(&t, &session, from_to).await,
            answer,
            "{from_to:?}"
        );
    }
}

#[tokio::test]
async fn a_language_is_kept_until_it_is_cleared_or_unknown() {
    let t = test_app();
    let (_, session) = t.member("lang");

    for cleared_by in [json!(null), json!("zz-XX")] {
        let (_, chosen) = patch_me(&t, &session, json!({ "language": "fr" })).await;
        let (status, cleared) = patch_me(&t, &session, json!({ "language": cleared_by })).await;

        assert_eq!(chosen["user"]["language"], json!("fr"));
        assert_eq!(status, StatusCode::OK);
        assert!(cleared["user"].get("language").is_none(), "{cleared_by}");
    }
}

#[tokio::test]
async fn audio_and_subtitle_languages_round_trip() {
    let t = test_app();
    let (_, session) = t.member("medialang");
    let chosen = json!({ "audioLanguage": "JA", "subtitleLanguage": "off" });

    let (status, saved) = patch_me(&t, &session, chosen).await;
    let (_, cleared) = patch_me(&t, &session, json!({ "audioLanguage": "" })).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(saved["user"]["audioLanguage"], json!("ja"));
    assert_eq!(saved["user"]["subtitleLanguage"], json!("off"));
    assert!(cleared["user"].get("audioLanguage").is_none());
    assert_eq!(cleared["user"]["subtitleLanguage"], json!("off"));
}

#[tokio::test]
async fn a_time_format_follows_the_account_until_it_is_cleared() {
    let t = test_app();
    let (_, session) = t.member("clock");
    let (_, at_first) = t.signed_in(&session).get("/api/auth/me").await;

    for chosen in [json!("24h"), json!("12h"), json!(null)] {
        let (status, saved) = patch_me(&t, &session, json!({ "timeFormat": chosen })).await;
        let (_, me) = t.signed_in(&session).get("/api/auth/me").await;

        assert_eq!(status, StatusCode::OK, "{chosen}");
        assert_eq!(saved["user"]["timeFormat"], chosen);
        assert_eq!(me["user"]["timeFormat"], chosen);
    }
    assert_eq!(at_first["user"].get("timeFormat"), Some(&json!(null)));
}

#[tokio::test]
async fn a_time_format_nobody_reads_is_refused_and_the_one_before_stays() {
    let t = test_app();
    let (_, session) = t.member("clock");
    patch_me(&t, &session, json!({ "timeFormat": "24h" })).await;

    let (status, _) = patch_me(&t, &session, json!({ "timeFormat": "36h" })).await;

    let (_, me) = t.signed_in(&session).get("/api/auth/me").await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(me["user"]["timeFormat"], json!("24h"));
}

#[tokio::test]
async fn a_name_or_an_address_somebody_else_holds_is_refused() {
    let t = test_app();
    t.member("occupied");
    let (_, session) = t.member("mover");

    for (change, answer) in [
        (json!({ "username": "occupied" }), StatusCode::CONFLICT),
        (
            json!({ "email": "occupied@test.dev" }),
            StatusCode::CONFLICT,
        ),
        (json!({ "email": "not-an-email" }), StatusCode::BAD_REQUEST),
        (json!({ "email": "mover@test.dev" }), StatusCode::OK),
    ] {
        assert_eq!(
            patch_me(&t, &session, change.clone()).await.0,
            answer,
            "{change}"
        );
    }
}

#[tokio::test]
async fn a_free_name_and_address_are_taken_and_kept() {
    let t = test_app();
    let (_, session) = t.member("oldname");
    let fresh = json!({ "username": "NewName", "email": "NEW@Test.dev" });

    let (status, changed) = patch_me(&t, &session, fresh).await;
    let (_, me) = t.signed_in(&session).get("/api/auth/me").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(changed["user"]["username"], json!("NewName"));
    assert_eq!(changed["user"]["email"], json!("new@test.dev"));
    assert_eq!(me["user"]["email"], json!("new@test.dev"));
}

#[tokio::test]
async fn a_new_account_wears_an_avatar_nobody_else_has() {
    let t = test_app();
    let (_, ana) = t.member("ana");
    let (_, ben) = t.member("ben");

    let (_, one) = t.signed_in(&ana).get("/api/auth/me").await;
    let (_, other) = t.signed_in(&ben).get("/api/auth/me").await;

    let worn = [&one, &other].map(|me| me["user"]["avatarUrl"].as_str().expect("an avatar"));
    assert!(worn.iter().all(|url| url.starts_with("/api/avatars/")));
    assert_ne!(worn[0], worn[1]);
}

#[tokio::test]
async fn an_account_wears_the_avatar_it_chose_until_it_takes_it_off() {
    let t = test_app();
    let (_, session) = t.member("ana");

    let (status, chosen) = patch_me(&t, &session, json!({ "avatar": "popcorn" })).await;
    let (unknown, _) = patch_me(&t, &session, json!({ "avatar": "nobody" })).await;
    let (_, kept) = t.signed_in(&session).get("/api/auth/me").await;
    let (_, bare) = patch_me(&t, &session, json!({ "avatar": null })).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(unknown, StatusCode::BAD_REQUEST);
    for answer in [&chosen, &kept] {
        assert_eq!(answer["user"]["avatarUrl"], json!("/api/avatars/popcorn.webp"));
    }
    assert!(bare["user"].get("avatarUrl").is_none());
}

#[tokio::test]
async fn an_empty_avatar_upload_is_refused_before_any_decoding() {
    let t = test_app();
    let (_uid, token) = t.member("ana");

    let (status, body) = t.signed_in(&token).post("/api/users/avatar", None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(
        body["error"].as_str().is_some_and(|m| !m.is_empty()),
        "{body}"
    );
}

#[tokio::test]
async fn an_avatar_upload_needs_a_signed_in_account() {
    let t = test_app();
    let (status, _) = t.signed_out().post("/api/users/avatar", None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn an_oversized_avatar_is_rejected_by_the_body_limit() {
    let t = test_app();
    let (_uid, token) = t.member("ana");

    let oversized = vec![b'x'; crate::api::accounts::MAX_AVATAR_BYTES + 1];
    let (status, _) = t.signed_in(&token).upload("/api/users/avatar", oversized).await;
    assert_eq!(status, StatusCode::PAYLOAD_TOO_LARGE);
}

#[tokio::test]
async fn an_avatar_the_encoder_cannot_read_is_refused_as_unsupported_media() {
    let t = test_app();
    let (_uid, token) = t.member("ana");

    let bytes = b"not-an-image".to_vec();
    let (status, _) = t.signed_in(&token).upload("/api/users/avatar", bytes).await;
    assert_eq!(status, StatusCode::UNSUPPORTED_MEDIA_TYPE);

    let dir = crate::infra::image::images_dir(&t.state.config.data_dir);
    let stored = std::fs::read_dir(&dir).map(Iterator::count).unwrap_or(0);
    assert_eq!(stored, 0, "a rejected upload must leave nothing behind");
}
