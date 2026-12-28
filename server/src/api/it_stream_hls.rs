use std::sync::Arc;
use std::time::Duration;

use axum::body::Bytes;
use axum::http::{HeaderMap, StatusCode};
use serde_json::json;

use crate::api::test_support::{
    demo_item_id, fetch, media_ticket_for, raw, seed_playable_item, test_app, TestApp,
};

// A Chromecast HD declares one limit for both axes.
const HD_ONLY: &str = "maxw=1920&maxh=1920";

async fn location(t: &TestApp, uri: &str) -> (StatusCode, String) {
    let (status, headers, _) = raw(&t.app, "GET", uri, Some(&t.token), None, &[]).await;
    let location = headers
        .get("location")
        .and_then(|v| v.to_str().ok())
        .unwrap_or_default()
        .to_string();
    (status, location)
}

fn master(id: &str, mode: &str, query: &str) -> String {
    format!("/api/items/{id}/hls/{mode}/0/0/index.m3u8?{query}")
}

#[tokio::test]
async fn a_4k_source_is_redirected_to_a_rung_the_declared_decoder_holds() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049"); // hevc 3840x2160

    let (status, location) = location(&t, &master(&id, "copy", HD_ONLY)).await;

    assert_eq!(status, StatusCode::TEMPORARY_REDIRECT);
    assert_eq!(
        location,
        format!("/api/items/{id}/hls/h264-1080-copy/0/0/index.m3u8")
    );
}

#[tokio::test]
async fn a_scope_frame_that_is_only_too_wide_is_redirected_too() {
    let t = test_app();
    let id = demo_item_id("Sintel"); // av1 4096x1744: under 1920 tall, still too wide

    let (status, location) = location(&t, &master(&id, "copy", HD_ONLY)).await;

    assert_eq!(status, StatusCode::TEMPORARY_REDIRECT);
    assert!(location.contains("h264-1080-copy"), "{location}");
}

#[tokio::test]
async fn both_axes_move_in_one_redirect() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049"); // truehd on track 0, hevc picture

    let uri = master(&id, "copy", &format!("{HD_ONLY}&copy=aac&video=h264"));
    let (status, location) = location(&t, &uri).await;

    assert_eq!(status, StatusCode::TEMPORARY_REDIRECT);
    assert_eq!(
        location,
        format!("/api/items/{id}/hls/h264-1080-aac/0/0/index.m3u8")
    );
}

#[tokio::test]
async fn a_client_that_declares_nothing_is_never_sent_to_a_re_encode() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049");

    let (status, _) = location(&t, &master(&id, "copy", "")).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_picture_the_decoder_already_takes_is_left_alone() {
    let t = test_app();
    let id = demo_item_id("The Matrix"); // h264 1920x1080, inside the ceiling

    let (status, _) = location(&t, &master(&id, "copy", HD_ONLY)).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_mode_nothing_parses_is_refused_before_the_item_is_read() {
    let t = test_app();
    let id = demo_item_id("The Matrix");

    let (status, _) = location(&t, &master(&id, "h264-bogus", "")).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn an_item_that_does_not_exist_is_not_found() {
    let t = test_app();

    let (status, _) = location(&t, &master("deadbeef", "copy", "")).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

fn clip_bytes() -> Vec<u8> {
    let dir = kroma_testing::temp_dir("it-hls-clip");
    std::fs::read(kroma_testing::clip(dir.path())).expect("read the fixture clip")
}

fn child(id: &str, mode: &str, name: &str) -> String {
    format!("/api/items/{id}/hls/{mode}/0/0/{name}")
}

#[tokio::test]
async fn a_file_ffmpeg_can_read_is_remuxed_into_a_playlist_the_player_opens() {
    let t = test_app();
    let id = seed_playable_item(&t.state, "Clip", &clip_bytes());

    let (status, headers, _) = raw(
        &t.app,
        "GET",
        &master(&id, "copy", ""),
        Some(&t.token),
        None,
        &[],
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        headers.get("content-type").unwrap(),
        "application/vnd.apple.mpegurl"
    );
    assert_eq!(headers.get("x-hls-start").unwrap(), "0.000");
}

async fn asked(t: &TestApp, uri: &str) -> (StatusCode, HeaderMap, Bytes) {
    let compressed = [("accept-encoding", "gzip")];
    fetch(&t.app, uri, Some(&t.token), &compressed).await
}

#[tokio::test]
async fn the_playlist_in_parts_lists_names_the_session_answers() {
    let t = test_app();
    let id = seed_playable_item(&t.state, "Clip", &clip_bytes());

    let (status, headers, playlist) = asked(&t, &child(&id, "copy", "parts.m3u8")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers.get("x-hls-start").unwrap(), "0.000");
    let playlist = String::from_utf8(playlist.to_vec()).unwrap();
    for part in ["prelude_00000.m4s", "seg_00002.0of1.rest.m4s"] {
        let listed = playlist.lines().find(|line| line.starts_with(part));
        let part = listed.expect("a part");
        let (status, headers, _) = asked(&t, &child(&id, "copy", part)).await;
        assert_eq!(status, StatusCode::OK, "{part}");
        assert_eq!(headers.get("content-type").unwrap(), "video/iso.segment");
    }
}

#[tokio::test]
async fn the_beginning_names_where_its_playlist_is_asked_for_in_the_mode_it_plays() {
    let t = test_app();
    let id = seed_playable_item(&t.state, "Clip", &clip_bytes());

    let uri = format!("{}?video=none", child(&id, "copy", "parts/first"));
    let (status, headers, body) = asked(&t, &uri).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers.get("content-encoding"), None);
    let length = u32::from_be_bytes(body[..4].try_into().unwrap()) as usize;
    let contents: serde_json::Value = serde_json::from_slice(&body[4..4 + length]).unwrap();
    assert_eq!(
        contents["files"][0]["name"],
        format!("/api/items/{id}/hls/h264-copy/0/0/parts.m3u8")
    );
}

#[tokio::test]
async fn a_beginning_asked_for_ahead_of_play_never_costs_a_re_encode() {
    let t = test_app();
    let id = seed_playable_item(&t.state, "Clip", &clip_bytes());
    let first = child(&id, "copy", "parts/first");

    let (copied, ..) = asked(&t, &format!("{first}?ahead=1")).await;
    let (re_encoded, ..) = asked(&t, &format!("{first}?ahead=1&video=none")).await;

    assert_eq!(copied, StatusCode::OK);
    assert_eq!(re_encoded, StatusCode::SERVICE_UNAVAILABLE);
}

async fn got_ready(t: &TestApp, uri: &str) -> usize {
    let held = Arc::strong_count(&t.state);
    let (status, _, body) = raw(&t.app, "POST", uri, None, None, &[("user-agent", TV)]).await;
    assert_eq!(status, StatusCode::ACCEPTED);
    assert!(body.is_null());
    while Arc::strong_count(&t.state) > held {
        tokio::time::sleep(Duration::from_millis(20)).await;
    }
    t.state.hls.live().await.len()
}

fn ticketed(t: &TestApp, uri: &str) -> String {
    let separator = if uri.contains('?') { '&' } else { '?' };
    format!("{uri}{separator}t={}", media_ticket_for(&t.state, &t.token))
}

#[tokio::test]
async fn a_film_got_ready_before_play_is_the_one_that_is_played() {
    let t = test_app();
    let id = film(&t);
    let playlist = ticketed(&t, &child(&id, "copy", "index.m3u8"));

    let ready = got_ready(&t, &playlist).await;
    let (status, _, played) = asked(&t, &playlist).await;

    assert_eq!(ready, 1);
    assert_eq!(status, StatusCode::OK);
    assert!(String::from_utf8_lossy(&played).contains("seg_00000.m4s"));
    assert_eq!(t.state.hls.live().await.len(), 1);
}

#[tokio::test]
async fn a_film_is_got_ready_in_the_mode_its_player_is_sent_to() {
    let t = test_app();
    let id = film(&t);
    let silent = format!("{}?copy=none", child(&id, "copy", "index.m3u8"));

    let ready = got_ready(&t, &ticketed(&t, &silent)).await;
    let (_, sent_to) = location(&t, &silent).await;
    let (status, ..) = asked(&t, &sent_to).await;

    assert_eq!(ready, 1);
    assert!(sent_to.contains("/aac/"), "{sent_to}");
    assert_eq!(status, StatusCode::OK);
    assert_eq!(t.state.hls.live().await.len(), 1);
}

#[tokio::test]
async fn a_title_without_a_file_has_nothing_to_get_ready() {
    let t = test_app();
    let playlist = child(&demo_item_id("Sintel"), "copy", "index.m3u8");

    let (status, ..) = raw(&t.app, "POST", &playlist, Some(&t.token), None, &[]).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(t.state.hls.live().await.is_empty());
}

const PHONE: &str = "AppleCoreMedia/1.0.0.22A3354 (iPhone; U; CPU OS 18_0 like Mac OS X)";
const TV: &str = "Mozilla/5.0 (X11; Linux armv7l) Chrome/125.0 Safari/537.36 CrKey/1.56.500000";

fn film(t: &TestApp) -> String {
    let dir = kroma_testing::temp_dir("it-hls-film");
    let film = std::fs::read(kroma_testing::film(dir.path())).expect("read the fixture film");
    seed_playable_item(&t.state, "Film", &film)
}

async fn opened_on(t: &TestApp, player: &str, uri: &str) -> String {
    let on_it = [("user-agent", player)];
    let (status, _, playlist) = fetch(&t.app, &ticketed(t, uri), None, &on_it).await;
    assert_eq!(status, StatusCode::OK);
    String::from_utf8(playlist.to_vec()).expect("a playlist")
}

#[tokio::test]
async fn a_tv_and_the_phone_that_cast_to_it_each_keep_the_film_they_opened() {
    let t = test_app();
    let id = film(&t);

    opened_on(&t, PHONE, &child(&id, "copy", "index.m3u8")).await;
    opened_on(&t, TV, &child(&id, "aac", "index.m3u8")).await;

    assert_eq!(t.state.hls.live().await.len(), 2);
}

#[tokio::test]
async fn a_phone_that_asks_for_the_tv_it_casts_to_keeps_its_own_film() {
    let t = test_app();
    let id = film(&t);

    opened_on(&t, PHONE, &child(&id, "copy", "index.m3u8")).await;
    opened_on(&t, PHONE, &child(&id, "aac", "index.m3u8?cast=1")).await;

    assert_eq!(t.state.hls.live().await.len(), 2);
}

#[tokio::test]
async fn a_codec_redirect_still_says_it_is_for_a_tv() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049");

    let (status, location) = location(&t, &master(&id, "copy", "copy=aac&cast=1")).await;

    assert_eq!(status, StatusCode::TEMPORARY_REDIRECT);
    assert!(location.ends_with("index.m3u8?cast=1"), "{location}");
}

#[tokio::test]
async fn a_player_that_opens_the_film_again_leaves_nothing_of_it_running() {
    let t = test_app();
    let id = film(&t);

    opened_on(&t, TV, &child(&id, "copy", "index.m3u8")).await;
    opened_on(&t, TV, &child(&id, "aac", "index.m3u8")).await;

    assert_eq!(t.state.hls.live().await.len(), 1);
}

#[tokio::test]
async fn a_film_got_ready_again_leaves_what_its_player_still_plays() {
    let t = test_app();
    let id = film(&t);
    opened_on(&t, TV, &child(&id, "copy", "index.m3u8")).await;

    let ready = got_ready(&t, &ticketed(&t, &child(&id, "aac", "index.m3u8"))).await;

    assert_eq!(ready, 2);
}

fn first_entry_seconds(playlist: &str) -> f64 {
    let seconds = playlist
        .lines()
        .find_map(|line| line.strip_prefix("#EXTINF:")?.strip_suffix(','));
    seconds
        .and_then(|seconds| seconds.parse().ok())
        .expect("a length")
}

#[tokio::test]
async fn a_tv_is_told_of_the_opening_in_whole_segments_and_a_phone_in_pieces() {
    let t = test_app();
    let id = film(&t);

    let on_the_phone = opened_on(&t, PHONE, &child(&id, "copy", "index.m3u8")).await;
    let on_the_tv = opened_on(&t, TV, &child(&id, "copy", "stocked.m3u8")).await;

    assert!(first_entry_seconds(&on_the_phone) < 6.0, "{on_the_phone}");
    assert!(first_entry_seconds(&on_the_tv) >= 6.0, "{on_the_tv}");
}

#[tokio::test]
async fn a_tv_is_told_the_codecs_of_a_film_before_it_asks_for_any_of_it() {
    let t = test_app();
    let id = film(&t);
    let ticket = media_ticket_for(&t.state, &t.token);
    let uri = child(&id, "copy", &format!("index.m3u8?cast=1&t={ticket}"));

    let (status, headers, playlist) = fetch(&t.app, &uri, None, &[]).await;

    let playlist = String::from_utf8(playlist.to_vec()).expect("a playlist");
    let named = "#EXT-X-STREAM-INF:BANDWIDTH=30000000,CODECS=\"avc1.";
    let media = child(&id, "copy", &format!("stocked.m3u8?t={ticket}&cast=1\n"));
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers["x-hls-start"], "0.000");
    assert!(playlist.contains(named), "{playlist}");
    assert!(playlist.contains(",RESOLUTION="), "{playlist}");
    assert!(playlist.ends_with(&media), "{playlist}");
}

#[tokio::test]
async fn a_tv_is_told_the_codecs_beside_the_subtitle_it_shows() {
    let t = test_app();
    let id = film(&t);

    let playlist = opened_on(&t, TV, &child(&id, "copy", "index.m3u8?subtitle=0")).await;

    assert!(playlist.contains("TYPE=SUBTITLES"), "{playlist}");
    assert!(playlist.contains("&subtitle=0&cast=1\"\n"), "{playlist}");
    assert!(playlist.contains(",CODECS=\""), "{playlist}");
    assert!(playlist.contains(",SUBTITLES=\"subs\"\n"), "{playlist}");
    assert!(playlist.contains("/stocked.m3u8?"), "{playlist}");
}

fn lengths(playlist: &str) -> Vec<&str> {
    let is_length = |line: &&str| line.starts_with("#EXTINF:");
    playlist.lines().filter(is_length).collect()
}

#[tokio::test]
async fn a_tv_is_listed_a_subtitle_as_far_as_the_film_beside_it() {
    let t = test_app();
    let id = film(&t);
    let ticket = media_ticket_for(&t.state, &t.token);

    let film = opened_on(&t, TV, &child(&id, "copy", "stocked.m3u8")).await;
    let uri = child(&id, "copy", &format!("subtitles.m3u8?subtitle=0&t={ticket}"));
    let (_, _, subtitle) = fetch(&t.app, &uri, None, &[("user-agent", TV)]).await;
    let subtitle = String::from_utf8(subtitle.to_vec()).expect("a playlist");

    let cues = format!("/api/items/{id}/subtitles/0/");
    let stretches: Vec<_> = subtitle
        .lines()
        .filter(|line| line.starts_with(&cues))
        .collect();
    assert!(lengths(&subtitle).starts_with(&lengths(&film)));
    assert_eq!(stretches.len(), lengths(&subtitle).len(), "{subtitle}");
    assert!(stretches[0].contains("/0-0-"), "{subtitle}");
    assert!(stretches[0].ends_with(&format!(".vtt?t={ticket}")));
}

#[tokio::test]
async fn a_subtitle_for_a_tv_that_names_none_is_not_found() {
    let t = test_app();
    let id = film(&t);

    let (status, _, body) = raw(
        &t.app,
        "GET",
        &child(&id, "copy", "subtitles.m3u8"),
        Some(&t.token),
        None,
        &[],
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body, json!({ "error": "no subtitle to show" }));
}

#[tokio::test]
async fn any_other_player_is_listed_the_film_itself() {
    let t = test_app();
    let id = film(&t);

    let playlist = opened_on(&t, PHONE, &child(&id, "copy", "index.m3u8")).await;

    assert!(playlist.contains("#EXTINF:"), "{playlist}");
}

#[tokio::test]
async fn a_tv_that_asks_for_a_film_it_cannot_decode_is_sent_to_one_it_can() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049");

    for playlist in ["stocked.m3u8?", "subtitles.m3u8?subtitle=0&"] {
        let uri = child(&id, "copy", &format!("{playlist}copy=aac&cast=1"));
        let (status, location) = location(&t, &uri).await;

        assert_eq!(status, StatusCode::TEMPORARY_REDIRECT);
        assert!(
            location.ends_with(&format!("/aac/0/0/{playlist}cast=1")),
            "{location}"
        );
    }
}

async fn beat(t: &TestApp, id: &str, session: &str) {
    let body = json!({ "sessionId": session, "itemId": id, "positionMs": 1000 });
    let (status, _) = t.owner().post("/api/playback/ping", body).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

async fn leave(t: &TestApp, session: &str) {
    let body = json!({ "sessionId": session });
    let (status, _) = t.owner().post("/api/playback/stop", body).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

async fn rests(t: &TestApp) -> bool {
    let live = t.state.hls.live().await;
    kroma_testing::is_paused(live[0].pid.expect("a running remux"))
}

#[tokio::test]
async fn a_film_rests_once_its_last_viewer_has_left() {
    let t = test_app();
    let id = film(&t);
    asked(&t, &child(&id, "copy", "parts.m3u8")).await;
    beat(&t, &id, "sess-1").await;
    beat(&t, &id, "sess-2").await;

    leave(&t, "sess-1").await;

    assert!(!rests(&t).await);
    leave(&t, "sess-2").await;
    assert!(rests(&t).await);
}

#[tokio::test]
async fn the_playlist_in_parts_is_redirected_to_itself_in_the_mode_it_plays() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049");

    let uri = format!("{}?{HD_ONLY}", child(&id, "copy", "parts.m3u8"));
    let (status, location) = location(&t, &uri).await;

    assert_eq!(status, StatusCode::TEMPORARY_REDIRECT);
    assert_eq!(
        location,
        format!("/api/items/{id}/hls/h264-1080-copy/0/0/parts.m3u8")
    );
}

#[tokio::test]
async fn a_child_of_a_running_session_is_served_out_of_it() {
    let t = test_app();
    let id = seed_playable_item(&t.state, "Clip", &clip_bytes());
    raw(
        &t.app,
        "GET",
        &master(&id, "copy", ""),
        Some(&t.token),
        None,
        &[],
    )
    .await;

    let (status, headers, _) = raw(
        &t.app,
        "GET",
        &child(&id, "copy", "init.mp4"),
        Some(&t.token),
        None,
        &[],
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers.get("content-type").unwrap(), "video/mp4");
}

#[tokio::test]
async fn a_child_of_a_session_nobody_started_is_not_found() {
    let t = test_app();
    let id = demo_item_id("The Matrix");

    let (status, headers, _) = raw(
        &t.app,
        "GET",
        &child(&id, "copy", "seg_00000.m4s"),
        Some(&t.token),
        None,
        &[],
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(headers.get("cache-control").unwrap(), "no-store");
}

#[tokio::test]
async fn a_child_asked_for_under_a_mode_nothing_parses_is_refused() {
    let t = test_app();
    let id = demo_item_id("The Matrix");

    let (status, _, _) = raw(
        &t.app,
        "GET",
        &child(&id, "h264-bogus", "init.mp4"),
        Some(&t.token),
        None,
        &[],
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_child_of_an_item_the_viewer_cannot_reach_is_never_served() {
    let t = test_app();

    let (status, _, _) = raw(
        &t.app,
        "GET",
        &child("deadbeef", "copy", "init.mp4"),
        Some(&t.token),
        None,
        &[],
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_codec_redirect_keeps_the_selected_native_subtitle() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049");
    let (status, location) = location(&t, &master(&id, "copy", "copy=aac&subtitle=2")).await;
    assert_eq!(status, StatusCode::TEMPORARY_REDIRECT);
    assert!(location.ends_with("/aac/0/0/index.m3u8?subtitle=2"));
}

#[tokio::test]
async fn native_subtitles_wrap_the_media_playlist_without_losing_its_anchor() {
    let t = test_app();
    let id = seed_playable_item(&t.state, "Native Clip", &clip_bytes());
    let (status, headers, _) = raw(
        &t.app,
        "GET",
        &master(&id, "copy", "subtitle=0"),
        Some(&t.token),
        None,
        &[],
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers.get("x-hls-start").unwrap(), "0.000");
    let (_, playlist) = crate::api::test_support::text(
        &t.app,
        "GET",
        &master(&id, "copy", "subtitle=0"),
        Some(&t.token),
        None,
    )
    .await;
    assert!(playlist.contains("TYPE=SUBTITLES"), "{playlist}");
    assert!(playlist.contains(&format!("/api/items/{id}/hls/copy/0/0/index.m3u8\n")));
}

#[tokio::test]
async fn a_subtitle_that_names_no_track_is_refused_before_the_item_is_read() {
    let t = test_app();

    for source in ["g:", "g:../secret", "french", "-1"] {
        let uri = master("nobody", "copy", &format!("subtitle={source}"));
        let (status, _, body) = raw(&t.app, "GET", &uri, Some(&t.token), None, &[]).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{source}");
        assert_eq!(
            body,
            serde_json::json!({ "error": "invalid subtitle source" })
        );
    }
}

#[tokio::test]
async fn a_film_whose_disk_is_unplugged_is_not_found_at_once() {
    let t = test_app();
    let id = seed_playable_item(&t.state, "Unplugged", b"film");
    std::fs::remove_file(t.state.config.data_dir.join("Unplugged.mp4")).unwrap();

    let uri = master(&id, "copy", "");
    let (status, _, body) = raw(&t.app, "GET", &uri, Some(&t.token), None, &[]).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(
        body,
        serde_json::json!({ "error": "media file unavailable (mount offline?)" })
    );
}
