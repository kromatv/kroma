//! TMDB lookups over connections kept between them, instead of one curl and one
//! TLS handshake each.

#![expect(
    clippy::disallowed_types,
    reason = "the TMDB client: answer asks the egress gate before every lookup, records its exchange, and leaves any ruling but direct to kroma_http::Fetch"
)]

use std::sync::{mpsc, LazyLock};
use std::time::Duration;

use anyhow::{Context, Result};
use kroma_http::Response;
use kroma_requests::tmdb::Ask;
use tokio::runtime::Runtime;

use crate::infra::direct_call::DirectCall;

static RUNTIME: LazyLock<Option<Runtime>> = LazyLock::new(|| {
    tokio::runtime::Builder::new_multi_thread()
        .worker_threads(1)
        .thread_name("kroma-tmdb")
        .enable_all()
        .build()
        .ok()
});

const PING_EVERY: Duration = Duration::from_secs(30);

static CLIENT: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .pool_idle_timeout(None)
        .http2_keep_alive_interval(PING_EVERY)
        .http2_keep_alive_while_idle(true)
        .build()
        .unwrap_or_default()
});

/// Has every TMDB lookup of this process go over the kept connections.
pub fn install() {
    kroma_requests::tmdb::keep_connections(answer);
}

fn answer(ask: &Ask<'_>) -> Option<Result<Response>> {
    let runtime = RUNTIME.as_ref()?;
    let call = DirectCall::ruled(ask.purpose, ask.url)?;
    let outcome = wait(runtime, request(ask));
    call.filed(
        outcome
            .as_ref()
            .map(|response| (response.status, response.body.len() as u64)),
    );
    Some(outcome)
}

fn request(ask: &Ask<'_>) -> reqwest::RequestBuilder {
    let mut request = CLIENT
        .get(ask.url)
        .query(ask.query)
        .timeout(Duration::from_secs(u64::from(ask.max_time_secs)));
    for (name, value) in ask.headers {
        request = request.header(*name, value);
    }
    request
}

fn wait(runtime: &Runtime, request: reqwest::RequestBuilder) -> Result<Response> {
    let (answered, reply) = mpsc::sync_channel(1);
    runtime.spawn(async move {
        let _ = answered.send(read(request).await);
    });
    reply.recv().context("the TMDB client stopped")?
}

async fn read(request: reqwest::RequestBuilder) -> Result<Response> {
    let response = request.send().await.map_err(reqwest::Error::without_url)?;
    let status = response.status().as_u16();
    let headers = response
        .headers()
        .iter()
        .filter_map(|(name, value)| Some((name.to_string(), value.to_str().ok()?.to_string())))
        .collect();
    let body = response
        .bytes()
        .await
        .map_err(reqwest::Error::without_url)?;
    Ok(Response {
        status,
        headers,
        body: body.to_vec(),
    })
}

#[cfg(test)]
mod tests;
