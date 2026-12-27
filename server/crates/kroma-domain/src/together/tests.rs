use serde_json::{json, Value};

use super::*;

fn room_id(id: &str) -> Result<RoomId, &'static str> {
    RoomId::try_from(id.to_string())
}

fn room() -> Value {
    json!({
        "id": "r-7",
        "itemId": "a1b2c3",
        "phase": "paused",
        "anchor": { "positionMs": 754300, "atServerMs": 1766230754300_i64 },
        "seq": 5,
        "members": [
            { "userId": "u-1", "name": "Ana", "avatarUrl": "/a.webp", "state": "watching" },
            { "userId": "u-2", "name": "Léo", "state": "catchingUp" }
        ]
    })
}

#[test]
fn a_room_id_is_letters_digits_dashes_and_underscores_up_to_sixty_four() {
    let kept = ["r-7", "Room_9", &"a".repeat(64)].map(|id| room_id(id).is_ok());
    let refused = ["", "r/7", "r 7", "r.7", "é", &"a".repeat(65)].map(|id| room_id(id).is_err());

    assert_eq!(kept, [true; 3]);
    assert_eq!(refused, [true; 6]);
}

#[test]
fn a_room_writes_back_the_shape_the_clients_parse() {
    let read: Room = serde_json::from_value(room()).unwrap();

    let written = serde_json::to_value(&read).unwrap();

    assert_eq!(written, room());
}

#[test]
fn a_phase_or_a_state_a_newer_module_invents_reads_as_paused_and_watching() {
    let mut newer = room();
    newer["phase"] = json!("rewinding");
    newer["members"][0]["state"] = json!("dozing");

    let read: Room = serde_json::from_value(newer).unwrap();

    assert_eq!(read.phase, RoomPhase::Paused);
    assert_eq!(read.members[0].state, MemberState::Watching);
}

#[test]
fn a_room_whose_id_is_not_a_room_id_does_not_read() {
    let mut bad = room();
    bad["id"] = json!("../admin");

    let read = serde_json::from_value::<Room>(bad);

    assert!(read.is_err());
}

#[test]
fn a_pause_names_the_frame_its_sender_saw() {
    let pause = json!({ "type": "pause", "seq": 4, "positionMs": 754300 });

    let read: RoomCommand = serde_json::from_value(pause).unwrap();

    assert_eq!(
        read,
        RoomCommand::Pause {
            seq: 4,
            position_ms: 754300
        }
    );
}

#[test]
fn a_command_of_a_kind_no_client_sends_does_not_read() {
    let rewind = json!({ "type": "rewind", "seq": 4 });

    let read = serde_json::from_value::<RoomCommand>(rewind);

    assert!(read.is_err());
}

#[test]
fn a_player_cannot_report_itself_catching_up() {
    let report = json!({ "state": "catchingUp", "seq": 5 });

    let read = serde_json::from_value::<MemberReport>(report);

    assert!(read.is_err());
}

#[test]
fn a_message_is_trimmed_and_holds_one_to_two_hundred_utf16_units() {
    let (full, past) = ("a".repeat(200), "a".repeat(201));
    let astral = "\u{1F600}".repeat(100);
    let astral_past = format!("{astral}a");

    let read = [
        "  hi  ",
        "   ",
        full.as_str(),
        past.as_str(),
        astral.as_str(),
        astral_past.as_str(),
    ]
    .map(message_text);

    assert_eq!(
        read,
        [
            Some("hi"),
            None,
            Some(full.as_str()),
            None,
            Some(astral.as_str()),
            None
        ]
    );
}

#[test]
fn a_position_with_a_fraction_of_a_millisecond_is_rounded() {
    let seek = json!({ "type": "seek", "seq": 5, "positionMs": 90000.6 });

    let read: RoomCommand = serde_json::from_value(seek).unwrap();

    assert_eq!(
        read,
        RoomCommand::Seek {
            seq: 5,
            position_ms: 90001
        }
    );
}

#[test]
fn a_position_before_the_start_does_not_read() {
    let seek = json!({ "type": "seek", "seq": 5, "positionMs": -1 });

    let read = serde_json::from_value::<RoomCommand>(seek);

    assert!(read.is_err());
}

#[test]
fn a_start_rounds_its_position_and_may_leave_it_out() {
    let starts = json!([
        { "itemId": "a1b2c3", "invite": ["u-2"], "positionMs": 90000.6 },
        { "itemId": "a1b2c3", "invite": ["u-2"] }
    ]);

    let read: Vec<RoomStart> = serde_json::from_value(starts).unwrap();

    assert_eq!(
        (read[0].position_ms, read[1].position_ms),
        (Some(90001), None)
    );
}

#[test]
fn a_watch_names_the_next_title_and_the_seq_its_sender_saw() {
    let watch = json!({ "itemId": "d4e5f6", "seq": 5 });

    let read: RoomWatch = serde_json::from_value(watch).unwrap();

    assert_eq!(
        read,
        RoomWatch {
            item_id: "d4e5f6".into(),
            seq: 5
        }
    );
}

#[test]
fn a_change_of_title_is_told_as_a_watch() {
    let change = Change::new(
        &Watcher {
            user_id: "u-1".into(),
            name: "Ana".into(),
            avatar_url: None,
            kids: false,
        },
        ChangeKind::Watch,
    );

    let written = serde_json::to_value(change).unwrap();

    assert_eq!(written["kind"], json!("watch"));
}

#[test]
fn a_watcher_wearing_kids_says_so_and_one_who_does_not_leaves_kids_out() {
    let people = json!([
        { "userId": "u-4", "name": "Mia", "kids": true },
        { "userId": "u-1", "name": "Ana" }
    ]);

    let read: Vec<Watcher> = serde_json::from_value(people.clone()).unwrap();

    assert_eq!((read[0].kids, read[1].kids), (true, false));
    assert_eq!(serde_json::to_value(&read).unwrap(), people);
}
