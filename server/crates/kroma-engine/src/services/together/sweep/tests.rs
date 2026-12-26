use kroma_primitives::now_ms;

use super::*;
use crate::db;
use crate::domain::together::{
    KeptRoom, MemberReport, MemberState, Opening, ReportedState, Room, RoomId, Turn, Watcher,
};
use crate::test_support::test_state;

fn watcher(user_id: &str, name: &str) -> Watcher {
    Watcher {
        user_id: user_id.into(),
        name: name.into(),
        avatar_url: None,
        kids: false,
    }
}

fn r7() -> RoomId {
    RoomId::try_from("r-7".to_string()).unwrap()
}

fn beat(state: ReportedState) -> MemberReport {
    MemberReport {
        state,
        seq: 0,
        seat: None,
    }
}

fn watched_at(since: i64) -> KeptRoom {
    let (ana, leo) = (watcher("u-1", "Ana"), watcher("u-2", "Léo"));
    let opening = Opening {
        by: &ana,
        item_id: "a1b2c3",
        position_ms: 0,
        invite: &[],
    };
    let mut room = KeptRoom::open(r7(), &opening, since).unwrap();
    let mut turn = Turn::new(&mut room, since);
    turn.invite("u-1", std::slice::from_ref(&leo)).unwrap();
    turn.join(&leo).unwrap();
    turn.report("u-1", &beat(ReportedState::Watching)).unwrap();
    turn.report("u-2", &beat(ReportedState::Watching)).unwrap();
    drop(turn);
    room
}

fn stalled_at(since: i64) -> KeptRoom {
    let mut room = watched_at(since);
    let mut turn = Turn::new(&mut room, since + 5_000);
    turn.report("u-2", &beat(ReportedState::Stalled)).unwrap();
    drop(turn);
    room
}

fn kept(state: &SharedState) -> Option<Room> {
    db::together_rooms::on_room(&state.db, &r7(), |room| Room::from(&*room)).unwrap()
}

#[tokio::test]
async fn the_sweep_rests_until_woken_while_no_room_is_open() {
    let state = test_state();

    let rest = sweep_once(state).await;

    assert_eq!(rest, Rest::UntilWoken);
}

#[tokio::test]
async fn the_sweep_comes_back_soon_while_a_room_is_open() {
    let state = test_state();
    db::together_rooms::open(&state.db, &watched_at(now_ms())).unwrap();

    let rest = sweep_once(state.clone()).await;

    assert_eq!(rest, Rest::Briefly);
}

#[tokio::test]
async fn the_sweep_plays_on_a_room_that_waited_long_enough() {
    let state = test_state();
    db::together_rooms::open(&state.db, &stalled_at(now_ms() - 20_000)).unwrap();

    sweep_once(state.clone()).await;

    let swept = kept(&state).unwrap();
    assert_eq!(swept.phase, RoomPhase::Playing);
    assert_eq!(swept.members[1].state, MemberState::CatchingUp);
}

#[tokio::test]
async fn the_sweep_ends_a_room_whose_members_all_went_silent() {
    let state = test_state();
    db::together_rooms::open(&state.db, &watched_at(now_ms() - 180_000)).unwrap();

    sweep_once(state.clone()).await;

    assert_eq!(kept(&state), None);
}

#[tokio::test(start_paused = true)]
async fn the_sweeps_go_on_once_woken_for_as_long_as_the_server_lives() {
    let state = test_state();
    let sweeper = Sweeper::default();
    sweeper.spawn_sweep(&state);
    tokio::time::sleep(SWEEP_EVERY).await;
    db::together_rooms::open(&state.db, &stalled_at(now_ms() - 20_000)).unwrap();

    sweeper.wake();
    tokio::time::sleep(SWEEP_EVERY).await;

    assert_eq!(kept(&state).unwrap().phase, RoomPhase::Playing);
    drop(state);
    tokio::time::sleep(SWEEP_EVERY).await;
    assert_eq!(Arc::strong_count(&sweeper.0), 1);
}
