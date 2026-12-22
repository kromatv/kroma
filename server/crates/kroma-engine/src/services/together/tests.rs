mod calls;

use serde_json::Value;
use tokio::sync::broadcast::Receiver;

use super::*;
use crate::domain::together::RoomPhase;
use crate::domain::{LibraryScope, NotificationEvent};
use crate::infra::events::Envelope;
use crate::state::SharedState;
use crate::test_support::{seed_movie, test_state};

struct Household {
    state: SharedState,
    ana: Watcher,
    leo: Watcher,
    mia: Watcher,
}

fn person(state: &SharedState, name: &str) -> Watcher {
    let email = format!("{name}@test.dev");
    let user = kroma_db::create_user(&state.db, &email, name, "h", &[]).unwrap();
    Watcher {
        user_id: user.id,
        name: name.into(),
        avatar_url: None,
        kids: false,
    }
}

fn household() -> Household {
    let state = test_state();
    let (ana, leo) = (person(&state, "Ana"), person(&state, "Léo"));
    let mia = Watcher {
        kids: true,
        ..person(&state, "Mia")
    };
    Household {
        state,
        ana,
        leo,
        mia,
    }
}

impl Household {
    fn rooms(&self) -> Together<'_> {
        Together::of(&self.state)
    }

    fn started_with(&self, invite: &[Watcher]) -> Room {
        let opening = Opening {
            by: &self.ana,
            item_id: "a1b2c3",
            position_ms: 0,
            invite,
        };
        self.rooms().start(&opening).unwrap().unwrap()
    }

    fn joined_by(&self, people: &[Watcher]) -> Room {
        let room = self.started_with(people);
        for by in people {
            self.rooms().join(&room.id, by).unwrap().unwrap();
        }
        room
    }

    fn invitations_of(&self, watcher: &Watcher) -> Vec<kroma_db::notifications::StoredNotification> {
        let conn = self.state.db.get().unwrap();
        let rows =
            kroma_db::notifications::list_notifications(&conn, &watcher.user_id, 10, false).unwrap();
        rows.into_iter()
            .filter(|row| row.event == NotificationEvent::TogetherInvited)
            .collect()
    }
}

fn told_to(seen: &mut Receiver<Envelope>, people: &[&Watcher], topic: &str) -> Vec<String> {
    let mut told = Vec::new();
    while let Ok(envelope) = seen.try_recv() {
        let event: Value = serde_json::from_str(envelope.payload_unrouted()).unwrap();
        let to = people.iter().filter(|w| envelope.visible_to(&w.user_id));
        if event["type"] == topic {
            told.extend(to.map(|w| w.name.clone()));
        }
    }
    told
}

#[test]
fn a_room_opens_playing_for_its_starter_alone() {
    let h = household();

    let room = h.started_with(std::slice::from_ref(&h.leo));

    assert_eq!(room.phase, crate::domain::together::RoomPhase::Playing);
    assert_eq!(room.members.len(), 1);
    assert_eq!(room.members[0].watcher.user_id, h.ana.user_id);
}

#[test]
fn each_invited_person_is_told_who_invites_them() {
    let h = household();

    let room = h.started_with(std::slice::from_ref(&h.leo));

    let invitation = h.invitations_of(&h.leo).remove(0);
    assert_eq!(invitation.actor_id.as_deref(), Some(h.ana.user_id.as_str()));
    assert_eq!(invitation.link, Some(format!("/together/{}", room.id.as_str())));
    assert_eq!(invitation.actions.len(), 2);
}

#[test]
fn a_room_does_not_exist_for_someone_neither_in_it_nor_invited() {
    let h = household();
    let room = h.started_with(&[]);

    let read = h.rooms().room(&room.id, &h.leo.user_id).unwrap();

    assert_eq!(read, Err(Refused::Uninvited));
}

#[test]
fn a_room_nobody_opened_is_gone() {
    let h = household();
    let nowhere = RoomId::try_from("r-7".to_string()).unwrap();

    let read = h.rooms().room(&nowhere, &h.ana.user_id).unwrap();

    assert_eq!(read, Err(Refused::Gone));
}

#[test]
fn the_rooms_of_someone_invited_hold_the_room_and_a_stranger_s_none() {
    let h = household();
    let room = h.started_with(std::slice::from_ref(&h.leo));

    let invited = h.rooms().rooms(&h.leo.user_id).unwrap();
    let stranger = h.rooms().rooms(&h.mia.user_id).unwrap();

    assert_eq!(invited.iter().map(|r| r.id.clone()).collect::<Vec<_>>(), [room.id]);
    assert!(stranger.is_empty());
}

#[test]
fn a_command_is_told_to_every_member() {
    let h = household();
    let room = h.joined_by(std::slice::from_ref(&h.leo));
    let mut seen = h.state.events.subscribe();
    let pause = RoomCommand::Pause {
        seq: room.seq + 1,
        position_ms: 1_000,
    };

    let after = h.rooms().command(&room.id, &h.ana.user_id, &pause).unwrap().unwrap();

    assert_eq!(after.phase, crate::domain::together::RoomPhase::Paused);
    assert_eq!(told_to(&mut seen, &[&h.ana, &h.leo], "together.room"), ["Ana", "Léo"]);
}

#[test]
fn a_watch_moves_every_member_on_to_the_next_title_from_its_start() {
    let h = household();
    seed_movie(&h.state, "m-2");
    let room = h.joined_by(std::slice::from_ref(&h.leo));
    let mut seen = h.state.events.subscribe();
    let watch = RoomWatch {
        item_id: "m-2".into(),
        seq: room.seq + 1,
    };

    let after = h.rooms().watch(&room.id, &h.leo.user_id, &watch).unwrap().unwrap();

    assert_eq!((after.item_id.as_str(), after.phase), ("m-2", RoomPhase::Starting));
    assert_eq!(after.members.len(), 2);
    assert_eq!(told_to(&mut seen, &[&h.ana, &h.leo], "together.room"), ["Ana", "Léo"]);
}

#[test]
fn a_member_who_may_not_see_the_next_title_leaves_the_room_and_is_told() {
    let h = household();
    seed_movie(&h.state, "m-2");
    let elsewhere = LibraryScope::Only(vec!["lib-shows".into()]);
    kroma_db::set_user_libraries(&h.state.db, &h.leo.user_id, &elsewhere).unwrap();
    let room = h.joined_by(std::slice::from_ref(&h.leo));
    let mut seen = h.state.events.subscribe();
    let watch = RoomWatch {
        item_id: "m-2".into(),
        seq: room.seq + 1,
    };

    let after = h.rooms().watch(&room.id, &h.ana.user_id, &watch).unwrap().unwrap();

    let members: Vec<&str> = after.members.iter().map(|m| m.watcher.name.as_str()).collect();
    assert_eq!(members, ["Ana"]);
    assert_eq!(told_to(&mut seen, &[&h.ana, &h.leo], "together.room"), ["Ana", "Léo"]);
}

#[test]
fn a_reaction_reaches_the_other_members_only() {
    let h = household();
    let room = h.joined_by(std::slice::from_ref(&h.leo));
    let mut seen = h.state.events.subscribe();

    h.rooms().react(&room.id, &h.leo, Reaction::Laugh).unwrap().unwrap();

    assert_eq!(told_to(&mut seen, &[&h.ana, &h.leo], "together.reaction"), ["Ana"]);
}

#[test]
fn a_reaction_reaches_a_member_wearing_kids() {
    let h = household();
    let room = h.joined_by(std::slice::from_ref(&h.mia));
    let mut seen = h.state.events.subscribe();

    h.rooms().react(&room.id, &h.ana, Reaction::Heart).unwrap().unwrap();

    assert_eq!(told_to(&mut seen, &[&h.mia], "together.reaction"), ["Mia"]);
}

#[test]
fn a_message_reaches_the_other_members_and_is_kept_nowhere() {
    let h = household();
    let room = h.joined_by(std::slice::from_ref(&h.leo));
    let mut seen = h.state.events.subscribe();
    let text = "Encore cinq minutes ?";

    h.rooms().message(&room.id, &h.ana, text).unwrap().unwrap();

    let conn = h.state.db.get().unwrap();
    let body: String = conn
        .query_row("SELECT body FROM together_rooms", [], |row| row.get(0))
        .unwrap();
    assert_eq!(told_to(&mut seen, &[&h.ana, &h.leo], "together.message"), ["Léo"]);
    assert!(!body.contains(text));
}

#[test]
fn a_message_reaches_no_member_wearing_kids() {
    let h = household();
    let room = h.joined_by(&[h.leo.clone(), h.mia.clone()]);
    let mut seen = h.state.events.subscribe();

    h.rooms().message(&room.id, &h.leo, "Pop-corn ?").unwrap().unwrap();

    assert_eq!(
        told_to(&mut seen, &[&h.ana, &h.leo, &h.mia], "together.message"),
        ["Ana"]
    );
}

#[test]
fn a_start_of_more_than_eight_people_is_refused_and_opens_nothing() {
    let h = household();
    let invite: Vec<Watcher> = (0..8).map(|n| person(&h.state, &format!("Guest {n}"))).collect();
    let opening = Opening {
        by: &h.ana,
        item_id: "a1b2c3",
        position_ms: 0,
        invite: &invite,
    };

    let started = h.rooms().start(&opening).unwrap();

    assert_eq!(started, Err(Refused::Full));
    assert!(h.rooms().rooms(&h.ana.user_id).unwrap().is_empty());
}

#[test]
fn joining_settles_the_joiner_s_invitation() {
    let h = household();

    h.joined_by(std::slice::from_ref(&h.leo));

    let invitation = h.invitations_of(&h.leo).remove(0);
    assert_eq!(invitation.resolved_by.as_deref(), Some(h.leo.user_id.as_str()));
}

#[test]
fn a_room_is_gone_once_its_last_member_leaves_and_every_invitation_settles() {
    let h = household();
    let room = h.started_with(std::slice::from_ref(&h.leo));

    h.rooms().leave(&room.id, &h.ana.user_id, None).unwrap().unwrap();

    let read = h.rooms().room(&room.id, &h.ana.user_id).unwrap();
    assert_eq!(read, Err(Refused::Gone));
    assert!(h.invitations_of(&h.leo)[0].resolved_at.is_some());
}
