use std::sync::Arc;
use std::time::Duration;

use axum::body::{Body, BodyDataStream};
use axum::extract::{Request as HttpRequest, State};
use axum::http::StatusCode;
use axum::http::request::Parts;
use axum::response::{IntoResponse, Response as HttpResponse};
use futures_util::StreamExt;
use kroma_wasm_host::{Header, Request, Response};
use tokio::sync::{Semaphore, SemaphorePermit};

use super::pool::{Pool, with_a_slot};

const MAX_REQUEST_BYTES: usize = 64 * 1024 * 1024;
const SMALL_BODY_BYTES: usize = 1024 * 1024;
const LARGE_BODIES_AT_ONCE: usize = 4;
const QUIET_LIMIT: Duration = Duration::from_secs(30);
const PERMIT_WAIT: Duration = Duration::from_secs(10);

static LARGE_BODIES: Semaphore = Semaphore::const_new(LARGE_BODIES_AT_ONCE);

struct Intake<'a> {
    large: &'a Semaphore,
    quiet: Duration,
    wait: Duration,
    small: usize,
    max: usize,
}

struct Held<'a> {
    bytes: Vec<u8>,
    permit: Option<SemaphorePermit<'a>>,
}

impl<'a> Intake<'a> {
    async fn read(&self, body: Body) -> Result<Held<'a>, StatusCode> {
        let mut frames = body.into_data_stream();
        let mut bytes = Vec::new();
        if self.fill(&mut frames, &mut bytes, self.small).await? {
            return Ok(Held {
                bytes,
                permit: None,
            });
        }
        let permit = tokio::time::timeout(self.wait, self.large.acquire())
            .await
            .ok()
            .and_then(Result::ok)
            .ok_or(StatusCode::SERVICE_UNAVAILABLE)?;
        if !self.fill(&mut frames, &mut bytes, self.max).await? {
            return Err(StatusCode::PAYLOAD_TOO_LARGE);
        }
        Ok(Held {
            bytes,
            permit: Some(permit),
        })
    }

    async fn fill(
        &self,
        frames: &mut BodyDataStream,
        into: &mut Vec<u8>,
        limit: usize,
    ) -> Result<bool, StatusCode> {
        while into.len() <= limit {
            let next = tokio::time::timeout(self.quiet, frames.next())
                .await
                .map_err(|_| StatusCode::REQUEST_TIMEOUT)?;
            match next {
                None => return Ok(true),
                Some(Ok(chunk)) => into.extend_from_slice(&chunk),
                Some(Err(_)) => return Err(StatusCode::BAD_REQUEST),
            }
        }
        Ok(false)
    }
}

fn intake() -> Intake<'static> {
    Intake {
        large: &LARGE_BODIES,
        quiet: QUIET_LIMIT,
        wait: PERMIT_WAIT,
        small: SMALL_BODY_BYTES,
        max: MAX_REQUEST_BYTES,
    }
}

fn call_of(parts: &Parts, body: Vec<u8>) -> Request {
    Request {
        method: parts.method.to_string(),
        path: parts.uri.path_and_query().map_or_else(
            || parts.uri.path().to_string(),
            |path| path.as_str().to_string(),
        ),
        headers: parts
            .headers
            .iter()
            .filter_map(|(name, value)| {
                Some(Header {
                    name: name.as_str().to_string(),
                    value: value.to_str().ok()?.to_string(),
                })
            })
            .collect(),
        body,
    }
}

fn http_of(response: Response) -> HttpResponse {
    let mut built = axum::http::Response::builder().status(response.status);
    for header in &response.headers {
        built = built.header(header.name.as_str(), header.value.as_str());
    }
    built
        .body(Body::from(response.body))
        .unwrap_or_else(|_| StatusCode::BAD_GATEWAY.into_response())
}

pub(super) async fn answer(State(pool): State<Arc<Pool>>, request: HttpRequest) -> HttpResponse {
    let (parts, body) = request.into_parts();
    let held = match intake().read(body).await {
        Ok(held) => held,
        Err(refused) => return refused.into_response(),
    };
    let call = call_of(&parts, held.bytes);
    let answered = with_a_slot(&pool, move |pool| pool.call(&call)).await;
    drop(held.permit);
    match answered {
        Some(Ok(response)) => http_of(response),
        Some(Err(reason)) => (StatusCode::BAD_GATEWAY, reason).into_response(),
        None => StatusCode::SERVICE_UNAVAILABLE.into_response(),
    }
}

#[cfg(test)]
mod tests {
    use axum::body::Bytes;

    use super::*;

    fn intake_over(large: &Semaphore) -> Intake<'_> {
        Intake {
            large,
            quiet: Duration::from_millis(50),
            wait: Duration::from_millis(50),
            small: 4,
            max: 16,
        }
    }

    fn body_of(bytes: usize) -> Body {
        Body::from(vec![b'x'; bytes])
    }

    fn body_that_stops_after(bytes: usize) -> Body {
        let chunk = Ok::<_, std::io::Error>(Bytes::from(vec![b'x'; bytes]));
        let first = futures_util::stream::iter([chunk]);
        Body::from_stream(first.chain(futures_util::stream::pending()))
    }

    #[tokio::test]
    async fn a_small_body_is_read_without_a_large_body_permit() {
        let none_free = Semaphore::new(0);

        let held = intake_over(&none_free).read(body_of(4)).await;

        assert_eq!(held.map(|held| held.bytes.len()), Ok(4));
    }

    #[tokio::test]
    async fn a_large_body_holds_a_permit_until_it_is_let_go() {
        let one_free = Semaphore::new(1);

        let held = intake_over(&one_free).read(body_of(12)).await.unwrap();

        assert_eq!(held.bytes.len(), 12);
        assert_eq!(one_free.available_permits(), 0);
        drop(held);
        assert_eq!(one_free.available_permits(), 1);
    }

    #[tokio::test]
    async fn a_large_body_is_refused_when_no_permit_frees_up_in_time() {
        let none_free = Semaphore::new(0);

        let held = intake_over(&none_free).read(body_of(12)).await;

        assert_eq!(held.err(), Some(StatusCode::SERVICE_UNAVAILABLE));
    }

    #[tokio::test]
    async fn a_body_past_the_limit_is_refused() {
        let one_free = Semaphore::new(1);

        let held = intake_over(&one_free).read(body_of(17)).await;

        assert_eq!(held.err(), Some(StatusCode::PAYLOAD_TOO_LARGE));
    }

    #[tokio::test]
    async fn a_body_that_stops_arriving_is_refused_and_frees_its_permit() {
        let one_free = Semaphore::new(1);

        let held = intake_over(&one_free).read(body_that_stops_after(8)).await;

        assert_eq!(held.err(), Some(StatusCode::REQUEST_TIMEOUT));
        assert_eq!(one_free.available_permits(), 1);
    }
}
