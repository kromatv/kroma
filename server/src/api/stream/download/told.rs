//! Says in the log what each answer to a download carried and how long it took.

use std::mem::DropGuard;
use std::time::Instant;

use axum::body::Body;
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::Response;
use http_body_util::BodyExt;
use tracing::info;

use crate::api::accounts::user_agent;

struct Carried {
    app: String,
    status: StatusCode,
    range: String,
    bytes: u64,
    since: Instant,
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
        }
    }

    fn tell(self) {
        info!(
            app = self.app,
            status = self.status.as_u16(),
            range = self.range,
            bytes = self.bytes,
            seconds = self.since.elapsed().as_secs(),
            "a download's answer ended"
        );
    }
}

pub(super) fn told(response: Response, asked: &HeaderMap) -> Response {
    let mut carried = DropGuard::new(Carried::by(&response, asked), Carried::tell);
    response.map(|body| {
        Body::new(body.map_frame(move |frame| {
            if let Some(data) = frame.data_ref() {
                carried.bytes += data.len() as u64;
            }
            frame
        }))
    })
}

#[cfg(test)]
mod tests {
    use std::sync::Mutex;

    use axum::body::Body;
    use axum::http::{header, HeaderMap, HeaderValue, StatusCode};
    use axum::response::Response;
    use http_body_util::BodyExt;

    use super::told;

    async fn log_of(read: impl AsyncFnOnce(Body)) -> String {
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
            .body(Body::from("film"))
            .unwrap();

        read(told(sent, &asked).into_body()).await;

        drop(listening);
        tokio::fs::read_to_string(log.path()).await.unwrap()
    }

    #[tokio::test]
    async fn an_answer_read_to_its_end_says_who_asked_and_what_it_carried() {
        let log = log_of(async |body| {
            assert_eq!(body.collect().await.unwrap().to_bytes(), "film");
        })
        .await;

        assert!(log.contains("a download's answer ended"), "{log}");
        assert!(
            log.contains(r#"app="KROMA/7 CFNetwork/3" status=206"#),
            "{log}"
        );
        assert!(
            log.contains(r#"range="bytes 5-8/9" bytes=4 seconds=0"#),
            "{log}"
        );
    }

    #[tokio::test]
    async fn an_answer_the_phone_left_says_so_once() {
        let log = log_of(async |body| drop(body)).await;

        assert_eq!(log.matches("bytes=0").count(), 1, "{log}");
        assert_eq!(log.lines().count(), 1, "{log}");
    }
}
