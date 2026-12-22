use crate::together::test_support::{ana, crowd, leo, opened, sam, told, watched, watcher, T0};
use crate::together::{Call, KeptRoom, PeerId, Refused, RoomPhase, Turn, Watcher};

fn part(peer: &str, mic: bool, camera: bool) -> Call {
    let peer = PeerId::try_from(peer.to_owned()).expect("a peer id");
    Call { peer, mic, camera }
}

fn talking(mic: bool, camera: bool) -> Call {
    part("leo-tv", mic, camera)
}

fn call_of(room: &KeptRoom, user_id: &str) -> Option<Call> {
    room.member(user_id).and_then(|m| m.call.clone())
}

fn crowded() -> KeptRoom {
    let mut room = watched();
    let guests = crowd(3);
    told(&mut room, T0, |turn| turn.invite("u-1", &guests));
    told(&mut room, T0, |turn| turn.join(&sam()));
    for guest in &guests {
        told(&mut room, T0, |turn| turn.join(guest));
    }
    room
}

fn with_kids(room: &mut KeptRoom) {
    let little = Watcher {
        kids: true,
        ..watcher("u-4", "Mia")
    };
    told(room, T0, |turn| turn.invite("u-1", std::slice::from_ref(&little)));
    told(room, T0, |turn| turn.join(&little));
}

fn four_cameras(room: &mut KeptRoom) {
    for (user_id, peer) in [("u-1", "a"), ("u-2", "b"), ("u-3", "c"), ("u-10", "d")] {
        told(room, T0, |turn| turn.call(user_id, &part(peer, true, true)));
    }
}

#[test]
fn a_member_who_turns_their_microphone_on_shows_everyone_in_the_room_with_no_banner() {
    let mut room = watched();

    let told = told(&mut room, T0, |turn| {
        turn.call("u-2", &talking(true, false))
    });

    assert_eq!(call_of(&room, "u-2"), Some(talking(true, false)));
    assert_eq!(told.frames[0].to, ["u-1", "u-2"]);
    assert_eq!(told.frames[0].change, None);
    assert_eq!(
        told.frames[0].room.members[1].call,
        Some(talking(true, false))
    );
}

#[test]
fn turning_both_the_microphone_and_the_camera_off_ends_the_part() {
    let mut room = watched();
    told(&mut room, T0, |turn| turn.call("u-2", &talking(true, true)));

    told(&mut room, T0, |turn| {
        turn.call("u-2", &talking(false, false))
    });

    assert_eq!(call_of(&room, "u-2"), None);
}

#[test]
fn the_same_part_again_changes_nothing_in_the_room() {
    let mut room = watched();
    told(&mut room, T0, |turn| {
        turn.call("u-2", &talking(true, false))
    });
    let seq = room.seq;

    let told = told(&mut room, T0, |turn| {
        turn.call("u-2", &talking(true, false))
    });

    assert!(told.frames.is_empty());
    assert_eq!(room.seq, seq);
}

#[test]
fn a_fifth_camera_stays_off_while_its_microphone_stays_on() {
    let mut room = crowded();
    four_cameras(&mut room);

    told(&mut room, T0, |turn| {
        turn.call("u-11", &part("e", true, true))
    });

    assert_eq!(call_of(&room, "u-11"), Some(part("e", true, false)));
}

#[test]
fn a_fifth_camera_with_no_microphone_takes_no_part() {
    let mut room = crowded();
    four_cameras(&mut room);

    told(&mut room, T0, |turn| {
        turn.call("u-11", &part("e", false, true))
    });

    assert_eq!(call_of(&room, "u-11"), None);
}

#[test]
fn one_of_four_cameras_may_switch_to_another_device_and_keep_it_on() {
    let mut room = crowded();
    four_cameras(&mut room);

    told(&mut room, T0, |turn| {
        turn.call("u-2", &part("b2", true, true))
    });

    assert_eq!(call_of(&room, "u-2"), Some(part("b2", true, true)));
}

#[test]
fn someone_only_invited_takes_no_part_in_the_call() {
    let mut room = opened();

    let called = Turn::new(&mut room, T0).call("u-2", &talking(true, false));

    assert_eq!(called, Err(Refused::NotWatching));
}

#[test]
fn a_member_reaches_another_member_of_the_room() {
    let mut room = watched();

    let callee = Turn::new(&mut room, T0).callee("u-1", "u-2");

    assert_eq!(callee, Ok(leo()));
}

#[test]
fn reaching_the_callee_changes_nothing_in_the_room() {
    let mut room = watched();
    let (seq, seen) = (room.seq, room.member("u-1").map(|m| m.seen_ms));

    let turn = Turn::new(&mut room, T0 + 1_000);
    turn.callee("u-1", "u-2").expect("both watch");
    let told = turn.finish();

    assert!(told.frames.is_empty());
    assert_eq!(
        (room.seq, room.member("u-1").map(|m| m.seen_ms)),
        (seq, seen)
    );
}

#[test]
fn a_member_cannot_reach_their_own_account() {
    let mut room = watched();

    let callee = Turn::new(&mut room, T0).callee("u-2", "u-2");

    assert_eq!(callee, Err(Refused::NotWatching));
}

#[test]
fn neither_someone_outside_the_room_nor_a_member_reaches_the_other() {
    let mut room = watched();
    let turn = Turn::new(&mut room, T0);

    let reached = [turn.callee("u-1", "u-3"), turn.callee("u-3", "u-1")];

    assert_eq!(
        reached,
        [Err(Refused::NotWatching), Err(Refused::NotWatching)]
    );
}

#[test]
fn nobody_reaches_a_member_wearing_kids() {
    let mut room = watched();
    with_kids(&mut room);
    let turn = Turn::new(&mut room, T0);

    let reached = [turn.callee("u-1", "u-4"), turn.callee("u-4", "u-1")];

    assert_eq!(
        reached,
        [Err(Refused::NotWatching), Err(Refused::NotWatching)]
    );
}

#[test]
fn nobody_reaches_anyone_in_a_room_that_ended() {
    let mut room = watched();
    told(&mut room, T0, |turn| turn.leave("u-1", None));
    told(&mut room, T0, |turn| turn.leave("u-2", None));

    let callee = Turn::new(&mut room, T0).callee("u-1", "u-2");

    assert_eq!(room.phase, RoomPhase::Ended);
    assert_eq!(callee, Err(Refused::Gone));
}

#[test]
fn everyone_else_hears_a_member_but_anyone_wearing_kids() {
    let mut room = watched();
    with_kids(&mut room);

    let hearers = Turn::new(&mut room, T0).hearers("u-2");

    assert_eq!(hearers, Ok(vec![ana()]));
}

#[test]
fn someone_only_invited_is_heard_by_nobody() {
    let mut room = watched();

    let hearers = Turn::new(&mut room, T0).hearers("u-3");

    assert_eq!(hearers, Err(Refused::NotWatching));
}

#[test]
fn a_member_wearing_kids_takes_no_part_in_the_call() {
    let mut room = watched();
    with_kids(&mut room);

    let called = Turn::new(&mut room, T0).call("u-4", &part("mia-tab", true, false));

    assert_eq!(called, Err(Refused::NotWatching));
    assert_eq!(call_of(&room, "u-4"), None);
}
