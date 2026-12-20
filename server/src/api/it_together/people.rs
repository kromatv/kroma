use axum::http::StatusCode;
use serde_json::json;

use super::{holding_a_room_on, names};
use crate::api::test_support::{demo_item_id, get, hold_at, rate_item, seed_waiting};
use crate::model::MaturityLevel;

fn people_of(item: &str) -> String {
    format!("/api/together/people?itemId={item}")
}

#[tokio::test]
async fn the_people_are_every_other_account_that_may_see_the_title_sorted_by_name() {
    let film = demo_item_id("Big Buck Bunny");
    let h = holding_a_room_on(&film);
    h.member("zoe");
    h.member("Ana");
    seed_waiting(&h.t.state, "waits", None);

    let (status, people) = get(&h.t.app, &people_of(&film), Some(&h.t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(names(&people), ["Ana", "zoe"]);
}

#[tokio::test]
async fn someone_whose_libraries_leave_the_title_out_is_not_among_the_people() {
    let episode = demo_item_id("Islands");
    let h = holding_a_room_on(&episode);
    h.member("ana");
    h.film_watcher("bob");

    let (_, people) = get(&h.t.app, &people_of(&episode), Some(&h.t.token)).await;

    assert_eq!(names(&people), ["ana"]);
}

#[tokio::test]
async fn someone_held_below_the_title_s_rating_is_not_among_the_people() {
    let (old, young) = (
        demo_item_id("Blade Runner 2049"),
        demo_item_id("Spirited Away"),
    );
    let h = holding_a_room_on(&old);
    rate_item(&h.t.state.db, &old, &[("US", "R")]);
    rate_item(&h.t.state.db, &young, &[("US", "PG")]);
    let kid = h.member("kid");
    hold_at(&h.t.state.db, &kid.id, MaturityLevel::Ten);

    let (_, for_old) = get(&h.t.app, &people_of(&old), Some(&h.t.token)).await;
    let (_, for_young) = get(&h.t.app, &people_of(&young), Some(&h.t.token)).await;

    assert_eq!(names(&for_old), Vec::<&str>::new());
    assert_eq!(names(&for_young), ["kid"]);
}

#[tokio::test]
async fn a_kids_profile_is_among_the_people_for_a_title_under_its_ceiling_and_says_so() {
    let film = demo_item_id("Spirited Away");
    let h = holding_a_room_on(&film);
    rate_item(&h.t.state.db, &film, &[("US", "G")]);
    let kid = h.kids("Léo");

    let (_, people) = get(&h.t.app, &people_of(&film), Some(&h.t.token)).await;

    assert_eq!(
        people,
        json!([{ "userId": kid.id, "name": "Léo", "kids": true }])
    );
}

#[tokio::test]
async fn a_caller_who_may_not_see_the_title_is_told_it_does_not_exist() {
    let episode = demo_item_id("Islands");
    let h = holding_a_room_on(&episode);
    let bob = h.film_watcher("bob");

    let (status, _) = get(&h.t.app, &people_of(&episode), Some(&bob.token)).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}
