use std::sync::Arc;
use std::time::Duration;

use serde::Serialize;

use crate::infra::or_warn::OrWarn as _;

use super::{inbound, summary, Arrival, FlowFilter, FlowPage, FlowReport, InboundSummary, Network, Summary, CORE};

pub const CORE_PURPOSES: &[&str] = &[
    "address", "ai", "artwork", "certificate", "email", "metadata", "push", "registry",
    "relay", "sign-in", "stats", "themes", "updates",
];

pub const FLUSH_EVERY: Duration = Duration::from_secs(30);

#[derive(Debug, Clone, PartialEq, Eq, PartialOrd, Ord, Serialize)]
pub struct CallerPurpose {
    pub caller: String,
    pub purpose: String,
}

impl Network {
    pub fn record(&self, caller: &str, report: FlowReport) {
        self.record_at(caller, report, kroma_primitives::now_ms());
    }

    pub(super) fn record_at(&self, caller: &str, report: FlowReport, at_ms: i64) {
        self.observed(serde_json::json!({
            "at": at_ms,
            "caller": caller,
            "purpose": report.purpose,
            "method": report.method,
            "host": report.host,
            "port": report.port,
            "route": report.route,
            "status": report.status,
            "bytesIn": report.bytes_in,
            "bytesOut": report.bytes_out,
            "durationMs": report.duration_ms,
            "error": report.error,
            "rule": report.rule,
        }));
        self.journal.record(caller, report, at_ms);
    }

    pub fn flows(&self, filter: &FlowFilter) -> FlowPage {
        self.journal.page(filter)
    }

    /// File one request a client made of this server.
    pub fn record_arrival(&self, arrival: Arrival) {
        self.inbound.record(arrival, kroma_primitives::now_ms());
    }

    /// The last `days` days of incoming tallies, flushing what is pending first.
    pub fn inbound(&self, days: u32) -> anyhow::Result<InboundSummary> {
        self.flush()?;
        inbound::summarize(&self.db, days, kroma_primitives::now_ms())
    }

    /// The last `days` days of tallies, flushing what is pending first so the
    /// summary agrees with the journal.
    pub fn summary(&self, days: u32, caller: Option<&str>) -> anyhow::Result<Summary> {
        self.flush()?;
        summary::summarize(&self.db, days, caller, kroma_primitives::now_ms())
    }

    /// Every `(caller, purpose)` pair the journal has seen or the core makes,
    /// sorted and once each.
    pub fn purposes(&self) -> anyhow::Result<Vec<CallerPurpose>> {
        let mut pairs = crate::db::network_flows::purposes(&self.db)?;
        pairs.extend(self.journal.recent_purposes());
        pairs.extend(
            CORE_PURPOSES
                .iter()
                .map(|purpose| (CORE.to_string(), (*purpose).to_string())),
        );
        let mut purposes: Vec<CallerPurpose> = pairs
            .into_iter()
            .map(|(caller, purpose)| CallerPurpose { caller, purpose })
            .collect();
        purposes.sort();
        purposes.dedup();
        Ok(purposes)
    }

    pub fn flush(&self) -> anyhow::Result<()> {
        self.flush_observed();
        let outbound = self.journal.flush(&self.db);
        self.inbound.flush(&self.db)?;
        outbound
    }

    /// Write the pending tallies every [`FLUSH_EVERY`] for the life of the
    /// process.
    pub fn spawn_flusher(self: Arc<Self>) {
        tokio::spawn(async move {
            let mut tick = tokio::time::interval(FLUSH_EVERY);
            loop {
                tick.tick().await;
                let network = Arc::clone(&self);
                let flushed = tokio::task::spawn_blocking(move || network.flush()).await;
                let flushed = flushed.map_err(anyhow::Error::from).flatten();
                flushed.or_warn("the network tallies could not be written");
            }
        });
    }
}
