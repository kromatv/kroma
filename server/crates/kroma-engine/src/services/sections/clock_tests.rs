use super::board::Board;
use super::context::PartOfDay;
use super::fixtures::{a_day_from_utc, seed_many, viewer};
use super::{featured, Grounds};
use crate::db::{self, CuratedRow};
use crate::services::reco::genre::COMEDY;
use crate::state::SharedState;
use crate::test_support;
use kroma_primitives::now_secs;

fn library() -> (SharedState, String) {
    let state = test_support::test_state();
    let films = seed_many(&state, "m", 14, &[COMEDY]);
    let curated: Vec<CuratedRow> = ["nolan", "villeneuve", "anderson"]
        .map(|key| CuratedRow {
            key: key.into(),
            source: "director".into(),
            item_ids: films.clone(),
            ..CuratedRow::default()
        })
        .into();
    db::set_curated(&state.db, &curated).unwrap();
    let user = viewer(&state, "ann");
    (state, user)
}

fn picks_of_the_day(state: &SharedState, user: &str) -> (String, u64, String) {
    let grounds = Grounds::read(state, &state.db, user);
    let (catalog, viewer) = (&grounds.catalog, &grounds.viewer);
    let board = Board::new(state, &state.db, "en", catalog, viewer, &grounds.ctx);
    let hero = featured::pick(state, &state.db, "en", user).unwrap();
    (
        board.curated_up_to(1)[0].id.clone(),
        viewer.salt,
        hero.id().to_string(),
    )
}

#[test]
fn the_collection_the_order_and_the_hero_of_the_day_turn_at_the_viewer_s_midnight() {
    let (state, user) = library();
    let here = picks_of_the_day(&state, &user);

    a_day_from_utc(&state, &user);
    let there = picks_of_the_day(&state, &user);

    assert_ne!(here.0, there.0);
    assert_ne!(here.1, there.1);
    assert_ne!(here.2, there.2);
}

#[test]
fn a_page_is_put_together_for_the_part_of_the_day_it_is_where_the_viewer_is() {
    let (state, user) = library();
    let utc_hour = now_secs().div_euclid(3_600).rem_euclid(24) as i32;

    let parts = [8, 20].map(|hour| {
        let ahead = (hour - utc_hour + 12).rem_euclid(24) - 12;
        state.home.clocks.told(&user, Some(ahead * 60));
        Grounds::read(&state, &state.db, &user).ctx.part_of_day
    });

    assert_eq!(parts, [PartOfDay::Morning, PartOfDay::Evening]);
}
