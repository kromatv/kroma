//! The features an owner turns on and off: the list, the switch, and what an
//! account without one meets.

use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, test_app};
use crate::i18n;
use crate::model::flags::{Audience, Flag};
use crate::services::flags;

const ROOMS: &str = "/api/together/rooms";
const ROOMS_FLAG: &str = "/api/admin/flags/watchTogether";

fn rooms_in(listed: &Value) -> &Value {
    let flags = listed["flags"].as_array().unwrap();
    let rooms = Flag::WatchTogether.key();
    flags.iter().find(|flag| flag["key"] == rooms).unwrap()
}

async fn audience_listed(t: &TestApp) -> Value {
    let (_, listed) = t.owner().get("/api/admin/flags").await;
    rooms_in(&listed)["audience"].clone()
}

#[tokio::test]
async fn the_owner_reads_every_flag_in_their_language_with_who_has_it() {
    let t = test_app();
    let (member, _) = t.member("ana");

    let (status, listed) = t.owner().get("/api/admin/flags").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(listed["flags"].as_array().unwrap().len(), Flag::ALL.len());
    assert_eq!(
        *rooms_in(&listed),
        json!({
            "key": "watchTogether",
            "stage": "released",
            "name": "Watch together",
            "hint": i18n::t("en", "flags.watchTogetherHint", &[]),
            "audience": { "to": "everyone" },
        })
    );
    let people = listed["people"].as_array().unwrap();
    assert_eq!(people.len(), 2);
    assert_eq!(people[1]["id"], member);
    assert!(people[1]["email"].is_null());
}

#[test]
fn every_flag_has_a_name_and_a_sentence() {
    for flag in Flag::ALL {
        for key in [
            format!("flags.{}", flag.key()),
            format!("flags.{}Hint", flag.key()),
        ] {
            assert_ne!(i18n::t("en", &key, &[]), key);
        }
    }
}

#[tokio::test]
async fn a_feature_turned_off_is_not_found_and_comes_back_when_turned_on() {
    let t = test_app();

    let (saved, _) = t.owner().put(ROOMS_FLAG, json!({ "to": "nobody" })).await;
    let (off, refused) = t.owner().get(ROOMS).await;
    let listed = audience_listed(&t).await;
    t.owner().put(ROOMS_FLAG, json!({ "to": "everyone" })).await;
    let (on, _) = t.owner().get(ROOMS).await;

    assert_eq!(saved, StatusCode::NO_CONTENT);
    assert_eq!(off, StatusCode::NOT_FOUND);
    assert_eq!(refused["code"], "admin.featureRefused");
    assert_eq!(listed, json!({ "to": "nobody" }));
    assert_eq!(on, StatusCode::OK);
}

#[tokio::test]
async fn a_feature_given_to_one_person_is_on_for_them_alone() {
    let t = test_app();
    let (ana, ana_session) = t.member("ana");

    let chosen = json!({ "to": "accounts", "accounts": [ana, "gone"] });
    t.owner().put(ROOMS_FLAG, chosen).await;
    let (hers, _) = t.signed_in(&ana_session).get(ROOMS).await;
    let (the_owners, _) = t.owner().get(ROOMS).await;

    assert_eq!([hers, the_owners], [StatusCode::OK, StatusCode::NOT_FOUND]);
    let listed = audience_listed(&t).await;
    assert_eq!(listed, json!({ "to": "accounts", "accounts": [ana] }));
}

#[tokio::test]
async fn a_feature_is_not_given_to_nobody_by_name() {
    let t = test_app();

    let nobody_known = json!({ "to": "accounts", "accounts": ["gone"] });
    let (status, refused) = t.owner().put(ROOMS_FLAG, nobody_known).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(refused["code"], "admin.featureForNobody");
    assert_eq!(audience_listed(&t).await, json!({ "to": "everyone" }));
}

#[tokio::test]
async fn a_flag_this_server_does_not_have_is_not_found() {
    let t = test_app();

    let unknown = "/api/admin/flags/theOneFromLater";
    let (status, _) = t.owner().put(unknown, json!({ "to": "nobody" })).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn only_an_account_that_runs_the_settings_reads_or_moves_a_flag() {
    let t = test_app();
    let (_, session) = t.member("ana");
    let ana = t.signed_in(&session);

    let (read, _) = ana.get("/api/admin/flags").await;
    let (moved, _) = ana.put(ROOMS_FLAG, json!({ "to": "nobody" })).await;

    assert_eq!([read, moved], [StatusCode::FORBIDDEN; 2]);
}

#[tokio::test]
async fn the_settings_page_cannot_write_the_flags() {
    let t = test_app();

    let patch = json!({ flags::SETTING_KEY: { "watchTogether": { "to": "nobody" } } });
    let (_, answer) = t.owner().put("/api/admin/settings", patch).await;

    assert_eq!(answer["updated"], json!([]));
    assert_eq!(audience_listed(&t).await, json!({ "to": "everyone" }));
}

#[tokio::test]
async fn a_session_says_which_features_its_account_has() {
    let t = test_app();
    let (_, session) = t.member("ana");

    flags::choose(&t.state, Flag::WatchTogether, &Audience::Admins);
    let (_, hers) = t.signed_in(&session).get("/api/auth/me").await;
    let (_, the_owners) = t.owner().get("/api/auth/me").await;

    let held = |me: &Value| me["user"]["flags"]["watchTogether"].clone();
    assert_eq!(
        [held(&hers), held(&the_owners)],
        [json!(false), json!(true)]
    );
}

#[tokio::test]
async fn a_signed_out_caller_is_asked_to_sign_in_before_a_flag_counts() {
    let t = test_app();
    flags::choose(&t.state, Flag::WatchTogether, &Audience::Nobody);

    let (status, _) = t.signed_out().get(ROOMS).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}
