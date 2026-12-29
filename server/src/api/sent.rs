//! JSON bodies sent in the encoding a caller accepts: one held between requests
//! is compressed once for them all, and any other in a single pass, which costs
//! half of a stream's.

use std::sync::Arc;

use axum::body::{Body, Bytes, HttpBody};
use axum::extract::Request;
use axum::http::{HeaderMap, HeaderValue, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use crate::api::etag::{is_json, whole};
use crate::api::util::{Answer, blocking};
use crate::services::sent_json::{Encoding, SentJson, compressed_once};
use crate::state::SharedState;

/// The size from which a body is compressed: a smaller one travels in one packet
/// as it is.
pub const WORTH_COMPRESSING: u64 = 1024;

const LARGE: usize = 64 * 1024;

/// A held JSON body as an answer: the JSON itself, which [`encode`] swaps
/// for the compressed form the caller asked for.
pub struct Sent(pub Arc<SentJson>);

impl IntoResponse for Sent {
    fn into_response(self) -> Response {
        let json = self.0.in_encoding(Encoding::Identity);
        let mut res = ([(header::CONTENT_TYPE, "application/json")], json).into_response();
        res.extensions_mut().insert(self.0);
        res
    }
}

/// The body `find` holds, or makes now, as an answer.
pub async fn held(
    state: SharedState,
    find: impl FnOnce(&SharedState) -> anyhow::Result<Arc<SentJson>> + Send + 'static,
) -> Answer {
    let body = blocking(move || find(&state)).await?;
    Ok(Sent(body).into_response())
}

/// Send a JSON answer in the form the request's `Accept-Encoding` prefers, and
/// say that it varies with it. The form of a [`Sent`] one is made once and kept
/// for the callers after it. An answer that is no JSON, a small one and one
/// whose length is not known pass untouched.
pub async fn encode(req: Request, next: Next) -> Result<Response, Response> {
    let encoding = accepted(req.headers());
    let mut res = next.run(req).await;
    if !is_worth_compressing(&res) {
        return Ok(res);
    }
    let varies = HeaderValue::from_static("accept-encoding");
    res.headers_mut().append(header::VARY, varies);
    match encoding.header() {
        Some(name) => encoded(res, encoding, name).await,
        None => Ok(res),
    }
}

async fn encoded(
    res: Response,
    encoding: Encoding,
    name: &'static str,
) -> Result<Response, Response> {
    let held = res.extensions().get::<Arc<SentJson>>().cloned();
    let (mut parts, body) = res.into_parts();
    let body = match held {
        Some(held) => blocking(move || Ok(held.in_encoding(encoding))).await?,
        None => in_one_pass(whole(body).await?, encoding).await?,
    };
    parts.headers.remove(header::CONTENT_LENGTH);
    let named = HeaderValue::from_static(name);
    parts.headers.insert(header::CONTENT_ENCODING, named);
    Ok(Response::from_parts(parts, Body::from(body)))
}

fn is_worth_compressing(res: &Response) -> bool {
    let length = res.body().size_hint().exact();
    is_json(res.headers())
        && !res.headers().contains_key(header::CONTENT_ENCODING)
        && length.is_some_and(|length| length >= WORTH_COMPRESSING)
}

async fn in_one_pass(json: Bytes, encoding: Encoding) -> Result<Bytes, Response> {
    if json.len() < LARGE {
        return Ok(compressed_once(json, encoding));
    }
    blocking(move || Ok(compressed_once(json, encoding))).await
}

fn accepted(headers: &HeaderMap) -> Encoding {
    let offers: Vec<(String, f32)> = headers
        .get_all(header::ACCEPT_ENCODING)
        .iter()
        .filter_map(|value| value.to_str().ok())
        .flat_map(|value| value.split(','))
        .filter_map(offer)
        .collect();
    let weight = |coding: &str| {
        let named = offers.iter().find(|(name, _)| name == coding);
        let any = offers.iter().find(|(name, _)| name == "*");
        named.or(any).map_or(0.0, |(_, q)| *q)
    };
    [(Encoding::Gzip, "gzip"), (Encoding::Brotli, "br")]
        .into_iter()
        .map(|(encoding, coding)| (encoding, weight(coding)))
        .filter(|(_, q)| *q > 0.0)
        .max_by(|a, b| a.1.total_cmp(&b.1))
        .map_or(Encoding::Identity, |(encoding, _)| encoding)
}

fn offer(part: &str) -> Option<(String, f32)> {
    let mut fields = part.split(';');
    let coding = fields.next()?.trim().to_ascii_lowercase();
    let weight = fields.find_map(|field| field.trim().strip_prefix("q="));
    let q = weight.map_or(Some(1.0), |q| q.trim().parse().ok())?;
    (!coding.is_empty()).then_some((coding, q))
}

#[cfg(test)]
mod tests;
