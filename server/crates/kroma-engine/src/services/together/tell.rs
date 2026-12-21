use kroma_primitives::now_ms;

use super::invitation;
use crate::domain::together::{Frame, Told, Watcher};
use crate::domain::{Audience, NotificationEvent};
use crate::infra::events::ServerEvent;
use crate::services::notify;
use crate::state::AppState;

pub(super) fn told(state: &AppState, told: Told) {
    for frame in told.frames {
        framed(state, frame);
    }
    for invited in &told.invitations {
        let audience = Audience::user(&invited.to.user_id);
        notify::emit(state, &audience, &invitation::spec(invited, now_ms()));
    }
    for settled in &told.settled {
        let subject = invitation::subject(&settled.room_id, &settled.user_id);
        let by = settled.by.as_deref();
        notify::resolve(state, &subject, NotificationEvent::TogetherInvited, by);
    }
}

pub(super) fn to_each<'a>(
    state: &AppState,
    to: impl Iterator<Item = &'a Watcher>,
    event: &ServerEvent,
) {
    for watcher in to {
        state.events.publish_to(&watcher.user_id, event.clone());
    }
}

fn framed(state: &AppState, frame: Frame) {
    let event = ServerEvent::TogetherRoom {
        room: Box::new(frame.room),
        change: frame.change.map(Box::new),
    };
    for user_id in &frame.to {
        state.events.publish_to(user_id, event.clone());
    }
}
