use serde::{Deserialize, Serialize};

use super::{
    Call, MemberState, PeerId, Room, RoomAnchor, RoomId, RoomKey, RoomMember, RoomPhase, Watcher,
};

/// One room as the server keeps it, whole: what every member sees, plus who
/// was invited, the key of its link once somebody shared it, when each member
/// was last heard from and how often they stalled. A command or a readiness based on a seq older than the last change
/// to the title, the phase or the anchor is out of date.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct KeptRoom {
    pub id: RoomId,
    pub item_id: String,
    pub phase: RoomPhase,
    pub(crate) anchor: RoomAnchor,
    pub(crate) seq: u64,
    pub(crate) phase_seq: u64,
    pub(crate) phase_since_ms: i64,
    pub(crate) members: Vec<Member>,
    pub(crate) invited: Vec<Invitee>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) key: Option<RoomKey>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Member {
    pub(crate) watcher: Watcher,
    pub(crate) state: MemberState,
    pub(crate) seen_ms: i64,
    pub(crate) stalls_ms: Vec<i64>,
    pub(crate) struck_out: bool,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) seat: Option<PeerId>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) call: Option<Call>,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Invitee {
    pub(crate) watcher: Watcher,
    pub(crate) settled: bool,
}

impl KeptRoom {
    pub(crate) fn member(&self, user_id: &str) -> Option<&Member> {
        self.members.iter().find(|m| m.watcher.user_id == user_id)
    }

    pub(crate) fn member_mut(&mut self, user_id: &str) -> Option<&mut Member> {
        named(&mut self.members, user_id)
    }

    pub(crate) fn invitee_mut(&mut self, user_id: &str) -> Option<&mut Invitee> {
        named(&mut self.invited, user_id)
    }

    pub(crate) fn admits(&self, user_id: &str) -> bool {
        self.member(user_id).is_some() || self.invited.iter().any(|i| i.watcher.user_id == user_id)
    }

    pub(crate) fn position_at(&self, now_ms: i64) -> u64 {
        let elapsed = match self.phase {
            RoomPhase::Playing => u64::try_from(now_ms - self.anchor.at_server_ms).unwrap_or(0),
            _ => 0,
        };
        self.anchor.position_ms + elapsed
    }

    pub(crate) fn member_ids(&self) -> Vec<String> {
        self.members
            .iter()
            .map(|m| m.watcher.user_id.clone())
            .collect()
    }
}

trait Person {
    fn watcher(&self) -> &Watcher;
}

impl Person for Member {
    fn watcher(&self) -> &Watcher {
        &self.watcher
    }
}

impl Person for Invitee {
    fn watcher(&self) -> &Watcher {
        &self.watcher
    }
}

fn named<'a, T: Person>(people: &'a mut [T], user_id: &str) -> Option<&'a mut T> {
    people.iter_mut().find(|p| p.watcher().user_id == user_id)
}

impl Member {
    pub(crate) fn joining(watcher: Watcher, now_ms: i64) -> Self {
        Self {
            watcher,
            state: MemberState::Loading,
            seen_ms: now_ms,
            stalls_ms: Vec::new(),
            struck_out: false,
            seat: None,
            call: None,
        }
    }

    pub(crate) fn is_waited_for(&self) -> bool {
        self.state != MemberState::Away && !self.struck_out
    }
}

impl From<&KeptRoom> for Room {
    fn from(room: &KeptRoom) -> Self {
        Self {
            id: room.id.clone(),
            item_id: room.item_id.clone(),
            phase: room.phase,
            anchor: room.anchor,
            seq: room.seq,
            members: room.members.iter().map(RoomMember::from).collect(),
        }
    }
}

impl From<&Member> for RoomMember {
    fn from(member: &Member) -> Self {
        Self {
            watcher: Watcher {
                kids: false,
                ..member.watcher.clone()
            },
            state: member.state,
            seat: member.seat.clone(),
            call: member.call.clone(),
        }
    }
}
