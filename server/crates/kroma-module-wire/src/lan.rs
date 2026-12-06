//! A request a signed-in television makes on its own network for a module: an
//! HTTPS call to a device of that home, which trusts the key the device's
//! certificate carries rather than any authority.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

/// One HTTPS request to a private IPv4 address of a television's network, with
/// `GET`, `PUT`, `POST` or `DELETE` and the `headers` a device asks for, such
/// as its key. With `key` (`sha256//` and the base64 SHA-256 of the
/// certificate's SubjectPublicKeyInfo), a device that shows another is refused
/// before anything is sent; with none, any key is accepted and the answer
/// names it.
#[derive(Debug, Clone, Default, PartialEq, Eq, Serialize, Deserialize)]
pub struct PinnedRequest {
    pub url: String,
    pub method: String,
    #[serde(default, skip_serializing_if = "BTreeMap::is_empty")]
    pub headers: BTreeMap<String, String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub body: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub key: Option<String>,
}

/// What the device answered, with the key its certificate carries.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct PinnedAnswer {
    pub status: u16,
    pub body: String,
    pub key: String,
}

/// Why a request through a television came back with no answer.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum LanFailure {
    /// No television of that id is listening: signed out, asleep, or one that
    /// cannot make such a request.
    Absent,
    /// The television has as many requests open as it may.
    Busy,
    /// The television did not answer in time.
    Silent,
    /// The device showed a certificate with another key.
    OtherKey,
    /// The device could not be reached, or its answer could not be read.
    Unreachable,
    /// The television, or the person in front of it, said no.
    Declined,
    /// Not a request a television makes: not HTTPS, not a private address,
    /// another method, or too long.
    Refused,
    /// The module did not declare `net.throughTelevision`.
    Undeclared,
}
