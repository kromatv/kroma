use std::cell::Cell;

use axum::body::Body;
use axum::routing::get;
use axum::serve::Listener;
use tokio::io::{AsyncReadExt as _, AsyncWriteExt as _};
use tokio::time::Instant;
use tokio_util::io::ReaderStream;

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
async fn a_film_still_being_sent_holds_a_stop_for_a_second_at_most() {
    let stopping = Notify::new();
    stopping.notify_one();
    let started = Instant::now();

    let answered = Answering::default();
    let stopped = until_drained(never_drains(), time_given(&stopping, &answered)).await;

    assert!(stopped.is_ok());
    assert_eq!(started.elapsed(), Duration::from_secs(1));
}

async fn a_film_without_end() -> Body {
    Body::from_stream(ReaderStream::new(tokio::io::repeat(0)))
}

#[expect(
    clippy::disallowed_methods,
    reason = "the test's own client of a listener on loopback"
)]
async fn asked(at: SocketAddr, path: &str) -> TcpStream {
    let mut line = TcpStream::connect(at).await.unwrap();
    let request = format!("GET {path} HTTP/1.1\r\nhost: here\r\nconnection: close\r\n\r\n");
    line.write_all(request.as_bytes()).await.unwrap();
    line
}

#[tokio::test]
async fn a_stop_waits_for_an_answer_that_is_late_and_not_for_the_end_of_a_film() {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = listener.local_addr().unwrap();
    let began = Arc::new(Notify::new());
    let begins = began.clone();
    let late = move || async move {
        begins.notify_one();
        tokio::time::sleep(BODIES_DRAIN + LOOK_EVERY).await;
        "at last"
    };
    let app = Router::new()
        .route("/film", get(a_film_without_end))
        .route("/late", get(late));
    let (stop, stopped) = tokio::sync::oneshot::channel::<()>();
    let serving = tokio::spawn(serve_until(listener, app, async {
        let _ = stopped.await;
    }));

    let mut film = asked(at, "/film").await;
    film.read_u8().await.unwrap();
    let mut answer = asked(at, "/late").await;
    began.notified().await;
    stop.send(()).unwrap();
    let mut said = String::new();
    answer.read_to_string(&mut said).await.unwrap();
    let still_serving = !serving.is_finished();
    let ended = tokio::time::timeout(ANSWERS_DRAIN, serving).await;

    assert!(said.ends_with("at last"));
    assert!(still_serving);
    assert!(ended.unwrap().unwrap().is_ok());
}

#[tokio::test(start_paused = true)]
async fn a_server_that_drains_in_time_stops_without_waiting() {
    let stopping = Notify::new();
    stopping.notify_one();
    let started = Instant::now();

    let drained = std::future::ready(Ok(()));
    let stopped = until_drained(drained, time_given(&stopping, &Answering::default())).await;

    assert!(stopped.is_ok());
    assert_eq!(started.elapsed(), Duration::ZERO);
}

#[tokio::test(start_paused = true)]
async fn the_window_opens_only_once_the_stop_is_signalled() {
    let stopping = Notify::new();
    let answered = Answering::default();
    let serving = until_drained(never_drains(), time_given(&stopping, &answered));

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
async fn a_signal_sent_before_anybody_waits_for_it_stops_the_server() {
    use tokio::signal::unix::{SignalKind, signal};
    let kinds = [
        ("-INT", SignalKind::interrupt()),
        ("-TERM", SignalKind::terminate()),
    ];
    for (kind, survived) in kinds {
        let _survives = signal(survived).unwrap();
        let asked = signalled();

        let sent = tokio::process::Command::new("kill")
            .args([kind, &std::process::id().to_string()])
            .status()
            .await
            .unwrap();
        let stopped = tokio::time::timeout(Duration::from_secs(10), asked).await;

        assert!(sent.success());
        assert!(stopped.is_ok(), "{kind}");
    }
}

#[cfg(unix)]
#[tokio::test(start_paused = true)]
async fn a_signal_no_program_can_listen_for_asks_for_no_stop() {
    let kill = tokio::signal::unix::SignalKind::from_raw(9);

    let stopped = tokio::time::timeout(ANSWERS_DRAIN, next(kill)).await;

    assert!(stopped.is_err());
}
