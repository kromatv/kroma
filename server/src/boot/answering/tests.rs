use axum::body::Body;
use axum::routing::get;
use tokio::time::Instant;
use tower::ServiceExt;

use super::*;

async fn over_while_one_is_asked(answer_takes: Duration) -> Duration {
    let answering = Answering::default();
    let slow = get(move || tokio::time::sleep(answer_takes));
    let app = answering.followed(Router::new().route("/", slow));
    let asked = Request::get("/").body(Body::empty()).unwrap();
    let _asked = tokio::spawn(app.oneshot(asked));
    tokio::task::yield_now().await;
    let started = Instant::now();

    answering.over(Duration::from_secs(3)).await;

    started.elapsed()
}

#[tokio::test(start_paused = true)]
async fn it_is_over_once_the_last_answer_begins() {
    let waited = over_while_one_is_asked(Duration::from_secs(1)).await;

    assert_eq!(waited.as_secs(), 1);
}

#[tokio::test(start_paused = true)]
async fn a_request_that_is_never_answered_is_waited_for_no_longer_than_asked() {
    let waited = over_while_one_is_asked(Duration::from_secs(3600)).await;

    assert_eq!(waited.as_secs(), 3);
}
