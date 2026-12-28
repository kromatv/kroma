use axum::body::Body;
use axum::routing::get;
use tokio::net::TcpListener;
use tokio::time::Instant;
use tower::ServiceExt;

use super::super::https::prepared;
use super::*;
use crate::api::test_support::test_app;

async fn closed_while_one_is_asked(answer_takes: Duration) -> Duration {
    let answering = Arc::new(RwLock::new(()));
    let app = Router::new()
        .route("/", get(move || tokio::time::sleep(answer_takes)))
        .layer(from_fn_with_state(answering.clone(), answered));
    let ways = WaysBeside {
        https: Handle::new(),
        followed: [JoinSet::new(), JoinSet::new()],
        answering,
    };
    let asked = Request::get("/").body(Body::empty()).unwrap();
    let _asked = tokio::spawn(app.oneshot(asked));
    tokio::task::yield_now().await;
    let started = Instant::now();

    ways.close().await;

    started.elapsed()
}

#[tokio::test(start_paused = true)]
async fn they_close_once_the_last_request_is_answered() {
    let waited = closed_while_one_is_asked(Duration::from_secs(1)).await;

    assert_eq!(waited.as_secs(), 1);
}

#[tokio::test(start_paused = true)]
async fn a_request_that_is_never_answered_holds_them_for_three_seconds_at_most() {
    let waited = closed_while_one_is_asked(Duration::from_secs(3600)).await;

    assert_eq!(waited.as_secs(), 3);
}

#[tokio::test(flavor = "multi_thread")]
async fn the_servers_own_https_opens_and_closes_with_them() {
    let t = test_app();
    let any_port = prepared(&t.state, 0).unwrap();
    let ways = WaysBeside::open(&t.state, Router::new(), Some(any_port));

    let port = ways.https.listening().await.unwrap().port();
    let while_open = TcpListener::bind(("127.0.0.1", port)).await;
    ways.close().await;
    let freed = tokio::time::timeout(Duration::from_secs(10), async {
        while TcpListener::bind(("127.0.0.1", port)).await.is_err() {
            tokio::time::sleep(Duration::from_millis(10)).await;
        }
    })
    .await;

    assert!(while_open.is_err());
    assert!(freed.is_ok());
}
