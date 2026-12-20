use kroma::host::{ActionSpec, ActionVerb, Interruption, NotificationSpec, NotificationSubject};

use crate::told::Invitation;

/// The notification type `module.json` declares for an invitation.
pub(crate) const INVITED: &str = "tv.kroma.together/invited";

const SUBJECT: &str = "tv.kroma.together/invitation";
const LASTS_MS: i64 = 6 * 60 * 60 * 1000;

/// What one person's invitation to a room is about. Each invited person has
/// their own, so joining settles theirs and no one else's.
pub(crate) fn subject(room_id: &str, user_id: &str) -> NotificationSubject {
    NotificationSubject::new(SUBJECT, format!("{room_id}/{user_id}"))
}

/// The invitation `invited.to` reads, sent at `now_ms`: *Join* opens the
/// room, *Not now* declines it through the core's route.
pub(crate) fn spec(invited: &Invitation, now_ms: i64) -> NotificationSpec {
    let link = format!("/together/{}", invited.room_id);
    let decline = format!("/api/together/rooms/{}/decline", invited.room_id);
    NotificationSpec::declared(INVITED)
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
