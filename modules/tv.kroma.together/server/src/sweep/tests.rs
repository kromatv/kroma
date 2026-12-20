use kroma::points::{MemberState, ReportedState, RoomPhase};
use kroma::primitives::now_ms;
use kroma::testing::TestApp;

use super::*;
use crate::store;
use crate::test_support::{beat, told, watched_at};
use crate::TogetherModule;

#[kroma::test]
async fn the_sweep_rests_until_woken_while_no_room_is_open() {
    let app = TestApp::new(TogetherModule);

    let rest = sweep_once(&app.ctx()).await;

    assert_eq!(rest, Rest::UntilWoken);
}

#[kroma::test]
async fn the_sweep_comes_back_soon_while_a_room_is_open() {
    let app = TestApp::new(TogetherModule);
    rooms::open(&app.ctx(), watched_at(now_ms())).await.unwrap();

    let rest = sweep_once(&app.ctx()).await;

    assert_eq!(rest, Rest::Briefly);
}

#[kroma::test]
async fn the_sweep_plays_on_a_room_that_waited_long_enough() {
    let app = TestApp::new(TogetherModule);
    let since = now_ms() - 20_000;
    let mut room = watched_at(since);
    let seq = room.seq;
    told(&mut room, since + 5_000, |turn| {
        turn.report(&beat("u-2", ReportedState::Stalled, seq))
    });
    rooms::open(&app.ctx(), room).await.unwrap();

    sweep_once(&app.ctx()).await;

    let swept = app
        .ctx()
        .store()
        .run(|conn| store::load(conn, "r-7"))
        .await
        .unwrap()
        .unwrap();
    assert_eq!(swept.phase, RoomPhase::Playing);
    assert_eq!(
        swept.member("u-2").map(|m| m.state),
        Some(MemberState::CatchingUp)
    );
}

#[kroma::test]
async fn a_wake_ends_the_rest_of_a_sweep_with_no_room() {
    let sweeper = Sweeper::default();
    sweeper.wake();

    sweeper.rest(Rest::UntilWoken).await;
}
