use serde_json::json;

use super::pass::probe_what_is_left;
use super::{probe_one, spawn_probe_pass, Probing};
use crate::db;
use crate::infra::image::test_support::scoped_dir;
use crate::services::activity;
use crate::state::SharedState;
use crate::test_support::{seed_movie, test_state};

fn probe(state: &SharedState, name: &str, answer: &str) {
    let dir = scoped_dir();
    let film = dir.path().join(name);
    std::fs::write(&film, answer).unwrap();
    let probing = Probing {
        ffprobe: Default::default(),
        ..Probing::of(state)
    };
    probe_one(&probing, "m1-f", film.to_str().unwrap(), "m1").unwrap();
}

#[test]
fn a_chapter_named_for_the_opening_marks_the_intro() {
    let state = test_state();
    seed_movie(&state, "m1");
    let opening = json!({ "start_time": "10", "end_time": "70", "tags": { "title": "Opening" } });

    probe(&state, "film.mkv", &json!({ "chapters": [opening] }).to_string());

    let marked = state.db.query_row(
        "SELECT kind || ' ' || start_ms || ' ' || end_ms || ' ' || source FROM markers",
        [],
        |row| row.get::<_, String>(0),
    );
    assert_eq!(marked.unwrap(), "intro 10000 70000 chapters");
}

#[test]
fn a_file_whose_probe_was_killed_is_left_for_the_next_pass() {
    let state = test_state();
    seed_movie(&state, "m1");

    probe(&state, "killed.mkv", "{}");

    assert_eq!(db::unprobed_files(&state.db).unwrap().len(), 1);
}

#[test]
fn a_pass_goes_on_past_a_file_whose_result_cannot_be_stored() {
    let state = test_state();
    seed_movie(&state, "m1");
    seed_movie(&state, "m2");
    state.sql(
        "CREATE TRIGGER full BEFORE UPDATE ON files WHEN OLD.id = 'm1-f' \
         BEGIN SELECT RAISE(FAIL, 'disk full'); END",
    );
    let mut heard = state.events.subscribe();

    spawn_probe_pass(Probing::of(&state), state.activity.clone());

    let mut next = || heard.blocking_recv().unwrap();
    while !next().payload_unrouted().contains("probe.completed") {}
    let left = db::unprobed_files(&state.db).unwrap();
    assert_eq!(left.len(), 1);
    assert_eq!(left[0].0, "m1-f");
}

#[test]
fn a_pass_that_cannot_list_the_files_does_not_start() {
    let state = test_state();
    seed_movie(&state, "m1");
    state.sql("ALTER TABLE files RENAME COLUMN probed TO hidden");

    probe_what_is_left(&Probing::of(&state), &state.activity);

    assert_eq!(activity::snapshot(&state.activity).phase, "idle");
}
