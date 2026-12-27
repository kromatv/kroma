use std::time::{Duration, Instant};

use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{
    demo_item_id, demo_library_ids, grant_libraries, seed_playable_item, test_app, TestApp,
};
use crate::db::{self, small_downloads};
use crate::services::jobs::now_ms;

fn clip() -> Vec<u8> {
    let dir = kroma_testing::temp_dir("small-download-clip");
    let path = dir.path().join("clip.mkv");
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_media::input::generated(
            "testsrc=size=128x72:rate=5:duration=4",
        ))
        .args(kroma_media::input::generated(
            "sine=frequency=440:duration=4",
        ))
        .args(["-c:v", "libx264", "-c:a", "ac3"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture clip");
    std::fs::read(path).expect("read the clip")
}

fn measured(t: &TestApp, item: &str, seconds: i64, hdr: bool) {
    let track = r#"[{"index":0,"codec":"ac3","default":true}]"#;
    t.state
        .db
        .execute(
            "UPDATE files SET probed = 1, duration_ms = ?2, v_codec = 'h264', v_width = 128, \
         v_height = 72, v_hdr = ?3, a_codec = 'ac3', audio_tracks = ?4, subtitles = '[]' \
         WHERE item_id = ?1",
            rusqlite::params![item, seconds * 1000, hdr, track],
        )
        .unwrap();
}

fn playable(t: &TestApp) -> String {
    let item = seed_playable_item(&t.state, "Heat", &clip());
    measured(t, &item, 4, false);
    item
}

fn two_hours_weighing(t: &TestApp, bytes: u64) -> String {
    let item = seed_playable_item(&t.state, "Heat", b"");
    measured(t, &item, 7200, false);
    let path = db::get_item(&t.state.db, &item).unwrap().unwrap().abs_path;
    let file = std::fs::File::options().write(true).open(path.unwrap());
    file.unwrap().set_len(bytes).unwrap();
    item
}

async fn prepared(t: &TestApp, item: &str) -> Value {
    let uri = format!("/api/items/{item}/download/prepare?size=small");
    let (status, body) = t.owner().post(&uri, None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    body
}

async fn settled(t: &TestApp, item: &str) -> Value {
    let deadline = Instant::now() + Duration::from_secs(60);
    loop {
        let body = prepared(t, item).await;
        let pending = body["status"] == "waiting" || body["status"] == "preparing";
        if !pending || Instant::now() > deadline {
            return body;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
}

fn codecs(t: &TestApp) -> Vec<String> {
    let shelf = std::fs::read_dir(t.state.config.data_dir.join("offline")).expect("the shelf");
    let made = shelf
        .filter_map(|entry| Some(entry.ok()?.path()))
        .find(|path| path.extension().is_some_and(|ext| ext == "mp4"));
    let out = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-show_entries", "stream=codec_name"])
        .args(["-of", "csv=p=0"])
        .args(kroma_media::input::file(made.expect("a finished download")))
        .output()
        .expect("run ffprobe");
    let listed = String::from_utf8_lossy(&out.stdout);
    listed.lines().map(str::to_owned).collect()
}

#[tokio::test]
async fn a_smaller_download_is_made_in_av1_with_its_sound_in_aac() {
    let t = test_app();
    let item = playable(&t);
    let uri = format!("/api/items/{item}/download?size=small");
    let (early, _) = t.owner().get(&uri).await;

    let first = prepared(&t, &item).await;
    let made = settled(&t, &item).await;

    assert_eq!(early, StatusCode::NOT_FOUND);
    assert_eq!(first["status"], "waiting", "{first}");
    assert_eq!(made["status"], "ready", "{made}");
    assert_eq!(codecs(&t), ["av1", "aac"]);
}

#[tokio::test]
async fn a_viewer_who_gives_up_waits_no_longer() {
    let t = test_app();
    let item = playable(&t);
    t.state.presence.seen(now_ms());
    let waiting = prepared(&t, &item).await;
    let uri = format!("/api/items/{item}/download/small");

    let (status, _) = t.owner().delete(&uri).await;
    t.state.jobs.interrupt_all();

    assert_eq!(waiting, json!({ "status": "waiting", "progress": null }));
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert!(!small_downloads::is_wanted(&t.state.db, &item).unwrap());
}

#[tokio::test]
async fn a_title_in_hdr_is_neither_offered_nor_made_smaller() {
    let t = test_app();
    let item = two_hours_weighing(&t, 8 << 30);
    measured(&t, &item, 7200, true);

    let uri = format!("/api/items/{item}/download/small");
    let (_, offer) = t.owner().get(&uri).await;
    let answer = prepared(&t, &item).await;

    assert_eq!(offer, json!({ "offered": false }));
    assert_eq!(answer, json!({ "status": "refused" }));
    assert!(!small_downloads::is_wanted(&t.state.db, &item).unwrap());
}

#[tokio::test]
async fn a_long_heavy_title_is_offered_at_what_it_would_weigh() {
    let t = test_app();
    let item = two_hours_weighing(&t, 8 << 30);

    let uri = format!("/api/items/{item}/download/small");
    let (status, offer) = t.owner().get(&uri).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(offer, json!({ "offered": true, "bytes": 1_224_000_000 }));
}

#[tokio::test]
async fn a_title_outside_the_grant_is_neither_offered_nor_made_smaller() {
    let t = test_app();
    let (viewer_id, limited) = t.member("viewer");
    grant_libraries(&t.state, &viewer_id, &[demo_library_ids().0]);

    let uri = format!("/api/items/{}/download", demo_item_id("Islands"));
    let (offer, _) = t.signed_in(&limited).get(&format!("{uri}/small")).await;
    let asked = format!("{uri}/prepare?size=small");
    let (asked, _) = t.signed_in(&limited).post(&asked, None).await;

    assert_eq!([offer, asked], [StatusCode::NOT_FOUND; 2]);
}

#[tokio::test]
async fn a_title_the_server_failed_to_make_smaller_is_refused() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Heat", b"not a film");
    measured(&t, &item, 4, false);

    let answer = settled(&t, &item).await;

    assert_eq!(answer, json!({ "status": "refused" }));
}
