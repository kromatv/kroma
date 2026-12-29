//! What a request waits for the rest of its own body: the caller's network,
//! and no work of this server.

use std::pin::Pin;
use std::task::{Context, Poll};
use std::time::Instant;

use axum::body::{Body, Bytes, HttpBody};
use axum::extract::Request;
use http_body::{Frame, SizeHint};
use kroma_perf::Scope;

struct Awaited {
    body: Body,
    scope: Scope,
    since: Option<Instant>,
}

pub(super) fn awaited(request: Request, scope: &Scope) -> Request {
    if request.body().is_end_stream() {
        return request;
    }
    let scope = scope.clone();
    request.map(|body| {
        Body::new(Awaited {
            body,
            scope,
            since: None,
        })
    })
}

impl HttpBody for Awaited {
    type Data = Bytes;
    type Error = axum::Error;

    fn poll_frame(
        mut self: Pin<&mut Self>,
        cx: &mut Context<'_>,
    ) -> Poll<Option<Result<Frame<Bytes>, axum::Error>>> {
        let next = Pin::new(&mut self.body).poll_frame(cx);
        if next.is_pending() {
            self.since.get_or_insert_with(Instant::now);
        } else if let Some(since) = self.since.take() {
            self.scope.leave_out(since.elapsed());
        }
        next
    }

    fn is_end_stream(&self) -> bool {
        self.body.is_end_stream()
    }

    fn size_hint(&self) -> SizeHint {
        self.body.size_hint()
    }
}

#[cfg(test)]
mod tests {
    use std::time::{Duration, Instant};

    use axum::body::{Body, HttpBody};
    use axum::extract::Request;
    use kroma_perf::profiler;
    use tokio::io::AsyncWriteExt;
    use tokio_util::io::ReaderStream;

    use super::awaited;

    const ON_THE_WAY: Duration = Duration::from_millis(80);

    #[tokio::test]
    async fn a_body_still_on_its_way_is_no_time_of_the_server() {
        let asked = Instant::now();
        let scope = profiler().request("POST", "/api/late").unwrap();
        let (mut caller, arriving) = tokio::io::duplex(16);
        let sent = Body::from_stream(ReaderStream::new(arriving));
        tokio::spawn(async move {
            tokio::time::sleep(ON_THE_WAY).await;
            caller.write_all(b"{}").await
        });

        let request = awaited(Request::new(sent), &scope);
        let body = axum::body::to_bytes(request.into_body(), 16).await.unwrap();
        let finished = profiler().finish(&scope, Some(200), None);

        assert_eq!(body, "{}");
        assert!(finished.total + ON_THE_WAY / 2 < asked.elapsed());
    }

    #[test]
    fn a_body_keeps_the_length_it_came_with() {
        let scope = profiler().request("POST", "/api/length").unwrap();

        let request = awaited(Request::new(Body::from("{}")), &scope);

        assert_eq!(request.body().size_hint().exact(), Some(2));
        assert!(!request.body().is_end_stream());
    }

    #[test]
    fn a_request_with_no_body_goes_on_as_it_came() {
        let scope = profiler().request("GET", "/api/nothing").unwrap();

        let request = awaited(Request::new(Body::empty()), &scope);

        assert!(request.body().is_end_stream());
    }
}
