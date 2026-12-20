use kroma::points::{MemberState, ReportedState, RoomAnchor, RoomCommand, RoomPhase};

use crate::test_support::{ana, beat, leo, opened, pause, state_of, told, watched, T0};
use crate::told::{Change, ChangeKind};

fn seek(seq: u64) -> RoomCommand {
    RoomCommand::Seek {
        seq,
        position_ms: 90_000,
    }
}

#[test]
fn a_pause_stops_everyone_on_the_frame_its_sender_saw() {
    let mut room = watched();
    let seq = room.seq;

    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-2", &pause(seq, 4_650))
    });

    assert_eq!(room.phase, RoomPhase::Paused);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 4_650,
            at_server_ms: T0 + 5_000
        }
    );
}

#[test]
fn every_change_bumps_the_seq_once_and_is_told_to_every_member() {
    let mut room = watched();
    let seq = room.seq;

    let told = told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-2", &pause(seq, 4_650))
    });

    assert_eq!(told.frames.len(), 1);
    assert_eq!(told.frames[0].room.seq, seq + 1);
    assert_eq!(told.frames[0].to, ["u-1", "u-2"]);
    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&leo(), ChangeKind::Pause))
    );
}

#[test]
fn a_command_based_on_an_older_seq_changes_nothing() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-2", &pause(seq, 4_650))
    });

    let told = told(&mut room, T0 + 5_100, |turn| {
        turn.command("u-1", &RoomCommand::Play { seq })
    });

    assert!(told.frames.is_empty());
    assert_eq!(room.seq, seq + 1);
    assert_eq!(room.phase, RoomPhase::Paused);
}

#[test]
fn a_member_whose_player_changed_leaves_the_others_commands_current() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.report(&beat("u-2", ReportedState::Loading, seq))
    });

    told(&mut room, T0 + 5_100, |turn| {
        turn.command("u-1", &pause(seq, 4_700))
    });

    assert_eq!(room.phase, RoomPhase::Paused);
}

#[test]
fn two_members_pausing_at_once_make_one_pause() {
    let mut room = watched();
    let seq = room.seq;

    let told = told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &pause(seq, 4_700))?;
        turn.command("u-2", &pause(seq, 4_650))
    });

    assert_eq!(told.frames.len(), 1);
    assert_eq!(room.anchor.position_ms, 4_700);
}

#[test]
fn a_play_starts_everyone_on_one_instant_a_moment_ahead() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-2", &pause(seq, 4_650))
    });

    told(&mut room, T0 + 9_000, |turn| {
        turn.command("u-1", &RoomCommand::Play { seq: seq + 1 })
    });

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 4_650,
            at_server_ms: T0 + 9_300
        }
    );
}

#[test]
fn a_play_while_the_room_plays_changes_nothing() {
    let mut room = watched();
    let seq = room.seq;

    let told = told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &RoomCommand::Play { seq })
    });

    assert!(told.frames.is_empty());
}

#[test]
fn a_command_this_module_does_not_know_changes_nothing() {
    let mut room = watched();

    let told = told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &RoomCommand::Unknown)
    });

    assert!(told.frames.is_empty());
}

#[test]
fn a_seek_holds_everyone_on_the_new_spot_until_they_can_play_it() {
    let mut room = watched();
    let seq = room.seq;

    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &seek(seq))
    });

    assert_eq!(room.phase, RoomPhase::Starting);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 90_000,
            at_server_ms: T0 + 5_000
        }
    );
    assert_eq!(state_of(&room, "u-1"), Some(MemberState::Loading));
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Loading));
}

#[test]
fn a_seek_plays_once_every_member_can_play_the_new_spot() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &seek(seq))
    });

    told(&mut room, T0 + 6_000, |turn| {
        turn.report(&beat("u-1", ReportedState::Watching, seq + 1))?;
        turn.report(&beat("u-2", ReportedState::Watching, seq + 1))
    });

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 90_000,
            at_server_ms: T0 + 6_300
        }
    );
}

#[test]
fn being_ready_for_an_older_seek_releases_nothing() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &seek(seq))
    });

    told(&mut room, T0 + 6_000, |turn| {
        turn.report(&beat("u-1", ReportedState::Watching, seq + 1))?;
        turn.report(&beat("u-2", ReportedState::Watching, seq))
    });

    assert_eq!(room.phase, RoomPhase::Starting);
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Loading));
}

#[test]
fn a_seek_waits_for_nobody_who_stepped_away() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 4_000, |turn| {
        turn.report(&beat("u-2", ReportedState::Away, seq))
    });
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &seek(seq))
    });
    let sought = room.seq;

    told(&mut room, T0 + 6_000, |turn| {
        turn.report(&beat("u-1", ReportedState::Watching, sought))
    });

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Away));
}

#[test]
fn a_seek_plays_on_after_8_seconds_and_leaves_whoever_is_not_ready_catching_up() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-1", &seek(seq))
    });
    told(&mut room, T0 + 6_000, |turn| {
        turn.report(&beat("u-1", ReportedState::Watching, seq + 1))
    });

    told(&mut room, T0 + 13_000, |turn| {
        turn.report(&beat("u-1", ReportedState::Watching, seq + 1))
    });

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::CatchingUp));
}

#[test]
fn a_play_names_who_played_and_leaves_everyone_who_was_ready_watching() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-2", &pause(seq, 4_650))
    });

    let told = told(&mut room, T0 + 9_000, |turn| {
        turn.command("u-1", &RoomCommand::Play { seq: seq + 1 })
    });

    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&ana(), ChangeKind::Play))
    );
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Watching));
}

#[test]
fn a_command_based_on_no_room_at_all_changes_nothing() {
    let mut room = opened();

    let told = told(&mut room, T0 + 1_000, |turn| {
        turn.command("u-1", &pause(0, 500))
    });

    assert!(told.frames.is_empty());
}
