use std::time::{Duration, Instant};

use axum::http::StatusCode;
use kroma_testing::alone;
use serde_json::Value;

use crate::api::test_support::{
    demo_item_id, demo_library_ids, grant_libraries, opened, seed_playable_item, test_app, TestApp,
};
use crate::model::flags::{Audience, Flag};
use crate::services::flags;

mod lanes;

const SRT: &[u8] = b"1\n00:00:00,200 --> 00:00:01,500\nBonjour\n";

fn clip(audio_tracks: usize) -> Vec<u8> {
    clip_with(audio_tracks, 0)
}

pub(in crate::api) fn clip_with(audio_tracks: usize, subtitles: usize) -> Vec<u8> {
    let dir = kroma_testing::temp_dir("offline-download-clip");
    let path = dir.path().join("clip.mkv");
    let srt = dir.path().join("own.srt");
    std::fs::write(&srt, SRT).expect("write the clip's subtitle");
    let mut cmd = std::process::Command::new("ffmpeg");
    cmd.args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_media::input::generated(
            "testsrc=size=64x48:rate=25:duration=2",
        ));
    for _ in 0..audio_tracks.max(1) {
        cmd.args(kroma_media::input::generated(
            "sine=frequency=440:duration=2",
        ));
    }
    for _ in 0..subtitles {
        cmd.args(kroma_media::input::file(&srt));
    }
    for input in 0..=audio_tracks.max(1) + subtitles {
        cmd.arg("-map").arg(input.to_string());
    }
    let status = cmd
        .args(["-c:v", "libx264", "-c:a", "aac", "-c:s", "srt", "-shortest"])
        .arg(&path)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write the fixture clip");
    std::fs::read(path).expect("read the clip")
}

async fn playable(t: &TestApp) -> String {
    let stand_in = seed_playable_item(&t.state, "Heat", b"");
    let (_, item) = t.owner().get(&format!("/api/items/{stand_in}")).await;
    let tracks = item["audioTracks"].as_array().map_or(0, Vec::len);
    seed_playable_item(&t.state, "Heat", &clip(tracks))
}

async fn prepared(t: &TestApp, item: &str) -> Value {
    prepared_with(t, item, "video=h264").await
}

async fn prepared_with(t: &TestApp, item: &str, query: &str) -> Value {
    let uri = format!("/api/items/{item}/download/prepare?{query}");
    let deadline = Instant::now() + Duration::from_secs(60);
    loop {
        let (status, body) = t.owner().post(&uri, None).await;
        assert_eq!(status, StatusCode::OK, "{body}");
        if body["status"] != "preparing" || Instant::now() > deadline {
            return body;
        }
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
}

#[tokio::test]
async fn a_prepared_download_is_served_with_a_length_and_resumes_from_its_etag() {
    let t = test_app();
    let item = playable(&t).await;

    let made = prepared(&t, &item).await;
    let uri = format!("/api/items/{item}/download?video=h264");
    let (status, whole, _) = t.owner().get_with(&uri, &[]).await;
    let etag = whole[axum::http::header::ETAG].to_str().unwrap().to_owned();
    let (resumed, part, _) = t
        .owner()
        .get_with(&uri, &[("range", "bytes=10-"), ("if-range", &etag)])
        .await;
    let past_the_end = [("range", "bytes=99999999-")];
    let (refused, nameless, _) = t.owner().get_with(&uri, &past_the_end).await;

    assert_eq!(made["status"], "ready", "{made}");
    let bytes = made["bytes"].as_u64().expect("a length");
    assert_eq!(status, StatusCode::OK);
    assert_eq!(whole["content-length"], bytes.to_string().as_str());
    assert!(whole["content-disposition"]
        .to_str()
        .unwrap()
        .contains("Heat.mp4"));
    assert_eq!(resumed, StatusCode::PARTIAL_CONTENT);
    assert_eq!(
        part["content-range"],
        format!("bytes 10-{}/{bytes}", bytes - 1).as_str()
    );
    assert_eq!(refused, StatusCode::RANGE_NOT_SATISFIABLE);
    assert!(!nameless.contains_key("content-disposition"));
}

fn with_an_ffmpeg_that_waits(dir: &std::path::Path) -> std::ffi::OsString {
    use std::os::unix::fs::PermissionsExt;
    let program = dir.join("ffmpeg");
    let script = "#!/bin/sh\nfor out; do :; done\n\
        case $out in *.mp4) head -c 6000000 /dev/zero > \"$out\"\n\
        until [ -e \"${0%/*}/end\" ]; do sleep 0.05; done;; esac\n";
    std::fs::write(&program, script).unwrap();
    std::fs::set_permissions(&program, std::fs::Permissions::from_mode(0o700)).unwrap();
    let path = std::env::var_os("PATH").unwrap_or_default();
    std::env::join_paths(std::iter::once(dir.to_owned()).chain(std::env::split_paths(&path)))
        .unwrap()
}

async fn let_that_ffmpeg_end() {
    let path = std::env::var_os("PATH").unwrap();
    let dir = std::env::split_paths(&path).next().unwrap();
    tokio::time::sleep(Duration::from_millis(300)).await;
    tokio::fs::write(dir.join("end"), "").await.unwrap();
}

async fn followable(t: &TestApp, item: &str, choice: &str) {
    let begin = format!("/api/items/{item}/download/prepare?{choice}");
    while t.owner().post(&begin, None).await.1["follow"] != true {
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
}

#[tokio::test]
async fn a_transfer_that_breaks_while_its_file_is_made_goes_on_in_the_finished_one() {
    let test = "a_transfer_that_breaks_while_its_file_is_made_goes_on_in_the_finished_one";
    if let Some(mut again) = alone(&format!("api::it_offline_downloads::{test}")) {
        let dir = kroma_testing::temp_dir("offline-slow-ffmpeg");
        let path = with_an_ffmpeg_that_waits(dir.path());
        assert!(again.env("PATH", path).status().unwrap().success());
        return;
    }
    let t = test_app();
    let item = seed_playable_item(&t.state, "Heat", b"a film");
    let uri = format!("/api/items/{item}/download?video=h264");
    followable(&t, &item, "video=h264").await;

    let first = opened(&t.app, &uri, Some(&t.token), &[]).await;
    let sent = first.headers().clone();
    drop(first);
    let held = sent["etag"].to_str().unwrap();
    let asked = [("range", "bytes=1000-"), ("if-range", held)];
    let (resumed, ()) = tokio::join!(
        opened(&t.app, &uri, Some(&t.token), &asked),
        let_that_ffmpeg_end()
    );

    assert!(sent.get("content-length").is_none());
    assert_eq!(sent["accept-ranges"], "bytes");
    assert_eq!(resumed.status(), StatusCode::PARTIAL_CONTENT);
    let range = "bytes 1000-5999999/6000000";
    assert_eq!(resumed.headers()["content-range"], range);
    assert_eq!(resumed.headers()["etag"], held);
}

#[tokio::test]
async fn a_download_the_phone_has_is_deleted_and_no_other() {
    let t = test_app();
    let item = playable(&t).await;
    prepared_with(&t, &item, "video=h264").await;
    prepared_with(&t, &item, "video=h264&audio=0").await;
    let uri = format!("/api/items/{item}/download/prepare?video=h264&audio=0");
    let before = shelf(&t).len();

    let first = t.owner().delete(&uri).await;
    let left = shelf(&t).len();
    let again = t.owner().delete(&uri).await;

    assert_eq!((before, left), (2, 1));
    assert_eq!(first.0, StatusCode::NO_CONTENT);
    assert_eq!(again.0, StatusCode::NO_CONTENT);
    assert_eq!(shelf(&t).len(), 1);
}

#[tokio::test]
async fn a_title_outside_the_grant_keeps_its_prepared_file() {
    let t = test_app();
    let item = playable(&t).await;
    prepared(&t, &item).await;
    let (viewer_id, viewer) = t.member("viewer");
    grant_libraries(&t.state, &viewer_id, &[]);

    let (status, _) = t
        .signed_in(&viewer)
        .delete(&format!("/api/items/{item}/download/prepare?video=h264"))
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(shelf(&t).len(), 1);
}

fn streams(path: &std::path::Path, kind: &str, entries: &str) -> Vec<String> {
    let out = std::process::Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", kind])
        .args(["-show_entries", entries, "-of", "csv=p=0"])
        .args(kroma_media::input::file(path))
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .map(str::to_owned)
        .collect()
}

fn shelf(t: &TestApp) -> Vec<std::path::PathBuf> {
    let shelf = std::fs::read_dir(t.state.config.data_dir.join("offline")).expect("the shelf");
    shelf
        .filter_map(Result::ok)
        .map(|entry| entry.path())
        .filter(|path| path.extension().is_some_and(|ext| ext == "mp4"))
        .collect()
}

fn made_ahead(t: &TestApp) -> Vec<usize> {
    let mut counts: Vec<usize> = shelf(t)
        .iter()
        .map(|path| streams(path, "a", "stream=index").len())
        .collect();
    counts.sort_unstable();
    counts
}

#[tokio::test]
async fn a_download_keeps_only_the_audio_tracks_it_names() {
    let t = test_app();
    let item = playable(&t).await;
    let (_, title) = t.owner().get(&format!("/api/items/{item}")).await;
    let tracks = title["audioTracks"].as_array().map_or(0, Vec::len);
    let first = title["audioTracks"][0]["index"].as_u64().unwrap_or(0);

    let every = prepared_with(&t, &item, "video=h264").await;
    let one = prepared_with(&t, &item, &format!("video=h264&audio={first}")).await;

    assert!(tracks > 1, "the stand-in title has one audio track");
    assert_eq!(every["status"], "ready", "{every}");
    assert_eq!(one["status"], "ready", "{one}");
    assert_eq!(one["audio"], serde_json::json!([first]));
    assert!(every.get("audio").is_none(), "{every}");
    assert_eq!(made_ahead(&t), [1, tracks]);
}

#[tokio::test]
async fn a_download_nothing_made_ahead_streams_as_it_is_remuxed() {
    let t = test_app();
    let item = playable(&t).await;

    let (status, headers, _) = t
        .owner()
        .get_with(&format!("/api/items/{item}/download?video=h264"), &[])
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers["content-type"], "video/mp4");
    assert!(headers.get("content-length").is_none());
    assert!(headers.get("etag").is_none());
}

#[tokio::test]
async fn a_device_that_cannot_remux_a_download_leaves_it_to_the_cpu() {
    let test = "a_device_that_cannot_remux_a_download_leaves_it_to_the_cpu";
    if let Some(mut again) = alone(&format!("api::it_offline_downloads::{test}")) {
        let ran = again.env("KROMA_HWACCEL", "vaapi").status().unwrap();
        assert!(ran.success());
        return;
    }
    let t = test_app();
    let item = playable(&t).await;
    let slots = t.state.downloads.streamed.available_permits();

    let (status, body) = t
        .owner()
        .get(&format!("/api/items/{item}/download?video=h264"))
        .await;

    assert_eq!(status, StatusCode::OK, "{body}");
    while t.state.downloads.streamed.available_permits() < slots {
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
}

#[tokio::test]
async fn a_title_that_cannot_be_made_ahead_is_left_to_the_streamed_download() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Heat", b"not a film");

    let made = prepared(&t, &item).await;
    let (status, _) = t
        .owner()
        .get(&format!("/api/items/{item}/download?video=h264"))
        .await;

    assert_eq!(made, serde_json::json!({ "status": "stream" }));
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn a_streamed_download_waits_its_turn_while_every_slot_is_taken() {
    let t = test_app();
    let item = playable(&t).await;
    let streamed = t.state.downloads.streamed.clone();
    let slots = u32::try_from(streamed.available_permits()).unwrap();
    let _held = streamed.acquire_many_owned(slots).await.unwrap();

    let (status, body) = t
        .owner()
        .get(&format!("/api/items/{item}/download?video=h264"))
        .await;

    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE, "{body}");
}

#[tokio::test]
async fn a_title_whose_file_went_away_cannot_be_prepared() {
    let t = test_app();
    let item = seed_playable_item(&t.state, "Heat", b"bytes");
    std::fs::remove_file(t.state.config.data_dir.join("Heat.mp4")).unwrap();

    let (status, body) = t
        .owner()
        .post(&format!("/api/items/{item}/download/prepare"), None)
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
}

#[tokio::test]
async fn a_title_outside_the_grant_cannot_be_prepared() {
    let t = test_app();
    let (viewer_id, viewer) = t.member("viewer");
    grant_libraries(&t.state, &viewer_id, &[demo_library_ids().0]);

    let (status, _) = t
        .signed_in(&viewer)
        .post(
            &format!("/api/items/{}/download/prepare", demo_item_id("Islands")),
            None,
        )
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_download_carries_its_own_text_subtitles_then_the_file_beside_it_as_tracks() {
    let t = test_app();
    std::fs::write(t.state.config.data_dir.join("Heat.fr.srt"), SRT).unwrap();
    let stand_in = seed_playable_item(&t.state, "Heat", b"");
    let (_, title) = t.owner().get(&format!("/api/items/{stand_in}")).await;
    let audio = title["audioTracks"].as_array().map_or(0, Vec::len);
    let listed = title["subtitles"].as_array().cloned().unwrap_or_default();
    let own = listed.len() - 1;
    let own_text = listed[..own]
        .iter()
        .filter(|track| {
            kroma_media::subtitles::is_text_codec(track["codec"].as_str().unwrap_or(""))
        })
        .count();
    let item = seed_playable_item(&t.state, "Heat", &clip_with(audio, own));

    let made = prepared(&t, &item).await;

    assert_eq!(made["status"], "ready", "{made}");
    let made = shelf(&t);
    let tracks = streams(&made[0], "s", "stream=codec_name:stream_tags=language");
    assert_eq!(tracks.len(), own_text + 1, "{tracks:?}");
    assert_eq!(tracks.last().map(String::as_str), Some("mov_text,fre"));
}

#[tokio::test]
async fn a_film_the_server_reads_itself_is_sent_whole_with_nothing_made_ahead() {
    let t = test_app();
    flags::choose(&t.state, Flag::Kv1, &Audience::Everyone);
    let stand_in = seed_playable_item(&t.state, "Heat", b"");
    let (_, title) = t.owner().get(&format!("/api/items/{stand_in}")).await;
    let count = |tracks: &Value| tracks.as_array().map_or(0, Vec::len);
    let clip = clip_with(count(&title["audioTracks"]), count(&title["subtitles"]));
    let item = seed_playable_item(&t.state, "Heat", &clip);
    let copied = "copy=aac,ac3,eac3&audio=1";

    let made = prepared_with(&t, &item, copied).await;
    let uri = format!("/api/items/{item}/download?{copied}");
    let answer = opened(&t.app, &uri, Some(&t.token), &[]).await;
    let headers = answer.headers().clone();
    let body = axum::body::to_bytes(answer.into_body(), usize::MAX).await.unwrap();

    assert_eq!(made["status"], "ready", "{made}");
    assert_eq!(made["bytes"], body.len());
    assert_eq!(headers["content-length"], body.len().to_string().as_str());
    assert!(headers.contains_key("etag") && headers["accept-ranges"] == "bytes");
    assert!(shelf(&t).is_empty());
    let kept = t.state.config.data_dir.join("kept.mp4");
    std::fs::write(&kept, body).unwrap();
    assert_eq!(streams(&kept, "v", "stream=codec_name"), ["h264"]);
    assert_eq!(streams(&kept, "a", "stream=codec_name"), ["aac"]);
}
