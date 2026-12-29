use std::os::unix::process::ExitStatusExt;

use kroma_testing::{comes_to_pause, is_paused};

use super::super::naming::session_dir;
use super::super::session::testing::{registry, seed_here, LIVE, PLAYLIST};
use super::super::{Asked, AudioMode, StreamMode, VideoMode};
use super::*;
use crate::VideoEngine;

const FILM: &str = "itA:copy:0:a0";
const ANOTHER: &str = "itB:copy:0:a0";
const LONG_UNREAD: Duration = Duration::from_secs(UNREAD.as_secs() + 5);

async fn pid(s: &Sessions, key: &str) -> u32 {
    let session = s.inner.lock().await.get(key).cloned().expect("seeded");
    let child = session.child().await.expect("ffmpeg");
    child.id().expect("a running program")
}

async fn rests(s: &Sessions, key: &str) -> bool {
    is_paused(pid(s, key).await)
}

async fn comes_to_rest(s: &Sessions, key: &str) -> bool {
    comes_to_pause(pid(s, key).await)
}

fn wrote(s: &Sessions, key: &str, pieces: usize) {
    let listed = |idx| format!("#EXTINF:6.000000,\nseg_{idx:05}.m4s\n");
    let playlist: String = (0..pieces).map(listed).collect();
    let folder = s.root.join(session_dir(key));
    std::fs::write(folder.join("index.m3u8"), playlist).expect("write the playlist");
}

async fn opened(s: &Arc<Sessions>, key: &str, detail: Detail) {
    let asked = Asked {
        item_id: key.split(':').next().expect("an item"),
        input: "film.mkv",
        opener: None,
        audio: 0,
        mode: StreamMode::new(VideoMode::Copy, AudioMode::Copy),
        anchor: 0,
        source: None,
        engine: VideoEngine::Ffmpeg,
        speech: None,
    };
    s.master(&asked, detail).await.expect("a playlist");
}

async fn read(s: &Sessions, key: &str) {
    let session = s.inner.lock().await.get(key).cloned().expect("seeded");
    session.touch().await;
}

#[tokio::test]
async fn a_remux_nobody_has_read_for_a_while_rests_until_it_is_read() {
    let (s, _dir) = registry("rest-unread", 8, &[(FILM, LONG_UNREAD), (ANOTHER, LIVE)]).await;

    s.rest_unread().await;

    assert!(comes_to_rest(&s, FILM).await);
    assert!(!rests(&s, ANOTHER).await);
    read(&s, FILM).await;
    assert!(!rests(&s, FILM).await);
}

#[tokio::test]
async fn closing_ends_every_remux_even_one_at_rest() {
    let (s, _dir) = registry("rest-closed", 8, &[(FILM, LONG_UNREAD), (ANOTHER, LIVE)]).await;
    s.rest_unread().await;
    let open = s.all().await;

    s.close().await;

    assert_eq!(open.len(), 2);
    assert!(s.all().await.is_empty());
    for (key, session) in open {
        let ended = session.child().await.expect("ffmpeg").wait().await;
        let signal = ended.expect("an ended program").signal();
        assert_eq!(signal, Some(libc::SIGKILL), "{key}");
    }
}

#[tokio::test]
async fn a_film_its_last_viewer_left_rests_at_once() {
    let (s, _dir) = registry("rest-left", 8, &[(FILM, LIVE), (ANOTHER, LIVE)]).await;
    read(&s, FILM).await;

    s.rest_item("itA").await;

    assert!(comes_to_rest(&s, FILM).await);
    assert!(!rests(&s, ANOTHER).await);
}

#[tokio::test]
async fn a_beginning_read_since_it_was_opened_goes_on() {
    let (s, _dir) = registry("rest-read", 8, &[(FILM, LIVE), (ANOTHER, LIVE)]).await;
    for key in [FILM, ANOTHER] {
        let playlist = s.root.join(session_dir(key)).join("index.m3u8");
        std::fs::write(playlist, PLAYLIST).expect("write the playlist");
    }
    read(&s, FILM).await;

    s.rest_until_played(FILM).await;
    s.rest_until_played(ANOTHER).await;

    assert!(!rests(&s, FILM).await);
    assert!(comes_to_rest(&s, ANOTHER).await);
}

#[tokio::test]
async fn a_remux_read_ahead_writes_the_opening_before_it_rests() {
    let (s, _dir) = registry("rest-opening", 8, &[(FILM, LIVE)]).await;
    let s = Arc::new(s);
    let playlist = s.root.join(session_dir(FILM)).join("index.m3u8");

    let resting = tokio::spawn({
        let s = s.clone();
        async move { s.rest_until_played(FILM).await }
    });
    sleep(Duration::from_millis(100)).await;
    let waited = !resting.is_finished();
    std::fs::write(playlist, PLAYLIST).expect("write the playlist");
    resting.await.expect("a remux at rest");

    assert!(waited);
    assert!(comes_to_rest(&s, FILM).await);
}

#[tokio::test]
async fn a_remux_ten_minutes_ahead_of_its_reader_rests() {
    let (s, _dir) = registry("rest-ahead", 8, &[(FILM, LIVE), (ANOTHER, LIVE)]).await;
    wrote(&s, FILM, 100);
    wrote(&s, ANOTHER, 99);

    s.rest_far_ahead().await;

    assert!(rests(&s, FILM).await);
    assert!(!rests(&s, ANOTHER).await);
}

#[tokio::test]
async fn a_player_that_only_asks_what_there_is_leaves_it_at_rest() {
    let (s, _dir) = registry("rest-polled", 8, &[(FILM, LIVE)]).await;
    wrote(&s, FILM, 100);
    s.rest_far_ahead().await;

    read(&s, FILM).await;

    assert!(rests(&s, FILM).await);
    let session = s.inner.lock().await[FILM].clone();
    assert!(session.is_being_played(Instant::now()).await);
}

#[tokio::test]
async fn one_far_ahead_is_no_longer_played_once_its_reader_left() {
    let (s, _dir) = registry("rest-ahead-left", 8, &[(FILM, LIVE)]).await;
    wrote(&s, FILM, 100);
    s.rest_far_ahead().await;

    s.rest_item("itA").await;

    let session = s.inner.lock().await[FILM].clone();
    assert_eq!(session.rest.now(), Some(Resting::Unread));
    assert!(!session.is_being_played(Instant::now()).await);
}

#[tokio::test]
async fn a_player_with_an_engine_of_its_own_is_always_written_for() {
    let (s, _dir) = registry("rest-grows", 8, &[(FILM, LIVE), (ANOTHER, LIVE)]).await;
    let s = Arc::new(s);
    for (key, detail) in [(FILM, Detail::Pieces), (ANOTHER, Detail::Stocked)] {
        wrote(&s, key, 100);
        opened(&s, key, detail).await;
    }

    s.rest_far_ahead().await;

    assert!(!rests(&s, FILM).await);
    assert!(!rests(&s, ANOTHER).await);
}

#[tokio::test]
async fn one_far_ahead_goes_on_when_such_a_player_joins_it() {
    let (s, _dir) = registry("rest-joined", 8, &[(FILM, LIVE)]).await;
    let s = Arc::new(s);
    wrote(&s, FILM, 100);
    s.rest_far_ahead().await;

    opened(&s, FILM, Detail::Parts).await;
    let for_the_web = rests(&s, FILM).await;
    opened(&s, FILM, Detail::Pieces).await;

    assert!(for_the_web);
    assert!(!rests(&s, FILM).await);
}

#[tokio::test]
async fn a_film_no_ffmpeg_is_at_work_for_is_never_far_ahead() {
    let (s, _dir) = registry("rest-here", 8, &[]).await;
    seed_here(&s, FILM, LIVE).await;
    std::fs::create_dir_all(s.root.join(session_dir(FILM))).expect("a folder");
    wrote(&s, FILM, 100);

    s.rest_far_ahead().await;

    assert_eq!(s.inner.lock().await[FILM].rest.now(), None);
}

#[tokio::test]
async fn it_goes_on_once_its_reader_has_five_minutes_left() {
    let (s, _dir) = registry("rest-woken", 8, &[(FILM, LIVE)]).await;
    wrote(&s, FILM, 100);
    let folder = s.root.join(session_dir(FILM));
    for piece in ["seg_00048.m4s", "seg_00049.m4s"] {
        std::fs::write(folder.join(piece), b"x").expect("write a piece");
    }
    s.rest_far_ahead().await;

    s.file(FILM, "seg_00048.m4s").await;
    let with_more_than_five = rests(&s, FILM).await;
    s.file(FILM, "seg_00049.m4s").await;

    assert!(with_more_than_five);
    assert!(!rests(&s, FILM).await);
}

#[tokio::test(start_paused = true)]
async fn a_remux_left_unread_is_noticed_without_being_asked_about() {
    let (s, _dir) = registry("rest-noticed", 8, &[(FILM, LONG_UNREAD)]).await;
    let s = Arc::new(s);

    s.keep_resting();
    sleep(LOOK_AGAIN * 2).await;

    assert!(comes_to_rest(&s, FILM).await);
}

#[test]
fn how_fast_a_remux_goes_leaves_out_the_time_it_rested() {
    let now = Instant::now();
    let opened_at = now - Duration::from_secs(100);
    let rested = |since, before| {
        Rest(Mutex::new(Spells {
            since,
            before: Duration::from_secs(before),
            ..Spells::default()
        }))
    };

    let resting = rested(Some(now - Duration::from_secs(80)), 0);
    let twice = rested(Some(now - Duration::from_secs(60)), 10);

    assert_eq!(Rest::default().share_at_work(opened_at), 1.0);
    assert_eq!(resting.share_at_work(opened_at), 1.0);
    assert_eq!(twice.share_at_work(opened_at), 0.75);
    assert_eq!(resting.share_at_work(now), 1.0);
}
