use crate::together::test_support::{beat, leo, opened, state_of, told, watched, T0};
use crate::together::{KeptRoom, MemberReport, MemberState, PeerId, Refused, ReportedState};
use crate::together::{Room, RoomPhase, Turn};

fn device(name: &str) -> PeerId {
    PeerId::try_from(name.to_string()).expect("a device's name")
}

fn from_seat(seat: &str, state: ReportedState) -> MemberReport {
    MemberReport {
        seat: Some(device(seat)),
        ..beat(state, 0)
    }
}

fn seat_of(room: &KeptRoom, user_id: &str) -> Option<PeerId> {
    let shown = Room::from(room);
    let member = shown.members.into_iter().find(|m| m.watcher.user_id == user_id);
    member.and_then(|m| m.seat)
}

fn moved_to_the_television() -> KeptRoom {
    let mut room = watched();
    told(&mut room, T0, |turn| turn.sit("u-2", &device("phone")));
    told(&mut room, T0, |turn| turn.report("u-2", &from_seat("phone", ReportedState::Watching)));
    told(&mut room, T0, |turn| turn.sit("u-2", &device("tv")));
    room
}

#[test]
fn someone_moving_to_another_device_loads_there_and_everyone_sees_where_they_watch() {
    let mut room = watched();
    told(&mut room, T0, |turn| turn.sit("u-2", &device("phone")));

    let told = told(&mut room, T0, |turn| turn.sit("u-2", &device("tv")));

    assert_eq!(seat_of(&room, "u-2"), Some(device("tv")));
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Loading));
    assert_eq!(told.frames[0].to, ["u-1", "u-2"]);
    assert_eq!(told.frames[0].change, None);
}

#[test]
fn a_device_sitting_again_where_it_watches_changes_nothing() {
    let mut room = watched();
    told(&mut room, T0, |turn| turn.sit("u-2", &device("tv")));
    told(&mut room, T0, |turn| turn.report("u-2", &from_seat("tv", ReportedState::Watching)));

    let told = told(&mut room, T0, |turn| turn.sit("u-2", &device("tv")));

    assert!(told.frames.is_empty());
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Watching));
}

#[test]
fn what_the_device_someone_moved_from_says_counts_for_nothing() {
    let mut room = moved_to_the_television();

    let told = told(&mut room, T0 + 1_000, |turn| {
        turn.report("u-2", &from_seat("phone", ReportedState::Stalled))
    });

    assert!(told.frames.is_empty());
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Loading));
}

#[test]
fn the_device_someone_moved_from_does_not_keep_them_in_the_room() {
    let mut room = moved_to_the_television();
    told(&mut room, T0 + 60_000, |turn| turn.report("u-1", &beat(ReportedState::Watching, 0)));
    told(&mut room, T0 + 100_000, |turn| {
        turn.report("u-2", &from_seat("phone", ReportedState::Watching))
    });

    told(&mut room, T0 + 120_000, |_| Ok(()));

    assert_eq!(state_of(&room, "u-2"), None);
}

#[test]
fn closing_the_device_someone_moved_from_leaves_them_in_the_room() {
    let mut room = moved_to_the_television();

    let told = told(&mut room, T0, |turn| turn.leave("u-2", Some(&device("phone"))));

    assert!(told.frames.is_empty());
    assert_eq!(seat_of(&room, "u-2"), Some(device("tv")));
}

#[test]
fn closing_the_device_someone_watches_on_takes_them_out() {
    let mut room = moved_to_the_television();

    told(&mut room, T0, |turn| turn.leave("u-2", Some(&device("tv"))));

    assert_eq!(state_of(&room, "u-2"), None);
}

#[test]
fn leaving_without_naming_a_device_takes_someone_out_wherever_they_watch() {
    let mut room = moved_to_the_television();

    told(&mut room, T0, |turn| turn.leave("u-2", None));

    assert_eq!(state_of(&room, "u-2"), None);
}

#[test]
fn a_report_from_a_player_that_names_no_device_counts_as_it_always_did() {
    let mut room = moved_to_the_television();

    told(&mut room, T0, |turn| turn.report("u-2", &beat(ReportedState::Away, 0)));

    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Away));
}

#[test]
fn the_others_wait_no_more_for_a_stalled_device_someone_moved_from() {
    let mut room = watched();
    told(&mut room, T0, |turn| turn.sit("u-2", &device("phone")));
    told(&mut room, T0 + 1_000, |turn| {
        turn.report("u-2", &from_seat("phone", ReportedState::Stalled))
    });

    told(&mut room, T0 + 2_000, |turn| turn.sit("u-2", &device("tv")));

    assert_eq!(room.phase, RoomPhase::Playing);
}

#[test]
fn someone_only_invited_sits_nowhere() {
    let mut room = opened();

    let sat = Turn::new(&mut room, T0).sit("u-3", &device("tv"));

    assert_eq!(sat, Err(Refused::NotWatching));
}

#[test]
fn a_room_that_is_over_answers_a_device_moved_from_as_gone() {
    let mut room = moved_to_the_television();
    told(&mut room, T0, |turn| turn.leave("u-1", None));
    told(&mut room, T0, |turn| turn.leave("u-2", None));

    let said = Turn::new(&mut room, T0).report("u-2", &from_seat("phone", ReportedState::Away));

    assert_eq!(said, Err(Refused::Gone));
}

#[test]
fn someone_joining_again_waits_for_their_device_to_name_itself() {
    let mut room = moved_to_the_television();

    told(&mut room, T0, |turn| turn.join(&leo()));

    assert_eq!(seat_of(&room, "u-2"), None);
}
