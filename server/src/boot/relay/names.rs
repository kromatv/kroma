use std::time::Duration;

use anyhow::{ensure, Context, Result};
use axum::http::Uri;
use kroma_engine::services::jobs::now_ms;
use kroma_engine::services::relay::{Way, PURPOSE};
use kroma_engine::services::server_key::{identity, RELAY_SETTING};
use kroma_engine::state::SharedState;
use kroma_http::Fetch;
use kroma_pass::Purpose;
use kroma_tls::Herald;
use serde::Deserialize;
use serde_json::json;

const LONGEST_WAIT_SECS: u64 = 120;
const MAX_ANSWER_BYTES: u64 = 4096;
const MAX_TIME_SECS: u32 = 30;

/// Has the licence service publish that this server's own account, and no
/// other, may have a certificate signed for its name. Without that, whoever
/// runs a relay could have one signed for the servers behind it.
pub(super) struct Names(pub(super) SharedState);

#[derive(Deserialize)]
struct Published {
    /// How many seconds before the authorities can be sure to read it.
    wait: u64,
}

#[async_trait::async_trait]
impl Herald for Names {
    async fn asking_from(&self, account: &str) -> Result<()> {
        let (state, account) = (self.0.clone(), account.to_owned());
        let published = tokio::task::spawn_blocking(move || publish(&state, &account)).await??;
        let wait = published.wait.min(LONGEST_WAIT_SECS);
        tokio::time::sleep(Duration::from_secs(wait)).await;
        Ok(())
    }
}

fn publish(state: &SharedState, account: &str) -> Result<Published> {
    let way = Way::read(&state.settings.get(RELAY_SETTING))?;
    let to = way
        .and_then(|way| way.names)
        .context("the licence service does not certify names yet")?;
    let key = identity(&state.settings, &state.db)?;
    let payload = json!({
        "to": host_of(&to)?,
        "ts": now_ms() / 1000,
        "account": account,
    })
    .to_string();
    let signature = key.sign(Purpose::Name, &[payload.as_bytes()]);
    let answer = Fetch::new()
        .purpose(PURPOSE)
        .max_time(MAX_TIME_SECS)
        .max_bytes(MAX_ANSWER_BYTES)
        .post_json(
            &to,
            &json!({ "server": key.public(), "payload": payload, "signature": signature }),
        )
        .context("the licence service could not be reached")?;
    ensure!(
        answer.status == 200,
        "the licence service would not publish this server's name (HTTP {})",
        answer.status
    );
    answer.json()
}

fn host_of(url: &str) -> Result<String> {
    let url: Uri = url.parse().context("where names are published is no URL")?;
    ensure!(url.scheme_str() == Some("https"), "names are published over https alone");
    let host = url.host().context("where names are published has no host")?;
    Ok(host.to_owned())
}
