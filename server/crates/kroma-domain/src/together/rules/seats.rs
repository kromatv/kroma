use super::super::{KeptRoom, MemberState, PeerId};

impl KeptRoom {
    pub(crate) fn sit(&mut self, user_id: &str, seat: &PeerId, now_ms: i64) {
        let moving = self
            .member_mut(user_id)
            .filter(|m| m.seat.as_ref() != Some(seat));
        if let Some(member) = moving {
            member.seat = Some(seat.clone());
            member.state = MemberState::Loading;
            self.resume_if_ready(now_ms);
        }
    }

    pub(crate) fn sits_elsewhere(&self, user_id: &str, seat: Option<&PeerId>) -> bool {
        let held = self.member(user_id).and_then(|m| m.seat.as_ref());
        held.zip(seat).is_some_and(|(held, seat)| held != seat)
    }
}
