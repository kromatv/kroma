mod holds;

use std::collections::HashSet;

use kroma::points::{MemberState, RoomAnchor, RoomCommand, RoomPhase, RoomStartAsk, Watcher};

use crate::room::{Invitee, Member, Room};
use crate::told::{Change, ChangeKind};
use crate::turn::Refused;

const MAX_PEOPLE: usize = 8;
const SILENCE_MS: i64 = 120_000;
const UNMEASURED_LEAD_MS: i64 = 300;
const LEAD_MARGIN_MS: i64 = 150;
const MIN_LEAD_MS: i64 = 200;
const MAX_LEAD_MS: i64 = 600;

/// How far ahead a play is scheduled, so every player starts on the same
/// instant: the slowest member's one-way delay and a margin, within bounds.
pub(crate) fn lead_ms(slowest_one_way_ms: Option<i64>) -> i64 {
    slowest_one_way_ms.map_or(UNMEASURED_LEAD_MS, |delay| {
        (delay + LEAD_MARGIN_MS).clamp(MIN_LEAD_MS, MAX_LEAD_MS)
    })
}

impl Room {
    /// A room on `item_id` with its starter alone in it, playing at once,
    /// unless the starter and the invited are more than [`MAX_PEOPLE`].
    pub(crate) fn open(id: String, ask: &RoomStartAsk, now_ms: i64) -> Result<Self, Refused> {
        let people: HashSet<&str> = ask
            .invite
            .iter()
            .chain([&ask.by])
            .map(|w| w.user_id.as_str())
            .collect();
        if people.len() > MAX_PEOPLE {
            return Err(Refused::Full);
        }
        let mut room = Self {
            id,
            item_id: ask.item_id.clone(),
            phase: RoomPhase::Playing,
            anchor: RoomAnchor::default(),
            seq: 1,
            phase_seq: 1,
            phase_since_ms: now_ms,
            members: vec![Member::joining(ask.by.clone(), now_ms)],
            invited: Vec::new(),
        };
        room.play_from(ask.position_ms, now_ms);
        Ok(room)
    }

    /// Applies `command`, unless it was based on a seq older than the last
    /// play, pause, seek or hold.
    pub(crate) fn command(
        &mut self,
        by: &Watcher,
        command: &RoomCommand,
        now_ms: i64,
    ) -> Option<Change> {
        if based_on(command)? < self.phase_seq {
            return None;
        }
        let kind = match command {
            RoomCommand::Play { .. } => {
                self.play_on(now_ms);
                ChangeKind::Play
            }
            RoomCommand::Pause { position_ms, .. } => {
                self.hold(RoomPhase::Paused, *position_ms, now_ms);
                ChangeKind::Pause
            }
            RoomCommand::Seek { position_ms, .. } => {
                self.seek(*position_ms, now_ms);
                ChangeKind::Seek
            }
            RoomCommand::Unknown => return None,
        };
        Some(Change::new(by, kind))
    }

    /// Puts `by` in the room where the others are, loading, and settles their
    /// invitation. The room plays on.
    pub(crate) fn join(&mut self, by: &Watcher, now_ms: i64) -> Option<Change> {
        match self.member_mut(&by.user_id) {
            Some(member) => *member = Member::joining(by.clone(), now_ms),
            None => self.members.push(Member::joining(by.clone(), now_ms)),
        }
        if let Some(invitee) = self.invitee_mut(&by.user_id) {
            invitee.settled = true;
        }
        Some(Change::new(by, ChangeKind::Join))
    }

    /// Takes `user_id` out, and ends the room when nobody is left.
    pub(crate) fn remove(&mut self, user_id: &str, now_ms: i64) -> Option<Change> {
        let at = self
            .members
            .iter()
            .position(|m| m.watcher.user_id == user_id)?;
        let left = self.members.remove(at);
        match self.members.is_empty() {
            true => self.hold(RoomPhase::Ended, self.position_at(now_ms), now_ms),
            false => self.resume_if_ready(now_ms),
        }
        Some(Change::new(&left.watcher, ChangeKind::Leave))
    }

    /// Invites `person` unless they are in the room or already invited, and
    /// says whether they are to be told.
    pub(crate) fn invite(&mut self, person: &Watcher) -> bool {
        if self.member(&person.user_id).is_some() {
            return false;
        }
        match self.invitee_mut(&person.user_id) {
            Some(invitee) => std::mem::replace(&mut invitee.settled, false),
            None => {
                let watcher = person.clone();
                self.invited.push(Invitee {
                    watcher,
                    settled: false,
                });
                true
            }
        }
    }

    pub(crate) fn has_place_for(&self, user_id: &str) -> bool {
        let holds = self.member(user_id).is_some()
            || self
                .open_invitations()
                .any(|i| i.watcher.user_id == user_id);
        holds || self.members.len() + self.open_invitations().count() < MAX_PEOPLE
    }

    fn open_invitations(&self) -> impl Iterator<Item = &Invitee> {
        self.invited
            .iter()
            .filter(|i| !i.settled && self.member(&i.watcher.user_id).is_none())
    }

    /// The members silent for [`SILENCE_MS`] or longer.
    pub(crate) fn silent(&self, now_ms: i64) -> Vec<String> {
        let gone = self
            .members
            .iter()
            .filter(|m| now_ms - m.seen_ms >= SILENCE_MS);
        gone.map(|m| m.watcher.user_id.clone()).collect()
    }

    fn seek(&mut self, position_ms: u64, now_ms: i64) {
        let present = self
            .members
            .iter_mut()
            .filter(|m| m.state != MemberState::Away);
        present.for_each(|m| m.state = MemberState::Loading);
        self.hold(RoomPhase::Starting, position_ms, now_ms);
    }

    fn play_on(&mut self, now_ms: i64) {
        if self.phase == RoomPhase::Playing {
            return;
        }
        let behind = self
            .members
            .iter_mut()
            .filter(|m| m.is_waited_for() && is_behind(m.state));
        behind.for_each(|m| m.state = MemberState::CatchingUp);
        self.play_from(self.anchor.position_ms, now_ms);
    }

    fn play_from(&mut self, position_ms: u64, now_ms: i64) {
        self.hold(RoomPhase::Playing, position_ms, now_ms);
        self.anchor.at_server_ms += lead_ms(None);
    }

    fn hold(&mut self, phase: RoomPhase, position_ms: u64, now_ms: i64) {
        self.phase = phase;
        self.anchor = RoomAnchor {
            position_ms,
            at_server_ms: now_ms,
        };
        self.phase_since_ms = now_ms;
    }
}

fn based_on(command: &RoomCommand) -> Option<u64> {
    match command {
        RoomCommand::Play { seq }
        | RoomCommand::Pause { seq, .. }
        | RoomCommand::Seek { seq, .. } => Some(*seq),
        RoomCommand::Unknown => None,
    }
}

fn is_behind(state: MemberState) -> bool {
    matches!(state, MemberState::Loading | MemberState::Stalled)
}

#[cfg(test)]
mod tests;
