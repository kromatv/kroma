use axum::body::Body;
use axum::extract::Request;
use axum::routing::get;
use tokio::net::TcpListener;
use tokio::time::Instant;
use tower::ServiceExt;

use super::super::https::prepared;
use super::*;
use crate::api::test_support::test_app;

#[tokio::test(start_paused = true)]
async fn a_request_that_is_never_answered_holds_them_for_three_seconds_at_most() {
    let answering = Answering::default();
    let never = get(std::future::pending::<()>);
    let app = answering.followed(Router::new().route("/", never));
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

    assert_eq!(started.elapsed().as_secs(), 3);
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
