use std::path::Path;
use std::sync::Arc;
use std::time::Duration;

use tokio::time::{Instant, sleep};

use super::super::session::testing::fake_session;
use super::super::prelude::DIR;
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
async fn a_segment_pruned_before_it_is_asked_for_is_refused_at_once() {
    let (session, _dir) = session("hls-joined-pruned");
    let asked = Instant::now();
    session.window.prune(4);

    let bytes = session.joined(3..=3, None).await;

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
    let mut stand_in = session.child().await.expect("ffmpeg");
    stand_in.kill().await.expect("stop the stand-in");
    drop(stand_in);
    let asked = Instant::now();

    let written = session.opening().await;

    assert_eq!(written.as_deref(), Some(SHORT));
    assert!(asked.elapsed() < FILE_WAIT);
}

const HEAD: &str = "#EXTM3U\n#EXT-X-VERSION:7\n";

fn with_prelude(name: &str) -> (Arc<Session>, kroma_testing::TempDir) {
    let (mut session, dir) = session(name);
    let prelude = Prelude::beside(&Shelf::Folder(dir.path().to_path_buf()));
    std::fs::create_dir_all(dir.path().join(DIR)).expect("make the folder");
    Arc::get_mut(&mut session)
        .expect("a session of its own")
        .prelude = Some(prelude);
    (session, dir)
}

fn half_seconds(count: u64) -> String {
    let pieces = (0..count).map(|idx| format!("#EXTINF:0.500000,\n{}\n", seg_name(idx)));
    HEAD.to_string() + &pieces.collect::<String>()
}

fn write_prelude(dir: &Path, written: &str) {
    std::fs::write(dir.join("prelude/index.m3u8"), written).expect("write the playlist");
}

async fn end(session: &Session) {
    let mut stand_in = session.child().await.expect("ffmpeg");
    stand_in.kill().await.expect("stop the stand-in");
}

#[tokio::test(start_paused = true)]
async fn a_film_begins_once_the_whole_prelude_is_there_and_before_any_segment() {
    let (session, dir) = with_prelude("hls-prelude-late");
    write_prelude(dir.path(), &half_seconds(7));
    let asked = Instant::now();

    let (written, ()) = tokio::join!(
        session.written(Detail::Begun, 0.0),
        halfway(|| write_prelude(dir.path(), &half_seconds(8))),
    );

    assert_eq!(written.as_deref(), Some(HEAD));
    assert!(asked.elapsed() >= FILE_WAIT / 2);
}

#[tokio::test]
async fn a_film_that_begins_is_told_of_the_segments_there_already() {
    let (session, dir) = with_prelude("hls-prelude-and-more");
    write_prelude(dir.path(), &half_seconds(9));
    std::fs::write(dir.path().join(PLAYLIST), SHORT).expect("write the playlist");

    let written = session.written(Detail::Begun, 0.0).await;

    assert_eq!(written.as_deref(), Some(SHORT));
}

#[tokio::test(start_paused = true)]
async fn a_playlist_in_parts_waits_for_more_than_the_prelude() {
    let (session, dir) = with_prelude("hls-prelude-parts");
    write_prelude(dir.path(), &half_seconds(8));
    let whole = format!("{SHORT}#EXTINF:4.000000,\nseg_00001.m4s\n");

    let (written, ()) = tokio::join!(
        session.written(Detail::Parts, 0.0),
        halfway(|| std::fs::write(dir.path().join(PLAYLIST), &whole).expect("write it")),
    );

    assert_eq!(written, Some(whole));
}

#[tokio::test]
async fn a_film_too_short_for_a_prelude_has_none_from_then_on() {
    let (session, dir) = with_prelude("hls-prelude-short");
    write_prelude(dir.path(), &half_seconds(5));
    std::fs::write(dir.path().join(PLAYLIST), SHORT).expect("write the playlist");
    end(&session).await;

    let written = session.written(Detail::Begun, 0.0).await;

    write_prelude(dir.path(), &half_seconds(8));
    assert_eq!(written.as_deref(), Some(SHORT));
    assert!(session.prelude().await.is_none());
}

#[tokio::test]
async fn a_film_ffmpeg_could_not_read_is_given_up_as_soon_as_it_ends() {
    let (session, _dir) = with_prelude("hls-prelude-none");
    end(&session).await;
    let asked = Instant::now();

    let written = session.written(Detail::Begun, 0.0).await;

    assert_eq!(written, None);
    assert!(asked.elapsed() < FILE_WAIT);
}
