use crate::together::test_support::{ana, crowd, leo, opened, r7, sam, told, T0};
use crate::together::{Invitation, Settled};
use crate::together::{Refused, Turn};

#[test]
fn each_new_person_is_told_who_invites_them() {
    let mut room = opened();
    room.invited.clear();

    let told = told(&mut room, T0, |turn| turn.invite("u-1", &[leo(), sam()]));

    assert_eq!(
        told.invitations,
        [
            Invitation {
                room_id: r7(),
                to: leo(),
                by: ana()
            },
            Invitation {
                room_id: r7(),
                to: sam(),
                by: ana()
            },
        ]
    );
}

#[test]
fn only_someone_watching_invites() {
    let mut room = opened();

    let invited = Turn::new(&mut room, T0).invite("u-2", &[sam()]);

    assert_eq!(invited, Err(Refused::NotWatching));
}

#[test]
fn a_decline_settles_the_invitation_and_keeps_the_room_in_sight() {
    let mut room = opened();

    let told = told(&mut room, T0, |turn| turn.decline("u-3"));

    let settled = Settled {
        room_id: r7(),
        user_id: "u-3".into(),
        by: Some("u-3".into()),
    };
    assert_eq!(told.settled, [settled]);
    assert!(Turn::new(&mut room, T0).shown_to("u-3").is_ok());
}

#[test]
fn who_started_the_room_joins_again_with_no_invitation_to_settle_or_decline() {
    let mut room = opened();

    let told = told(&mut room, T0, |turn| {
        turn.join(&ana()).and_then(|()| turn.decline("u-1"))
    });

    assert_eq!(told.settled.len(), 1);
    assert!(room.invited.iter().all(|i| !i.settled));
}

#[test]
fn a_stranger_cannot_decline() {
    let mut room = opened();

    let declined = Turn::new(&mut room, T0).decline("u-9");

    assert_eq!(declined, Err(Refused::Uninvited));
}

#[test]
fn an_invitation_past_eight_people_keeps_only_the_first_who_fit() {
    let mut room = opened();

    let told = told(&mut room, T0, |turn| turn.invite("u-1", &crowd(7)));

    let invited: Vec<&str> = told
        .invitations
        .iter()
        .map(|i| i.to.user_id.as_str())
        .collect();
    assert_eq!(invited, ["u-10", "u-11", "u-12", "u-13", "u-14"]);
    assert_eq!(room.invited.len(), 7);
}

#[test]
fn someone_who_declined_no_longer_holds_a_place() {
    let mut room = opened();
    told(&mut room, T0, |turn| turn.decline("u-3"));

    let told = told(&mut room, T0, |turn| turn.invite("u-1", &crowd(6)));

    assert_eq!(told.invitations.len(), 6);
}
