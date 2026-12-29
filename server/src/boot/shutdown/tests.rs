use std::cell::Cell;

use axum::serve::Listener;
use tokio::time::Instant;

use kroma_db::ItemMarks;
use kroma_engine::services::progress::Reported;

use super::*;
use crate::api::test_support::{demo_item_id, test_app};

fn never_drains() -> std::future::Pending<std::io::Result<()>> {
    std::future::pending()
}

#[tokio::test]
#[expect(
    clippy::disallowed_methods,
    reason = "the test's own client of a listener on loopback"
)]
async fn an_answer_does_not_wait_for_the_one_before_to_be_acknowledged() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = listener.local_addr().unwrap();
    let caller = std::thread::spawn(move || std::net::TcpStream::connect(at));

    let (stream, _) = answering_at_once(listener).accept().await;

    assert!(stream.nodelay().unwrap());
    assert!(caller.join().unwrap().is_ok());
}

#[tokio::test(start_paused = true)]
async fn an_open_connection_holds_a_stop_for_ten_seconds_at_most() {
    let stopping = Notify::new();
    stopping.notify_one();
    let started = Instant::now();

    let stopped = until_drained(never_drains(), &stopping).await;

    assert!(stopped.is_ok());
    assert_eq!(started.elapsed(), Duration::from_secs(10));
}

#[tokio::test(start_paused = true)]
async fn a_server_that_drains_in_time_stops_without_waiting() {
    let stopping = Notify::new();
    stopping.notify_one();
    let started = Instant::now();

    let stopped = until_drained(std::future::ready(Ok(())), &stopping).await;

    assert!(stopped.is_ok());
    assert_eq!(started.elapsed(), Duration::ZERO);
}

#[tokio::test(start_paused = true)]
async fn the_window_opens_only_once_the_stop_is_signalled() {
    let stopping = Notify::new();
    let serving = until_drained(never_drains(), &stopping);

    let waited = tokio::time::timeout(Duration::from_secs(3600), serving).await;

    assert!(waited.is_err());
}

#[tokio::test(start_paused = true)]
async fn a_job_that_never_ends_holds_a_stop_for_fifteen_seconds_at_most() {
    let started = Instant::now();

    until_idle(|| 1).await;

    assert_eq!(started.elapsed(), Duration::from_secs(15));
}

#[tokio::test(start_paused = true)]
async fn the_modules_stop_as_soon_as_the_last_job_ends() {
    let left = Cell::new(3_usize);
    let started = Instant::now();

    until_idle(|| left.replace(left.get().saturating_sub(1))).await;

    assert_eq!(started.elapsed(), LOOK_EVERY * 3);
}

#[tokio::test]
async fn a_resume_position_that_cannot_be_written_waits_for_the_next_try() {
    let t = test_app();
    let reported = Reported {
        user_id: t.user_id.clone(),
        item_id: demo_item_id("The Matrix"),
        position_ms: 90_000,
        duration_ms: None,
    };
    t.state.progress.save(reported, ItemMarks::default(), 90);

    t.sql("ALTER TABLE progress RENAME TO away");
    write_what_is_pending(&t.state).await;
    t.sql("ALTER TABLE away RENAME TO progress");
    write_what_is_pending(&t.state).await;

    let written = t.state.db.value::<i64>("SELECT position_ms FROM progress", []);
    assert_eq!(written.unwrap(), 90_000);
}

#[cfg(unix)]
#[tokio::test]
async fn a_termination_signal_asks_the_server_to_stop() {
    use tokio::signal::unix::{SignalKind, signal};
    let _survives = signal(SignalKind::terminate()).unwrap();
    let mut asked = std::pin::pin!(terminated());
    tokio::select! {
        biased;
        () = &mut asked => panic!("nobody asked yet"),
        () = std::future::ready(()) => {}
    }

    let sent = tokio::process::Command::new("kill")
        .args(["-TERM", &std::process::id().to_string()])
        .status()
        .await
        .unwrap();

    assert!(sent.success());
    let stopped = tokio::time::timeout(Duration::from_secs(10), asked).await;
    assert!(stopped.is_ok());
}
