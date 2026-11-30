//! The points this module answers, and the ones it calls.

pub mod client;
pub mod indexers;
pub mod ledger;
pub mod vpn;

use std::sync::Arc;

use kroma::host::{service, HostCtx};
use kroma::point::Unanswered;
use serde::de::DeserializeOwned;
use serde::Serialize;

use crate::DownloadManager;

fn manager<S: HostCtx>(host: &S) -> anyhow::Result<Arc<DownloadManager>> {
    service::<DownloadManager>(host)
        .ok_or_else(|| anyhow::anyhow!("the download manager is not running yet"))
}

pub(crate) fn answered<T>(outcome: Result<T, Unanswered>) -> anyhow::Result<T> {
    outcome.map_err(|unanswered| match unanswered {
        Unanswered::Refused(why) => anyhow::anyhow!(why),
        other => anyhow::Error::new(other),
    })
}

fn rewire<T: DeserializeOwned>(kept: &impl Serialize) -> anyhow::Result<T> {
    Ok(serde_json::from_value(serde_json::to_value(kept)?)?)
}

#[cfg(test)]
mod conformance;

#[cfg(test)]
async fn post(
    app: kroma::Router,
    host: kroma::testing::StubHost,
    path: &str,
    body: serde_json::Value,
) -> (kroma::axum::http::StatusCode, serde_json::Value) {
    let req = kroma::axum::http::Request::post(path)
        .header("content-type", "application/json")
        .body(kroma::axum::body::Body::from(body.to_string()))
        .unwrap();
    let app = app.with_state(kroma::testing::ctx(host).into());
    let resp = tower::ServiceExt::oneshot(app, req).await.unwrap();
    let status = resp.status();
    let bytes = kroma::axum::body::to_bytes(resp.into_body(), usize::MAX)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null),
    )
}
