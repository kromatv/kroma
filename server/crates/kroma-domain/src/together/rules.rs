mod calls;
mod holds;
mod seats;

use std::collections::HashSet;

use super::kept_room::{Invitee, Member};
use super::{
    Change, ChangeKind, KeptRoom, MemberState, NextTitle, Opening, Refused, RoomAnchor,
    RoomCommand, RoomId, RoomPhase, Watcher,
};

const MAX_PEOPLE: usize = 8;
const SILENCE_MS: i64 = 120_000;
const UNMEASURED_LEAD_MS: i64 = 300;
const LEAD_MARGIN_MS: i64 = 150;
const MIN_LEAD_MS: i64 = 200;
const MAX_LEAD_MS: i64 = 600;

pub(crate) fn lead_ms(slowest_one_way_ms: Option<i64>) -> i64 {
    slowest_one_way_ms.map_or(UNMEASURED_LEAD_MS, |delay| {
        (delay + LEAD_MARGIN_MS).clamp(MIN_LEAD_MS, MAX_LEAD_MS)
    })
}

impl KeptRoom {
    /// A room on the opening's title with its starter alone in it, playing a
    /// moment after `now_ms`. Refused as full when the starter and the invited
    /// are more than 8 people (PLAY-91).
    pub fn open(id: RoomId, opening: &Opening<'_>, now_ms: i64) -> Result<Self, Refused> {
        let people: HashSet<&str> = opening
            .invite
            .iter()
            .chain([opening.by])
            .map(|w| w.user_id.as_str())
            .collect();
        if people.len() > MAX_PEOPLE {
            return Err(Refused::Full);
        }
        let mut room = Self {
            id,
            item_id: opening.item_id.to_owned(),
            phase: RoomPhase::Playing,
            anchor: RoomAnchor::default(),
            seq: 1,
            phase_seq: 1,
            phase_since_ms: now_ms,
            members: vec![Member::joining(opening.by.clone(), now_ms)],
            invited: Vec::new(),
            key: None,
        };
        room.play_from(opening.position_ms, now_ms);
        Ok(room)
    }

    pub(crate) fn command(
        &mut self,
        by: &Watcher,
        command: &RoomCommand,
        now_ms: i64,
    ) -> Option<Change> {
        if based_on(command) < self.phase_seq {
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
        };
        Some(Change::new(by, kind))
    }

    pub(crate) fn watch(
        &mut self,
        by: &Watcher,
        next: &NextTitle<'_>,
        now_ms: i64,
    ) -> Option<Change> {
        let moves = next.item_id != self.item_id && next.staying.contains(&by.user_id);
        if next.seq < self.phase_seq || !moves {
            return None;
        }
        self.members
            .retain(|m| next.staying.contains(&m.watcher.user_id));
        next.item_id.clone_into(&mut self.item_id);
        self.seek(0, now_ms);
        Some(Change::new(by, ChangeKind::Watch))
    }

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

fn based_on(command: &RoomCommand) -> u64 {
    match command {
        RoomCommand::Play { seq }
        | RoomCommand::Pause { seq, .. }
        | RoomCommand::Seek { seq, .. } => *seq,
    }
}

fn is_behind(state: MemberState) -> bool {
    matches!(state, MemberState::Loading | MemberState::Stalled)
}

#[cfg(test)]
mod tests;
