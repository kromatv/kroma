use axum::http::StatusCode;
use serde_json::json;

use super::{household, names};
use crate::api::test_support::{demo_item_id, hold_at, rate_item, seed_waiting};
use crate::model::flags::{Audience, Flag};
use crate::model::MaturityLevel;
use crate::services::flags;

fn people_of(item: &str) -> String {
    format!("/api/together/people?itemId={item}")
}

#[tokio::test]
async fn the_people_are_every_other_account_that_may_see_the_title_sorted_by_name() {
    let film = demo_item_id("Big Buck Bunny");
    let h = household();
    h.member("zoe");
    h.member("Ana");
    seed_waiting(&h.t.state, "waits", None);

    let (status, people) = h.t.owner().get(&people_of(&film)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(names(&people), ["Ana", "zoe"]);
}

#[tokio::test]
async fn someone_whose_libraries_leave_the_title_out_is_not_among_the_people() {
    let episode = demo_item_id("Islands");
    let h = household();
    h.member("ana");
    h.film_watcher("bob");

    let (_, people) = h.t.owner().get(&people_of(&episode)).await;

    assert_eq!(names(&people), ["ana"]);
}

#[tokio::test]
async fn someone_held_below_the_title_s_rating_is_not_among_the_people() {
    let (old, young) = (
        demo_item_id("Blade Runner 2049"),
        demo_item_id("Spirited Away"),
    );
    let h = household();
    rate_item(&h.t.state.db, &old, &[("US", "R")]);
    rate_item(&h.t.state.db, &young, &[("US", "PG")]);
    let kid = h.member("kid");
    hold_at(&h.t.state.db, &kid.id, MaturityLevel::Ten);

    let (_, for_old) = h.t.owner().get(&people_of(&old)).await;
    let (_, for_young) = h.t.owner().get(&people_of(&young)).await;

    assert_eq!(names(&for_old), Vec::<&str>::new());
    assert_eq!(names(&for_young), ["kid"]);
}

#[tokio::test]
async fn a_kids_profile_is_among_the_people_for_a_title_under_its_ceiling_and_says_so() {
    let film = demo_item_id("Spirited Away");
    let h = household();
    rate_item(&h.t.state.db, &film, &[("US", "G")]);
    let kid = h.kids("Léo");

    let (_, people) = h.t.owner().get(&people_of(&film)).await;

    assert_eq!(
        people,
        json!([{
            "userId": kid.id,
            "name": "Léo",
            "avatarUrl": h.picture_of(&kid),
            "kids": true
        }])
    );
}

#[tokio::test]
async fn a_caller_who_may_not_see_the_title_is_told_it_does_not_exist() {
    let episode = demo_item_id("Islands");
    let h = household();
    let bob = h.film_watcher("bob");

    let (status, _) = h.t.signed_in(&bob.token).get(&people_of(&episode)).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn someone_without_the_feature_is_not_among_the_people() {
    let film = demo_item_id("Big Buck Bunny");
    let h = household();
    let ana = h.member("ana");
    h.member("bob");
    let both = Audience::Accounts {
        accounts: [h.owner().id, ana.id].into(),
    };

    flags::choose(&h.t.state, Flag::WatchTogether, &both);
    let (_, people) = h.t.owner().get(&people_of(&film)).await;

    assert_eq!(names(&people), ["ana"]);
}
