//! Watching together, the core's half. Whichever module answers the
//! `together` point holds the rooms. The core sends it only people who may
//! see the room's title, named as the core knows them, and reads no more of
//! an answer than its method allows.

mod asks;
mod people;

use serde::de::{DeserializeOwned, IgnoredAny};
use serde::Serialize;

use crate::domain::together::{MemberReport, Reaction, Room, RoomCommand, RoomId, Watcher};
use crate::point::{Allowance, Point, Silence};

pub use asks::Start;
pub use people::{invitable, watcher, who_may_watch};

use asks::{ByUser, Commanding, InRoom, Inviting, Joining, Messaging, Reacting, Reporting};

pub const POINT: &str = "together";

const KIB: usize = 1024;
const ROOM_BYTES: usize = 64 * KIB;
const UNIT_BYTES: usize = 4 * KIB;
const MAX_REASON_CHARS: usize = 300;

struct Method {
    name: &'static str,
    allowance: Allowance,
}

const fn method(name: &'static str, seconds: u32, bytes: usize) -> Method {
    Method {
        name,
        allowance: Allowance { seconds, bytes },
    }
}

const START: Method = method("start", 5, ROOM_BYTES);
const ROOM: Method = method("room", 2, ROOM_BYTES);
const ROOMS: Method = method("rooms", 2, 512 * KIB);
const JOIN: Method = method("join", 5, ROOM_BYTES);
const LEAVE: Method = method("leave", 2, UNIT_BYTES);
const DECLINE: Method = method("decline", 2, UNIT_BYTES);
const INVITE: Method = method("invite", 5, UNIT_BYTES);
const COMMAND: Method = method("command", 2, ROOM_BYTES);
const REPORT: Method = method("report", 2, UNIT_BYTES);
const REACT: Method = method("react", 2, UNIT_BYTES);
const MESSAGE: Method = method("message", 2, UNIT_BYTES);

/// Why the module gave the core nothing to use: nothing answers the point,
/// the module refused (the room is gone, or the user is neither in it nor
/// invited), or the call failed, ran late or answered past the contract.
#[derive(Debug, Clone, PartialEq, Eq)]
pub enum Unanswered {
    Absent,
    Refused(String),
    Failed(String),
}

/// The module answering the `together` point.
pub struct Together {
    point: Point,
}

impl Together {
    pub fn new(point: Point) -> Self {
        Self { point }
    }

    /// Whether a module answers the point right now.
    pub fn live(&self) -> bool {
        self.point.live()
    }

    pub fn start(&self, start: &Start) -> Result<Room, Unanswered> {
        self.ask(&START, start)
    }

    /// The room as `user_id` sees it: refused unless they are in it or
    /// invited to it.
    pub fn room(&self, room: &RoomId, user_id: &str) -> Result<Room, Unanswered> {
        self.in_room(&ROOM, room, ByUser { user_id })
    }

    /// The rooms `user_id` is in or invited to.
    pub fn rooms(&self, user_id: &str) -> Result<Vec<Room>, Unanswered> {
        self.ask(&ROOMS, &ByUser { user_id })
    }

    /// Also settles the joiner's invitation on every device.
    pub fn join(&self, room: &RoomId, by: &Watcher) -> Result<Room, Unanswered> {
        self.in_room(&JOIN, room, Joining { by })
    }

    pub fn leave(&self, room: &RoomId, user_id: &str) -> Result<(), Unanswered> {
        self.settled(&LEAVE, room, ByUser { user_id })
    }

    pub fn decline(&self, room: &RoomId, user_id: &str) -> Result<(), Unanswered> {
        self.settled(&DECLINE, room, ByUser { user_id })
    }

    pub fn invite(&self, room: &RoomId, by: &str, invite: &[Watcher]) -> Result<(), Unanswered> {
        self.settled(&INVITE, room, Inviting { by, invite })
    }

    /// The room after the command, which is the room unchanged when the
    /// command was based on an older `seq`.
    pub fn command(
        &self,
        room: &RoomId,
        user_id: &str,
        command: &RoomCommand,
    ) -> Result<Room, Unanswered> {
        self.in_room(&COMMAND, room, Commanding { user_id, command })
    }

    pub fn report(
        &self,
        room: &RoomId,
        user_id: &str,
        report: &MemberReport,
    ) -> Result<(), Unanswered> {
        self.settled(&REPORT, room, Reporting { user_id, report })
    }

    pub fn react(&self, room: &RoomId, by: &Watcher, reaction: Reaction) -> Result<(), Unanswered> {
        self.settled(&REACT, room, Reacting { by, reaction })
    }

    pub fn message(&self, room: &RoomId, by: &Watcher, text: &str) -> Result<(), Unanswered> {
        self.settled(&MESSAGE, room, Messaging { by, text })
    }

    fn settled<A: Serialize>(
        &self,
        method: &Method,
        room: &RoomId,
        ask: A,
    ) -> Result<(), Unanswered> {
        self.in_room::<_, IgnoredAny>(method, room, ask).map(|_| ())
    }

    fn in_room<A: Serialize, T: DeserializeOwned>(
        &self,
        method: &Method,
        room_id: &RoomId,
        ask: A,
    ) -> Result<T, Unanswered> {
        self.ask(method, &InRoom { room_id, ask })
    }

    fn ask<A: Serialize, T: DeserializeOwned>(
        &self,
        method: &Method,
        ask: &A,
    ) -> Result<T, Unanswered> {
        let module = self
            .point
            .answering()
            .into_iter()
            .next()
            .ok_or(Unanswered::Absent)?;
        let bytes = self
            .point
            .bytes_from(&module, method.name, ask, method.allowance)
            .map_err(|silence| unanswered(method, silence))?;
        let answer: Result<T, String> = serde_json::from_slice(&bytes)
            .map_err(|e| Unanswered::Failed(clipped(&e.to_string())))?;
        answer.map_err(|reason| Unanswered::Refused(clipped(&reason)))
    }
}

fn unanswered(method: &Method, silence: Silence) -> Unanswered {
    match silence {
        Silence::Absent => Unanswered::Absent,
        Silence::Failed(error) => Unanswered::Failed(clipped(&error)),
        Silence::TooLarge => Unanswered::Failed(format!(
            "an answer to {} past {} bytes",
            method.name, method.allowance.bytes
        )),
    }
}

fn clipped(said: &str) -> String {
    said.chars().take(MAX_REASON_CHARS).collect()
}

#[cfg(test)]
mod tests;
