use kroma::points::Reaction;
use kroma::serde_json::json;
use kroma::testing::StubHost;

use super::*;
use crate::test_support::{ana, leo, mia, watched};

fn frame(change: Option<Change>) -> Frame {
    Frame {
        to: vec!["u-1".into(), "u-2".into()],
        room: contract::Room::from(&watched()),
        change,
    }
}

#[test]
fn a_frame_with_no_change_carries_the_room_alone() {
    let payload = framed(&frame(None));

    assert_eq!(payload.as_object().map(|keys| keys.len()), Some(1));
    assert_eq!(payload["room"]["id"], "r-7");
}

#[test]
fn a_frame_names_who_changed_the_room_and_how() {
    let payload = framed(&frame(Some(Change::new(&leo(), ChangeKind::CatchUp))));

    assert_eq!(
        payload["change"],
        json!({ "by": { "userId": "u-2", "name": "Léo" }, "kind": "catchUp" })
    );
}

#[test]
fn each_frame_goes_to_each_person_it_names() {
    let host = StubHost::new();
    let told = Told {
        frames: vec![frame(None)],
        ..Told::default()
    };

    told.send(&host);

    let published = host.published();
    assert_eq!(published[0], (Some("u-1".into()), ROOM_TOPIC.to_owned()));
    assert_eq!(published[1], (Some("u-2".into()), ROOM_TOPIC.to_owned()));
}

#[test]
fn a_message_reaches_no_one_wearing_kids() {
    let host = StubHost::new();
    let ask = RoomMessageAsk {
        room_id: "r-7".into(),
        by: ana(),
        text: "Pop-corn ?".into(),
    };

    message(&host, &[leo(), mia()], &ask);

    assert_eq!(
        host.published(),
        [(Some("u-2".into()), MESSAGE_TOPIC.to_owned())]
    );
}

#[test]
fn a_reaction_reaches_someone_wearing_kids() {
    let host = StubHost::new();
    let ask = RoomReactionAsk {
        room_id: "r-7".into(),
        by: ana(),
        reaction: Reaction::Laugh,
    };

    react(&host, &[mia()], &ask);

    assert_eq!(
        host.published(),
        [(Some("u-4".into()), REACTION_TOPIC.to_owned())]
    );
}
