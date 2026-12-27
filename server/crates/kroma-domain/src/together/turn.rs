mod calls;
mod seats;

use std::fmt;

use super::{
    Change, Frame, Invitation, KeptRoom, MemberReport, NextTitle, PeerId, Room, RoomCommand, RoomKey, RoomPhase,
    Settled, Told, Watcher,
};

/// Why a call on a room changes nothing. The API answers each as a room that
/// does not exist (PLAY-98), and a start refused as full as a start that
/// could not be made.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Refused {
    Gone,
    Uninvited,
    NotWatching,
    Full,
}

impl fmt::Display for Refused {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.write_str(match self {
            Self::Gone => "the room is gone",
            Self::Uninvited => "neither in the room nor invited to it",
            Self::NotWatching => "not watching in the room",
            Self::Full => "the room is full",
        })
    }
}

impl std::error::Error for Refused {}

/// One call's work on a room at one instant. It first settles what time alone
/// changed, then collects every frame the members are owed: each change bumps
/// the room's seq.
pub struct Turn<'a> {
    room: &'a mut KeptRoom,
    now_ms: i64,
    told: Told,
}

impl<'a> Turn<'a> {
    pub fn new(room: &'a mut KeptRoom, now_ms: i64) -> Self {
        let mut turn = Self {
            room,
            now_ms,
            told: Told::default(),
        };
        turn.sweep();
        turn
    }

    pub fn room(&self) -> &KeptRoom {
        self.room
    }

    pub fn finish(self) -> Told {
        self.told
    }

    /// The room as `user_id` may read it: a member, or someone invited.
    pub fn shown_to(&self, user_id: &str) -> Result<Room, Refused> {
        self.open()?;
        match self.room.admits(user_id) {
            true => Ok(Room::from(&*self.room)),
            false => Err(Refused::Uninvited),
        }
    }

    /// Applies `command`, unless it was based on a seq older than the last
    /// play, pause, seek or hold.
    pub fn command(&mut self, user_id: &str, command: &RoomCommand) -> Result<(), Refused> {
        let by = self.heard(user_id)?;
        self.step(|room, now_ms| room.command(&by, command, now_ms));
        Ok(())
    }

    /// Moves the room on to the next title from its start, as a seek does,
    /// unless it was based on a seq older than the last play, pause, seek,
    /// hold or watch, or the room already watches that title. The members not
    /// staying are taken out in the same change, and told of it.
    pub fn watch(&mut self, user_id: &str, next: &NextTitle<'_>) -> Result<(), Refused> {
        let by = self.heard(user_id)?;
        self.step(|room, now_ms| room.watch(&by, next, now_ms));
        Ok(())
    }

    /// Takes in what `user_id`'s player says, unless it comes from a device
    /// they moved on from.
    pub fn report(&mut self, user_id: &str, report: &MemberReport) -> Result<(), Refused> {
        if self.moved_from(user_id, report.seat.as_ref())? {
            return Ok(());
        }
        self.heard(user_id)?;
        self.step(|room, now_ms| room.report(user_id, report, now_ms));
        Ok(())
    }

    /// Puts `by` in the room where the others are, loading, and settles their
    /// invitation. The room plays on.
    pub fn join(&mut self, by: &Watcher) -> Result<(), Refused> {
        self.shown_to(&by.user_id)?;
        if !self.room.has_place_for(&by.user_id) {
            return Err(Refused::Full);
        }
        self.step(|room, now_ms| room.join(by, now_ms));
        self.settle(&by.user_id, Some(&by.user_id));
        Ok(())
    }

    /// The room as someone holding the `key` of its link may read it.
    pub fn shown_by_link(&self, key: &RoomKey) -> Result<Room, Refused> {
        self.open()?;
        match self.room.key.as_ref() == Some(key) {
            true => Ok(Room::from(&*self.room)),
            false => Err(Refused::Uninvited),
        }
    }

    /// [`Turn::join`] for someone holding the `key` of the room's link, who
    /// counts as invited from then on.
    pub fn join_by_link(&mut self, by: &Watcher, key: &RoomKey) -> Result<(), Refused> {
        self.shown_by_link(key)?;
        if !self.room.has_place_for(&by.user_id) {
            return Err(Refused::Full);
        }
        self.room.invite(by);
        self.join(by)
    }

    /// The key of the room's link: the one it has, or `fresh` the first time a
    /// member asks for it.
    pub fn link(&mut self, user_id: &str, fresh: RoomKey) -> Result<RoomKey, Refused> {
        self.heard(user_id)?;
        Ok(self.room.key.get_or_insert(fresh).clone())
    }

    /// Takes `user_id` out of the room, and ends it when nobody is left.
    /// Someone only invited has nothing to leave, and closing the device
    /// `seat` takes nobody out who watches on another (PLAY-165).
    pub fn leave(&mut self, user_id: &str, seat: Option<&PeerId>) -> Result<(), Refused> {
        self.shown_to(user_id)?;
        if self.moved_from(user_id, seat)? {
            return Ok(());
        }
        self.step(|room, now_ms| room.remove(user_id, now_ms));
        Ok(())
    }

    pub fn decline(&mut self, user_id: &str) -> Result<(), Refused> {
        self.shown_to(user_id)?;
        if let Some(invitee) = self.room.invitee_mut(user_id) {
            invitee.settled = true;
            self.settle(user_id, Some(user_id));
        }
        Ok(())
    }

    /// `by` invites `people`, in order while the room has a place for them,
    /// each told unless already in the room or waiting on an invitation to it.
    pub fn invite(&mut self, by: &str, people: &[Watcher]) -> Result<(), Refused> {
        let inviter = self.heard(by)?;
        let invited: Vec<Watcher> = people
            .iter()
            .filter(|p| self.room.has_place_for(&p.user_id) && self.room.invite(p))
            .cloned()
            .collect();
        let room_id = &self.room.id;
        self.told
            .invitations
            .extend(invited.into_iter().map(|to| Invitation {
                room_id: room_id.clone(),
                to,
                by: inviter.clone(),
            }));
        Ok(())
    }

    /// The members other than `by`, who may see what `by` sends.
    pub fn others(&mut self, by: &Watcher) -> Result<Vec<Watcher>, Refused> {
        self.heard(&by.user_id)?;
        let watchers = self.room.members.iter().map(|m| &m.watcher);
        Ok(watchers
            .filter(|w| w.user_id != by.user_id)
            .cloned()
            .collect())
    }

    fn sweep(&mut self) {
        let now_ms = self.now_ms;
        self.room.members.iter_mut().for_each(|m| m.forgive(now_ms));
        for user_id in self.room.silent(now_ms) {
            self.step(|room, now_ms| room.remove(&user_id, now_ms));
        }
        self.step(KeptRoom::time_out);
    }

    fn open(&self) -> Result<(), Refused> {
        match self.room.phase {
            RoomPhase::Ended => Err(Refused::Gone),
            _ => Ok(()),
        }
    }

    fn heard(&mut self, user_id: &str) -> Result<Watcher, Refused> {
        self.open()?;
        if !self.room.admits(user_id) {
            return Err(Refused::Uninvited);
        }
        let member = self.room.member_mut(user_id).ok_or(Refused::NotWatching)?;
        member.seen_ms = self.now_ms;
        Ok(member.watcher.clone())
    }

    fn settle(&mut self, user_id: &str, by: Option<&str>) {
        self.told.settled.push(Settled {
            room_id: self.room.id.clone(),
            user_id: user_id.to_owned(),
            by: by.map(str::to_owned),
        });
    }

    fn step(&mut self, change: impl FnOnce(&mut KeptRoom, i64) -> Option<Change>) {
        let before = Room::from(&*self.room);
        let mut to = self.room.member_ids();
        let change = change(self.room, self.now_ms);
        let mut after = Room::from(&*self.room);
        if after == before {
            return;
        }
        self.room.seq += 1;
        after.seq = self.room.seq;
        if (&after.item_id, after.phase, after.anchor)
            != (&before.item_id, before.phase, before.anchor)
        {
            self.room.phase_seq = self.room.seq;
        }
        add_new(&mut to, self.room.member_ids());
        if self.room.phase == RoomPhase::Ended {
            self.ended(&mut to);
        }
        self.told.frames.push(Frame {
            to,
            room: after,
            change,
        });
    }

    fn ended(&mut self, to: &mut Vec<String>) {
        let invited: Vec<String> = self
            .room
            .invited
            .iter()
            .map(|i| i.watcher.user_id.clone())
            .collect();
        for user_id in &invited {
            self.settle(user_id, None);
        }
        add_new(to, invited);
    }
}

fn add_new(to: &mut Vec<String>, ids: Vec<String>) {
    for id in ids {
        if !to.contains(&id) {
            to.push(id);
        }
    }
}

#[cfg(test)]
mod tests;
