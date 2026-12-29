use serde_json::json;

use super::*;
use crate::db;
use crate::model::Permission;
use crate::services::settings::Settings;
use crate::test_support::test_state;

const ROOMS: Flag = Flag::WatchTogether;

fn holding(choices: Value) -> SharedState {
    let state = test_state();
    let kept = state.settings.set_internal(&state.db, SETTING_KEY, choices);
    kept.unwrap();
    state
}

fn person(state: &SharedState, name: &str, permission: Permission) -> User {
    let email = format!("{name}@kroma.test");
    db::create_user(&state.db, &email, name, "hash", &[permission]).unwrap()
}

fn only(user: &User) -> Audience {
    Audience::Accounts {
        accounts: [user.id.clone()].into(),
    }
}

#[test]
fn a_flag_nobody_chose_for_follows_its_stage() {
    let state = test_state();
    let member = person(&state, "member", Permission::Playback);

    let on: Vec<bool> = Flag::ALL
        .iter()
        .map(|flag| is_on(&state, *flag, &member))
        .collect();

    let released: Vec<bool> = Flag::ALL
        .iter()
        .map(|flag| flag.stage() == Stage::Released)
        .collect();
    assert_eq!(on, released);
}

#[test]
fn a_feature_turned_off_is_off_for_everyone_and_offered_to_no_one() {
    let state = test_state();
    let owner = person(&state, "owner", Permission::SettingsManage);

    choose(&state, ROOMS, &Audience::Nobody);

    assert!(!is_on(&state, ROOMS, &owner));
    assert!(!is_offered(&state, ROOMS));
    assert_eq!(of(&state, &owner).get(ROOMS.key()), Some(&false));
}

#[test]
fn a_feature_given_to_one_account_is_offered_and_is_on_for_that_account_alone() {
    let state = test_state();
    let owner = person(&state, "owner", Permission::SettingsManage);
    let member = person(&state, "member", Permission::Playback);

    choose(&state, ROOMS, &only(&member));

    assert!(is_offered(&state, ROOMS));
    assert!(is_on(&state, ROOMS, &member));
    assert!(!is_on(&state, ROOMS, &owner));
}

#[test]
fn a_choice_outlives_a_restart() {
    let state = test_state();

    choose(&state, ROOMS, &Audience::Admins);

    assert_eq!(
        Settings::load(&state.db).get(SETTING_KEY),
        json!({ ROOMS.key(): { "to": "admins" } })
    );
}

#[test]
fn going_back_to_what_the_stage_gives_leaves_no_choice_behind() {
    let state = test_state();
    choose(&state, ROOMS, &Audience::Admins);

    choose(&state, ROOMS, &Audience::Everyone);

    assert_eq!(state.settings.get(SETTING_KEY), json!({}));
}

#[test]
fn a_flag_of_a_later_version_keeps_its_choice() {
    let state = holding(json!({ "fromLater": { "to": "admins" } }));

    choose(&state, ROOMS, &Audience::Nobody);

    assert_eq!(
        state.settings.get(SETTING_KEY),
        json!({ "fromLater": { "to": "admins" }, ROOMS.key(): { "to": "nobody" } })
    );
}

#[test]
fn a_choice_this_server_cannot_read_counts_as_none() {
    for unread in [
        json!({ ROOMS.key(): { "to": "halfOfThem" } }),
        json!({ ROOMS.key(): false }),
        json!("broken"),
    ] {
        let state = holding(unread);

        assert_eq!(audience(&state, ROOMS), unchosen(&state, ROOMS));

        choose(&state, ROOMS, &Audience::Admins);

        assert_eq!(audience(&state, ROOMS), Audience::Admins);
    }
}

#[test]
fn a_developers_server_gives_everyone_what_is_still_being_tried() {
    let given = |beta_features| {
        let config = Config {
            beta_features,
            ..Config::default()
        };
        [Stage::Released, Stage::Beta].map(|stage| by_stage(stage, &config))
    };

    assert_eq!(given(true), [Audience::Everyone, Audience::Everyone]);
    assert_eq!(given(false), [Audience::Everyone, Audience::Nobody]);
}

#[test]
fn every_signed_in_app_is_told_of_a_choice() {
    let state = test_state();
    let mut heard = state.events.subscribe();

    choose(&state, ROOMS, &Audience::Admins);

    let told = heard.try_recv().unwrap();
    assert_eq!(
        told.payload_for("anyone"),
        Some(r#"{"type":"flags.updated"}"#)
    );
}
