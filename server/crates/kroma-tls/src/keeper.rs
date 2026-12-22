//! Keeps a signed certificate for the address the internet reaches this server
//! at: asks for one, renews it halfway through its life, and withdraws it when
//! the address goes away.

use std::net::IpAddr;
use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Result;

use crate::authority::Authority;
use crate::kept::Kept;
use crate::shown::{Shown, certified};

const HOUR_MS: i64 = 3_600_000;
const LIFE_MS: i64 = 156 * HOUR_MS;
const RENEW_AFTER_MS: i64 = 72 * HOUR_MS;
const FIRST_WAIT_MS: i64 = 15 * 60_000;
const LONGEST_WAIT_MS: i64 = 6 * HOUR_MS;

/// Where the signed certificate stands.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Standing {
    /// No address to sign for.
    #[default]
    Idle,
    /// A certificate for `ip` is shown to the internet.
    Signed { ip: IpAddr, until_ms: i64 },
    /// The last try failed, for `why`; the next one is not before `retry_ms`.
    Failed { why: String, retry_ms: i64 },
}

#[derive(Debug, Default)]
struct Waiting {
    ip: Option<IpAddr>,
    failures: u32,
    until_ms: i64,
    why: String,
}

/// The signed certificate of one server.
pub struct Keeper {
    folder: PathBuf,
    authority: Authority,
    shown: Arc<Shown>,
    kept: Option<Kept>,
    waiting: Waiting,
}

impl Keeper {
    /// Keep the certificate in `folder`, which already exists, and show it
    /// through `shown`.
    pub fn new(folder: PathBuf, authority: Authority, shown: Arc<Shown>) -> Self {
        Self {
            kept: Kept::read(&folder),
            folder,
            authority,
            shown,
            waiting: Waiting::default(),
        }
    }

    /// Bring the certificate in line with `ip`, the address the internet
    /// reaches this server at on port 443, `None` when it does not.
    pub async fn tend(&mut self, ip: Option<IpAddr>, now_ms: i64) -> Standing {
        let Some(ip) = ip else {
            self.shown.sign_with(None);
            self.waiting = Waiting::default();
            return Standing::Idle;
        };
        if self.waiting.ip != Some(ip) {
            self.waiting = Waiting {
                ip: Some(ip),
                ..Waiting::default()
            };
        }
        if self.due(ip, now_ms) {
            match self.renew(ip, now_ms).await {
                Ok(()) => self.waiting.failures = 0,
                Err(failure) => self.wait_after(&failure, now_ms),
            }
        }
        self.show(ip, now_ms)
    }

    fn due(&self, ip: IpAddr, now_ms: i64) -> bool {
        let fresh = |kept: &Kept| kept.ip == ip && age(kept, now_ms) < RENEW_AFTER_MS;
        !self.kept.as_ref().is_some_and(fresh) && now_ms >= self.waiting.until_ms
    }

    async fn renew(&mut self, ip: IpAddr, now_ms: i64) -> Result<()> {
        let signed = self.authority.sign(ip, &self.shown).await?;
        certified(signed.chain.as_bytes(), signed.key.as_bytes())?;
        let kept = Kept::new(ip, now_ms, signed);
        kept.write(&self.folder)?;
        tracing::info!("the certificate of this server's public address was signed");
        self.kept = Some(kept);
        Ok(())
    }

    fn wait_after(&mut self, failure: &anyhow::Error, now_ms: i64) {
        let doubled = FIRST_WAIT_MS << self.waiting.failures.min(8);
        self.waiting.failures += 1;
        self.waiting.until_ms = now_ms + doubled.min(LONGEST_WAIT_MS);
        self.waiting.why = format!("{failure:#}");
        tracing::warn!(
            "no certificate for this server's public address: {}",
            self.waiting.why
        );
    }

    fn show(&self, ip: IpAddr, now_ms: i64) -> Standing {
        let usable = |kept: &&Kept| kept.ip == ip && age(kept, now_ms) < LIFE_MS;
        let held = self.kept.as_ref().filter(usable).and_then(|kept| {
            let shown = certified(kept.chain.as_bytes(), kept.key.as_bytes()).ok()?;
            Some((shown, kept.signed_at_ms + LIFE_MS))
        });
        match held {
            Some((shown, until_ms)) => {
                self.shown.sign_with(Some(shown));
                Standing::Signed { ip, until_ms }
            }
            None => {
                self.shown.sign_with(None);
                Standing::Failed {
                    why: self.waiting.why.clone(),
                    retry_ms: self.waiting.until_ms,
                }
            }
        }
    }
}

fn age(kept: &Kept, now_ms: i64) -> i64 {
    (now_ms - kept.signed_at_ms).max(0)
}

#[cfg(test)]
mod tests;
