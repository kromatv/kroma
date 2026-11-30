use axum::Json;
use axum::http::{StatusCode, header};
use axum::response::{IntoResponse, Response};
use kroma_module_sdk::http::Response as Answered;
use serde::Serialize;
use serde::de::DeserializeOwned;

use super::{Unanswered, is_unserved};

/// How a method's answer travels: `{"Ok": T}` or `{"Err": text}` with a
/// `200`, `T` itself with a `200` and text with a `502`, or raw bytes.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Envelope {
    Result,
    Bare,
    Bytes,
}

/// Both ends of one [`Envelope`] for an answer `A`: the provider's reply and
/// the consumer's reading of it.
pub trait Encoding<A>: 'static {
    const KIND: Envelope;

    fn reply(outcome: crate::Result<A>) -> Response;

    fn read(answered: Answered) -> Result<A, Unanswered>;
}

/// [`Envelope::Result`].
pub struct ResultEnvelope;

/// [`Envelope::Bare`].
pub struct BareEnvelope;

/// [`Envelope::Bytes`]: a provider failing with a `404` answers `404`.
pub struct BytesEnvelope;

impl<A: Serialize + DeserializeOwned> Encoding<A> for ResultEnvelope {
    const KIND: Envelope = Envelope::Result;

    fn reply(outcome: crate::Result<A>) -> Response {
        match outcome {
            Ok(answer) => Json(Ok::<A, String>(answer)).into_response(),
            Err(error) if is_unserved(&error) => unserved(),
            Err(error) => Json(Err::<A, String>(error.to_string())).into_response(),
        }
    }

    fn read(answered: Answered) -> Result<A, Unanswered> {
        match ok(answered)?.json::<Result<A, String>>() {
            Ok(Ok(answer)) => Ok(answer),
            Ok(Err(why)) => Err(Unanswered::Refused(why)),
            Err(e) => Err(Unanswered::Unreadable(format!("{e:#}"))),
        }
    }
}

impl<A: Serialize + DeserializeOwned> Encoding<A> for BareEnvelope {
    const KIND: Envelope = Envelope::Bare;

    fn reply(outcome: crate::Result<A>) -> Response {
        match outcome {
            Ok(answer) => Json(answer).into_response(),
            Err(error) if is_unserved(&error) => unserved(),
            Err(error) => (StatusCode::BAD_GATEWAY, error.to_string()).into_response(),
        }
    }

    fn read(answered: Answered) -> Result<A, Unanswered> {
        ok(answered)?
            .json()
            .map_err(|e| Unanswered::Unreadable(format!("{e:#}")))
    }
}

impl Encoding<Vec<u8>> for BytesEnvelope {
    const KIND: Envelope = Envelope::Bytes;

    fn reply(outcome: crate::Result<Vec<u8>>) -> Response {
        match outcome {
            Ok(bytes) => {
                ([(header::CONTENT_TYPE, "application/octet-stream")], bytes).into_response()
            }
            Err(error) if error.status() == StatusCode::NOT_FOUND => {
                (StatusCode::NOT_FOUND, error.to_string()).into_response()
            }
            Err(error) => (StatusCode::BAD_GATEWAY, error.to_string()).into_response(),
        }
    }

    fn read(answered: Answered) -> Result<Vec<u8>, Unanswered> {
        Ok(ok(answered)?.body)
    }
}

fn ok(answered: Answered) -> Result<Answered, Unanswered> {
    match (200..300).contains(&answered.status) {
        true => Ok(answered),
        false => Err(Unanswered::Refused(answered.text())),
    }
}

fn unserved() -> Response {
    (StatusCode::NOT_FOUND, "this method is not served").into_response()
}
