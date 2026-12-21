//! Watching together (PLAY-87 to PLAY-141): rooms where people watch one title
//! at the same moment, each on their own device. The API checks who may see a
//! title before it asks anything here, so a room trusts the people it is sent
//! and checks only who is in it or invited to it. A room moving on to another
//! title keeps only the members who may see that one.

mod invitation;
mod people;
mod sweep;
mod tell;

use crate::db;
use crate::domain::together::{
    KeptRoom, MemberReport, NextTitle, Opening, Reaction, Refused, Room, RoomCommand, RoomId,
    RoomWatch, Told, Turn, Watcher,
};
use crate::infra::events::ServerEvent;
use crate::state::SharedState;
use kroma_primitives::{now_ms, random_bytes};

pub use people::{invitable, watcher, who_may_watch};
pub use sweep::Sweeper;

const ROOM_ID_BYTES: usize = 9;

/// What a call on a room answers: the room's refusal, or the database's
/// failure around it.
pub type Answer<T> = anyhow::Result<Result<T, Refused>>;

/// The rooms of this server, each taken in one write. Every call blocks on
/// the database, and tells the members of whatever it changed.
pub struct Together<'a> {
    state: &'a SharedState,
}

impl<'a> Together<'a> {
    pub fn of(state: &'a SharedState) -> Self {
        Self { state }
    }

    /// Opens a room playing at once for its starter, and invites the others.
    pub fn start(&self, opening: &Opening<'_>) -> Answer<Room> {
        let opened = match KeptRoom::open(room_id(), opening, now_ms()) {
            Ok(room) => room,
            Err(refused) => return Ok(Err(refused)),
        };
        db::together_rooms::open(&self.state.db, &opened)?;
        self.state.together.wake();
        let by = opening.by;
        self.in_room(&opened.id, |turn| {
            turn.invite(&by.user_id, opening.invite)?;
            turn.shown_to(&by.user_id)
        })
    }

    /// The room as `user_id` sees it: refused unless they are in it or
    /// invited to it.
    pub fn room(&self, room: &RoomId, user_id: &str) -> Answer<Room> {
        self.in_room(room, |turn| turn.shown_to(user_id))
    }

    /// The rooms `user_id` is in or invited to.
    pub fn rooms(&self, user_id: &str) -> anyhow::Result<Vec<Room>> {
        let shown = self.every_room(|turn| turn.shown_to(user_id).ok())?;
        Ok(shown.into_iter().flatten().collect())
    }

    /// Also settles the joiner's invitation on every device.
    pub fn join(&self, room: &RoomId, by: &Watcher) -> Answer<Room> {
        self.in_room(room, |turn| {
            turn.join(by)?;
            turn.shown_to(&by.user_id)
        })
    }

    pub fn leave(&self, room: &RoomId, user_id: &str) -> Answer<()> {
        self.in_room(room, |turn| turn.leave(user_id))
    }

    pub fn decline(&self, room: &RoomId, user_id: &str) -> Answer<()> {
        self.in_room(room, |turn| turn.decline(user_id))
    }

    pub fn invite(&self, room: &RoomId, by: &str, invite: &[Watcher]) -> Answer<()> {
        self.in_room(room, |turn| turn.invite(by, invite))
    }

    /// The room after the command, which is the room unchanged when the
    /// command was based on an older `seq`.
    pub fn command(&self, room: &RoomId, user_id: &str, command: &RoomCommand) -> Answer<Room> {
        self.in_room(room, |turn| {
            turn.command(user_id, command)?;
            turn.shown_to(user_id)
        })
    }

    /// The room after `user_id` moved it on to the next title, which is the
    /// room unchanged when the watch was based on an older `seq`. Each member
    /// who may not see that title, by their own access, leaves in the same
    /// change.
    pub fn watch(&self, room: &RoomId, user_id: &str, watch: &RoomWatch) -> Answer<Room> {
        let staying = people::who_may_see(self.state, &watch.item_id)?;
        let next = NextTitle {
            item_id: &watch.item_id,
            seq: watch.seq,
            staying: &staying,
        };
        self.in_room(room, |turn| {
            turn.watch(user_id, &next)?;
            turn.shown_to(user_id)
        })
    }

    pub fn report(&self, room: &RoomId, user_id: &str, report: &MemberReport) -> Answer<()> {
        self.in_room(room, |turn| turn.report(user_id, report))
    }

    /// Passes a reaction on to every member but `by`.
    pub fn react(&self, room: &RoomId, by: &Watcher, reaction: Reaction) -> Answer<()> {
        let event = ServerEvent::TogetherReaction {
            room_id: room.clone(),
            by: Box::new(by.clone()),
            reaction,
        };
        let others = self.in_room(room, |turn| turn.others(by))?;
        Ok(others.map(|to| tell::to_each(self.state, to.iter(), &event)))
    }

    /// Passes a message on to every member but `by`, stamped with the
    /// server's clock, except to anyone wearing Kids (PLAY-135). It is kept
    /// nowhere.
    pub fn message(&self, room: &RoomId, by: &Watcher, text: &str) -> Answer<()> {
        let event = ServerEvent::TogetherMessage {
            room_id: room.clone(),
            by: Box::new(by.clone()),
            text: text.to_owned(),
            at_ms: now_ms(),
        };
        let others = self.in_room(room, |turn| turn.others(by))?;
        Ok(others.map(|to| tell::to_each(self.state, to.iter().filter(|w| !w.kids), &event)))
    }

    fn in_room<T>(
        &self,
        room: &RoomId,
        act: impl FnOnce(&mut Turn) -> Result<T, Refused>,
    ) -> Answer<T> {
        let taken = db::together_rooms::on_room(&self.state.db, room, |kept| taken(kept, act))?;
        let Some((answer, told)) = taken else {
            return Ok(Err(Refused::Gone));
        };
        tell::told(self.state, told);
        Ok(answer)
    }

    fn every_room<T>(&self, look: impl Fn(&mut Turn) -> T) -> anyhow::Result<Vec<T>> {
        let taken = db::together_rooms::on_every_room(&self.state.db, |kept| taken(kept, &look))?;
        Ok(taken
            .into_iter()
            .map(|(answer, told)| {
                tell::told(self.state, told);
                answer
            })
            .collect())
    }
}

fn taken<T>(kept: &mut KeptRoom, act: impl FnOnce(&mut Turn) -> T) -> (T, Told) {
    let mut turn = Turn::new(kept, now_ms());
    let answer = act(&mut turn);
    (answer, turn.finish())
}

fn room_id() -> RoomId {
    let hex: String = random_bytes(ROOM_ID_BYTES)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect();
    RoomId::try_from(hex).expect("hex digits make a room id")
}

#[cfg(test)]
mod tests;
