use serde::Serialize;

use super::{Room, RoomId, Watcher};

/// Who changed a room and how, for the banner that names them.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Change {
    pub by: Watcher,
    pub kind: ChangeKind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ChangeKind {
    Play,
    Pause,
    Seek,
    Join,
    Leave,
    Stall,
    CatchUp,
    Watch,
}

impl Change {
    pub fn new(by: &Watcher, kind: ChangeKind) -> Self {
        Self {
            by: by.clone(),
            kind,
        }
    }
}

/// A room as it stands after one change, for the people `to` names.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Frame {
    pub to: Vec<String>,
    pub room: Room,
    pub change: Option<Change>,
}

/// Someone to invite into a room, and who invites them.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Invitation {
    pub room_id: RoomId,
    pub to: Watcher,
    pub by: Watcher,
}

/// An invitation that needs no answer any more: `by` names who settled it.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Settled {
    pub room_id: RoomId,
    pub user_id: String,
    pub by: Option<String>,
}

/// Everything one turn on a room has to tell people, once the room is stored.
#[derive(Debug, Default, PartialEq, Eq)]
pub struct Told {
    pub frames: Vec<Frame>,
    pub invitations: Vec<Invitation>,
    pub settled: Vec<Settled>,
}
