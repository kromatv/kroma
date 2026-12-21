use super::super::kept_room::Member;
use super::super::{
    Change, ChangeKind, KeptRoom, MemberReport, MemberState, ReportedState, RoomPhase,
};

const HOLD_MS: i64 = 8_000;
const STALL_WINDOW_MS: i64 = 120_000;
const STALLS_BEFORE_NO_WAIT: usize = 3;

impl KeptRoom {
    pub(crate) fn report(
        &mut self,
        user_id: &str,
        report: &MemberReport,
        now_ms: i64,
    ) -> Option<Change> {
        if report.state == ReportedState::Stalled {
            return self.stall(user_id, now_ms);
        }
        let stale = report.seq < self.phase_seq && self.phase == RoomPhase::Starting;
        let ignored = stale && report.state == ReportedState::Watching;
        let member = self.member_mut(user_id)?;
        if !ignored {
            member.state = reported(report.state);
        }
        self.resume_if_ready(now_ms);
        None
    }

    pub(crate) fn time_out(&mut self, now_ms: i64) -> Option<Change> {
        let held = matches!(self.phase, RoomPhase::Waiting | RoomPhase::Starting);
        if !held || now_ms - self.phase_since_ms < HOLD_MS {
            return None;
        }
        let stalled = (self.phase == RoomPhase::Waiting)
            .then(|| {
                self.members
                    .iter()
                    .find(|m| m.is_waited_for() && m.state == MemberState::Stalled)
            })
            .flatten()
            .map(|m| m.watcher.clone());
        self.play_on(now_ms);
        stalled.map(|by| Change::new(&by, ChangeKind::CatchUp))
    }

    fn stall(&mut self, user_id: &str, now_ms: i64) -> Option<Change> {
        let counts = matches!(self.phase, RoomPhase::Playing | RoomPhase::Waiting);
        let member = self.member_mut(user_id)?;
        if member.state == MemberState::Stalled {
            return None;
        }
        member.state = MemberState::Stalled;
        if counts {
            member.record_stall(now_ms);
        }
        let by = member.watcher.clone();
        let holds = member.is_waited_for() && self.phase == RoomPhase::Playing;
        if !holds {
            return None;
        }
        self.hold(RoomPhase::Waiting, self.position_at(now_ms), now_ms);
        Some(Change::new(&by, ChangeKind::Stall))
    }

    pub(super) fn resume_if_ready(&mut self, now_ms: i64) {
        let mut waited = self.members.iter().filter(|m| m.is_waited_for());
        let ready = match self.phase {
            RoomPhase::Waiting => !waited.any(|m| m.state == MemberState::Stalled),
            RoomPhase::Starting => waited.all(|m| m.state == MemberState::Watching),
            _ => false,
        };
        if ready {
            self.play_from(self.anchor.position_ms, now_ms);
        }
    }
}

impl Member {
    fn record_stall(&mut self, now_ms: i64) {
        self.stalls_ms.retain(|at| now_ms - at < STALL_WINDOW_MS);
        self.stalls_ms.push(now_ms);
        if self.stalls_ms.len() >= STALLS_BEFORE_NO_WAIT {
            self.struck_out = true;
        }
    }

    pub(crate) fn forgive(&mut self, now_ms: i64) {
        let quiet = self
            .stalls_ms
            .last()
            .is_none_or(|at| now_ms - at >= STALL_WINDOW_MS);
        if self.struck_out && quiet {
            self.struck_out = false;
            self.stalls_ms.clear();
        }
    }
}

fn reported(state: ReportedState) -> MemberState {
    match state {
        ReportedState::Watching => MemberState::Watching,
        ReportedState::Loading => MemberState::Loading,
        ReportedState::Stalled => MemberState::Stalled,
        ReportedState::Away => MemberState::Away,
    }
}
