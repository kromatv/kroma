use serde::{Deserialize, Serialize};

use super::short_id;

const MAX_SDP_BYTES: usize = 32 * 1024;
const MAX_CANDIDATE_BYTES: usize = 2 * 1024;
const MAX_MID_BYTES: usize = 64;
const MAX_FRAGMENT_BYTES: usize = 256;

/// One device in a room or in its call, named by the device itself for that room:
/// letters, digits, `-` and `_`, at most 64 of them.
#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
#[serde(try_from = "String")]
pub struct PeerId(String);

impl TryFrom<String> for PeerId {
    type Error = &'static str;

    fn try_from(id: String) -> Result<Self, Self::Error> {
        short_id(id, Self, "not a peer id")
    }
}

/// A member's part in the room's call (PLAY-142 to PLAY-161): the one device
/// they talk from, and whether its microphone and its camera are on. It is
/// also the body of `PUT /api/together/rooms/{roomId}/call`, where turning
/// both off ends the part. A member with no part may still listen.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct Call {
    pub peer: PeerId,
    pub mic: bool,
    pub camera: bool,
}

/// A device in a room: the account it is signed in to, and the name it gave
/// itself for the room.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Peer {
    pub user_id: String,
    pub peer: PeerId,
}

/// One setup message for the connection between two devices of a call: what
/// one side offers to send and take, the other side's answer, or a network
/// path to try. A candidate of `None` says the sender has no more paths.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Signal {
    Offer { sdp: Text<MAX_SDP_BYTES> },
    Answer { sdp: Text<MAX_SDP_BYTES> },
    Candidate { candidate: Option<Candidate> },
}

/// One network path, as a browser's `RTCIceCandidateInit` holds it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Candidate {
    pub candidate: Text<MAX_CANDIDATE_BYTES>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sdp_mid: Option<Text<MAX_MID_BYTES>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub sdp_m_line_index: Option<u16>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub username_fragment: Option<Text<MAX_FRAGMENT_BYTES>>,
}

/// A string of at most `MAX` bytes.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(try_from = "String")]
pub struct Text<const MAX: usize>(String);

impl<const MAX: usize> TryFrom<String> for Text<MAX> {
    type Error = &'static str;

    fn try_from(text: String) -> Result<Self, Self::Error> {
        match text.len() <= MAX {
            true => Ok(Self(text)),
            false => Err("too long"),
        }
    }
}

/// `POST /api/together/rooms/{roomId}/call/signals`: one setup message from
/// the caller's device `from` to the device `to`, which must be in the room.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct SignalSend {
    pub from: PeerId,
    pub to: Peer,
    pub signal: Signal,
}

/// `POST /api/together/rooms/{roomId}/call/speaking`: whether the caller is
/// heard right now, for the screens that show who talks without playing
/// voices.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Speaking {
    pub speaking: bool,
}

/// `GET /api/together/rooms/{roomId}/call/ice-servers`: where a device of
/// the room's call finds its own address, as a browser's `RTCPeerConnection`
/// takes it.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct IceServers {
    pub ice_servers: Vec<IceServer>,
}

/// One server in [`IceServers`], reached at any of its `urls`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct IceServer {
    pub urls: Vec<String>,
}

#[cfg(test)]
mod tests;
