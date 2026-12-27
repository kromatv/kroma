//! Watching together (PLAY-87 to PLAY-161): rooms where people watch one title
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
    Call, IceServer, IceServers, KeptRoom, MemberReport, NextTitle, Opening, Peer, PeerId, Reaction, Refused, Room, RoomCommand,
    RoomId, RoomKey, RoomLink, RoomWatch, SignalSend, Speaking, Told, Turn, Watcher,
};
use crate::infra::events::ServerEvent;
use crate::state::SharedState;
use kroma_primitives::{now_ms, random_bytes};

pub use people::{invitable, watcher, who_may_watch};
pub use sweep::Sweeper;

const ROOM_ID_BYTES: usize = 9;
const ROOM_KEY_BYTES: usize = 18;
const STUN: [&str; 2] = [
    "stun:stun.cloudflare.com:3478",
    "stun:stun.cloudflare.com:443",
];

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
        self.then_shown(room, &by.user_id, |turn| turn.join(by))
    }

    /// The room as whoever holds `link` may read it.
    pub fn room_by_link(&self, room: &RoomId, link: &RoomLink) -> Answer<Room> {
        self.in_room(room, |turn| turn.shown_by_link(&link.key))
    }

    /// [`Together::join`] for someone holding `link`, invited or not.
    pub fn join_by_link(&self, room: &RoomId, by: &Watcher, link: &RoomLink) -> Answer<Room> {
        self.then_shown(room, &by.user_id, |turn| turn.join_by_link(by, &link.key))
    }

    /// What lets whoever `user_id`, who watches in the room, gives it to join.
    /// The same for everyone who asks, while the room lasts.
    pub fn link(&self, room: &RoomId, user_id: &str) -> Answer<RoomLink> {
        self.in_room(room, |turn| turn.link(user_id, room_key()))
            .map(|answer| answer.map(|key| RoomLink { key }))
    }

    /// The room once `user_id` watches on `seat`, and on no other device.
    pub fn sit(&self, room: &RoomId, user_id: &str, seat: &PeerId) -> Answer<Room> {
        self.then_shown(room, user_id, |turn| turn.sit(user_id, seat))
    }

    /// Takes `user_id` out of the room, unless the device `seat` closed and
    /// they watch on another by now.
    pub fn leave(&self, room: &RoomId, user_id: &str, seat: Option<&PeerId>) -> Answer<()> {
        self.in_room(room, |turn| turn.leave(user_id, seat))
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
        self.then_shown(room, user_id, |turn| turn.command(user_id, command))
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
        self.then_shown(room, user_id, |turn| turn.watch(user_id, &next))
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
        self.pass_on(room, |turn| turn.others(by), &event)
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
        let grown = |turn: &mut Turn| {
            let others = turn.others(by)?;
            Ok(others.into_iter().filter(|w| !w.kids).collect())
        };
        self.pass_on(room, grown, &event)
    }

    /// The room after `user_id` set their part in its call, which everyone in
    /// the room sees. A part set from another device replaces the one before
    /// (PLAY-151).
    pub fn call(&self, room: &RoomId, user_id: &str, part: &Call) -> Answer<Room> {
        self.then_shown(room, user_id, |turn| turn.call(user_id, part))
    }

    /// Passes one setup message from a device of `by` on to the account of
    /// the device it names, and to no one else. It is kept nowhere (PLAY-157).
    pub fn signal(&self, room: &RoomId, by: &str, send: SignalSend) -> Answer<()> {
        let callee = self.in_room(room, |turn| turn.callee(by, &send.to.user_id))?;
        Ok(callee.map(|to| {
            let from = Peer {
                user_id: by.to_owned(),
                peer: send.from,
            };
            let event = ServerEvent::TogetherSignal {
                room_id: room.clone(),
                from: Box::new(from),
                to: send.to.peer,
                signal: Box::new(send.signal),
            };
            self.state.events.publish_to(&to.user_id, event);
        }))
    }

    /// Tells everyone else in the room, but anyone wearing Kids, whether `by`
    /// is heard right now (PLAY-145).
    pub fn speaking(&self, room: &RoomId, by: &str, speaking: Speaking) -> Answer<()> {
        let event = ServerEvent::TogetherSpeaking {
            room_id: room.clone(),
            user_id: by.to_owned(),
            speaking: speaking.speaking,
        };
        self.pass_on(room, |turn| turn.hearers(by), &event)
    }

    /// Where the devices of `user_id` find their own address for the room's
    /// call, refused to anyone who takes no part in it.
    pub fn ice_servers(&self, room: &RoomId, user_id: &str) -> Answer<IceServers> {
        let member = self.in_room(room, |turn| turn.in_call(user_id))?;
        let stun = IceServer {
            urls: STUN.map(str::to_owned).to_vec(),
        };
        Ok(member.map(|_| IceServers {
            ice_servers: vec![stun],
        }))
    }

    fn then_shown(
        &self,
        room: &RoomId,
        user_id: &str,
        act: impl FnOnce(&mut Turn) -> Result<(), Refused>,
    ) -> Answer<Room> {
        self.in_room(room, |turn| {
            act(turn)?;
            turn.shown_to(user_id)
        })
    }

    fn pass_on(
        &self,
        room: &RoomId,
        to: impl FnOnce(&mut Turn) -> Result<Vec<Watcher>, Refused>,
        event: &ServerEvent,
    ) -> Answer<()> {
        let to = self.in_room(room, to)?;
        Ok(to.map(|people| tell::to_each(self.state, people.iter(), event)))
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
    RoomId::try_from(random_hex(ROOM_ID_BYTES)).expect("hex digits make a room id")
}

fn room_key() -> RoomKey {
    RoomKey::try_from(random_hex(ROOM_KEY_BYTES)).expect("hex digits make a room key")
}

fn random_hex(bytes: usize) -> String {
    random_bytes(bytes)
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}

#[cfg(test)]
mod tests;
