use super::super::{Call, KeptRoom};

const MAX_CAMERAS: usize = 4;

impl KeptRoom {
    pub(crate) fn set_call(&mut self, user_id: &str, part: &Call) {
        let cameras = self
            .members
            .iter()
            .filter(|m| m.watcher.user_id != user_id)
            .filter(|m| m.call.as_ref().is_some_and(|c| c.camera))
            .count();
        let camera = part.camera && cameras < MAX_CAMERAS;
        let kept = (part.mic || camera).then(|| Call {
            camera,
            ..part.clone()
        });
        if let Some(member) = self.member_mut(user_id) {
            member.call = kept;
        }
    }
}
