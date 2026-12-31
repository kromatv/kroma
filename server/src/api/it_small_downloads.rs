use std::time::{Duration, Instant};

use axum::http::StatusCode;
use kroma_testing::alone;
use serde_json::{json, Value};

use crate::api::test_support::{
    demo_item_id, demo_library_ids, grant_libraries, seed_playable_item, test_app, TestApp,
};
use crate::db::{self, small_downloads};
use crate::model::flags::{Audience, Flag};
use crate::services::flags;
use crate::services::jobs::now_ms;

mod shrunk;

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
    prepared_for(t, item, "size=small").await
}

async fn prepared_for(t: &TestApp, item: &str, query: &str) -> Value {
    let uri = format!("/api/items/{item}/download/prepare?{query}");
    let (status, body) = t.owner().post(&uri, None).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    body
}

async fn settled(t: &TestApp, item: &str) -> Value {
    settled_for(t, item, "size=small").await
}

async fn settled_for(t: &TestApp, item: &str, query: &str) -> Value {
    let deadline = Instant::now() + Duration::from_secs(60);
    loop {
        let body = prepared_for(t, item, query).await;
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
async fn a_title_outside_the_grant_is_neither_offered_nor_made_smaller_and_is_given_up() {
    let t = test_app();
    let (viewer_id, limited) = t.member("viewer");
    grant_libraries(&t.state, &viewer_id, &[demo_library_ids().0]);
    let viewer = t.signed_in(&limited);

    let uri = format!("/api/items/{}/download", demo_item_id("Islands"));
    let (offer, _) = viewer.get(&format!("{uri}/small")).await;
    let (asked, _) = viewer
        .post(&format!("{uri}/prepare?size=small"), None)
        .await;
    let (given_up, _) = viewer.delete(&format!("{uri}/small")).await;

    assert_eq!([offer, asked], [StatusCode::NOT_FOUND; 2]);
    assert_eq!(given_up, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn a_title_the_server_failed_to_make_smaller_is_refused() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Heat", b"not a film");
    measured(&t, &item, 4, false);

    let answer = settled(&t, &item).await;

    assert_eq!(answer, json!({ "status": "refused" }));
}

fn has_run_as_on_an_intel_chip(test: &str) -> bool {
    let Some(mut again) = alone(&format!("api::it_small_downloads::{test}")) else {
        return false;
    };
    let ran = again.env("KROMA_HWACCEL", "vaapi").status().unwrap();
    assert!(ran.success());
    true
}

fn has_a_video_chip() -> bool {
    kroma_media::hls::Light::choose((128, 72), |codec| codec == "h264").is_some()
}

#[tokio::test]
async fn a_film_is_made_light_at_once_by_the_video_chip_and_leaves_nothing_behind() {
    if !has_a_video_chip() {
        return;
    }
    let t = test_app();
    flags::choose(&t.state, Flag::LightDownloads, &Audience::Everyone);
    let item = playable(&t);
    let query = "size=small&video=h264";
    let uri = format!("/api/items/{item}/download");

    let (early, _) = t.owner().get(&format!("{uri}?{query}")).await;
    let watched = kroma_media::ffmpeg_gate::reserve();
    let first = prepared_for(&t, &item, query).await;
    let (held, _) = t.owner().get(&format!("{uri}?{query}")).await;
    drop(watched);
    let made = settled_for(&t, &item, query).await;
    let kept = codecs(&t);
    let (gone, _) = t.owner().delete(&format!("{uri}/prepare?{query}")).await;
    let shelf = std::fs::read_dir(t.state.config.data_dir.join("offline")).unwrap();
    let left = shelf.filter_map(|entry| Some(entry.ok()?.path()));

    assert_eq!([early, held], [StatusCode::SERVICE_UNAVAILABLE; 2]);
    assert_eq!(first["status"], "preparing", "{first}");
    assert_eq!(made["status"], "ready", "{made}");
    assert_eq!(
        [&made["picture"], &made["weighs"]],
        [&json!("h264"), &json!(1_096_000)]
    );
    assert_eq!(kept, ["h264", "aac"]);
    assert_eq!(gone, StatusCode::NO_CONTENT);
    assert_eq!(
        left.filter(|path| path.extension().is_some_and(|ext| ext == "mp4"))
            .count(),
        0
    );
}

#[tokio::test]
async fn a_long_film_is_offered_light_right_away_at_what_it_would_weigh() {
    if has_run_as_on_an_intel_chip("a_long_film_is_offered_light_right_away_at_what_it_would_weigh")
    {
        return;
    }
    let t = test_app();
    flags::choose(&t.state, Flag::LightDownloads, &Audience::Everyone);
    let item = two_hours_weighing(&t, 8 << 30);

    let uri = format!("/api/items/{item}/download/small?video=h264");
    let (_, offer) = t.owner().get(&uri).await;
    let watched = kroma_media::ffmpeg_gate::reserve();
    let (_, while_watched) = t.owner().get(&uri).await;
    drop(watched);

    assert_eq!(
        [offer, while_watched],
        [
            json!({ "offered": true, "bytes": 1_972_800_000, "now": true }),
            json!({ "offered": true, "bytes": 1_972_800_000 }),
        ]
    );
}

#[tokio::test]
async fn a_light_film_the_chip_cannot_make_is_refused() {
    if has_run_as_on_an_intel_chip("a_light_film_the_chip_cannot_make_is_refused") {
        return;
    }
    let t = test_app();
    flags::choose(&t.state, Flag::LightDownloads, &Audience::Everyone);
    let item = seed_playable_item(&t.state, "Heat", b"not a film");
    measured(&t, &item, 4, false);

    let query = "size=small&video=h264";
    let (early, _) = t
        .owner()
        .get(&format!("/api/items/{item}/download?{query}"))
        .await;
    let answer = settled_for(&t, &item, query).await;

    assert_eq!(early, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(answer["status"], "refused", "{answer}");
}

#[tokio::test]
async fn whoever_has_light_downloads_off_or_plays_no_codec_of_the_chip_waits_as_before() {
    let t = test_app();
    t.state.presence.seen(now_ms());
    let item = playable(&t);

    let off = prepared_for(&t, &item, "size=small&video=hevc,h264").await;
    flags::choose(&t.state, Flag::LightDownloads, &Audience::Everyone);
    let on = prepared_for(&t, &item, "size=small&video=vp9").await;
    let unnamed = prepared(&t, &item).await;
    t.state.jobs.interrupt_all();

    let waiting = json!({ "status": "waiting", "progress": null });
    assert_eq!(
        [off, on, unnamed],
        [waiting.clone(), waiting.clone(), waiting]
    );
}

#[tokio::test]
async fn a_title_in_hdr_is_not_made_light_either() {
    let t = test_app();
    flags::choose(&t.state, Flag::LightDownloads, &Audience::Everyone);
    let item = two_hours_weighing(&t, 8 << 30);
    measured(&t, &item, 7200, true);

    let uri = format!("/api/items/{item}/download/small?video=hevc,h264");
    let (_, offer) = t.owner().get(&uri).await;
    let answer = prepared_for(&t, &item, "size=small&video=hevc,h264").await;

    assert_eq!(offer, json!({ "offered": false }));
    assert_eq!(answer, json!({ "status": "refused" }));
}
