use super::super::{Call, Watcher};
use super::{Refused, Turn};

impl Turn<'_> {
    /// Sets `user_id`'s part in the room's call. A part with neither the
    /// microphone nor the camera on ends it, and a camera past the fourth in
    /// the room stays off (PLAY-150). The room shows it to everyone, with no
    /// banner. Someone wearing Kids takes no part (PLAY-155).
    pub fn call(&mut self, user_id: &str, part: &Call) -> Result<(), Refused> {
        self.in_call(user_id)?;
        self.heard(user_id)?;
        self.step(|room, _| {
            room.set_call(user_id, part);
            None
        });
        Ok(())
    }

    /// The member `user_id` names, when they may take part in the room's
    /// call: they watch in the room and do not wear Kids (PLAY-155). It
    /// changes nothing in the room.
    pub fn in_call(&self, user_id: &str) -> Result<Watcher, Refused> {
        self.open()?;
        let member = self.room.member(user_id).map(|m| &m.watcher);
        member
            .filter(|w| !w.kids)
            .cloned()
            .ok_or(Refused::NotWatching)
    }

    /// The member `to` names, whom a setup message from `by` may reach: both
    /// may take part in the call, and they are two accounts (PLAY-152). It
    /// changes nothing in the room.
    pub fn callee(&self, by: &str, to: &str) -> Result<Watcher, Refused> {
        self.in_call(by)?;
        match by == to {
            true => Err(Refused::NotWatching),
            false => self.in_call(to),
        }
    }

    /// The members who hear `by` in the room's call: everyone else, but
    /// anyone wearing Kids (PLAY-155). It changes nothing in the room.
    pub fn hearers(&self, by: &str) -> Result<Vec<Watcher>, Refused> {
        self.in_call(by)?;
        let watchers = self.room.members.iter().map(|m| &m.watcher);
        Ok(watchers
            .filter(|w| w.user_id != by && !w.kids)
            .cloned()
            .collect())
    }
}
