//! Watching together (PLAY-87 to PLAY-141): a room, the people in it and what
//! they ask of each other, as `/api/together/*` answers them and the event
//! socket carries them, and the rules a kept room follows. Each shape is the
//! one `packages/client/src/api/together/schemas.ts` parses.

use std::collections::HashSet;

use serde::de::Error;
use serde::{Deserialize, Deserializer, Serialize};

mod call;
mod kept_room;
mod rules;
#[cfg(test)]
mod test_support;
mod told;
mod turn;

pub use call::{
    Call, Candidate, IceServer, IceServers, Peer, PeerId, Signal, SignalSend, Speaking, Text,
};
pub use kept_room::KeptRoom;
pub use told::{Change, ChangeKind, Frame, Invitation, Settled, Told};
pub use turn::{Refused, Turn};

const MAX_ID_BYTES: usize = 64;
const MAX_MESSAGE_UNITS: usize = 200;
const MAX_SAFE_MS: f64 = 9_007_199_254_740_991.0;

/// One time people watch a title together: letters, digits, `-` and `_`, at
/// most 64 of them.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String")]
pub struct RoomId(String);

impl RoomId {
    pub fn as_str(&self) -> &str {
        &self.0
    }
}

impl TryFrom<String> for RoomId {
    type Error = &'static str;

    fn try_from(id: String) -> Result<Self, Self::Error> {
        short_id(id, Self, "not a room id")
    }
}

/// The secret half of a room's link: whoever holds it may join the room.
/// Letters, digits, `-` and `_`, at most 64 of them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "String")]
pub struct RoomKey(String);

impl TryFrom<String> for RoomKey {
    type Error = &'static str;

    fn try_from(key: String) -> Result<Self, Self::Error> {
        short_id(key, Self, "not a room key")
    }
}

fn short_id<T>(
    id: String,
    make: impl FnOnce(String) -> T,
    refusal: &'static str,
) -> Result<T, &'static str> {
    let allowed = |b: u8| b.is_ascii_alphanumeric() || matches!(b, b'-' | b'_');
    match !id.is_empty() && id.len() <= MAX_ID_BYTES && id.bytes().all(allowed) {
        true => Ok(make(id)),
        false => Err(refusal),
    }
}

/// Someone who watches, or may watch, a title: an account as the profile
/// picker shows it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Watcher {
    pub user_id: String,
    pub name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub avatar_url: Option<String>,
    /// The session wears the Kids experience: no message reaches it
    /// (PLAY-135).
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    pub kids: bool,
}

/// What one member's player is doing. A state this build does not know reads
/// as `Watching`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum MemberState {
    Loading,
    Stalled,
    CatchingUp,
    Away,
    #[serde(other)]
    Watching,
}

/// What a player reports about itself: every [`MemberState`] but
/// `CatchingUp`, which only the room decides.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum ReportedState {
    Watching,
    Loading,
    Stalled,
    Away,
}

/// One person in a room, with what their player is doing, the device it plays
/// on when that device named itself, and their part in the room's call, if they
/// have one.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RoomMember {
    #[serde(flatten)]
    pub watcher: Watcher,
    pub state: MemberState,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub seat: Option<PeerId>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub call: Option<Call>,
}

/// Where a room stands. A phase this build does not know reads as `Paused`.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum RoomPhase {
    Starting,
    Playing,
    Waiting,
    Ended,
    #[serde(other)]
    Paused,
}

/// The room's position at one instant of the server's clock, in unix
/// milliseconds.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoomAnchor {
    pub position_ms: u64,
    pub at_server_ms: i64,
}

/// A room as every member sees it. `seq` grows with every change.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Room {
    pub id: RoomId,
    pub item_id: String,
    pub phase: RoomPhase,
    pub anchor: RoomAnchor,
    pub seq: u64,
    pub members: Vec<RoomMember>,
}

/// `POST /api/together/rooms/{roomId}/link` answers it, and a join by that link
/// sends it back.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct RoomLink {
    pub key: RoomKey,
}

/// `POST /api/together/rooms`: watch `item_id` with the people in `invite`,
/// from `position_ms` or the start.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoomStart {
    pub item_id: String,
    pub invite: Vec<String>,
    #[serde(default, deserialize_with = "some_whole_ms")]
    pub position_ms: Option<u64>,
}

/// A room to open: who opens it, on which title and from where, and the
/// others invited, each of whom may see the title.
#[derive(Debug, Clone, Copy)]
pub struct Opening<'a> {
    pub by: &'a Watcher,
    pub item_id: &'a str,
    pub position_ms: u64,
    pub invite: &'a [Watcher],
}

/// What a member asks of everyone, with the room's `seq` as that member last
/// saw it. A position a client sends with a fraction of a millisecond is
/// rounded.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum RoomCommand {
    Play {
        seq: u64,
    },
    #[serde(rename_all = "camelCase")]
    Pause {
        seq: u64,
        #[serde(deserialize_with = "whole_ms")]
        position_ms: u64,
    },
    #[serde(rename_all = "camelCase")]
    Seek {
        seq: u64,
        #[serde(deserialize_with = "whole_ms")]
        position_ms: u64,
    },
}

/// `POST /api/together/rooms/:roomId/watch`: move the room on to `item_id`,
/// with the room's `seq` as the caller last saw it.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RoomWatch {
    pub item_id: String,
    pub seq: u64,
}

/// A room moving on to another title: the title, the `seq` the call was
/// based on, and the people who may see the title, the only members who stay.
#[derive(Debug, Clone, Copy)]
pub struct NextTitle<'a> {
    pub item_id: &'a str,
    pub seq: u64,
    pub staying: &'a HashSet<String>,
}

/// A member's beat: its player's state, for the room's `seq` it answers, and
/// the device it comes from. One from a device the person no longer watches on
/// changes nothing (PLAY-165).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MemberReport {
    pub state: ReportedState,
    pub seq: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub seat: Option<PeerId>,
}

/// `PUT /api/together/rooms/{roomId}/seat`: the device the caller watches on
/// from now on, in place of any other of theirs.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Sitting {
    pub seat: PeerId,
}

/// The body `POST /api/together/rooms/{roomId}/leave` may carry: the device
/// that closed. Without it the caller leaves whatever they watch on.
#[derive(Debug, Clone, Default, PartialEq, Eq, Deserialize)]
pub struct Leaving {
    pub seat: Option<PeerId>,
}

/// The six reactions, each drawn as an icon.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum Reaction {
    Heart,
    Laugh,
    Wow,
    Sad,
    Fire,
    Star,
}

/// `text` trimmed, when what is left is a message: 1 to 200 UTF-16 code
/// units, as the clients count a string.
pub fn message_text(text: &str) -> Option<&str> {
    let trimmed = text.trim();
    let units = trimmed.encode_utf16().count();
    (1..=MAX_MESSAGE_UNITS).contains(&units).then_some(trimmed)
}

fn whole_ms<'de, D: Deserializer<'de>>(deserializer: D) -> Result<u64, D::Error> {
    rounded(f64::deserialize(deserializer)?)
}

fn some_whole_ms<'de, D: Deserializer<'de>>(deserializer: D) -> Result<Option<u64>, D::Error> {
    Option::<f64>::deserialize(deserializer)?
        .map(rounded)
        .transpose()
}

fn rounded<E: Error>(ms: f64) -> Result<u64, E> {
    match (0.0..=MAX_SAFE_MS).contains(&ms) {
        true => Ok(ms.round() as u64),
        false => Err(E::custom("a position is 0 or more milliseconds")),
    }
}

#[cfg(test)]
mod tests;
