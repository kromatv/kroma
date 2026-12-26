//! The anonymous heartbeat.
//!
//! One payload a day describing this install and nothing else: no name, no
//! address, no titles, nothing about what is watched. It is sent while
//! `anonStats` is on, which it is until an operator switches it off. What every
//! field means, and what is deliberately absent, is written down in
//! `docs/anonymous-stats.md`.

mod clients;
mod locales;
mod payload;
mod preferences;
mod schedule;

use anyhow::Result;
use serde_json::json;
use time::OffsetDateTime;

use crate::db::Pool;
use crate::infra::or_warn::OrWarn as _;
use crate::services::settings::Settings;
use crate::state::SharedState;

pub use clients::Clients;
pub use payload::Payload;
pub use preferences::Preferences;

use schedule::due;

pub const ENABLED_KEY: &str = "anonStats";
pub const USAGE_KEY: &str = "anonStatsUsage";
pub const STATISTICS_KEY: &str = "anonStatsStatistics";
pub const ID_KEY: &str = "statsId";
pub const SENT_KEY: &str = "stats.lastSentAt";

// No setting: one that sends the report to any host would be a phishing route. A debug build
// reports only to `KROMA_STATS_URL`.
const STATS_URL: &str = "https://stats.kroma.tv";

/// What one run did. The job turns this into its log line, which is the only
/// place an operator has to look to see what left the box.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Report {
    Off,
    DevBuild,
    NotYet,
    Sent(Box<Payload>),
    Deferred(u16),
    Refused(u16),
}

impl Report {
    /// The line an operator reads, `None` for a run that had nothing to do yet.
    pub fn line(&self) -> Option<String> {
        Some(match self {
            Self::NotYet => return None,
            Self::Off => "anonymous statistics are off; nothing was sent".into(),
            Self::DevBuild => {
                "a development build reports only to KROMA_STATS_URL, which is unset; nothing was sent".into()
            }
            Self::Deferred(status) => {
                format!("the statistics endpoint answered {status}; the next run is the retry")
            }
            Self::Refused(status) => format!(
                "the statistics endpoint refused this payload ({status}); nothing was recorded, \
                 and this server will offer it again tomorrow"
            ),
            Self::Sent(payload) => format!(
                "sent: {}",
                serde_json::to_string(payload).unwrap_or_default()
            ),
        })
    }
}

#[derive(Debug, PartialEq)]
enum Outcome {
    Accepted,
    Transient(u16),
    Refused(u16),
}

/// Send this install's heartbeat, or do nothing at all if the operator has
/// switched it off.
pub fn run(state: &SharedState) -> Result<Report> {
    let configured = std::env::var("KROMA_STATS_URL").ok();
    let Some(url) = endpoint(cfg!(debug_assertions), configured) else {
        return Ok(Report::DevBuild);
    };
    report(state, |payload| post(&url, payload))
}

fn report(
    state: &SharedState,
    mut send: impl FnMut(&Payload) -> Result<Outcome>,
) -> Result<Report> {
    let prefs = Preferences::read(&state.settings);
    if !prefs.base {
        return Ok(Report::Off);
    }
    let id = ensure_identity(&state.settings, &state.db);
    let last = state.settings.get_str(SENT_KEY);
    if !due(&id, &last, OffsetDateTime::now_utc()) {
        return Ok(Report::NotYet);
    }
    let payload = payload::build(state, id.clone(), prefs)?;
    let outcome = send(&payload)?;
    if let Outcome::Transient(status) = outcome {
        return Ok(Report::Deferred(status));
    }
    // A refusal is stamped like a delivery: the collector answered, so the next
    // attempt belongs tomorrow rather than in an hour.
    let now = json!(kroma_primitives::now_iso8601());
    let stamped = state.settings.set_internal(&state.db, SENT_KEY, now);
    stamped.or_warn("could not store the send date; the next start sends again today");
    Ok(match outcome {
        Outcome::Refused(status) => Report::Refused(status),
        _ => Report::Sent(Box::new(payload)),
    })
}

// Separate from `instanceId`, which is served on the public health endpoint and
// announced over DNS-SD: reusing it would let anyone who can reach this server
// look up the row it writes.
/// Mint this install's statistics identifier if it has none, and return it.
/// Called at boot and again whenever the switch is written, so the settings page
/// always has an identifier to show.
pub fn ensure_identity(settings: &Settings, pool: &Pool) -> String {
    settings.minted(pool, ID_KEY)
}

fn post(url: &str, payload: &Payload) -> Result<Outcome> {
    let body = serde_json::to_value(payload)?;
    // A server with no route out is not a broken server, and a job that fails
    // every night notifies its admins every night about the one thing they
    // asked to be optional.
    let Ok(res) = kroma_http::Fetch::new()
        .purpose("stats")
        .max_time(15)
        .post_json(url, &body) else {
        return Ok(Outcome::Transient(0));
    };
    if res.status < 400 {
        return Ok(Outcome::Accepted);
    }
    // The next run is the retry; a wobble at the far end is not something to
    // wake an operator for.
    if matches!(res.status, 408 | 429 | 500..=599) {
        return Ok(Outcome::Transient(res.status));
    }
    // Neither is a refusal. Whatever the collector will not accept, an operator
    // cannot fix from their side, and a failed job here is a notification about
    // a feature they were promised would stay out of their way.
    Ok(Outcome::Refused(res.status))
}

fn endpoint(debug: bool, configured: Option<String>) -> Option<String> {
    let base = if debug {
        configured
            .map(|url| url.trim().to_string())
            .filter(|url| !url.is_empty())?
    } else {
        STATS_URL.to_string()
    };
    Some(format!("{}/v1/ping", base.trim_end_matches('/')))
}

#[cfg(test)]
mod tests;
