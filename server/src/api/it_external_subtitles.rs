mod embedded;
mod pictures;

use std::path::Path;
use std::time::Duration;

use axum::http::StatusCode;

use crate::infra::subtitles::cache_path;

use crate::api::test_support::{media_ticket_for, seed_playable_item, test_app, TestApp, FILM};

// `\xE9` is é in Windows-1252, and not valid UTF-8.
const CP1252_SRT: &[u8] = b"1\n00:00:01,000 --> 00:00:04,000\nIl \xE9tait d\xE9j\xE0 l\xE0\n\n2\n00:00:05,000 --> 00:00:08,000\nNa\xEFvement\n";

fn beside(t: &TestApp, name: &str, body: &[u8]) {
    let path = t.state.config.data_dir.join(name);
    std::fs::write(path, body).expect("write a subtitle file beside the film");
}

async fn appears(path: &Path) -> bool {
    for _ in 0..200 {
        if path.is_file() {
            return true;
        }
        tokio::time::sleep(Duration::from_millis(50)).await;
    }
    false
}

fn language_at(subtitles: &serde_json::Value, language: &str) -> usize {
    subtitles
        .as_array()
        .expect("a subtitle list")
        .iter()
        .position(|track| track["language"] == language)
        .expect("a track in that language")
}

#[tokio::test]
async fn a_subtitle_file_beside_a_film_is_offered_after_the_tracks_inside_it() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Sidecar", FILM);
    beside(&t, "Sidecar.fr.forced.srt", CP1252_SRT);

    let (status, body) = t.owner().get(&format!("/api/items/{item}")).await;

    assert_eq!(status, StatusCode::OK);
    let external = language_at(&body["subtitles"], "fr");
    assert!(external > 0, "the file's own tracks come first");
    assert_eq!(body["subtitles"][external]["codec"], "subrip");
    assert_eq!(body["subtitles"][external]["title"], "Forced");
    assert_eq!(body["subtitles"][external]["forced"], true);
}

#[tokio::test]
async fn a_picture_subtitle_beside_a_film_is_never_offered() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Bitmap", FILM);
    beside(&t, "Bitmap.fr.sub", CP1252_SRT);
    beside(&t, "Bitmap.fr.idx", CP1252_SRT);

    let (_, body) = t.owner().get(&format!("/api/items/{item}")).await;

    let offered = body["subtitles"].as_array().expect("a subtitle list");
    assert!(offered.iter().all(|track| track["language"] != "fr"));
}

#[tokio::test]
async fn the_index_past_a_files_own_tracks_answers_the_file_beside_it_as_webvtt() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Accents", FILM);
    beside(&t, "Accents.fr.srt", CP1252_SRT);
    let ticket = media_ticket_for(&t.state, &t.token);
    let (_, body) = t.owner().get(&format!("/api/items/{item}")).await;
    let external = language_at(&body["subtitles"], "fr");

    let (status, cues) = t
        .signed_out()
        .text(
            "GET",
            &format!("/api/items/{item}/subtitles/{external}.vtt?t={ticket}"),
            None,
        )
        .await;

    assert_eq!(status, StatusCode::OK);
    assert!(cues.starts_with("WEBVTT"), "{cues}");
    assert!(cues.contains("Il était déjà là"), "{cues}");
    assert!(cues.contains("Naïvement"), "{cues}");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn opening_a_film_converts_the_files_beside_it_before_one_is_chosen() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Ahead", FILM);
    beside(&t, "Ahead.fr.srt", CP1252_SRT);
    let data_dir = &t.state.config.data_dir;
    let file = data_dir.join("Ahead.fr.srt");
    let ready = cache_path(data_dir, &file.to_string_lossy(), 0);

    let (status, _) = t.owner().get(&format!("/api/items/{item}")).await;

    assert_eq!(status, StatusCode::OK);
    assert!(appears(&ready).await, "converted with nobody asking for it");
}

#[tokio::test]
async fn an_index_naming_neither_a_track_nor_a_file_beside_one_is_not_found() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Nothing", FILM);
    let ticket = media_ticket_for(&t.state, &t.token);

    let (status, _) = t
        .owner()
        .get(&format!("/api/items/{item}/subtitles/9.vtt?t={ticket}"))
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn native_subtitles_keep_the_ticket_and_source_clock() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Native", FILM);
    beside(&t, "Native.fr.srt", CP1252_SRT);
    let ticket = media_ticket_for(&t.state, &t.token);
    let (_, body) = t.owner().get(&format!("/api/items/{item}")).await;
    let external = language_at(&body["subtitles"], "fr");
    let base = format!("/api/items/{item}/subtitles/{external}/600");
    let (status, playlist) = t
        .signed_out()
        .text("GET", &format!("{base}/index.m3u8?t={ticket}"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(playlist.contains(&format!("cues.vtt?t={ticket}")));
    let (status, cues) = t
        .signed_out()
        .text("GET", &format!("{base}/cues.vtt?t={ticket}"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(cues.contains("X-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0"));
    assert!(cues.contains("Il était déjà là"));
    let (status, _) = t
        .signed_out()
        .text("GET", &format!("{base}/cues.vtt"), None)
        .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_stretch_of_a_native_subtitle_holds_the_cues_shown_in_it() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Native", FILM);
    beside(&t, "Native.fr.srt", CP1252_SRT);
    let ticket = media_ticket_for(&t.state, &t.token);
    let (_, body) = t.owner().get(&format!("/api/items/{item}")).await;
    let external = language_at(&body["subtitles"], "fr");
    let cues = async |stretch: &str| {
        let uri = format!("/api/items/{item}/subtitles/{external}/600/{stretch}.vtt?t={ticket}");
        t.signed_out().text("GET", &uri, None).await.1
    };

    let (shown, past) = (cues("0-0-600000").await, cues("0-600000-606000").await);

    assert!(shown.contains("Il était déjà là"), "{shown}");
    assert_eq!(past, "WEBVTT");
}

#[tokio::test]
async fn a_generated_native_track_is_scoped_to_its_item() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Generated", FILM);
    let other = crate::api::test_support::demo_item_id("The Matrix");
    let path = t.state.config.data_dir.join("native-generated.vtt");
    std::fs::write(&path, "WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nHello\n").unwrap();
    crate::db::insert_downloaded_sub(
        &t.state.db,
        &crate::db::DownloadedSub {
            id: "native_test".into(),
            item_id: item.clone(),
            language: Some("en".into()),
            label: "English".into(),
            provider: "whisper".into(),
            path: path.to_string_lossy().into(),
        },
    )
    .unwrap();
    let ticket = media_ticket_for(&t.state, &t.token);
    let uri = |id: &str| format!("/api/items/{id}/subtitles/g:native_test/600/cues.vtt?t={ticket}");
    let (status, body) = t.signed_out().text("GET", &uri(&item), None).await;
    assert_eq!(status, StatusCode::OK);
    assert!(body.contains("Hello"));
    let (status, _) = t.signed_out().text("GET", &uri(&other), None).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_native_rendition_that_makes_no_sense_is_refused() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Native", FILM);
    let base = format!("/api/items/{item}/subtitles");
    let answer = async |path: &str| {
        let (status, body) = t.owner().get(path).await;
        (
            status,
            body["error"].as_str().unwrap_or_default().to_string(),
        )
    };

    let no_length = answer(&format!("{base}/0/0/index.m3u8")).await;
    let no_track = answer(&format!("{base}/french/600/index.m3u8")).await;
    let no_file = answer(&format!("{base}/0/600/other.vtt")).await;
    let no_cues = answer(&format!("{base}/99/600/cues.vtt")).await;

    let refused = (
        StatusCode::BAD_REQUEST,
        "invalid subtitle rendition".to_string(),
    );
    assert_eq!(no_length, refused);
    assert_eq!(no_track, refused);
    assert_eq!(
        no_file,
        (
            StatusCode::NOT_FOUND,
            "subtitle rendition not found".to_string()
        )
    );
    assert_eq!(no_cues.0, StatusCode::NOT_FOUND);
}
