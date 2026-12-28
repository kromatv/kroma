use crate::together::{Call, MemberState, PeerId, RoomPhase};

use super::*;
use crate::together::kept_room::Member;
use crate::together::test_support::{ana, crowd, leo, opened, opening, pause, told, watched, T0};

#[test]
fn a_play_is_scheduled_300_ms_ahead_while_no_delay_is_measured() {
    let lead = lead_ms(None);

    assert_eq!(lead, 300);
}

#[test]
fn a_play_leads_by_the_slowest_delay_and_150_ms() {
    let lead = lead_ms(Some(100));

    assert_eq!(lead, 250);
}

#[test]
fn a_play_never_leads_by_less_than_200_ms() {
    let lead = lead_ms(Some(10));

    assert_eq!(lead, 200);
}

#[test]
fn a_play_never_leads_by_more_than_600_ms() {
    let lead = lead_ms(Some(2_000));

    assert_eq!(lead, 600);
}

#[test]
fn a_room_opens_playing_for_its_starter_a_moment_ahead() {
    let room = opening(Vec::new()).unwrap();

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(room.anchor.at_server_ms, T0 + 300);
    assert_eq!(room.seq, 1);
    assert_eq!(room.members[0].state, MemberState::Loading);
}

#[test]
fn a_room_opens_for_at_most_eight_people() {
    let eight = opening(crowd(7));
    let nine = opening(crowd(8));

    assert!(eight.is_ok());
    assert_eq!(nine, Err(Refused::Full));
}

#[test]
fn the_same_person_invited_twice_takes_one_place_at_the_start() {
    let twice = [crowd(7), crowd(1)].concat();

    let room = opening(twice);

    assert!(room.is_ok());
}

#[test]
fn a_playing_room_moves_on_from_its_anchor() {
    let room = opened();

    let position = room.position_at(T0 + 1_300);

    assert_eq!(position, 1_000);
}

#[test]
fn a_room_that_has_not_started_yet_is_still_at_its_anchor() {
    let room = opened();

    let position = room.position_at(T0);

    assert_eq!(position, 0);
}

#[test]
fn someone_already_invited_is_not_told_twice() {
    let mut room = opened();

    let told = room.invite(&leo());

    assert!(!told);
}

#[test]
fn someone_in_the_room_is_not_invited() {
    let mut room = opened();

    let told = room.invite(&ana());

    assert!(!told);
}

#[test]
fn someone_who_declined_is_told_again_when_invited_again() {
    let mut room = opened();
    room.invited[0].settled = true;

    let told = room.invite(&leo());

    assert!(told);
    assert!(!room.invited[0].settled);
}

#[test]
fn a_paused_room_stays_on_the_frame_it_paused_on() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 5_000, |turn| {
        turn.command("u-2", &pause(seq, 4_650))
    });

    let position = room.position_at(T0 + 60_000);

    assert_eq!(position, 4_650);
}

#[test]
fn someone_who_just_joined_is_waited_for() {
    let member = Member::joining(leo(), T0);

    assert!(member.is_waited_for());
}

#[test]
fn someone_who_left_the_room_takes_no_part_in_its_call() {
    let mut room = opening(Vec::new()).unwrap();
    let talking = Call {
        peer: PeerId::try_from("tv".to_string()).unwrap(),
        mic: true,
        camera: false,
    };

    room.set_call("u-9", &talking);

    assert!(room.members.iter().all(|member| member.call.is_none()));
}
