//! The clip a title plays when someone stops on it: who may read it, and what
//! answers while there is none.

use std::path::{Path, PathBuf};
use std::process::Command;

use axum::http::header::{CACHE_CONTROL, CONTENT_LENGTH, CONTENT_TYPE};
use axum::http::{HeaderValue, StatusCode};
use kroma_media::preview::joined;

use crate::api::test_support::{
    demo_item_id, demo_show_id, fetch, household_where_the_viewer_only_sees_films, raw, test_app,
    ticketed, TestApp,
};
use crate::db;
use crate::model::flags::{Audience, Flag};
use crate::services::flags::choose;

const VIDEO: HeaderValue = HeaderValue::from_static("video/mp4");

fn put(t: &TestApp, item_id: &str, kind: &str, bytes: &[u8]) {
    std::fs::write(shelf(t).join(format!("{item_id}.{kind}.mp4")), bytes).unwrap();
}

fn shelf(t: &TestApp) -> PathBuf {
    turn(t, true);
    let dir = t.state.config.data_dir.join("previews");
    std::fs::create_dir_all(&dir).unwrap();
    dir
}

fn recorded(file: &Path, graph: &str) -> Vec<u8> {
    let made = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(kroma_media::input::generated(graph))
        .args(["-f", "mp4"])
        .arg(file)
        .status()
        .expect("run ffmpeg");
    assert!(made.success());
    std::fs::read(file).unwrap()
}

fn turn(t: &TestApp, on: bool) {
    let audience = if on { Audience::Everyone } else { Audience::Nobody };
    choose(&t.state, Flag::PreviewClips, &audience);
}

async fn weight(t: &TestApp, token: &str, uri: &str) -> (StatusCode, String) {
    let (status, headers, _) = raw(&t.app, "GET", uri, Some(token), None, &[]).await;
    let length = headers.get(CONTENT_LENGTH);
    (
        status,
        length.map_or_else(String::new, |length| length.to_str().unwrap().to_owned()),
    )
}

#[tokio::test]
async fn a_device_that_plays_av1_gets_it_and_one_that_does_not_gets_h264() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    put(&t, &film, "h264", b"heavier");
    put(&t, &film, "av1", b"light");
    let uri = format!("/api/items/{film}/preview");

    let plain = weight(&t, &t.token, &uri).await;
    let av1 = weight(&t, &t.token, &format!("{uri}?av1=true")).await;

    assert_eq!(plain, (StatusCode::OK, "7".to_owned()));
    assert_eq!(av1, (StatusCode::OK, "5".to_owned()));
}

#[tokio::test]
async fn a_clip_is_a_video_a_device_keeps_for_a_day() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    put(&t, &film, "h264", b"clip");
    let uri = format!("/api/items/{film}/preview");

    let part = [("range", "bytes=1-2")];
    let (status, headers, _) = raw(&t.app, "GET", &uri, Some(&t.token), None, &part).await;

    assert_eq!(status, StatusCode::PARTIAL_CONTENT);
    assert_eq!(headers[CONTENT_TYPE], VIDEO);
    assert_eq!(headers[CACHE_CONTROL], "private, max-age=86400");
}

#[tokio::test]
async fn a_viewer_hears_the_clip_in_their_language_over_the_one_picture() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let place = |name: &str| shelf(&t).join(format!("{film}.{name}"));
    let picture = recorded(
        &place("h264.mp4"),
        "testsrc=size=64x36:rate=12:duration=1",
    );
    let english = recorded(&place("en.m4a"), "sine=frequency=440:duration=1");
    let french = recorded(&place("fr.m4a"), "sine=frequency=880:duration=1");

    for (asked, sound) in [
        ("?audio=fr", &french),
        ("?audio=en", &english),
        ("?audio=ja", &english),
        ("", &english),
    ] {
        let uri = format!("/api/items/{film}/preview{asked}");
        let (status, headers, body) = fetch(&t.app, &uri, Some(&t.token), &[]).await;
        assert_eq!((status, &headers[CONTENT_TYPE]), (StatusCode::OK, &VIDEO));
        assert!(body[..] == joined(&picture, sound).unwrap(), "{asked}");
    }
}

#[tokio::test]
async fn a_series_plays_the_clip_of_its_opening_episode() {
    let t = test_app();
    let show = demo_show_id("The Office");
    let opening = db::opening_episode(&t.state.db, &show).unwrap().unwrap();
    put(&t, &opening, "h264", b"opening");

    let answer = weight(&t, &t.token, &format!("/api/shows/{show}/preview")).await;

    assert_eq!(answer, (StatusCode::OK, "7".to_owned()));
}

#[tokio::test]
async fn a_title_with_no_clip_and_one_nobody_holds_answer_alike() {
    let t = test_app();
    turn(&t, true);
    let film = demo_item_id("The Matrix");

    for uri in [
        format!("/api/items/{film}/preview"),
        "/api/items/ghost/preview".to_owned(),
        "/api/shows/ghost/preview".to_owned(),
    ] {
        let (status, _) = weight(&t, &t.token, &uri).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{uri}");
    }
}

#[tokio::test]
async fn a_browser_that_asks_for_quiet_hears_of_a_missing_clip_without_an_error() {
    let t = test_app();
    turn(&t, true);
    let film = demo_item_id("The Matrix");
    let show = demo_show_id("The Office");

    for uri in [
        format!("/api/items/{film}/preview?quiet=true"),
        format!("/api/shows/{show}/preview?quiet=true"),
        format!("/api/items/{film}/preview/live.m3u8?quiet=true"),
        format!("/api/shows/{show}/preview/live.m3u8?quiet=true"),
    ] {
        let (status, headers, body) = fetch(&t.app, &uri, Some(&t.token), &[]).await;
        assert_eq!((status, body.len()), (StatusCode::NO_CONTENT, 0), "{uri}");
        assert_eq!(headers[CACHE_CONTROL], "no-store", "{uri}");
    }
    let (ghost, _) = weight(&t, &t.token, "/api/items/ghost/preview?quiet=true").await;
    assert_eq!(ghost, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn turned_off_a_clip_that_was_made_is_not_served() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    put(&t, &film, "h264", b"clip");
    turn(&t, false);

    let (status, _) = weight(&t, &t.token, &format!("/api/items/{film}/preview")).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_series_kept_from_the_account_shows_it_no_clip() {
    let h = household_where_the_viewer_only_sees_films();
    let item = db::get_item(&h.app.state.db, &h.episode).unwrap().unwrap();
    let show = item.show_id.unwrap();
    let opening = db::opening_episode(&h.app.state.db, &show)
        .unwrap()
        .unwrap();
    put(&h.app, &opening, "h264", b"opening");
    let uri = ticketed(&format!("/api/shows/{show}/preview"), &h.ticket);

    let (status, _, _) = raw(&h.app.app, "GET", &uri, None, None, &[]).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}
