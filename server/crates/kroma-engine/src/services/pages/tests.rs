use std::collections::BTreeSet;

use kroma_perf::{Window, profiler};
use serde_json::Value;

use super::*;
use crate::services::sent_json::Encoding;
use crate::test_support::{seed_movie, seed_show_episode, test_state};

const ANN: &str = "ann";

fn a_household_midway() -> (SharedState, PageOf) {
    let state = test_state();
    state.sql(
        "INSERT INTO users (id,email,username,password_hash,created_at) \
         VALUES ('ann','ann@example.test','ann','x','t')",
    );
    seed_movie(&state, "film");
    seed_show_episode(&state, "begun", "pilot");
    seed_show_episode(&state, "left", "first");
    state.sql(
        "INSERT INTO items (id,kind,title,container,library,show_id,season,episode,added_at) \
         VALUES ('second','episode','Two','mkv','lib-shows','left',1,2,'t'); \
         INSERT INTO files (id,item_id,abs_path) VALUES ('second-f','second','/media/second.mkv'); \
         INSERT INTO watched (user_id,item_id,watched_at) VALUES ('ann','first','2026-12-01T00:00:00Z');",
    );
    stopped_at(&state, "film", 60_000);
    stopped_at(&state, "pilot", 60_000);
    let whose = Watching {
        user_id: ANN.into(),
        thresholds: WatchThresholds::default(),
    };
    (state, whose.read_in("en"))
}

fn stopped_at(state: &SharedState, item: &str, position_ms: i64) {
    db::upsert_progress(&state.db, ANN, item, position_ms, Some(600_000)).unwrap();
}

fn json(sent: &SentJson) -> Value {
    serde_json::from_slice(&sent.in_encoding(Encoding::Identity)).unwrap()
}

fn tables_opened(state: &SharedState, statement: &str) -> Vec<String> {
    let conn = state.db.get().unwrap();
    let explained = format!("EXPLAIN {}", statement.replace("?…", "?"));
    let mut explain = conn.prepare(&explained).unwrap();
    let mut steps = explain.raw_query();
    let mut opened = Vec::new();
    while let Some(step) = steps.next().unwrap() {
        if step.get::<_, String>(1).unwrap() == "OpenRead" {
            let root: i64 = step.get(3).unwrap();
            let named = "SELECT tbl_name FROM sqlite_schema WHERE rootpage = ?1";
            opened.push(conn.query_row(named, [root], |r| r.get(0)).unwrap());
        }
    }
    opened
}

fn tables_read(state: &SharedState, job: &str, read: impl FnOnce()) -> BTreeSet<String> {
    kroma_perf::job(job, read);
    let scopes = profiler().window(Window::Hour).scopes;
    let (_, run) = scopes.iter().find(|(scope, _)| scope.name == job).unwrap();
    let ran = run.parts.keys().filter_map(|key| profiler().describe(*key));
    ran.filter(|part| part.kind == "sql")
        .flat_map(|part| tables_opened(state, &part.label))
        .collect()
}

fn unwatched(read: &BTreeSet<String>, watched: &[&str]) -> Vec<String> {
    assert!(!read.is_empty(), "nothing was measured");
    read.iter()
        .filter(|table| !watched.contains(&table.as_str()))
        .cloned()
        .collect()
}

#[test]
fn a_held_list_is_let_go_by_a_write_to_any_table_it_is_read_from() {
    kroma_perf::install();
    let (state, page) = a_household_midway();

    let continued = tables_read(&state, "pages.test.continuing", || {
        assert_eq!(continuing(&state.db, &page).unwrap().len(), 3);
    });
    let positioned = tables_read(&state, "pages.test.positions", || {
        assert_eq!(positions(&state.db, &page.whose).unwrap().len(), 2);
    });
    let shown = tables_read(&state, "pages.test.series", || {
        let shows = series(&state, &page, None).unwrap();
        assert_eq!(series_cards(&state, shows).unwrap().len(), 2);
    });

    let none: Vec<String> = Vec::new();
    assert_eq!(unwatched(&continued, &continued_from()), none);
    assert_eq!(unwatched(&positioned, db::POSITIONS_FROM), none);
    assert_eq!(unwatched(&shown, &series_from()), none);
}

#[test]
fn a_list_is_the_same_body_until_the_account_plays_on() {
    let (state, page) = a_household_midway();
    let ask = || {
        [
            state.listings.pages.continuing(&state.db, &page).unwrap(),
            state.listings.pages.positions(&state.db, &page.whose).unwrap(),
            state.listings.pages.series(&state, &page).unwrap(),
        ]
    };
    let first = ask();

    let again = ask();
    stopped_at(&state, "pilot", 300_000);
    let after = ask();

    for ((first, again), after) in first.iter().zip(&again).zip(&after) {
        assert!(Arc::ptr_eq(first, again));
        assert_ne!(json(first), json(after));
    }
}

#[test]
fn each_account_and_each_language_is_sent_its_own_list() {
    let (state, page) = a_household_midway();
    state.sql(
        "INSERT INTO translations (subject_kind,subject_id,lang,data,source,updated_at) \
         VALUES ('show','begun','fr','{\"title\":\"Commencée\"}','tmdb',1)",
    );
    let bob = PageOf {
        whose: Watching {
            user_id: "bob".into(),
            ..page.whose.clone()
        },
        locale: "fr",
    };

    let anns = json(&state.listings.pages.series(&state, &page).unwrap());
    let bobs = json(&state.listings.pages.series(&state, &bob).unwrap());

    let begun = |shows: &Value| {
        let mut shows = shows.as_array().unwrap().iter();
        shows.find(|show| show["id"] == "begun").unwrap().clone()
    };
    assert_eq!(begun(&anns)["progress"], 10);
    assert_eq!(begun(&bobs)["progress"], Value::Null);
}
