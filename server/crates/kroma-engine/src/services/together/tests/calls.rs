use serde_json::{json, Value};
use tokio::sync::broadcast::Receiver;

use super::{household, told_to, Household};
use crate::domain::together::{Call, Refused, Room, SignalSend, Speaking, Watcher};
use crate::infra::events::Envelope;

fn talking(peer: &str) -> Call {
    serde_json::from_value(json!({ "peer": peer, "mic": true, "camera": false })).unwrap()
}

fn offer(from: &str, to: &Watcher) -> SignalSend {
    serde_json::from_value(json!({
        "from": from,
        "to": { "userId": to.user_id, "peer": "leo-tv" },
        "signal": { "type": "offer", "sdp": "v=0" }
    }))
    .unwrap()
}

fn body_of(h: &Household) -> String {
    let conn = h.state.db.get().unwrap();
    conn.query_row("SELECT body FROM together_rooms", [], |row| row.get(0))
        .unwrap()
}

fn signals(seen: &mut Receiver<Envelope>) -> Vec<Value> {
    let mut frames = Vec::new();
    while let Ok(envelope) = seen.try_recv() {
        let event: Value = serde_json::from_str(envelope.payload_unrouted()).unwrap();
        if event["type"] == "together.signal" {
            frames.push(event);
        }
    }
    frames
}

fn with_leo(h: &Household) -> Room {
    h.joined_by(std::slice::from_ref(&h.leo))
}

#[test]
fn a_member_s_part_in_the_call_is_told_to_everyone_in_the_room() {
    let h = household();
    let room = with_leo(&h);
    let mut seen = h.state.events.subscribe();

    let after = h
        .rooms()
        .call(&room.id, &h.leo.user_id, &talking("leo-phone"));

    let after = after.unwrap().unwrap();
    assert_eq!(after.members[1].call, Some(talking("leo-phone")));
    assert_eq!(
        told_to(&mut seen, &[&h.ana, &h.leo], "together.room"),
        ["Ana", "Léo"]
    );
}

#[test]
fn a_setup_message_reaches_only_the_account_of_the_device_it_names() {
    let h = household();
    let room = h.joined_by(&[h.leo.clone(), h.mia.clone()]);
    let mut seen = h.state.events.subscribe();

    h.rooms()
        .signal(&room.id, &h.ana.user_id, offer("ana-phone", &h.leo))
        .unwrap()
        .unwrap();

    let people = [&h.ana, &h.leo, &h.mia];
    assert_eq!(told_to(&mut seen, &people, "together.signal"), ["Léo"]);
}

#[test]
fn a_setup_message_names_the_device_and_the_account_it_comes_from() {
    let h = household();
    let room = with_leo(&h);
    let mut seen = h.state.events.subscribe();

    h.rooms()
        .signal(&room.id, &h.ana.user_id, offer("ana-phone", &h.leo))
        .unwrap()
        .unwrap();

    let frame = signals(&mut seen).remove(0);
    assert_eq!(frame["roomId"], room.id.as_str());
    assert_eq!(
        frame["from"],
        json!({ "userId": h.ana.user_id, "peer": "ana-phone" })
    );
    assert_eq!(frame["to"], "leo-tv");
    assert_eq!(frame["signal"], json!({ "type": "offer", "sdp": "v=0" }));
}

#[test]
fn a_setup_message_is_written_nowhere() {
    let h = household();
    let room = with_leo(&h);
    let before = body_of(&h);

    h.rooms()
        .signal(&room.id, &h.ana.user_id, offer("ana-phone", &h.leo))
        .unwrap()
        .unwrap();

    assert_eq!(body_of(&h), before);
}

#[test]
fn a_setup_message_to_a_member_wearing_kids_reaches_nobody() {
    let h = household();
    let room = h.joined_by(std::slice::from_ref(&h.mia));
    let mut seen = h.state.events.subscribe();

    let sent = h
        .rooms()
        .signal(&room.id, &h.ana.user_id, offer("ana-phone", &h.mia));

    assert_eq!(sent.unwrap(), Err(Refused::NotWatching));
    assert!(signals(&mut seen).is_empty());
}

#[test]
fn who_is_speaking_reaches_everyone_else_but_anyone_wearing_kids() {
    let h = household();
    let room = h.joined_by(&[h.leo.clone(), h.mia.clone()]);
    let mut seen = h.state.events.subscribe();

    let speaking = Speaking { speaking: true };
    h.rooms()
        .speaking(&room.id, &h.leo.user_id, speaking)
        .unwrap()
        .unwrap();

    let people = [&h.ana, &h.leo, &h.mia];
    assert_eq!(told_to(&mut seen, &people, "together.speaking"), ["Ana"]);
}

#[test]
fn speaking_in_a_room_nobody_opened_is_refused() {
    let h = household();
    let room = with_leo(&h);
    h.rooms().leave(&room.id, &h.ana.user_id, None).unwrap().unwrap();
    h.rooms().leave(&room.id, &h.leo.user_id, None).unwrap().unwrap();

    let spoken = h
        .rooms()
        .speaking(&room.id, &h.leo.user_id, Speaking { speaking: true });

    assert_eq!(spoken.unwrap(), Err(Refused::Gone));
}

#[test]
fn only_someone_who_takes_part_in_the_call_finds_where_to_reach_it() {
    let h = household();
    let room = h.joined_by(std::slice::from_ref(&h.mia));

    let found = [&h.ana, &h.mia, &h.leo]
        .map(|w| h.rooms().ice_servers(&room.id, &w.user_id).unwrap().is_ok());

    assert_eq!(found, [true, false, false]);
}
