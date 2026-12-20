use kroma::points::{self as contract, MemberState, RoomAnchor, RoomPhase, Watcher};
use serde::{Deserialize, Serialize};

/// One room as the module keeps it: what every member sees, plus who was
/// invited, when each member was last heard from and how often they stalled.
/// `phase_seq` is the seq of the last change to the phase or the anchor: a
/// command or a readiness based on an older one is out of date.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Room {
    pub(crate) id: String,
    pub(crate) item_id: String,
    pub(crate) phase: RoomPhase,
    pub(crate) anchor: RoomAnchor,
    pub(crate) seq: u64,
    pub(crate) phase_seq: u64,
    pub(crate) phase_since_ms: i64,
    pub(crate) members: Vec<Member>,
    pub(crate) invited: Vec<Invitee>,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Member {
    pub(crate) watcher: Watcher,
    pub(crate) state: MemberState,
    pub(crate) seen_ms: i64,
    pub(crate) stalls_ms: Vec<i64>,
    pub(crate) struck_out: bool,
}

#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub(crate) struct Invitee {
    pub(crate) watcher: Watcher,
    pub(crate) settled: bool,
}

impl Room {
    pub(crate) fn member(&self, user_id: &str) -> Option<&Member> {
        self.members.iter().find(|m| m.watcher.user_id == user_id)
    }

    pub(crate) fn member_mut(&mut self, user_id: &str) -> Option<&mut Member> {
        named(&mut self.members, user_id)
    }

    pub(crate) fn invitee_mut(&mut self, user_id: &str) -> Option<&mut Invitee> {
        named(&mut self.invited, user_id)
    }

    /// Whether `user_id` may read the room: a member, or someone invited to it.
    pub(crate) fn admits(&self, user_id: &str) -> bool {
        self.member(user_id).is_some() || self.invited.iter().any(|i| i.watcher.user_id == user_id)
    }

    /// Where the room is at `now_ms`: moving on from the anchor while it
    /// plays, held on it otherwise.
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
        }
    }

    /// Whether the room holds everyone for this member: never for someone
    /// away, nor for someone who stalled too often lately.
    pub(crate) fn is_waited_for(&self) -> bool {
        self.state != MemberState::Away && !self.struck_out
    }
}

impl From<&Room> for contract::Room {
    fn from(room: &Room) -> Self {
        Self {
            id: room.id.clone(),
            item_id: room.item_id.clone(),
            phase: room.phase,
            anchor: room.anchor.clone(),
            seq: room.seq,
            members: room
                .members
                .iter()
                .map(contract::RoomMember::from)
                .collect(),
        }
    }
}

impl From<&Member> for contract::RoomMember {
    fn from(member: &Member) -> Self {
        Self {
            user_id: member.watcher.user_id.clone(),
            name: member.watcher.name.clone(),
            avatar_url: member.watcher.avatar_url.clone(),
            state: member.state,
        }
    }
}
