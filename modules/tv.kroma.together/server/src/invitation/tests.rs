use kroma::host::{ActionKind, ActionStyle, ActionVerb, Interruption};

use super::*;
use crate::test_support::{ana, leo};

const SENT_MS: i64 = 1_766_230_000_000;

fn invited() -> Invitation {
    Invitation {
        room_id: "r-7".into(),
        to: leo(),
        by: ana(),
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
fn not_now_declines_through_the_cores_route() {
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

    assert_eq!(spec.subject, Some(subject("r-7", "u-2")));
}

#[test]
fn the_invitation_names_who_invites() {
    let spec = spec(&invited(), SENT_MS);

    assert_eq!(spec.actor_id.as_deref(), Some("u-1"));
    assert!(spec.params.contains_key("name"));
}
