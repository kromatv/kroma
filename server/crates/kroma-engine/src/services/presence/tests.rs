use tokio::sync::broadcast::Receiver;

use super::*;
use crate::infra::events::{Envelope, ServerEvent};
use crate::services::jobs::now_ms;
use crate::test_support::test_state;

fn presence() -> (Presence, Receiver<Envelope>) {
    let bus = Bus::new();
    let rx = bus.subscribe();
    (Presence::new(bus), rx)
}

fn heard(rx: &mut Receiver<Envelope>) -> Vec<serde_json::Value> {
    std::iter::from_fn(|| rx.try_recv().ok())
        .map(|env| serde_json::from_str(env.payload_for_modules().expect("for modules")).unwrap())
        .collect()
}

#[test]
fn the_first_screen_asked_for_tells_modules_someone_browses() {
    let (presence, mut rx) = presence();

    presence.seen(1_000);

    assert_eq!(
        heard(&mut rx),
        [serde_json::json!({ "type": "presence.browsing" })]
    );
}

#[test]
fn screens_asked_for_within_the_minute_tell_nobody_again() {
    let (presence, mut rx) = presence();

    presence.seen(1_000);
    presence.seen(30_000);
    presence.seen(60_999);

    assert_eq!(heard(&mut rx).len(), 1);
}

#[test]
fn a_screen_asked_for_a_minute_later_tells_modules_again() {
    let (presence, mut rx) = presence();

    presence.seen(1_000);
    presence.seen(61_000);

    assert_eq!(heard(&mut rx).len(), 2);
}

#[test]
fn a_screen_asked_for_right_after_the_catalogue_changed_tells_nobody() {
    let bus = Bus::new();
    let presence = Presence::new(bus.clone());
    bus.publish(ServerEvent::LibraryUpdated);
    let mut rx = bus.subscribe();

    presence.seen(now_ms());

    assert!(heard(&mut rx).is_empty());
}

#[test]
fn a_screen_asked_for_half_a_minute_after_the_catalogue_changed_tells_modules() {
    let bus = Bus::new();
    let presence = Presence::new(bus.clone());
    bus.publish(ServerEvent::LibraryUpdated);
    let mut rx = bus.subscribe();

    presence.seen(now_ms() + 30_000);

    assert_eq!(heard(&mut rx).len(), 1);
}

#[test]
fn someone_browses_for_three_minutes_after_modules_were_told() {
    let (presence, _rx) = presence();

    let before = presence.browsing(1_000);
    presence.seen(1_000);

    assert!(!before);
    assert!(presence.browsing(180_999));
    assert!(!presence.browsing(181_000));
}

#[test]
fn someone_browsing_is_someone_there() {
    let state = test_state();
    let now = now_ms();

    let before = anyone_there(&state, now);
    state.presence.seen(now);

    assert!(!before);
    assert!(anyone_there(&state, now));
}
