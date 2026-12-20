use tokio::sync::broadcast::Receiver;

use super::*;
use crate::infra::events::Envelope;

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
