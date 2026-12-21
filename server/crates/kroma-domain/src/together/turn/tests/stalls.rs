use crate::together::{MemberState, ReportedState, RoomAnchor, RoomPhase};

use crate::together::KeptRoom;
use crate::together::test_support::{beat, leo, pause, state_of, told, watched, T0};
use crate::together::{Change, ChangeKind};

fn stall(room: &mut KeptRoom, at_ms: i64) {
    let seq = room.seq;
    told(room, at_ms, |turn| {
        turn.report("u-2", &beat(ReportedState::Stalled, seq))
    });
}

fn recover(room: &mut KeptRoom, at_ms: i64) {
    let seq = room.seq;
    told(room, at_ms, |turn| {
        turn.report("u-2", &beat(ReportedState::Watching, seq))
    });
}

#[test]
fn a_stall_holds_everyone_where_the_room_is() {
    let mut room = watched();

    stall(&mut room, T0 + 10_300);

    assert_eq!(room.phase, RoomPhase::Waiting);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 10_000,
            at_server_ms: T0 + 10_300
        }
    );
}

#[test]
fn a_stall_names_who_everyone_waits_for() {
    let mut room = watched();
    let seq = room.seq;

    let told = told(&mut room, T0 + 10_300, |turn| {
        turn.report("u-2", &beat(ReportedState::Stalled, seq))
    });

    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&leo(), ChangeKind::Stall))
    );
}

#[test]
fn a_stalled_beat_sent_again_changes_nothing() {
    let mut room = watched();
    stall(&mut room, T0 + 10_300);
    let seq = room.seq;

    let told = told(&mut room, T0 + 12_000, |turn| {
        turn.report("u-2", &beat(ReportedState::Stalled, seq))
    });

    assert!(told.frames.is_empty());
}

#[test]
fn the_room_plays_on_once_the_stalled_stream_is_ready() {
    let mut room = watched();
    stall(&mut room, T0 + 10_300);

    recover(&mut room, T0 + 12_000);

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 10_000,
            at_server_ms: T0 + 12_300
        }
    );
}

#[test]
fn after_8_seconds_of_waiting_the_room_plays_on_and_the_stalled_member_catches_up() {
    let mut room = watched();
    stall(&mut room, T0 + 10_300);

    let told = told(&mut room, T0 + 18_300, |_| Ok(()));

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::CatchingUp));
    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&leo(), ChangeKind::CatchUp))
    );
}

#[test]
fn a_waiting_room_plays_on_when_the_stalled_member_steps_away() {
    let mut room = watched();
    stall(&mut room, T0 + 10_300);
    let seq = room.seq;

    told(&mut room, T0 + 11_000, |turn| {
        turn.report("u-2", &beat(ReportedState::Away, seq))
    });

    assert_eq!(room.phase, RoomPhase::Playing);
}

#[test]
fn someone_who_stalled_3_times_in_2_minutes_is_not_waited_for() {
    let mut room = watched();
    stall(&mut room, T0 + 10_000);
    recover(&mut room, T0 + 12_000);
    stall(&mut room, T0 + 40_000);
    recover(&mut room, T0 + 42_000);

    stall(&mut room, T0 + 70_000);

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Stalled));
}

#[test]
fn stalls_spread_over_more_than_2_minutes_are_each_waited_for() {
    let mut room = watched();
    stall(&mut room, T0 + 10_000);
    recover(&mut room, T0 + 12_000);
    stall(&mut room, T0 + 70_000);
    recover(&mut room, T0 + 72_000);
    told(&mut room, T0 + 110_000, |turn| {
        turn.report("u-1", &beat(ReportedState::Watching, 0))
    });

    stall(&mut room, T0 + 131_000);

    assert_eq!(room.phase, RoomPhase::Waiting);
}

#[test]
fn someone_not_waited_for_is_waited_for_again_after_2_minutes_without_a_stall() {
    let mut room = watched();
    stall(&mut room, T0 + 10_000);
    recover(&mut room, T0 + 12_000);
    stall(&mut room, T0 + 20_000);
    recover(&mut room, T0 + 22_000);
    stall(&mut room, T0 + 30_000);
    told(&mut room, T0 + 60_000, |turn| {
        turn.report("u-1", &beat(ReportedState::Watching, 0))
    });
    recover(&mut room, T0 + 100_000);
    told(&mut room, T0 + 140_000, |turn| {
        turn.report("u-1", &beat(ReportedState::Watching, 0))
    });

    stall(&mut room, T0 + 150_000);

    assert_eq!(room.phase, RoomPhase::Waiting);
}

#[test]
fn a_stall_while_paused_holds_nothing_more() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &pause(seq, 4_700))
    });

    stall(&mut room, T0 + 6_000);

    assert_eq!(room.phase, RoomPhase::Paused);
    assert!(room.member("u-2").is_some_and(|m| m.stalls_ms.is_empty()));
}

#[test]
fn a_stall_exactly_2_minutes_old_no_longer_counts() {
    let mut room = watched();
    stall(&mut room, T0 + 10_000);
    recover(&mut room, T0 + 12_000);
    stall(&mut room, T0 + 40_000);
    recover(&mut room, T0 + 42_000);
    told(&mut room, T0 + 100_000, |turn| {
        turn.report("u-1", &beat(ReportedState::Watching, 0))
    });

    stall(&mut room, T0 + 130_000);

    assert_eq!(room.phase, RoomPhase::Waiting);
}

#[test]
fn someone_not_waited_for_stays_so_until_2_minutes_pass_without_a_stall() {
    let mut room = watched();
    stall(&mut room, T0 + 10_000);
    recover(&mut room, T0 + 12_000);
    stall(&mut room, T0 + 20_000);
    recover(&mut room, T0 + 22_000);
    stall(&mut room, T0 + 30_000);
    told(&mut room, T0 + 60_000, |turn| {
        turn.report("u-1", &beat(ReportedState::Watching, 0))
    });
    recover(&mut room, T0 + 100_000);

    stall(&mut room, T0 + 110_000);

    assert_eq!(room.phase, RoomPhase::Playing);
}
