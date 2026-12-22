//! What this relay tells the licence service: how many bytes each licence
//! moved, and nothing else.
#![allow(
    clippy::disallowed_types,
    reason = "a relay is no KROMA server, and has no egress gate to ask"
)]

use std::sync::Arc;
use std::time::Duration;

use anyhow::{ensure, Result};
use aws_lc_rs::rand::{self, SystemRandom};
use kroma_pass::{Limits, Report, SignedReport};
use tokio::time::{interval, MissedTickBehavior};

use crate::now;
use crate::Relay;

const ANSWER_WITHIN: Duration = Duration::from_secs(20);
const LONGEST_ANSWER: usize = 1024 * 1024;

/// Reports the traffic of `relay` again and again, and applies the limits that
/// come back to the connections already open.
pub struct Reporter {
    relay: Arc<Relay>,
    to: String,
    http: reqwest::Client,
    unanswered: Option<SignedReport>,
}

impl Reporter {
    pub fn new(relay: Arc<Relay>, to: String) -> Result<Self> {
        let http = reqwest::Client::builder()
            .timeout(ANSWER_WITHIN)
            .redirect(reqwest::redirect::Policy::none())
            .build()?;
        Ok(Self {
            relay,
            to,
            http,
            unanswered: None,
        })
    }

    /// Runs for as long as the relay does, with a report `every` so often.
    pub async fn run(mut self, every: Duration) {
        let mut turn = interval(every);
        turn.set_missed_tick_behavior(MissedTickBehavior::Delay);
        turn.tick().await;
        loop {
            turn.tick().await;
            if let Err(why) = self.tell().await {
                tracing::warn!("the traffic could not be reported, trying again: {why:#}");
            }
        }
    }

    /// Sends what was carried since the last report. One that gets no answer
    /// goes again unchanged, because it may have been counted.
    async fn tell(&mut self) -> Result<()> {
        if self.unanswered.is_none() {
            self.unanswered = self.relay.report()?;
        }
        let Some(report) = &self.unanswered else {
            return Ok(());
        };
        let answer = self.send(report).await;
        if !answer.as_ref().is_err_and(may_have_been_counted) {
            self.unanswered = None;
        }
        self.relay.licences.apply(&answer?.limits, now());
        Ok(())
    }

    async fn send(&self, report: &SignedReport) -> Result<Limits> {
        let mut answer = self
            .http
            .post(&self.to)
            .json(report)
            .send()
            .await?
            .error_for_status()?;
        let mut body = Vec::new();
        while let Some(chunk) = answer.chunk().await? {
            body.extend_from_slice(&chunk);
            ensure!(body.len() <= LONGEST_ANSWER, "the answer is too long");
        }
        Ok(serde_json::from_slice(&body)?)
    }
}

impl Relay {
    fn report(&self) -> Result<Option<SignedReport>> {
        let usage = self.licences.used();
        if usage.is_empty() {
            return Ok(None);
        }
        let batch: [u8; 16] = rand::generate(&SystemRandom::new())?.expose();
        let report = Report {
            batch: hex::encode(batch),
            ts: now(),
            usage,
        };
        report.signed(&self.name, &self.key).map(Some)
    }
}

fn may_have_been_counted(why: &anyhow::Error) -> bool {
    let status = why
        .downcast_ref::<reqwest::Error>()
        .and_then(reqwest::Error::status);
    !status.is_some_and(|status| status.is_client_error() && !matches!(status.as_u16(), 408 | 429))
}

#[cfg(test)]
mod tests;
