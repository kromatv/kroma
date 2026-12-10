//! The televisions that offered to make a request on their own network for a
//! module, and the requests open against them. In memory only: a television is
//! listed for as long as the event socket that said hello stays open, under the
//! device id its session carries, which is the id a viewing names.

#[cfg(test)]
mod tests;

use std::collections::{BTreeMap, HashMap};
use std::net::IpAddr;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use kroma_http::PeerKey;
use kroma_http::address::web_target;
use kroma_module_wire::{LanFailure, PinnedAnswer, PinnedRequest};

use crate::infra::awaited::{Awaited, Awaiting};

/// How long a module waits for a television to answer: the device's own
/// connect and read timeouts, and the trip back.
pub const ANSWER_WITHIN: Duration = Duration::from_secs(12);
/// The most a request body may hold.
pub const MAX_BODY: usize = 64 * 1024;
const MAX_TELEVISIONS: usize = 256;
const MAX_OPEN_PER_TELEVISION: usize = 2;
const METHODS: [&str; 4] = ["GET", "PUT", "POST", "DELETE"];
const MAX_HEADERS: usize = 16;
const MAX_HEADER_NAME: usize = 64;
const MAX_HEADER_VALUE: usize = 1024;
const TOKEN_MARKS: &[u8] = b"!#$%&'*+-.^_`|~";
const CONNECTION_HEADERS: [&str; 10] = [
    "connection",
    "content-length",
    "expect",
    "host",
    "keep-alive",
    "proxy-connection",
    "te",
    "trailer",
    "transfer-encoding",
    "upgrade",
];

/// What a television answers a request with.
pub type LanReply = Result<PinnedAnswer, LanFailure>;

/// One open request, closed when dropped, whichever way the wait ended.
pub type LanAsked<'a> = Awaiting<'a, u64, LanReply>;

/// A television that listens: its device id, and the account its session
/// signs in.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Listener {
    pub device: String,
    pub account: String,
}

/// The televisions listening and the requests waiting on them.
#[derive(Default)]
pub struct LanRequests {
    listening: Mutex<HashMap<u64, Listener>>,
    open: Awaited<u64, LanReply>,
}

impl LanRequests {
    /// Lists `television` as listening on socket `connection`, in place of an
    /// older socket of the same television. False when its id is malformed or
    /// the list is full.
    pub fn listen(&self, connection: u64, television: Listener) -> bool {
        if !kroma_primitives::valid_device_id(&television.device) {
            return false;
        }
        let mut listening = self.lock();
        listening.retain(|_, listed| listed.device != television.device);
        if listening.len() >= MAX_TELEVISIONS && !listening.contains_key(&connection) {
            return false;
        }
        listening.insert(connection, television);
        true
    }

    /// Drops the television a closed socket listed, and ends the requests
    /// that were waiting on it.
    pub fn forget(&self, connection: u64) {
        self.lock().remove(&connection);
        self.open.close(|to| *to == connection);
    }

    /// The device ids of the televisions listening.
    pub fn televisions(&self) -> Vec<String> {
        self.listed(|_| true)
    }

    /// The device ids of the televisions listening that `account` signs in.
    pub fn televisions_of(&self, account: &str) -> Vec<String> {
        self.listed(|listed| listed.account == account)
    }

    fn listed(&self, kept: impl Fn(&Listener) -> bool) -> Vec<String> {
        let mut devices: Vec<String> = self
            .lock()
            .values()
            .filter(|listed| kept(listed))
            .map(|listed| listed.device.clone())
            .collect();
        devices.sort();
        devices
    }

    /// Opens `request` to the television `device`, returning the socket to
    /// send it down and the request to wait on.
    pub fn ask(
        &self,
        device: &str,
        request: &PinnedRequest,
    ) -> Result<(u64, LanAsked<'_>), LanFailure> {
        if !sendable(request) {
            return Err(LanFailure::Refused);
        }
        let connection = self
            .lock()
            .iter()
            .find_map(|(connection, listed)| (listed.device == device).then_some(*connection))
            .ok_or(LanFailure::Absent)?;
        let asked = self
            .open
            .open_within(connection, MAX_OPEN_PER_TELEVISION, |to| *to == connection)
            .ok_or(LanFailure::Busy)?;
        Ok((connection, asked))
    }

    /// Hands `reply` to the request `request_id`, when it comes from the
    /// socket the request went down. False otherwise.
    pub fn answer(&self, connection: u64, request_id: &str, reply: LanReply) -> bool {
        self.open.addressee(request_id) == Some(connection) && self.open.settle(request_id, reply)
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<u64, Listener>> {
        self.listening
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

/// Whether a television would make `request`: HTTPS to a private or
/// link-local IPv4 address, one of the four methods, at most 16 headers that
/// leave the connection to the television, a body of at most [`MAX_BODY`]
/// bytes and, when given, a key of the right form.
pub fn sendable(request: &PinnedRequest) -> bool {
    let private = web_target(&request.url).is_some_and(|target| {
        target.https
            && matches!(target.literal(), Some(IpAddr::V4(ip)) if ip.is_private() || ip.is_link_local())
    });
    private
        && METHODS.contains(&request.method.as_str())
        && headers_sendable(&request.headers)
        && request
            .body
            .as_ref()
            .is_none_or(|body| body.len() <= MAX_BODY)
        && request
            .key
            .as_deref()
            .is_none_or(|key| key.parse::<PeerKey>().is_ok())
}

fn headers_sendable(headers: &BTreeMap<String, String>) -> bool {
    headers.len() <= MAX_HEADERS
        && headers
            .iter()
            .all(|(name, value)| name_sendable(name) && value_sendable(value))
}

fn name_sendable(name: &str) -> bool {
    (1..=MAX_HEADER_NAME).contains(&name.len())
        && name
            .bytes()
            .all(|byte| byte.is_ascii_alphanumeric() || TOKEN_MARKS.contains(&byte))
        && !CONNECTION_HEADERS.contains(&name.to_ascii_lowercase().as_str())
}

fn value_sendable(value: &str) -> bool {
    value.len() <= MAX_HEADER_VALUE
        && value
            .bytes()
            .all(|byte| byte == b'\t' || (b' '..=b'~').contains(&byte))
}
