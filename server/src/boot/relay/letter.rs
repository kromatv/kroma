use anyhow::{ensure, Context, Result};
use axum::http::Uri;
use kroma_engine::services::jobs::now_ms;
use kroma_engine::services::relay::PURPOSE;
use kroma_http::{Fetch, Response};
use kroma_pass::{Identity, Purpose};
use serde_json::{json, Value};

const MAX_ANSWER_BYTES: u64 = 4096;
const MAX_TIME_SECS: u32 = 30;

/// Has the licence service at `to` told what `said` says, signed by this
/// server for `purpose`, for that service alone and for just now.
pub(super) fn send(
    key: &Identity,
    (to, purpose): (&str, Purpose),
    mut said: Value,
) -> Result<Response> {
    said["to"] = json!(host_of(to)?);
    said["ts"] = json!(now_ms() / 1000);
    let payload = said.to_string();
    let signature = key.sign(purpose, &[payload.as_bytes()]);
    let answer = Fetch::new()
        .purpose(PURPOSE)
        .max_time(MAX_TIME_SECS)
        .max_bytes(MAX_ANSWER_BYTES)
        .post_json(
            to,
            &json!({ "server": key.public(), "payload": payload, "signature": signature }),
        )
        .context("the licence service could not be reached")?;
    ensure!(answer.status == 200, "the licence service answered HTTP {}", answer.status);
    Ok(answer)
}

fn host_of(url: &str) -> Result<String> {
    let url: Uri = url.parse().context("the address of the licence service is no URL")?;
    ensure!(url.scheme_str() == Some("https"), "the licence service is called over https alone");
    let host = url.host().context("the address of the licence service has no host")?;
    Ok(host.to_owned())
}
