use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{seed_playable_item, test_app};

#[tokio::test]
async fn cache_clear_requires_settings_manage() {
    let t = test_app();
    let m = t.member("cache-member").1;
    let (status, _) = t.signed_in(&m).post("/api/admin/cache/clear", None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn cache_clear_wipes_the_transcode_and_image_dirs() {
    let t = test_app();
    let data = t.state.config.data_dir.clone();
    // A file and a folder: each is removed its own way.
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
    assert!(!hls.join("seg.ts").exists());
    assert!(!hls.join("sub").exists());
    assert!(!images.join("a.webp").exists());
    let held = t.state.image_cache.usage().unwrap();
    assert_eq!((held.files, held.bytes), (0, 0));
}

#[tokio::test]
async fn cache_clear_leaves_a_film_being_watched_playing() {
    let t = test_app();
    let dir = kroma_testing::temp_dir("it-storage-film");
    let film = std::fs::read(kroma_testing::film(dir.path())).unwrap();
    let id = seed_playable_item(&t.state, "Heat", &film);
    let playlist = format!("/api/items/{id}/hls/copy/0/0/index.m3u8");
    let (opened, _) = t.owner().get(&playlist).await;

    let (cleared, _) = t.owner().post("/api/admin/cache/clear", None).await;
    let (played_on, _) = t.owner().get(&playlist).await;

    assert_eq!([opened, cleared, played_on], [StatusCode::OK; 3]);
}

#[tokio::test]
async fn cache_clear_drops_the_copies_of_the_pictures_too() {
    let t = test_app();
    let data = t.state.config.data_dir.clone();
    let images = data.join("images");
    std::fs::create_dir_all(&images).unwrap();
    let poster = images.join("poster.webp.w320.jpg");
    std::fs::write(&poster, b"poster").unwrap();
    crate::infra::image::put_beside_others(&data, &poster);

    let (status, body) = t.owner().post("/api/admin/cache/clear", None).await;

    assert_eq!(status, StatusCode::OK);
    assert!(body["freedBytes"].as_u64().unwrap() > 12);
    assert!(crate::infra::image::read_picture(&data, &poster).is_err());
}

#[tokio::test]
async fn cache_clear_drops_what_was_kept_of_the_sound_of_episodes() {
    let t = test_app();
    let fingerprints = t.state.config.data_dir.join("fingerprints");
    std::fs::create_dir_all(&fingerprints).unwrap();
    std::fs::write(fingerprints.join("e1.start"), b"heard").unwrap();

    let (status, body) = t.owner().post("/api/admin/cache/clear", None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["freedBytes"], 5);
    assert_eq!(std::fs::read_dir(&fingerprints).unwrap().count(), 0);
}

#[tokio::test]
async fn cache_clear_drops_the_preview_clips_and_has_them_made_again() {
    let t = test_app();
    t.state.jobs.interrupt_all();
    let clips = t.state.config.data_dir.join("previews");
    std::fs::create_dir_all(&clips).unwrap();
    std::fs::write(clips.join("m1.h264.mp4"), b"clip").unwrap();
    kroma_db::pipeline::enqueue(&t.state.db, "preview", "item", "m1", 0, 1).unwrap();
    let made = kroma_db::pipeline::TaskResult {
        id: "m1".to_string(),
        error: None,
        duration_ms: 1,
    };
    kroma_db::pipeline::finish_batch(&t.state.db, "preview", &[made], 2).unwrap();

    let (status, _) = t.owner().post("/api/admin/cache/clear", None).await;

    assert_eq!(status, StatusCode::OK);
    assert!(!clips.join("m1.h264.mp4").exists());
    assert_eq!(kroma_db::pipeline::counts(&t.state.db, "preview").unwrap().0, 1);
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

    let m = t.member("reset-member").1;
    let (status, _) = t
        .signed_in(&m)
        .post("/api/admin/cache/reset-metadata", None)
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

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

    let (status, view) = t.owner().get("/api/admin/settings?view=transcoder").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(view["view"], json!("transcoder"));
}
