//! Keeps a signed certificate for the address or the name the internet reaches
//! this server at: asks for one, renews it well before it ends, and withdraws it
//! when the address or the name goes away.

use std::path::PathBuf;
use std::sync::Arc;

use anyhow::Result;

use crate::authority::Authority;
use crate::kept::Kept;
use crate::shown::{Shown, certified};
use crate::subject::Subject;

const HOUR_MS: i64 = 3_600_000;
const FIRST_WAIT_MS: i64 = 15 * 60_000;
const LONGEST_WAIT_MS: i64 = 6 * HOUR_MS;

/// Where the signed certificate stands.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub enum Standing<S> {
    /// Nothing to sign for.
    #[default]
    Idle,
    /// A certificate for `subject` is shown to the internet.
    Signed { subject: S, until_ms: i64 },
    /// The last try failed, for `why`; the next one is not before `retry_ms`.
    Failed { why: String, retry_ms: i64 },
}

#[derive(Debug, Default)]
struct Waiting {
    failures: u32,
    until_ms: i64,
    why: String,
}

/// The signed certificate of one server.
pub struct Keeper<S> {
    folder: PathBuf,
    authority: Authority,
    shown: Arc<Shown>,
    kept: Option<Kept<S>>,
    wanted: Option<S>,
    waiting: Waiting,
}

impl<S: Subject> Keeper<S> {
    /// Keep the certificate in `folder`, which already exists, and show it
    /// through `shown`.
    pub fn new(folder: PathBuf, authority: Authority, shown: Arc<Shown>) -> Self {
        Self {
            kept: Kept::read(&folder),
            folder,
            authority,
            shown,
            wanted: None,
            waiting: Waiting::default(),
        }
    }

    /// Bring the certificate in line with `subject`, what the internet reaches
    /// this server at on port 443, `None` when it does not.
    pub async fn tend(&mut self, subject: Option<S>, now_ms: i64) -> Standing<S> {
        let Some(subject) = self.want(subject) else {
            return Standing::Idle;
        };
        if self.due(&subject, now_ms) {
            match self.renew(&subject, now_ms).await {
                Ok(()) => self.waiting.failures = 0,
                Err(failure) => self.wait_after(&failure, now_ms),
            }
        }
        self.show(subject, now_ms)
    }

    /// Show the certificate already held for `subject`, and ask for none: the
    /// internet cannot reach this server at the moment.
    pub fn recall(&mut self, subject: Option<S>, now_ms: i64) -> Standing<S> {
        match self.want(subject) {
            Some(subject) => self.show(subject, now_ms),
            None => Standing::Idle,
        }
    }

    fn want(&mut self, subject: Option<S>) -> Option<S> {
        if self.wanted != subject {
            self.wanted.clone_from(&subject);
            self.waiting = Waiting::default();
        }
        if subject.is_none() {
            self.shown.sign_with(None);
        }
        subject
    }

    fn due(&self, subject: &S, now_ms: i64) -> bool {
        let fresh =
            |kept: &Kept<S>| kept.subject == *subject && age(kept, now_ms) < S::RENEW_AFTER_MS;
        !self.kept.as_ref().is_some_and(fresh) && now_ms >= self.waiting.until_ms
    }

    async fn renew(&mut self, subject: &S, now_ms: i64) -> Result<()> {
        let signed = self.authority.sign(subject, &self.shown).await?;
        certified(signed.chain.as_bytes(), signed.key.as_bytes())?;
        let kept = Kept::new(subject.clone(), now_ms, signed);
        kept.write(&self.folder)?;
        tracing::info!("the certificate the internet is shown was signed");
        self.kept = Some(kept);
        Ok(())
    }

    fn wait_after(&mut self, failure: &anyhow::Error, now_ms: i64) {
        let doubled = FIRST_WAIT_MS << self.waiting.failures.min(8);
        self.waiting.failures += 1;
        self.waiting.until_ms = now_ms + doubled.min(LONGEST_WAIT_MS);
        self.waiting.why = format!("{failure:#}");
        tracing::warn!(
            "no certificate for the internet: {}",
            self.waiting.why
        );
    }

    fn show(&self, subject: S, now_ms: i64) -> Standing<S> {
        let usable = |kept: &&Kept<S>| kept.subject == subject && age(kept, now_ms) < S::LIFE_MS;
        let held = self.kept.as_ref().filter(usable).and_then(|kept| {
            let shown = certified(kept.chain.as_bytes(), kept.key.as_bytes()).ok()?;
            Some((shown, kept.signed_at_ms + S::LIFE_MS))
        });
        match held {
            Some((shown, until_ms)) => {
                self.shown.sign_with(Some(shown));
                Standing::Signed { subject, until_ms }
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

fn age<S>(kept: &Kept<S>, now_ms: i64) -> i64 {
    (now_ms - kept.signed_at_ms).max(0)
}

#[cfg(test)]
mod tests;
