use std::collections::HashSet;

use crate::together::test_support::{ana, beat, leo, opened, pause, state_of, told, watched, T0};
use crate::together::{
    Change, ChangeKind, MemberState, NextTitle, Refused, ReportedState, RoomAnchor, RoomCommand,
    RoomPhase, Turn,
};

const NEXT: &str = "d4e5f6";

fn staying(user_ids: &[&str]) -> HashSet<String> {
    user_ids.iter().map(|id| (*id).to_owned()).collect()
}

fn next(seq: u64, staying: &HashSet<String>) -> NextTitle<'_> {
    NextTitle {
        item_id: NEXT,
        seq,
        staying,
    }
}

#[test]
fn a_watch_starts_everyone_on_the_next_title_from_its_start() {
    let mut room = watched();
    let (seq, both) = (room.seq, staying(&["u-1", "u-2"]));

    told(&mut room, T0 + 5_000, |turn| {
        turn.watch("u-2", &next(seq, &both))
    });

    assert_eq!(room.item_id, NEXT);
    assert_eq!(room.phase, RoomPhase::Starting);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 0,
            at_server_ms: T0 + 5_000
        }
    );
    assert_eq!(state_of(&room, "u-1"), Some(MemberState::Loading));
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Loading));
}

#[test]
fn a_watch_is_told_to_every_member_and_names_who_moved_the_room() {
    let mut room = watched();
    let (seq, both) = (room.seq, staying(&["u-1", "u-2"]));

    let told = told(&mut room, T0 + 5_000, |turn| {
        turn.watch("u-2", &next(seq, &both))
    });

    assert_eq!(told.frames.len(), 1);
    assert_eq!(told.frames[0].to, ["u-1", "u-2"]);
    assert_eq!(told.frames[0].room.item_id, NEXT);
    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&leo(), ChangeKind::Watch))
    );
}

#[test]
fn a_watch_based_on_an_older_seq_changes_nothing() {
    let mut room = watched();
    let (seq, both) = (room.seq, staying(&["u-1", "u-2"]));
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &pause(seq, 4_650))
    });

    let told = told(&mut room, T0 + 5_100, |turn| {
        turn.watch("u-2", &next(seq, &both))
    });

    assert!(told.frames.is_empty());
    assert_eq!(room.item_id, "a1b2c3");
    assert_eq!(room.phase, RoomPhase::Paused);
}

#[test]
fn two_members_watching_the_next_title_at_once_make_one_watch() {
    let mut room = watched();
    let (seq, both) = (room.seq, staying(&["u-1", "u-2"]));

    let told = told(&mut room, T0 + 5_000, |turn| {
        turn.watch("u-1", &next(seq, &both))?;
        turn.watch("u-2", &next(seq, &both))
    });

    assert_eq!(told.frames.len(), 1);
    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&ana(), ChangeKind::Watch))
    );
}

#[test]
fn a_watch_of_the_title_the_room_watches_changes_nothing() {
    let mut room = watched();
    let (seq, both) = (room.seq, staying(&["u-1", "u-2"]));
    let same = NextTitle {
        item_id: "a1b2c3",
        ..next(seq, &both)
    };

    let told = told(&mut room, T0 + 5_000, |turn| turn.watch("u-1", &same));

    assert!(told.frames.is_empty());
    assert_eq!(room.phase, RoomPhase::Playing);
}

#[test]
fn a_member_who_may_not_see_the_next_title_is_taken_out_and_still_told() {
    let mut room = watched();
    let (seq, ana_only) = (room.seq, staying(&["u-1"]));

    let told = told(&mut room, T0 + 5_000, |turn| {
        turn.watch("u-1", &next(seq, &ana_only))
    });

    assert_eq!(room.member_ids(), ["u-1"]);
    assert_eq!(told.frames.len(), 1);
    assert_eq!(told.frames[0].to, ["u-1", "u-2"]);
    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&ana(), ChangeKind::Watch))
    );
}

#[test]
fn the_next_title_plays_once_everyone_staying_can_play_it() {
    let mut room = watched();
    let (seq, ana_only) = (room.seq, staying(&["u-1"]));
    told(&mut room, T0 + 5_000, |turn| {
        turn.watch("u-1", &next(seq, &ana_only))
    });

    told(&mut room, T0 + 6_000, |turn| {
        turn.report("u-1", &beat(ReportedState::Watching, seq + 1))
    });

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 0,
            at_server_ms: T0 + 6_300
        }
    );
}

#[test]
fn a_watch_by_someone_who_may_not_see_the_next_title_changes_nothing() {
    let mut room = watched();
    let (seq, ana_only) = (room.seq, staying(&["u-1"]));

    let told = told(&mut room, T0 + 5_000, |turn| {
        turn.watch("u-2", &next(seq, &ana_only))
    });

    assert!(told.frames.is_empty());
    assert_eq!(room.member_ids(), ["u-1", "u-2"]);
}

#[test]
fn a_watch_outdates_what_was_based_on_the_title_before_even_on_the_same_spot() {
    let mut room = opened();
    let seq = room.seq;
    let ana_only = staying(&["u-1"]);
    let start_over = RoomCommand::Seek {
        seq,
        position_ms: 0,
    };

    told(&mut room, T0, |turn| {
        turn.command("u-1", &start_over)?;
        turn.watch("u-1", &next(seq + 1, &ana_only))?;
        turn.command("u-1", &pause(seq + 1, 0))
    });

    assert_eq!(room.phase, RoomPhase::Starting);
    assert_eq!(room.seq, seq + 2);
}

#[test]
fn someone_only_invited_cannot_move_the_room() {
    let mut room = watched();
    let (seq, everyone) = (room.seq, staying(&["u-1", "u-2", "u-3"]));
    let mut turn = Turn::new(&mut room, T0 + 5_000);

    let watched = turn.watch("u-3", &next(seq, &everyone));

    assert_eq!(watched, Err(Refused::NotWatching));
}
