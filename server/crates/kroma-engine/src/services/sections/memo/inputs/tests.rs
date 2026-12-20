use super::*;
use crate::test_support::{seed_movie, test_state};

fn viewer(state: &SharedState, name: &str) -> String {
    db::create_user(&state.db, &format!("{name}@t.dev"), name, "h", &[])
        .unwrap()
        .id
}

fn listed_behind_the_pool(state: &SharedState, user_id: &str) {
    db::init(state.db.path())
        .unwrap()
        .get()
        .unwrap()
        .execute(
            "INSERT INTO my_list (user_id, item_id, added_at) VALUES (?1, 'm0', 't')",
            [user_id],
        )
        .unwrap();
}

#[test]
fn a_stamp_asked_again_with_nothing_written_through_the_pool_is_not_read_again() {
    let state = test_state();
    seed_movie(&state, "m0");
    let user = viewer(&state, "a");
    let before = state.home.activity.of(&state.db, &user).unwrap();

    listed_behind_the_pool(&state, &user);

    assert_eq!(state.home.activity.of(&state.db, &user).unwrap(), before);
    assert_ne!(db::home_activity(&state.db, &user).unwrap(), before);
}

#[test]
fn a_resume_point_saved_through_the_pool_has_the_stamp_read_again() {
    let state = test_state();
    seed_movie(&state, "m0");
    let user = viewer(&state, "a");
    let before = state.home.activity.of(&state.db, &user).unwrap();

    db::upsert_progress(&state.db, &user, "m0", 1_000, Some(10_000)).unwrap();

    assert_ne!(state.home.activity.of(&state.db, &user).unwrap(), before);
}

#[test]
fn a_stamp_read_again_sees_what_was_written_behind_the_pool_before() {
    let state = test_state();
    seed_movie(&state, "m0");
    let user = viewer(&state, "a");
    state.home.activity.of(&state.db, &user).unwrap();
    listed_behind_the_pool(&state, &user);

    db::upsert_progress(&state.db, &user, "m0", 1_000, Some(10_000)).unwrap();

    assert_eq!(
        state.home.activity.of(&state.db, &user).unwrap(),
        db::home_activity(&state.db, &user).unwrap()
    );
}

#[test]
fn each_viewer_is_answered_with_their_own_stamp() {
    let state = test_state();
    seed_movie(&state, "m0");
    let (a, b) = (viewer(&state, "a"), viewer(&state, "b"));
    db::upsert_progress(&state.db, &a, "m0", 1_000, Some(10_000)).unwrap();

    let (of_a, of_b) = (
        state.home.activity.of(&state.db, &a).unwrap(),
        state.home.activity.of(&state.db, &b).unwrap(),
    );

    assert_eq!(of_a, db::home_activity(&state.db, &a).unwrap());
    assert_eq!(of_b, db::home_activity(&state.db, &b).unwrap());
    assert_ne!(of_a, of_b);
}

#[test]
fn a_recent_rows_setting_that_is_no_yes_or_no_reads_as_shown() {
    let state = test_state();
    let user = viewer(&state, "a");
    state
        .settings
        .set_internal(&state.db, "showRecentHome", serde_json::json!("often"))
        .unwrap();

    let inputs = Inputs::read(&state, &user, 0).unwrap();

    assert!(inputs.show_recent);
}
