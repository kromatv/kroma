use crate::together::{MemberState, ReportedState, RoomAnchor, RoomPhase};

use crate::together::test_support::{
    ana, beat, crowd, key, leo, opened, r7, sam, state_of, told, watched, watcher, T0,
};
use crate::together::{Change, ChangeKind, Settled};
use crate::together::{Refused, Turn};

fn settled(user_id: &str, by: Option<&str>) -> Settled {
    Settled {
        room_id: r7(),
        user_id: user_id.into(),
        by: by.map(str::to_owned),
    }
}

#[test]
fn a_join_puts_the_joiner_where_the_others_are_and_the_room_plays_on() {
    let mut room = opened();
    let anchor = room.anchor;

    let told = told(&mut room, T0 + 60_000, |turn| turn.join(&leo()));

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(room.anchor, anchor);
    assert_eq!(state_of(&room, "u-2"), Some(MemberState::Loading));
    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&leo(), ChangeKind::Join))
    );
}

#[test]
fn a_join_settles_the_joiners_invitation_on_every_device() {
    let mut room = opened();

    let told = told(&mut room, T0 + 60_000, |turn| turn.join(&leo()));

    assert_eq!(told.settled, [settled("u-2", Some("u-2"))]);
    assert!(room.invited[0].settled);
}

#[test]
fn someone_invited_joins_a_room_their_invitation_keeps_a_place_in() {
    let mut room = opened();
    told(&mut room, T0, |turn| turn.invite("u-1", &crowd(5)));

    let joined = Turn::new(&mut room, T0).join(&leo());

    assert_eq!(joined, Ok(()));
}

#[test]
fn someone_who_declined_cannot_join_a_room_that_filled_up_since() {
    let mut room = opened();
    told(&mut room, T0, |turn| turn.decline("u-3"));
    told(&mut room, T0, |turn| turn.invite("u-1", &crowd(6)));

    let joined = Turn::new(&mut room, T0).join(&sam());

    assert_eq!(joined, Err(Refused::Full));
}

#[test]
fn someone_not_invited_cannot_join() {
    let mut room = opened();

    let joined = Turn::new(&mut room, T0).join(&watcher("u-9", "Max"));

    assert_eq!(joined, Err(Refused::Uninvited));
}

#[test]
fn whoever_holds_the_link_of_a_room_joins_it_without_an_invitation() {
    let mut room = opened();
    let key = Turn::new(&mut room, T0).link("u-1", key("k-1")).unwrap();

    let joined = Turn::new(&mut room, T0).join_by_link(&watcher("u-9", "Max"), &key);

    assert_eq!(joined, Ok(()));
    assert_eq!(state_of(&room, "u-9"), Some(MemberState::Loading));
}

#[test]
fn someone_who_joined_by_the_link_may_come_back_after_they_left() {
    let mut room = opened();
    let max = watcher("u-9", "Max");
    let key = Turn::new(&mut room, T0).link("u-1", key("k-1")).unwrap();
    Turn::new(&mut room, T0).join_by_link(&max, &key).unwrap();
    Turn::new(&mut room, T0).leave("u-9", None).unwrap();

    let back = Turn::new(&mut room, T0).join(&max);

    assert_eq!(back, Ok(()));
}

#[test]
fn a_wrong_key_opens_no_room_and_neither_does_any_key_before_a_member_shared_it() {
    let mut room = opened();
    let max = watcher("u-9", "Max");

    let before = Turn::new(&mut room, T0).join_by_link(&max, &key("k-1"));
    Turn::new(&mut room, T0).link("u-1", key("k-1")).unwrap();
    let wrong = Turn::new(&mut room, T0).join_by_link(&max, &key("k-2"));

    assert_eq!(
        [before, wrong],
        [Err(Refused::Uninvited), Err(Refused::Uninvited)]
    );
}

#[test]
fn a_full_room_lets_nobody_in_by_its_link() {
    let mut room = opened();
    let key = Turn::new(&mut room, T0).link("u-1", key("k-1")).unwrap();
    told(&mut room, T0, |turn| turn.invite("u-1", &crowd(6)));

    let joined = Turn::new(&mut room, T0).join_by_link(&watcher("u-9", "Max"), &key);

    assert_eq!(joined, Err(Refused::Full));
}

#[test]
fn a_room_keeps_the_first_key_it_was_given() {
    let mut room = watched();

    let first = Turn::new(&mut room, T0).link("u-1", key("k-1"));
    let second = Turn::new(&mut room, T0).link("u-2", key("k-2"));

    assert_eq!([first, second], [Ok(key("k-1")), Ok(key("k-1"))]);
}

#[test]
fn someone_only_invited_shares_no_link() {
    let mut room = opened();

    let asked = Turn::new(&mut room, T0).link("u-2", key("k-1"));

    assert_eq!(asked, Err(Refused::NotWatching));
}

#[test]
fn a_member_silent_for_2_minutes_is_gone() {
    let mut room = watched();
    told(&mut room, T0 + 60_000, |turn| {
        turn.report("u-1", &beat(ReportedState::Watching, 0))
    });

    let told = told(&mut room, T0 + 120_000, |_| Ok(()));

    assert!(room.member("u-2").is_none());
    assert_eq!(
        told.frames[0].change,
        Some(Change::new(&leo(), ChangeKind::Leave))
    );
}

#[test]
fn leaving_while_the_others_wait_for_you_lets_them_play_on() {
    let mut room = watched();
    let seq = room.seq;
    told(&mut room, T0 + 10_300, |turn| {
        turn.report("u-2", &beat(ReportedState::Stalled, seq))
    });

    told(&mut room, T0 + 11_300, |turn| turn.leave("u-2", None));

    assert_eq!(room.phase, RoomPhase::Playing);
    assert_eq!(
        room.anchor,
        RoomAnchor {
            position_ms: 10_000,
            at_server_ms: T0 + 11_600
        }
    );
}

#[test]
fn the_room_ends_when_its_last_member_leaves_and_tells_everyone_invited() {
    let mut room = opened();

    let told = told(&mut room, T0 + 60_000, |turn| turn.leave("u-1", None));

    assert_eq!(room.phase, RoomPhase::Ended);
    assert_eq!(told.frames[0].to, ["u-1", "u-2", "u-3"]);
    assert_eq!(told.settled, [settled("u-2", None), settled("u-3", None)]);
}

#[test]
fn the_room_ends_when_its_last_member_goes_silent() {
    let mut room = opened();

    let told = told(&mut room, T0 + 120_000, |_| Ok(()));

    assert_eq!(room.phase, RoomPhase::Ended);
    assert_eq!(told.frames[0].room.phase, RoomPhase::Ended);
}

#[test]
fn an_ended_room_is_gone() {
    let mut room = opened();

    let shown = Turn::new(&mut room, T0 + 120_000).shown_to("u-1");

    assert_eq!(shown, Err(Refused::Gone));
}

#[test]
fn a_stranger_cannot_read_the_room() {
    let mut room = opened();

    let shown = Turn::new(&mut room, T0).shown_to("u-9");

    assert_eq!(shown, Err(Refused::Uninvited));
}

#[test]
fn someone_invited_reads_the_room_before_joining() {
    let mut room = opened();

    let shown = Turn::new(&mut room, T0).shown_to("u-2");

    assert_eq!(shown.map(|r| r.id), Ok(r7()));
}

#[test]
fn someone_invited_plays_for_nobody_before_joining() {
    let mut room = opened();

    let played =
        Turn::new(&mut room, T0).command("u-2", &crate::together::RoomCommand::Play { seq: 1 });

    assert_eq!(played, Err(Refused::NotWatching));
}

#[test]
fn a_reaction_goes_to_every_member_but_its_sender() {
    let mut room = watched();

    let others = Turn::new(&mut room, T0).others(&leo());

    assert_eq!(others, Ok(vec![ana()]));
}

#[test]
fn a_member_wearing_kids_is_shown_in_the_room_without_saying_so() {
    let mut room = opened();
    let kid = crate::together::Watcher { kids: true, ..sam() };
    Turn::new(&mut room, T0).join(&kid).unwrap();

    let shown = Turn::new(&mut room, T0).shown_to("u-3").unwrap();

    assert!(!shown.members[1].watcher.kids);
}
