//! JSON bodies held between requests, sent in the encoding a caller accepts
//! without being compressed again for each one.

use std::sync::Arc;

use axum::body::Body;
use axum::extract::Request;
use axum::http::{HeaderMap, HeaderValue, StatusCode, header};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};

use crate::api::util::blocking;
use crate::services::sent_json::{Encoding, SentJson};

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

/// Send a [`Sent`] answer in the form the request's `Accept-Encoding`
/// prefers, made once and kept for the callers after it. Any other answer
/// passes untouched, and is compressed on the way out as before.
pub async fn encode(req: Request, next: Next) -> Response {
    let encoding = accepted(req.headers());
    let res = next.run(req).await;
    let Some(held) = res.extensions().get::<Arc<SentJson>>().cloned() else {
        return res;
    };
    let (mut parts, body) = res.into_parts();
    let vary = HeaderValue::from_static("accept-encoding");
    parts.headers.append(header::VARY, vary);
    let Some(name) = encoding.header().filter(|_| parts.status == StatusCode::OK) else {
        return Response::from_parts(parts, body);
    };
    let encoded = match blocking(move || Ok(held.in_encoding(encoding))).await {
        Ok(encoded) => encoded,
        Err(failed) => return failed,
    };
    parts.headers.remove(header::CONTENT_LENGTH);
    let named = HeaderValue::from_static(name);
    parts.headers.insert(header::CONTENT_ENCODING, named);
    Response::from_parts(parts, Body::from(encoded))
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
