use axum::http::StatusCode;
use kroma_testing::alone;
use serde_json::json;

use super::{codecs, has_run_as_on_an_intel_chip, prepared_for, settled_for};
use crate::api::test_support::{seed_playable_item, test_app, TestApp};
use crate::model::flags::{Audience, Flag};
use crate::services::flags;
use crate::services::jobs::now_ms;

const QUERY: &str = "size=small&video=hevc,h264";
const SECONDS: i64 = 125;
const MADE: &str =
    "api::it_small_downloads::shrunk::an_h265_film_is_offered_and_made_smaller_at_once";

fn film() -> Vec<u8> {
    let dir = kroma_testing::temp_dir("shrunk-download-film");
    let path = dir.path().join("film.mp4");
    let card = format!("testsrc2=size=128x72:rate=4:duration={SECONDS},noise=alls=9:allf=t");
    let tone = format!("sine=frequency=440:duration={SECONDS}");
    let status = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_media::input::generated(&card))
        .args(kroma_media::input::generated(&tone))
        .args(["-c:v", "libx265", "-preset", "ultrafast", "-crf", "20"])
        .args(["-x265-params", "log-level=none:keyint=12"])
        .args(["-pix_fmt", "yuv420p10le", "-tag:v", "hvc1", "-c:a", "ac3"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture film");
    std::fs::read(path).expect("read the film")
}

fn playable(t: &TestApp) -> (String, u64) {
    let film = film();
    let item = seed_playable_item(&t.state, "Heat", &film);
    let track = r#"[{"index":0,"codec":"ac3","default":true}]"#;
    t.state
        .db
        .execute(
            "UPDATE files SET probed = 1, duration_ms = ?2, v_codec = 'hevc', v_width = 128, \
         v_height = 72, v_hdr = 0, a_codec = 'ac3', audio_tracks = ?3, subtitles = '[]' \
         WHERE item_id = ?1",
            rusqlite::params![item, SECONDS * 1000, track],
        )
        .unwrap();
    (item, film.len() as u64)
}

#[tokio::test]
async fn an_h265_film_is_offered_and_made_smaller_at_once() {
    if let Some(mut test) = alone(MADE) {
        assert!(test.status().expect("run the test").success());
        return;
    }
    let t = test_app();
    flags::choose(&t.state, Flag::LightDownloads, &Audience::Everyone);
    let (item, bytes) = playable(&t);
    let uri = format!("/api/items/{item}/download");

    let (_, offer) = t.owner().get(&format!("{uri}/small?video=hevc,h264")).await;
    let (early, _) = t.owner().get(&format!("{uri}?{QUERY}")).await;
    let first = prepared_for(&t, &item, QUERY).await;
    let made = settled_for(&t, &item, QUERY).await;

    assert_eq!(
        offer,
        json!({ "offered": true, "bytes": bytes / 2, "now": true })
    );
    assert_eq!(early, StatusCode::SERVICE_UNAVAILABLE);
    assert_eq!(first["status"], "preparing", "{first}");
    assert_eq!(first["weighs"], bytes / 2);
    assert_eq!(made["status"], "ready", "{made}");
    assert_eq!(made["picture"], "hevc");
    assert_eq!(codecs(&t), ["hevc", "aac"]);
}

#[tokio::test]
async fn a_phone_that_plays_two_codecs_in_one_film_has_a_file_of_its_own() {
    if has_run_as_on_an_intel_chip(
        "shrunk::a_phone_that_plays_two_codecs_in_one_film_has_a_file_of_its_own",
    ) {
        return;
    }
    let t = test_app();
    flags::choose(&t.state, Flag::LightDownloads, &Audience::Everyone);
    let (item, _) = playable(&t);

    let made = settled_for(&t, &item, &format!("{QUERY}&mixed=true")).await;
    let kept = codecs(&t);
    let another = prepared_for(&t, &item, &format!("{QUERY}&mixed=false")).await;

    assert_eq!(made["status"], "ready", "{made}");
    assert_eq!(kept, ["hevc", "aac"]);
    assert_eq!(another["status"], "preparing", "{another}");
}

#[tokio::test]
async fn a_phone_that_plays_no_h265_and_whoever_has_the_flag_off_wait_as_before() {
    let t = test_app();
    t.state.presence.seen(now_ms());
    let (item, _) = playable(&t);

    let off = prepared_for(&t, &item, QUERY).await;
    flags::choose(&t.state, Flag::LightDownloads, &Audience::Everyone);
    let on = prepared_for(&t, &item, "size=small&video=vp9").await;
    t.state.jobs.interrupt_all();

    assert_eq!([&off["status"], &on["status"]], ["waiting"; 2]);
}
