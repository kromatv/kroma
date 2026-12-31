//! Says in the log what each answer to a download carried and how long it took.

use std::mem::DropGuard;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::Arc;
use std::time::{Duration, Instant};

use axum::body::Body;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use tracing::info;

use crate::api::accounts::user_agent;
use crate::api::profiling::body::timed;

struct Carried {
    app: String,
    status: StatusCode,
    range: String,
    bytes: u64,
    since: Instant,
    /// For how many microseconds the phone waited for the server.
    waited: Arc<AtomicU64>,
}

impl Carried {
    fn by(response: &Response, asked: &HeaderMap) -> Self {
        let range = response.headers().get(header::CONTENT_RANGE);
        Carried {
            app: user_agent(asked).unwrap_or_default(),
            status: response.status(),
            range: range
                .and_then(|range| range.to_str().ok())
                .unwrap_or_default()
                .to_owned(),
            bytes: 0,
            since: Instant::now(),
            waited: Arc::default(),
        }
    }

    fn tell(self) {
        let (app, range, bytes) = (self.app, self.range, self.bytes);
        let (status, seconds) = (self.status.as_u16(), self.since.elapsed().as_secs());
        let waited = self.waited.load(Ordering::Relaxed) / 1000;
        let waited = Duration::from_millis(waited).as_secs_f64();
        info!(
            app,
            status, range, bytes, seconds, waited, "download answered"
        );
    }
}

pub(super) fn told(response: Response, asked: &HeaderMap) -> Response {
    let carried = Carried::by(&response, asked);
    let waited = Arc::clone(&carried.waited);
    let mut carried = DropGuard::new(carried, Carried::tell);
    response.map(|body| {
        let body = timed(body, move |piece| {
            waited.fetch_add(piece.as_micros() as u64, Ordering::Relaxed);
        });
        Body::new(body.map_frame(move |frame| {
            carried.bytes += frame.data_ref().map_or(0, |data| data.len() as u64);
            frame
        }))
    })
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;
    use std::time::Duration;

    use axum::body::Body;
    use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
    use axum::response::Response;
    use http_body_util::BodyExt;
    use tokio::io::AsyncWriteExt;
    use tokio_util::io::ReaderStream;

    use super::told;

    async fn log_of(film: Body, read: impl AsyncFnOnce(Body)) -> String {
        let log = tempfile::NamedTempFile::new().unwrap();
        let writer = Mutex::new(log.reopen().unwrap());
        let lines = tracing_subscriber::fmt()
            .with_ansi(false)
            .with_writer(writer);
        let listening = tracing::subscriber::set_default(lines.finish());
        let asked = HeaderMap::from_iter([(
            header::USER_AGENT,
            HeaderValue::from_static("KROMA/7 CFNetwork/3"),
        )]);
        let sent = Response::builder()
            .status(StatusCode::PARTIAL_CONTENT)
            .header(header::CONTENT_RANGE, "bytes 5-8/9")
            .body(film)
            .unwrap();

        read(told(sent, &asked).into_body()).await;

        drop(listening);
        tokio::fs::read_to_string(log.path()).await.unwrap()
    }

    #[tokio::test]
    async fn an_answer_read_to_its_end_says_who_asked_and_what_it_carried() {
        let log = log_of(Body::from("film"), async |body| {
            assert_eq!(body.collect().await.unwrap().to_bytes(), "film");
        })
        .await;

        assert!(log.contains("download answered"), "{log}");
        assert!(
            log.contains(r#"app="KROMA/7 CFNetwork/3" status=206"#),
            "{log}"
        );
        assert!(
            log.contains(r#"range="bytes 5-8/9" bytes=4 seconds=0 waited=0.0"#),
            "{log}"
        );
    }

    #[tokio::test]
    async fn an_answer_says_for_how_long_the_phone_waited_for_the_server() {
        const LATE: Duration = Duration::from_millis(80);
        let (mut server, late) = tokio::io::duplex(16);
        tokio::spawn(async move {
            tokio::time::sleep(LATE).await;
            server.write_all(b"film").await
        });

        let log = log_of(Body::from_stream(ReaderStream::new(late)), async |body| {
            body.collect().await.unwrap();
        })
        .await;

        let (_, waited) = log.trim_end().rsplit_once("waited=").unwrap();
        let waited: f64 = waited.parse().unwrap();
        assert!((0.08..1.0).contains(&waited), "{log}");
    }

    #[tokio::test]
    async fn an_answer_the_phone_left_says_so_once() {
        let log = log_of(Body::from("film"), async |body| drop(body)).await;

        assert_eq!(log.matches("bytes=0").count(), 1, "{log}");
        assert_eq!(log.lines().count(), 1, "{log}");
    }
}
