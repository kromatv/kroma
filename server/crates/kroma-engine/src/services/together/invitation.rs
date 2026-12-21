use crate::domain::together::{Invitation, RoomId};
use crate::domain::{
    ActionSpec, ActionVerb, Interruption, NotificationEvent, NotificationSpec, NotificationSubject,
};

const SUBJECT: &str = "invitation";
const LASTS_MS: i64 = 6 * 60 * 60 * 1000;

pub(super) fn subject(room_id: &RoomId, user_id: &str) -> NotificationSubject {
    NotificationSubject::new(SUBJECT, format!("{}/{user_id}", room_id.as_str()))
}

pub(super) fn spec(invited: &Invitation, now_ms: i64) -> NotificationSpec {
    let room_id = invited.room_id.as_str();
    let link = format!("/together/{room_id}");
    let decline = format!("/api/together/rooms/{room_id}/decline");
    NotificationSpec::new(
        NotificationEvent::TogetherInvited,
        "notifications.together.invited.title",
        "notifications.together.invited.body",
    )
    .param("name", &invited.by.name)
    .actor(&invited.by.user_id)
    .subject(subject(&invited.room_id, &invited.to.user_id))
    .link(&link)
    .action(ActionSpec::says(ActionVerb::Join, link))
    .action(ActionSpec::says(ActionVerb::Later, decline))
    .interruption(Interruption::TimeSensitive)
    .expires_at(now_ms + LASTS_MS)
}

#[cfg(test)]
mod tests;
