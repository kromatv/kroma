use kroma::host::{Audience, Event, HostCtx, NotificationEvent};
use kroma::points::{self as contract, RoomMessageAsk, RoomReactionAsk, Watcher};
use serde::Serialize;
use serde_json::{json, Value};

use crate::invitation;

const ROOM_TOPIC: &str = "together.room";
const REACTION_TOPIC: &str = "together.reaction";
const MESSAGE_TOPIC: &str = "together.message";

/// Who changed a room and how, for the banner that names them.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub(crate) struct Change {
    pub(crate) by: Watcher,
    pub(crate) kind: ChangeKind,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub(crate) enum ChangeKind {
    Play,
    Pause,
    Seek,
    Join,
    Leave,
    Stall,
    CatchUp,
}

impl Change {
    pub(crate) fn new(by: &Watcher, kind: ChangeKind) -> Self {
        Self {
            by: by.clone(),
            kind,
        }
    }
}

/// A room as it stands after one change, for the people `to` names.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Frame {
    pub(crate) to: Vec<String>,
    pub(crate) room: contract::Room,
    pub(crate) change: Option<Change>,
}

/// Someone to invite into a room, and who invites them.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Invitation {
    pub(crate) room_id: String,
    pub(crate) to: Watcher,
    pub(crate) by: Watcher,
}

/// An invitation that needs no answer any more: `by` names who settled it.
#[derive(Debug, Clone, PartialEq)]
pub(crate) struct Settled {
    pub(crate) room_id: String,
    pub(crate) user_id: String,
    pub(crate) by: Option<String>,
}

/// Everything one call has to tell people, once the room is stored.
#[derive(Debug, Default, PartialEq)]
pub(crate) struct Told {
    pub(crate) frames: Vec<Frame>,
    pub(crate) invitations: Vec<Invitation>,
    pub(crate) settled: Vec<Settled>,
}

impl Told {
    pub(crate) fn send(self, host: &dyn HostCtx) {
        for frame in &self.frames {
            let to = frame.to.iter().map(String::as_str);
            publish(host, to, (ROOM_TOPIC, framed(frame)));
        }
        let now_ms = kroma::primitives::now_ms();
        for invited in &self.invitations {
            let audience = Audience::user(&invited.to.user_id);
            host.notify(&audience, &invitation::spec(invited, now_ms));
        }
        for settled in &self.settled {
            let subject = invitation::subject(&settled.room_id, &settled.user_id);
            host.resolve_notifications(&subject, NotificationEvent::Custom, settled.by.as_deref());
        }
    }
}

/// Passes a reaction on to `to`.
pub(crate) fn react(host: &dyn HostCtx, to: &[Watcher], ask: &RoomReactionAsk) {
    let said = json!({ "roomId": ask.room_id, "by": ask.by, "reaction": ask.reaction });
    publish(host, user_ids(to.iter()), (REACTION_TOPIC, said));
}

/// Passes a message on to those of `to` who do not wear Kids (PLAY-135),
/// stamped with the server's clock.
pub(crate) fn message(host: &dyn HostCtx, to: &[Watcher], ask: &RoomMessageAsk) {
    let readers = to.iter().filter(|w| !w.kids);
    let said = json!({
        "roomId": ask.room_id,
        "by": ask.by,
        "text": ask.text,
        "atMs": kroma::primitives::now_ms(),
    });
    publish(host, user_ids(readers), (MESSAGE_TOPIC, said));
}

fn framed(frame: &Frame) -> Value {
    let mut payload = json!({ "room": frame.room });
    if let Some(change) = &frame.change {
        payload["change"] = json!(change);
    }
    payload
}

fn user_ids<'a>(to: impl Iterator<Item = &'a Watcher>) -> impl Iterator<Item = &'a str> {
    to.map(|w| w.user_id.as_str())
}

fn publish<'a>(
    host: &dyn HostCtx,
    to: impl IntoIterator<Item = &'a str>,
    (topic, payload): (&str, Value),
) {
    for user_id in to {
        host.publish_to(user_id, Event::new(topic, payload.clone()));
    }
}

#[cfg(test)]
mod tests;
