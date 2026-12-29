use std::os::unix::process::ExitStatusExt;

use kroma_testing::{comes_to_pause, is_paused};

use super::super::naming::session_dir;
use super::super::session::testing::{registry, LIVE, PLAYLIST};
use super::*;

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

#[tokio::test(start_paused = true)]
async fn a_remux_left_unread_is_noticed_without_being_asked_about() {
    let (s, _dir) = registry("rest-noticed", 8, &[(FILM, LONG_UNREAD)]).await;
    let s = Arc::new(s);

    s.keep_resting_unread();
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
            awaits_play: false,
        }))
    };

    let resting = rested(Some(now - Duration::from_secs(80)), 0);
    let twice = rested(Some(now - Duration::from_secs(60)), 10);

    assert_eq!(Rest::default().share_at_work(opened_at), 1.0);
    assert_eq!(resting.share_at_work(opened_at), 1.0);
    assert_eq!(twice.share_at_work(opened_at), 0.75);
    assert_eq!(resting.share_at_work(now), 1.0);
}
