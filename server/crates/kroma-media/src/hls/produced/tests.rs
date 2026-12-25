use std::sync::Arc;
use std::time::Duration;

use tokio::time::{Instant, sleep};

use super::super::session::testing::fake_session;
use super::super::start::Start;
use super::*;

const SEGMENT: &str = "seg_00003.m4s";
const SHORT: &str = "#EXTM3U\n#EXTINF:2.000000,\nseg_00000.m4s\n";

fn session(name: &str) -> (Arc<Session>, kroma_testing::TempDir) {
    let dir = kroma_testing::temp_dir(name);
    let at = dir.path().to_path_buf();
    let session = fake_session("it:copy:0:a0", at, Duration::ZERO, None);
    (session, dir)
}

fn written_as_ffmpeg_does(at: &Path, bytes: &[u8]) {
    let aside = at.with_extension("tmp");
    std::fs::write(&aside, bytes).expect("write it aside");
    std::fs::rename(aside, at).expect("put it in place");
}

async fn halfway(then: impl FnOnce()) {
    sleep(FILE_WAIT / 2).await;
    then();
}

#[tokio::test(start_paused = true)]
async fn a_segment_not_written_yet_is_waited_for() {
    let (session, dir) = session("hls-produced-late");
    let at = dir.path().join(SEGMENT);

    let (bytes, ()) = tokio::join!(
        session.produced(SEGMENT, Some(3)),
        halfway(|| written_as_ffmpeg_does(&at, b"film")),
    );

    assert_eq!(bytes, Some(b"film".to_vec()));
}

#[tokio::test(start_paused = true)]
async fn a_segment_that_never_comes_is_given_up_once_the_wait_is_over() {
    let (session, _dir) = session("hls-produced-never");
    let asked = Instant::now();

    let bytes = session.produced(SEGMENT, None).await;

    assert_eq!(bytes, None);
    assert!(asked.elapsed() >= FILE_WAIT);
}

#[tokio::test(start_paused = true)]
async fn a_segment_pruned_while_it_is_waited_for_is_given_up_at_once() {
    let (session, _dir) = session("hls-produced-pruned");
    let asked = Instant::now();

    let (bytes, ()) = tokio::join!(
        session.produced(SEGMENT, Some(3)),
        halfway(|| session.window.prune(4)),
    );

    assert_eq!(bytes, None);
    assert!(asked.elapsed() < FILE_WAIT);
}

#[tokio::test(start_paused = true)]
async fn a_playlist_is_held_until_its_opening_is_there() {
    let (session, dir) = session("hls-opening-late");
    let at = dir.path().join("index.m3u8");
    std::fs::write(&at, SHORT).expect("write the playlist");
    let whole = format!("{SHORT}#EXTINF:4.000000,\nseg_00001.m4s\n");
    let asked = Instant::now();

    let (written, ()) = tokio::join!(
        session.opening(),
        halfway(|| written_as_ffmpeg_does(&at, whole.as_bytes())),
    );

    assert_eq!(written, Some(whole));
    assert!(asked.elapsed() < FILE_WAIT);
}

#[tokio::test(start_paused = true)]
async fn a_playlist_is_held_until_there_is_a_stock_past_the_second_asked_for() {
    let (session, dir) = session("hls-stock-late");
    let at = dir.path().join("index.m3u8");
    let opened = format!("{SHORT}#EXTINF:10.000000,\nseg_00001.m4s\n");
    std::fs::write(&at, &opened).expect("write the playlist");
    let stocked = format!("{opened}#EXTINF:6.000000,\nseg_00002.m4s\n");
    let asked = Instant::now();

    let (written, ()) = tokio::join!(session.stocked(3.0), async {
        sleep(STOCK_WAIT / 2).await;
        written_as_ffmpeg_does(&at, stocked.as_bytes());
    });

    assert_eq!(written, Some(stocked));
    assert!(asked.elapsed() < STOCK_WAIT);
}

#[tokio::test(start_paused = true)]
async fn a_stock_is_counted_from_where_a_film_taken_up_again_starts() {
    let (mut session, dir) = session("hls-stock-resumed");
    Arc::get_mut(&mut session)
        .expect("a session of its own")
        .start = Start::settled(100.0);
    let stocked = format!("{SHORT}#EXTINF:13.000000,\nseg_00001.m4s\n");
    std::fs::write(dir.path().join("index.m3u8"), &stocked).expect("write the playlist");
    let asked = Instant::now();

    let written = session.stocked(103.0).await;

    assert_eq!(written, Some(stocked));
    assert!(asked.elapsed() < STOCK_WAIT);
}

#[tokio::test(start_paused = true)]
async fn a_stock_too_long_to_come_is_not_waited_for_past_ten_seconds() {
    let (session, dir) = session("hls-stock-slow");
    let opened = format!("{SHORT}#EXTINF:4.000000,\nseg_00001.m4s\n");
    std::fs::write(dir.path().join("index.m3u8"), &opened).expect("write the playlist");
    let asked = Instant::now();

    let written = session.stocked(0.0).await;

    assert_eq!(written, Some(opened));
    assert!(asked.elapsed() >= STOCK_WAIT);
    assert!(asked.elapsed() < Duration::from_secs(10));
}

#[tokio::test(start_paused = true)]
async fn a_playlist_still_short_of_its_opening_is_given_as_it_is_once_the_wait_is_over() {
    let (session, dir) = session("hls-opening-short");
    std::fs::write(dir.path().join("index.m3u8"), SHORT).expect("write the playlist");
    let asked = Instant::now();

    let written = session.opening().await;

    assert_eq!(written.as_deref(), Some(SHORT));
    assert!(asked.elapsed() >= FILE_WAIT);
}

#[tokio::test(start_paused = true)]
async fn a_playlist_that_never_comes_is_refused() {
    let (session, _dir) = session("hls-opening-never");

    let written = session.opening().await;

    assert_eq!(written, None);
}

#[tokio::test]
async fn a_film_shorter_than_an_opening_is_given_as_soon_as_ffmpeg_is_done() {
    let (session, dir) = session("hls-opening-done");
    std::fs::write(dir.path().join("index.m3u8"), SHORT).expect("write the playlist");
    let mut stand_in = session.child.lock().await;
    stand_in.kill().await.expect("stop the stand-in");
    drop(stand_in);
    let asked = Instant::now();

    let written = session.opening().await;

    assert_eq!(written.as_deref(), Some(SHORT));
    assert!(asked.elapsed() < FILE_WAIT);
}
