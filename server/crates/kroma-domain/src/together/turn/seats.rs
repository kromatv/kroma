use super::super::PeerId;
use super::{Refused, Turn};

impl Turn<'_> {
    /// Makes `seat` the one device `user_id` watches on, its player loading.
    /// The device they watched on before counts for them no more (PLAY-165).
    pub fn sit(&mut self, user_id: &str, seat: &PeerId) -> Result<(), Refused> {
        self.heard(user_id)?;
        self.step(|room, now_ms| {
            room.sit(user_id, seat, now_ms);
            None
        });
        Ok(())
    }

    pub(super) fn moved_from(
        &self,
        user_id: &str,
        seat: Option<&PeerId>,
    ) -> Result<bool, Refused> {
        self.open()?;
        Ok(self.room.sits_elsewhere(user_id, seat))
    }
}
