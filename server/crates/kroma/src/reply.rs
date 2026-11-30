use axum::response::{IntoResponse, Response};
use axum::Json;
use serde::Serialize;

use crate::Result;

/// What a point handler answers: the `{ "Ok": … }` or `{ "Err": "…" }`
/// envelope a peer's [`call`](crate::host::call) reads. The error's whole text
/// goes to the peer, which is a module and not a client. A handler ends with
/// `.into()` on its [`Result`].
pub struct Reply<T>(Result<T>);

impl<T> From<Result<T>> for Reply<T> {
    fn from(result: Result<T>) -> Self {
        Self(result)
    }
}

impl<T: Serialize> IntoResponse for Reply<T> {
    fn into_response(self) -> Response {
        Json(self.0.map_err(|failed| failed.to_string())).into_response()
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Error;

    async fn sent(reply: Reply<u32>) -> serde_json::Value {
        let bytes = axum::body::to_bytes(reply.into_response().into_body(), 1 << 10)
            .await
            .unwrap();
        serde_json::from_slice(&bytes).unwrap()
    }

    #[tokio::test]
    async fn a_reply_carries_its_value_in_the_envelope_a_peer_reads() {
        let reply = Reply::from(Ok(7));

        let body = sent(reply).await;

        assert_eq!(body, serde_json::json!({ "Ok": 7 }));
    }

    #[tokio::test]
    async fn a_failed_reply_carries_the_whole_cause_to_the_peer() {
        let failed = anyhow::anyhow!("disk full").context("saving the index");

        let body = sent(Reply::from(Err(Error::from(failed)))).await;

        assert_eq!(
            body,
            serde_json::json!({ "Err": "saving the index: disk full" })
        );
    }
}
