use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{
    PASSWORD, TestApp, household_where_the_viewer_is_held_at_ten, rate_item, seed_session_pw,
    test_app,
};
use crate::model::Permission;

fn admin_with_password(app: &TestApp) -> String {
    seed_session_pw(
        &app.state,
        "admin@test.dev",
        "admin",
        PASSWORD,
        &[Permission::UsersManage, Permission::Playback],
    )
    .1
}

fn reader(t: &TestApp) -> String {
    t.member("reader").1
}

async fn pick_country(t: &TestApp, reader: &str, country: Value) -> (StatusCode, Value) {
    let body = Some(json!({ "country": country }));
    t.signed_in(reader).put("/api/auth/me/ratings", body).await
}

#[tokio::test]
async fn a_person_picks_their_ratings_country_and_the_badge_follows_it() {
    let t = test_app();
    let reader = reader(&t);
    let film = crate::api::test_support::demo_item_id("The Matrix");
    rate_item(&t.state.db, &film, &[("FR", "12"), ("US", "R")]);
    let uri = format!("/api/items/{film}");

    let (_, before) = t.signed_in(&reader).get(&uri).await;
    let (status, chosen) = pick_country(&t, &reader, json!("fr")).await;
    let (_, after) = t.signed_in(&reader).get(&uri).await;

    assert_eq!(before["metadata"]["ageRating"]["country"], json!("US"));
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        (&chosen["country"], &chosen["household"]),
        (&json!("FR"), &json!("US"))
    );
    assert_eq!(
        after["metadata"]["ageRating"],
        json!({ "label": "12", "country": "FR", "borrowed": false })
    );
    assert_eq!(after["metadata"]["certification"], json!("12"));
}

#[tokio::test]
async fn a_country_with_no_known_rating_system_is_refused_and_null_follows_the_household() {
    let t = test_app();
    let reader = reader(&t);

    let (refused, _) = pick_country(&t, &reader, json!("ZZ")).await;
    let (status, cleared) = pick_country(&t, &reader, Value::Null).await;
    let (_, read) = t.signed_in(&reader).get("/api/auth/me/ratings").await;

    assert_eq!(refused, StatusCode::BAD_REQUEST);
    assert_eq!(status, StatusCode::OK);
    assert_eq!(cleared["country"], Value::Null);
    assert_eq!(read["household"], json!("US"));
    let offered = read["countries"].as_array().cloned().unwrap_or_default();
    assert!(offered.contains(&json!("FR")) && offered.contains(&json!("US")));
}

#[tokio::test]
async fn the_ceiling_a_profile_carries_is_read_by_an_admin() {
    let h = household_where_the_viewer_is_held_at_ten();
    let admin = admin_with_password(&h.app);

    let (status, read) = h
        .app
        .signed_in(&admin)
        .get(&format!("/api/admin/users/{}/restrictions", h.viewer_id))
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        read,
        json!({
            "level": 10,
            "ratingsCountry": null,
            "household": "US",
            "held": true,
            "titles": [],
        })
    );
}

#[tokio::test]
async fn an_admin_sets_a_profiles_level_after_typing_their_own_password() {
    let h = household_where_the_viewer_is_held_at_ten();
    let admin = admin_with_password(&h.app);
    let uri = format!("/api/admin/users/{}/restrictions/level", h.viewer_id);

    let (wrong, _) = h
        .app
        .signed_in(&admin)
        .put(&uri, json!({ "level": 18, "password": "not-it" }))
        .await;
    let (status, _) = h
        .app
        .signed_in(&admin)
        .put(&uri, json!({ "level": 18, "password": PASSWORD }))
        .await;
    let (seen, _) = h
        .app
        .signed_in(&h.viewer)
        .get(&format!("/api/items/{}", h.old_film))
        .await;

    assert_eq!(wrong, StatusCode::UNAUTHORIZED);
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(seen, StatusCode::OK);
}

#[tokio::test]
async fn a_level_that_is_not_one_of_the_six_is_refused() {
    let h = household_where_the_viewer_is_held_at_ten();
    let admin = admin_with_password(&h.app);

    let (status, _) = h
        .app
        .signed_in(&admin)
        .put(
            &format!("/api/admin/users/{}/restrictions/level", h.viewer_id),
            json!({ "level": 12, "password": PASSWORD }),
        )
        .await;

    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn no_profile_changes_its_own_level() {
    let h = household_where_the_viewer_is_held_at_ten();
    let admin_app = &h.app;
    let (admin_id, admin) = seed_session_pw(
        &admin_app.state,
        "admin@test.dev",
        "admin",
        PASSWORD,
        &[Permission::UsersManage],
    );

    let (own, _) = h
        .app
        .signed_in(&admin)
        .put(
            &format!("/api/admin/users/{admin_id}/restrictions/level"),
            json!({ "level": 10, "password": PASSWORD }),
        )
        .await;
    let (kid, _) = h
        .app
        .signed_in(&h.viewer)
        .put(
            &format!("/api/admin/users/{}/restrictions/level", h.viewer_id),
            json!({ "level": 18, "password": PASSWORD }),
        )
        .await;

    assert_eq!(own, StatusCode::FORBIDDEN);
    assert_eq!(kid, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn an_account_that_runs_the_server_is_never_put_under_a_ceiling() {
    let t = test_app();
    let admin = admin_with_password(&t);

    let (status, _) = t
        .signed_in(&admin)
        .put(
            &format!("/api/admin/users/{}/restrictions/level", t.user_id),
            json!({ "level": 7, "password": PASSWORD }),
        )
        .await;

    assert_eq!(status, StatusCode::CONFLICT);
}
