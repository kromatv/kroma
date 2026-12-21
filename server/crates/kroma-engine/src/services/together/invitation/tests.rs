use crate::domain::together::{Invitation, RoomId, Watcher};
use crate::domain::{ActionKind, ActionSpec, ActionStyle, ActionVerb, Interruption};

use super::*;

const SENT_MS: i64 = 1_766_230_000_000;

fn watcher(user_id: &str, name: &str) -> Watcher {
    Watcher {
        user_id: user_id.into(),
        name: name.into(),
        avatar_url: None,
        kids: false,
    }
}

fn r7() -> RoomId {
    RoomId::try_from("r-7".to_string()).unwrap()
}

fn invited() -> Invitation {
    Invitation {
        room_id: r7(),
        to: watcher("u-2", "Léo"),
        by: watcher("u-1", "Ana"),
    }
}

#[test]
fn join_opens_the_room() {
    let spec = spec(&invited(), SENT_MS);

    let join = &spec.actions[0];
    assert_eq!(join.verb, Some(ActionVerb::Join));
    assert_eq!(
        (join.kind, join.style),
        (ActionKind::Link, ActionStyle::Primary)
    );
    assert_eq!(join.href, "/together/r-7");
}

#[test]
fn not_now_declines_through_the_room_s_route() {
    let spec = spec(&invited(), SENT_MS);

    let later = &spec.actions[1];
    assert_eq!(later.verb, Some(ActionVerb::Later));
    assert_eq!(later.kind, ActionKind::Api);
    assert_eq!(later.href, "/api/together/rooms/r-7/decline");
}

#[test]
fn the_buttons_carry_the_words_every_client_knows() {
    let spec = spec(&invited(), SENT_MS);

    let words: Vec<String> = spec.actions.iter().map(ActionSpec::words).collect();

    assert_eq!(
        words,
        ["notifications.action.join", "notifications.action.later"]
    );
}

#[test]
fn an_invitation_is_the_core_s_own_event_under_media() {
    let spec = spec(&invited(), SENT_MS);

    assert_eq!(spec.event, NotificationEvent::TogetherInvited);
    assert_eq!(spec.category(), crate::domain::NotificationCategory::Media);
    assert_eq!(spec.module_type, None);
}

#[test]
fn an_invitation_breaks_in_over_what_a_television_plays() {
    let spec = spec(&invited(), SENT_MS);

    assert_eq!(spec.interruption, Interruption::TimeSensitive);
}

#[test]
fn an_invitation_asks_nothing_six_hours_after_it_was_sent() {
    let spec = spec(&invited(), SENT_MS);

    assert_eq!(spec.expires_at, Some(SENT_MS + 6 * 60 * 60 * 1000));
}

#[test]
fn each_person_is_invited_about_their_own_place_in_the_room() {
    let spec = spec(&invited(), SENT_MS);

    assert_eq!(spec.subject, Some(subject(&r7(), "u-2")));
}

#[test]
fn the_invitation_names_who_invites() {
    let spec = spec(&invited(), SENT_MS);

    assert_eq!(spec.actor_id.as_deref(), Some("u-1"));
    assert!(spec.params.contains_key("name"));
}
