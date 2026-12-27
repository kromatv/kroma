//! The ACME client's requests, sent through the server's own HTTP transport so
//! the network rules and the journal see them like any other.

use std::future::Future;
use std::pin::Pin;

use anyhow::{Context, Result};
use bytes::Bytes;
use http::request::Parts;
use http::{HeaderMap, Method, Request, header};
use http_body_util::BodyExt;
use instant_acme::{BodyWrapper, BytesResponse, Error, HttpClient};
use kroma_http::Fetch;

use super::PURPOSE;

const MAX_BYTES: u64 = 256 * 1024;
const MAX_TIME_SECS: u32 = 30;

pub(super) struct Outbound;

impl HttpClient for Outbound {
    fn request(
        &self,
        request: Request<BodyWrapper<Bytes>>,
    ) -> Pin<Box<dyn Future<Output = Result<BytesResponse, Error>> + Send>> {
        Box::pin(async move {
            let (head, body) = request.into_parts();
            let Ok(body) = body.collect().await;
            let body = body.to_bytes();
            tokio::task::spawn_blocking(move || exchange(&head, &body))
                .await
                .map_err(anyhow::Error::from)
                .flatten()
                .map_err(|failed| Error::Other(failed.into()))
        })
    }
}

fn exchange(head: &Parts, body: &[u8]) -> Result<BytesResponse> {
    let url = head.uri.to_string();
    let call = carrying(&head.headers)?;
    let answered = if head.method == Method::POST {
        let kind = head.headers.get(header::CONTENT_TYPE);
        let kind = kind.context("a body with no type")?.to_str()?;
        call.post_bytes(&url, kind, body)?
    } else {
        call.get(&url)?
    };
    told(&head.method, answered)
}

fn carrying(headers: &HeaderMap) -> Result<Fetch> {
    let mut call = Fetch::new()
        .purpose(PURPOSE)
        .max_time(MAX_TIME_SECS)
        .max_bytes(MAX_BYTES);
    for (name, value) in headers {
        if name != header::CONTENT_TYPE {
            call = call.header(name.as_str(), value.to_str()?);
        }
    }
    Ok(call)
}

fn told(method: &Method, answered: kroma_http::Response) -> Result<BytesResponse> {
    let status = match answered.status {
        204 if method == Method::HEAD => 200,
        status => status,
    };
    let mut response = http::Response::builder().status(status);
    for (name, value) in &answered.headers {
        response = response.header(name, value);
    }
    let body = http_body_util::Full::new(Bytes::from(answered.body));
    Ok(response.body(body)?.into())
}
