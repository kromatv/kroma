use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::test_app;

#[tokio::test]
async fn cache_clear_requires_settings_manage() {
    let t = test_app();
    // Guard fires before any filesystem/job work, so this never wipes a cache.
    let m = t.member("cache-member").1;
    let (status, _) = t.signed_in(&m).post("/api/admin/cache/clear", None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn cache_clear_wipes_the_transcode_and_image_dirs() {
    let t = test_app();
    let data = t.state.config.data_dir.clone();
    // Seed a file + a nested sub-directory in the caches so clear_dir exercises
    // both the file-remove and recursive-dir-remove branches.
    let hls = data.join("hls");
    std::fs::create_dir_all(hls.join("sub")).unwrap();
    std::fs::write(hls.join("seg.ts"), b"abcd").unwrap();
    let images = data.join("images");
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join("a.webp"), b"xy").unwrap();

    let (status, body) = t.owner().post("/api/admin/cache/clear", None).await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        body["freedBytes"].as_u64().unwrap_or(0) >= 6,
        "freed the seeded bytes"
    );
    // The dirs are emptied (kept) rather than removed.
    assert!(!hls.join("seg.ts").exists());
    assert!(!hls.join("sub").exists());
    assert!(!images.join("a.webp").exists());
    let held = t.state.image_cache.usage().unwrap();
    assert_eq!((held.files, held.bytes), (0, 0));
}

#[tokio::test]
async fn cache_clear_keeps_the_pictures_only_the_cache_holds() {
    let t = test_app();
    let (owner, _) = t.member("cache-portrait");
    kroma_db::set_user_avatar(&t.state.db, &owner, Some("/api/images/me.webp?v=2")).unwrap();
    let images = t.state.config.data_dir.join("images");
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join("me.webp"), b"portrait").unwrap();
    std::fs::write(images.join("poster.webp"), b"xy").unwrap();

    let (status, body) = t.owner().post("/api/admin/cache/clear", None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["freedBytes"], json!(2));
    assert!(images.join("me.webp").exists());
    assert!(!images.join("poster.webp").exists());
}

#[tokio::test]
async fn cache_clear_deletes_nothing_when_the_uploads_cannot_be_told_apart() {
    let t = test_app();
    let images = t.state.config.data_dir.join("images");
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join("me.webp"), b"portrait").unwrap();
    let owner = t.owner();
    t.state.db.execute("DROP TABLE art_chosen", []).unwrap();

    let (status, _) = owner.post("/api/admin/cache/clear", None).await;

    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
    assert!(images.join("me.webp").exists());
}

#[tokio::test]
async fn reset_metadata_reports_cleared_counts_and_is_gated() {
    let t = test_app();

    // A settings-only member is refused before any DB work.
    let m = t.member("reset-member").1;
    let (status, _) = t
        .signed_in(&m)
        .post("/api/admin/cache/reset-metadata", None)
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // The owner clears all resolved metadata; the demo has none, so counts are 0.
    let (status, body) = t
        .owner()
        .post("/api/admin/cache/reset-metadata", None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"], json!(0));
    assert_eq!(body["shows"], json!(0));
}

#[tokio::test]
async fn settings_read_and_write_require_settings_manage() {
    let t = test_app();
    let m = t.member("settings-member").1;
    let (status, _) = t
        .signed_in(&m)
        .get("/api/admin/settings?view=general")
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = t
        .signed_in(&m)
        .put("/api/admin/settings", json!({ "serverName": "x" }))
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn settings_put_persists_live_reconfig_keys() {
    let t = test_app();

    // transcodeCacheLimit takes the HLS-budget refresh branch.
    let (status, body) = t
        .owner()
        .put(
            "/api/admin/settings",
            json!({ "transcodeCacheLimit": "10 Go" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["updated"]
        .as_array()
        .unwrap()
        .iter()
        .any(|k| k == "transcodeCacheLimit"));

    // mediaConcurrency takes the ffmpeg-gate capacity branch.
    let (status, body) = t
        .owner()
        .put("/api/admin/settings", json!({ "mediaConcurrency": "3" }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["updated"]
        .as_array()
        .unwrap()
        .iter()
        .any(|k| k == "mediaConcurrency"));

    // A view we didn't touch still renders (network view groups + values).
    let (status, view) = t.owner().get("/api/admin/settings?view=transcoder").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(view["view"], json!("transcoder"));
}
