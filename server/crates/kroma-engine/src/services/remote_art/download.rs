//! The download behind [`super::fetch`], over connections kept between images.

#![expect(
    clippy::disallowed_types,
    reason = "the artwork client: save asks the egress gate before every image, records its exchange, and leaves any ruling but direct to kroma_http::Fetch"
)]

use std::path::Path;
use std::sync::LazyLock;
use std::time::{Duration, Instant};

use anyhow::{bail, Result};
use kroma_http::egress::{self, Decision, Exchange};
use tokio::io::AsyncWriteExt;

const PURPOSE: &str = "artwork";
const MAX_TIME: Duration = Duration::from_secs(25);
const MAX_BYTES: u64 = 32 * 1024 * 1024;

static CLIENT: LazyLock<reqwest::Client> = LazyLock::new(|| {
    reqwest::Client::builder()
        .timeout(MAX_TIME)
        .build()
        .unwrap_or_default()
});

struct Saved {
    status: u16,
    bytes: u64,
}

impl Saved {
    fn kept(&self) -> bool {
        (200..300).contains(&self.status)
    }
}

pub(super) async fn save(url: &str, tmp: &Path) -> bool {
    let (target, ruling) = egress::rule_url(PURPOSE, "GET", url);
    if ruling.decision != Decision::Direct {
        return through_curl(url, tmp).await;
    }
    let started = Instant::now();
    let (host, port) = target.map_or((String::new(), 0), |target| (target.host, target.port));
    let (mut exchange, _) = Exchange::direct_only(PURPOSE, "GET", host, port, ruling, "");
    let outcome = write_body(url, tmp).await;
    exchange.status = outcome.as_ref().ok().map(|saved| saved.status);
    exchange.bytes_in = outcome.as_ref().map_or(0, |saved| saved.bytes);
    exchange.duration_ms = u64::try_from(started.elapsed().as_millis()).unwrap_or(u64::MAX);
    exchange.error = outcome
        .as_ref()
        .err()
        .map(|error| egress::scrubbed(&format!("{error:#}"), url, &exchange.host));
    egress::record(exchange);
    outcome.is_ok_and(|saved| saved.kept())
}

async fn write_body(url: &str, tmp: &Path) -> Result<Saved> {
    let response = CLIENT.get(url).send().await?;
    let mut saved = Saved {
        status: response.status().as_u16(),
        bytes: 0,
    };
    if saved.kept() {
        saved.bytes = copy_to(response, tmp).await?;
    }
    Ok(saved)
}

async fn copy_to(mut response: reqwest::Response, tmp: &Path) -> Result<u64> {
    let mut file = tokio::fs::File::create(tmp).await?;
    let mut bytes = 0u64;
    while let Some(chunk) = response.chunk().await? {
        bytes += chunk.len() as u64;
        if bytes > MAX_BYTES {
            bail!("the image is larger than {MAX_BYTES} bytes");
        }
        file.write_all(&chunk).await?;
    }
    file.flush().await?;
    Ok(bytes)
}

async fn through_curl(url: &str, tmp: &Path) -> bool {
    let (url, tmp) = (url.to_string(), tmp.to_path_buf());
    let download = kroma_perf::carry(move || {
        kroma_http::Fetch::new()
            .purpose(PURPOSE)
            .max_time(25)
            .max_bytes(MAX_BYTES)
            .download(&url, &tmp)
            .is_ok_and(|response| response.ensure_ok().is_ok())
            && tmp.exists()
    });
    tokio::task::spawn_blocking(download).await.unwrap_or(false)
}

#[cfg(test)]
mod tests;
