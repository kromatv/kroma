//! The clip of a title whose own is not made yet, read from its film as it plays: who
//! is given one, and what they are given.

use std::process::Command;

use axum::http::header::{CACHE_CONTROL, CONTENT_TYPE};
use axum::http::{HeaderMap, HeaderValue, StatusCode};

use crate::api::test_support::{
    demo_item_id, demo_show_id, fetch, get_from, test_app, ticketed, TestApp,
};
use crate::db;
use crate::model::flags::{Audience, Flag};
use crate::services::flags::choose;

const PLAYLIST: HeaderValue = HeaderValue::from_static("application/vnd.apple.mpegurl");
const VIDEO: HeaderValue = HeaderValue::from_static("video/mp4");
const TRACKS: &str = r#"[{"index":0,"codec":"aac","channels":1,"language":"eng","default":true},
    {"index":1,"codec":"aac","channels":1,"language":"fre"}]"#;

fn turn(t: &TestApp, flag: Flag, audience: &Audience) {
    choose(&t.state, flag, audience);
}

fn filmed(item: &str) -> TestApp {
    let t = test_app();
    turn(&t, Flag::PreviewClips, &Audience::Everyone);
    turn(&t, Flag::Kv1, &Audience::Everyone);
    let at = t.state.config.data_dir.join("film.mp4");
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_media::input::generated(
            "testsrc=size=160x90:rate=12:duration=320",
        ))
        .args(kroma_media::input::generated("sine=duration=320"))
        .args(["-map", "0", "-map", "1", "-map", "1", "-c:a", "aac"])
        .args(["-c:v", "libx264", "-preset", "ultrafast", "-g", "24"])
        .arg(&at)
        .status()
        .expect("run ffmpeg");
    assert!(made.success());
    let (at, size) = (at.display(), std::fs::metadata(&at).unwrap().len());
    t.sql(&format!(
        "DELETE FROM files WHERE item_id = '{item}'; \
         INSERT INTO files (id, item_id, abs_path, container, size, duration_ms, v_codec, \
         v_width, v_height, v_hdr, audio_tracks, probed) VALUES \
         ('filmed', '{item}', '{at}', 'mp4', {size}, 320000, 'h264', 160, 90, 0, '{TRACKS}', 1); \
         UPDATE items SET abs_path = '{at}', duration_ms = 320000 WHERE id = '{item}'"
    ));
    t
}

async fn asked(t: &TestApp, uri: &str) -> (StatusCode, HeaderMap, Vec<u8>) {
    let (status, headers, body) = fetch(&t.app, uri, Some(&t.token), &[]).await;
    (status, headers, body.to_vec())
}

async fn playlist(t: &TestApp, uri: &str) -> String {
    let (status, headers, body) = asked(t, uri).await;
    assert_eq!((status, &headers[CONTENT_TYPE]), (StatusCode::OK, &PLAYLIST));
    assert_eq!(headers[CACHE_CONTROL], "no-store");
    String::from_utf8(body).unwrap()
}

#[tokio::test]
async fn a_title_with_no_clip_plays_scenes_of_its_film_from_beginning_to_end() {
    let film = demo_item_id("The Matrix");
    let t = filmed(&film);

    let playlist = playlist(&t, &format!("/api/items/{film}/preview/live.m3u8")).await;

    let pieces: Vec<&str> = playlist.lines().filter(|line| line.starts_with('/')).collect();
    let init = format!("/api/items/{film}/preview/live/0/init.mp4");
    assert!(playlist.contains(&format!("#EXT-X-MAP:URI=\"{init}\"")), "{playlist}");
    assert!(playlist.ends_with("#EXT-X-ENDLIST\n") && pieces.len() >= 4 * 5, "{playlist}");
    for file in [init.as_str(), pieces[0], pieces[pieces.len() - 1]] {
        let (status, headers, body) = asked(&t, file).await;
        assert_eq!((status, &headers[CONTENT_TYPE]), (StatusCode::OK, &VIDEO), "{file}");
        assert_eq!(headers[CACHE_CONTROL], "private, max-age=600");
        assert!(!body.is_empty(), "{file}");
    }
}

#[tokio::test]
async fn it_is_heard_in_the_language_asked_for_and_read_by_whoever_holds_the_ticket() {
    let film = demo_item_id("The Matrix");
    let t = filmed(&film);
    let ticket = crate::api::test_support::media_ticket_for(&t.state, &t.token);
    let uri = format!("/api/items/{film}/preview/live.m3u8?audio=fr");

    let (status, _, body) = fetch(&t.app, &ticketed(&uri, &ticket), None, &[]).await;

    let playlist = String::from_utf8(body.to_vec()).unwrap();
    let first = playlist.lines().find(|line| line.starts_with('/')).expect("a piece");
    assert_eq!(status, StatusCode::OK);
    assert_eq!(first, format!("/api/items/{film}/preview/live/1/0.m4s?t={ticket}"));
    let (status, _, _) = fetch(&t.app, first, None, &[]).await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_series_plays_scenes_of_its_opening_episode() {
    let show = demo_show_id("The Office");
    let opening = db::opening_episode(&test_app().state.db, &show).unwrap().unwrap();
    let t = filmed(&opening);

    let playlist = playlist(&t, &format!("/api/shows/{show}/preview/live.m3u8")).await;

    assert!(playlist.contains(&format!("/api/items/{opening}/preview/live/0/0.m4s")));
}

#[tokio::test]
async fn both_switches_have_to_be_on_for_the_playlist_and_for_what_it_lists() {
    let film = demo_item_id("The Matrix");
    let t = filmed(&film);
    let uris = ["live.m3u8", "live/0/0.m4s"].map(|file| format!("/api/items/{film}/preview/{file}"));

    for flag in [Flag::PreviewClips, Flag::Kv1] {
        turn(&t, flag, &Audience::Nobody);
        for uri in &uris {
            let (status, _, _) = asked(&t, uri).await;
            assert_eq!(status, StatusCode::NOT_FOUND, "{uri}");
        }
        turn(&t, flag, &Audience::Everyone);
    }

    for uri in &uris {
        assert_eq!(asked(&t, uri).await.0, StatusCode::OK, "{uri}");
    }
}

#[tokio::test]
async fn a_film_too_heavy_for_the_way_there_keeps_its_still_away_from_home() {
    let film = demo_item_id("The Matrix");
    let t = filmed(&film);
    t.sql(&format!(
        "UPDATE files SET size = {} WHERE id = 'filmed'",
        320 * 12_000_000_u64 / 8
    ));
    let uri = format!("/api/items/{film}/preview/live.m3u8");
    let from_afar = "203.0.113.7:4000".parse().unwrap();

    let (away, _, _) = get_from(&t.app, from_afar, &uri, Some(&t.token), &[]).await;
    let (home, _, _) = asked(&t, &uri).await;

    assert_eq!((away, home), (StatusCode::NOT_FOUND, StatusCode::OK));
}

#[tokio::test]
async fn a_film_out_of_reach_and_a_file_nobody_listed_are_not_found() {
    let film = demo_item_id("The Matrix");
    let t = filmed(&film);
    let of = |id: &str, file: &str| format!("/api/items/{id}/preview/{file}");
    let without_a_file = demo_item_id("Blade Runner 2049");

    for uri in [
        of(&film, "live/0/99.m4s"),
        of(&film, "live/0/film.mp4"),
        of(&without_a_file, "live.m3u8"),
        of(&without_a_file, "live/0/0.m4s"),
        of("ghost", "live.m3u8"),
        of("ghost", "live/0/0.m4s"),
        "/api/shows/ghost/preview/live.m3u8".to_owned(),
    ] {
        assert_eq!(asked(&t, &uri).await.0, StatusCode::NOT_FOUND, "{uri}");
    }
}
