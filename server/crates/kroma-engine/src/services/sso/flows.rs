//! Sign-ins in flight: started by a client, away at the provider, back with an
//! outcome nobody has collected yet. Held in memory, gone in ten minutes.

use std::collections::HashMap;
use std::net::{IpAddr, Ipv6Addr};
use std::sync::{Mutex, PoisonError};

use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use sha2::{Digest, Sha256};
use tokio::sync::watch;

use super::admit::Outcome;
use crate::services::auth::{ct_eq, random_token};

mod arrival;

pub use self::arrival::Arrival;

pub const FLOW_TTL_SECS: i64 = 600;
const MAX_OPEN: usize = 2048;
// Starting a flow needs no account, so one address cannot fill the store. A
// household behind one proxy shares an address, hence the room.
const MAX_OPEN_PER_ADDRESS: usize = 32;

/// What a sign-in is for.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Intent {
    SignIn { invite: Option<String> },
    /// Adds the identity to the account that started the flow.
    Link { user_id: String },
    /// An admin trying a provider: proves the connection and admits nobody.
    Test { user_id: String },
}

/// Where the browser is sent once the provider is done with it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum ReturnTo {
    /// The web client, on the origin the flow began from.
    Web,
    /// A native app, on the address scheme it registers with the system.
    App,
}

/// What the callback needs to finish the conversation a start began.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Flow {
    pub id: String,
    pub provider_id: String,
    /// The provider's connection when the flow began. A flow does not outlive
    /// a change to it.
    pub fingerprint: String,
    pub intent: Intent,
    /// The origin the flow began from, which the provider's redirect comes
    /// back under.
    pub origin: String,
    pub return_to: ReturnTo,
    pub redirect_uri: String,
    pub nonce: String,
    pub verifier: String,
}

/// What a start hands back: the two halves the client keeps, and what goes
/// into the provider's URL.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Started {
    pub id: String,
    pub secret: String,
    pub state: String,
    pub nonce: String,
    pub challenge: String,
}

pub struct NewFlow {
    pub provider_id: String,
    pub fingerprint: String,
    pub intent: Intent,
    pub origin: String,
    pub return_to: ReturnTo,
    pub redirect_uri: String,
}

impl NewFlow {
    fn opened(self, started: &Started, verifier: String) -> Flow {
        Flow {
            id: started.id.clone(),
            provider_id: self.provider_id,
            fingerprint: self.fingerprint,
            intent: self.intent,
            origin: self.origin,
            return_to: self.return_to,
            redirect_uri: self.redirect_uri,
            nonce: started.nonce.clone(),
            verifier,
        }
    }
}

#[derive(Debug, Clone, PartialEq)]
pub enum Collected {
    /// No such flow, or one of the two halves is wrong. The two read alike.
    Unknown,
    /// The person is still at the provider.
    Pending,
    Done(Box<(Flow, Outcome)>),
}

enum Stage {
    AtProvider,
    Exchanging,
    Back { code: [u8; 32], outcome: Outcome },
}

struct Entry {
    flow: Flow,
    secret: [u8; 32],
    state: String,
    address: String,
    expires: i64,
    stage: Stage,
    answer: Option<[u8; 32]>,
    landing: watch::Sender<Option<String>>,
}

fn network_of(address: &str) -> String {
    match address.parse::<IpAddr>().map(|ip| ip.to_canonical()) {
        Ok(IpAddr::V6(v6)) => {
            let mut prefix = v6.segments();
            prefix[4..].fill(0);
            format!("{}/64", Ipv6Addr::from(prefix))
        }
        Ok(ip) => ip.to_string(),
        Err(_) => address.to_string(),
    }
}

fn make_room(open: &mut HashMap<String, Entry>, address: &str) -> Option<()> {
    let mut share: HashMap<&str, usize> = HashMap::new();
    for entry in open.values() {
        *share.entry(entry.address.as_str()).or_default() += 1;
    }
    if share.get(address).copied().unwrap_or_default() >= MAX_OPEN_PER_ADDRESS {
        return None;
    }
    if open.len() < MAX_OPEN {
        return Some(());
    }
    let crowded = open
        .iter()
        .filter(|(_, e)| e.address != address && matches!(e.stage, Stage::AtProvider))
        .max_by_key(|(_, e)| (share[e.address.as_str()], std::cmp::Reverse(e.expires)))
        .map(|(id, _)| id.clone())?;
    open.remove(&crowded);
    Some(())
}

fn digest(value: &str) -> [u8; 32] {
    Sha256::digest(value.as_bytes()).into()
}

/// The PKCE challenge of `verifier` (RFC 7636, S256).
pub fn challenge_of(verifier: &str) -> String {
    URL_SAFE_NO_PAD.encode(Sha256::digest(verifier.as_bytes()))
}

#[derive(Default)]
pub struct Flows {
    open: Mutex<HashMap<String, Entry>>,
}

impl Flows {
    /// Opens a flow, or `None` while this address is at its limit. One IPv6
    /// prefix (`/64`) is one address. A full store makes room by dropping the
    /// oldest flow still at the provider from whichever other address holds
    /// the most, so the limit of one address is the most a caller can hold
    /// against another.
    pub fn start(&self, new: NewFlow, address: &str, now: i64) -> Option<Started> {
        let mut open = self.open.lock().ok()?;
        open.retain(|_, entry| entry.expires > now);
        let address = network_of(address);
        make_room(&mut open, &address)?;
        let verifier = random_token();
        let started = Started {
            id: random_token(),
            secret: random_token(),
            state: random_token(),
            nonce: random_token(),
            challenge: challenge_of(&verifier),
        };
        open.insert(
            started.id.clone(),
            Entry {
                flow: new.opened(&started, verifier),
                secret: digest(&started.secret),
                state: started.state.clone(),
                address,
                expires: now + FLOW_TTL_SECS,
                stage: Stage::AtProvider,
                answer: None,
                landing: watch::Sender::default(),
            },
        );
        Some(started)
    }

    /// The flow a provider's redirect answers, `answer` being what the
    /// provider sent with the `state`. A browser may open one redirect twice,
    /// and both lead home. The same `state` with another answer finds nothing:
    /// whoever began the flow knows the `state`, never the answer.
    pub fn arrive(&self, state: &str, answer: &str, now: i64) -> Option<Arrival> {
        let mut open = self.open.lock().ok()?;
        let entry = open.values_mut().find(|entry| {
            entry.expires > now && ct_eq(entry.state.as_bytes(), state.as_bytes())
        })?;
        let answer = digest(answer);
        let is_first = entry.answer.is_none();
        if !ct_eq(entry.answer.get_or_insert(answer), &answer) {
            return None;
        }
        if is_first {
            entry.stage = Stage::Exchanging;
        }
        Some(Arrival {
            flow: entry.flow.clone(),
            is_first,
            landing: entry.landing.subscribe(),
        })
    }

    /// Parks the outcome and mints the code the browser carries back.
    pub fn settle(&self, id: &str, outcome: Outcome) -> Option<String> {
        let mut open = self.open.lock().ok()?;
        let entry = open.get_mut(id)?;
        if !matches!(entry.stage, Stage::Exchanging) {
            return None;
        }
        let code = random_token();
        entry.stage = Stage::Back {
            code: digest(&code),
            outcome,
        };
        entry.landing.send_replace(Some(code.clone()));
        Some(code)
    }

    /// Hands the outcome to whoever holds both halves: the secret the start
    /// returned and the code the redirect carried. An outcome that still has
    /// an identity to claim stays until it lapses; any other is given once.
    pub fn collect(&self, id: &str, secret: &str, code: &str, now: i64) -> Collected {
        let mut open = self.open.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(entry) = open.get(id).filter(|entry| entry.expires > now) else {
            return Collected::Unknown;
        };
        if !ct_eq(&entry.secret, &digest(secret)) {
            return Collected::Unknown;
        }
        let Stage::Back { code: minted, outcome } = &entry.stage else {
            return Collected::Pending;
        };
        if !ct_eq(minted, &digest(code)) {
            return Collected::Unknown;
        }
        let done = Collected::Done(Box::new((entry.flow.clone(), outcome.clone())));
        if !outcome.can_be_claimed() {
            open.remove(id);
        }
        done
    }

    /// Ends a flow whose identity an account just claimed.
    pub fn close(&self, id: &str) {
        let mut open = self.open.lock().unwrap_or_else(PoisonError::into_inner);
        open.remove(id);
    }
}

#[cfg(test)]
mod tests;
