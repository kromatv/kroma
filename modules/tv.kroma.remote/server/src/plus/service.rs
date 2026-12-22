//! The licence service at `plus.kroma.tv`. What it is asked is signed with the
//! server's own key, which is the only name this server has there.

use kroma::host::HostCtx;
use kroma::http::{Fetch, Response};
use kroma::prelude::*;
use kroma::primitives::now_ms;
use kroma::serde::de::DeserializeOwned;
use kroma::serde_json::{json, Value};

use super::licence::{Licence, Plan};

pub(crate) const ORIGIN: &str = "https://plus.kroma.tv";
const NAME: &str = "plus.kroma.tv";
const PURPOSE: &str = "licence";
const MAX_BYTES: u64 = 64 * 1024;
const MAX_SECONDS: u32 = 20;

/// Why the licence service did not do what it was asked.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum Problem {
    /// This server has no key of its own to sign with.
    Unsupported,
    Unreachable,
    UnknownKey,
    AlreadyLicensed,
    MovedTooOften,
    NoLicence,
    NotOnSale,
    NotPaidHere,
    TooManyRequests,
    Refused,
}

/// What a server is let through a relay with, as the core takes it, and the
/// licence it holds.
#[derive(Debug, Deserialize)]
pub(crate) struct Admission {
    pub(crate) relay: Option<Value>,
    pub(crate) licence: Option<Licence>,
}

#[derive(Deserialize)]
pub(crate) struct NewKey {
    pub(crate) key: String,
}

#[derive(Deserialize)]
pub(crate) struct Page {
    pub(crate) url: String,
}

#[derive(Deserialize)]
struct PriceList {
    plans: Vec<Plan>,
}

#[derive(Deserialize)]
struct Refusal {
    error: String,
    now: Option<i64>,
}

enum Failure {
    Problem(Problem),
    /// This machine's clock is wrong, and theirs says this.
    Clock(i64),
}

impl From<Problem> for Failure {
    fn from(problem: Problem) -> Self {
        Self::Problem(problem)
    }
}

pub(crate) fn now() -> i64 {
    now_ms() / 1000
}

fn call() -> Fetch {
    Fetch::new()
        .purpose(PURPOSE)
        .no_redirects()
        .max_time(MAX_SECONDS)
        .max_bytes(MAX_BYTES)
}

/// Asks the service at `origin` for `act`, once more with its own time when
/// this machine's clock is wrong.
pub(crate) fn ask<T: DeserializeOwned>(
    host: &dyn HostCtx,
    origin: &str,
    act: &Value,
) -> Result<T, Problem> {
    let asked = match send(host, origin, dated(act, now())) {
        Err(Failure::Clock(theirs)) => send(host, origin, dated(act, theirs)),
        answered => answered,
    };
    asked.map_err(|failure| match failure {
        Failure::Problem(problem) => problem,
        Failure::Clock(_) => Problem::Refused,
    })
}

fn dated(act: &Value, ts: i64) -> String {
    let mut asked = act.clone();
    asked["to"] = json!(NAME);
    asked["ts"] = json!(ts);
    asked.to_string()
}

fn send<T: DeserializeOwned>(
    host: &dyn HostCtx,
    origin: &str,
    payload: String,
) -> Result<T, Failure> {
    let server = host.server_key().ok_or(Problem::Unsupported)?;
    let signature = host.sign_for_plus(&payload).ok_or(Problem::Unsupported)?;
    let envelope = json!({ "server": server, "payload": payload, "signature": signature });
    let answered = call().post_json(&format!("{origin}/v1/server"), &envelope);
    read(&answered.map_err(|_| Problem::Unreachable)?)
}

fn read<T: DeserializeOwned>(response: &Response) -> Result<T, Failure> {
    match response.status {
        200 => response.json().map_err(|_| Problem::Refused.into()),
        500.. => Err(Problem::Unreachable.into()),
        _ => Err(refusal(response)),
    }
}

fn refusal(response: &Response) -> Failure {
    let Ok(Refusal { error, now }) = response.json() else {
        return Problem::Refused.into();
    };
    let problem = match (error.as_str(), now) {
        ("clock", Some(theirs)) => return Failure::Clock(theirs),
        ("unknown-key", _) => Problem::UnknownKey,
        ("already-licensed", _) => Problem::AlreadyLicensed,
        ("moved-too-often", _) => Problem::MovedTooOften,
        ("no-licence-or-already-asked", _) => Problem::NoLicence,
        ("not-on-sale", _) => Problem::NotOnSale,
        ("not-paid-here", _) => Problem::NotPaidHere,
        ("too-many-requests", _) => Problem::TooManyRequests,
        _ => Problem::Refused,
    };
    problem.into()
}

/// The plans on sale at `origin`, none when it cannot be reached.
pub(crate) fn plans(origin: &str) -> Vec<Plan> {
    call()
        .get_json(&format!("{origin}/v1/plans"))
        .map_or_else(|_| Vec::new(), |list: PriceList| list.plans)
}
