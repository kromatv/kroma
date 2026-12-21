use serde_json::{json, Value};

use super::super::test_support::watched;
use super::super::Room;
use super::*;

fn talking_room() -> Value {
    json!({
        "id": "r-7",
        "itemId": "a1b2c3",
        "phase": "playing",
        "anchor": { "positionMs": 0, "atServerMs": 1766230754300_i64 },
        "seq": 6,
        "members": [
            {
                "userId": "u-1",
                "name": "Ana",
                "state": "watching",
                "call": { "peer": "ana-phone", "mic": true, "camera": false }
            },
            { "userId": "u-2", "name": "Léo", "state": "watching" }
        ]
    })
}

fn candidate() -> Value {
    json!({
        "from": "leo-tv",
        "to": { "userId": "u-1", "peer": "ana-phone" },
        "signal": {
            "type": "candidate",
            "candidate": {
                "candidate": "candidate:1 1 udp 2122260223 192.168.1.20 54400 typ host",
                "sdpMid": "0",
                "sdpMLineIndex": 0
            }
        }
    })
}

#[test]
fn a_member_on_the_call_writes_back_the_shape_the_clients_parse() {
    let read: Room = serde_json::from_value(talking_room()).unwrap();

    let written = serde_json::to_value(&read).unwrap();

    assert_eq!(written, talking_room());
    assert_eq!(read.members[1].call, None);
}

#[test]
fn the_room_shows_each_member_s_part_in_the_call() {
    let mut kept = watched();
    let part = Call {
        peer: PeerId::try_from("leo-phone".to_string()).unwrap(),
        mic: true,
        camera: true,
    };
    kept.members[1].call = Some(part.clone());

    let shown = Room::from(&kept);

    assert_eq!(shown.members[0].call, None);
    assert_eq!(shown.members[1].call, Some(part));
}

#[test]
fn a_peer_id_is_letters_digits_dashes_and_underscores_up_to_sixty_four() {
    let kept =
        ["ana-phone", "tv_2", &"p".repeat(64)].map(|id| PeerId::try_from(id.to_string()).is_ok());
    let refused =
        ["", "a/b", "a b", &"p".repeat(65)].map(|id| PeerId::try_from(id.to_string()).is_err());

    assert_eq!(kept, [true; 3]);
    assert_eq!(refused, [true; 4]);
}

#[test]
fn a_network_path_writes_back_the_names_a_browser_gives_it() {
    let read: SignalSend = serde_json::from_value(candidate()).unwrap();

    let written = serde_json::to_value(&read).unwrap();

    assert_eq!(written, candidate());
}

#[test]
fn the_end_of_the_network_paths_is_a_candidate_of_null() {
    let end = json!({ "type": "candidate", "candidate": null });

    let read: Signal = serde_json::from_value(end).unwrap();

    assert_eq!(read, Signal::Candidate { candidate: None });
}

#[test]
fn an_offer_reads_up_to_thirty_two_kibibytes_of_description() {
    let offer = |bytes: usize| json!({ "type": "offer", "sdp": "v".repeat(bytes) });

    let fits = serde_json::from_value::<Signal>(offer(32 * 1024));
    let too_long = serde_json::from_value::<Signal>(offer(32 * 1024 + 1));

    assert!(fits.is_ok());
    assert!(too_long.is_err());
}

#[test]
fn a_network_path_reads_up_to_two_kibibytes() {
    let path = |bytes: usize| json!({ "type": "candidate", "candidate": { "candidate": "c".repeat(bytes) } });

    let fits = serde_json::from_value::<Signal>(path(2 * 1024));
    let too_long = serde_json::from_value::<Signal>(path(2 * 1024 + 1));

    assert!(fits.is_ok());
    assert!(too_long.is_err());
}

#[test]
fn a_signal_of_a_kind_no_client_sends_does_not_read() {
    let hangup = json!({ "type": "hangup" });

    let read = serde_json::from_value::<Signal>(hangup);

    assert!(read.is_err());
}

#[test]
fn speaking_is_one_flag() {
    let read: Speaking = serde_json::from_value(json!({ "speaking": true })).unwrap();

    assert_eq!(read, Speaking { speaking: true });
}
