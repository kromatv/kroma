#![cfg(unix)]

use std::collections::BTreeSet;

use kroma_module_host::NetworkAction;

mod component_support;

use component_support::wasm::lifecycle_component;
use component_support::{Server, wait_until};

const LIFECYCLE: &str = "tv.example.lifecycle";
const ONE: &str = r#", "storage": {}"#;
const FOUR: &str = r#", "storage": {}, "component": { "instances": 4 }"#;

fn database_at_schema_one(server: &Server) {
    let dir = server.dir.path().join("modules").join(LIFECYCLE);
    std::fs::create_dir_all(&dir).unwrap();
    let file = dir.join("module.sqlite");
    let conn = rusqlite::Connection::open(&file).unwrap();
    conn.execute_batch("CREATE TABLE enabled (at INTEGER NOT NULL); PRAGMA user_version = 1;")
        .unwrap();
}

fn count(file: &std::path::Path, table: &str) -> i64 {
    rusqlite::Connection::open(file)
        .unwrap()
        .query_row(&format!("SELECT COUNT(*) FROM {table}"), [], |row| {
            row.get(0)
        })
        .unwrap()
}

fn four_held_at_once(server: &Server, url: &str) -> Vec<String> {
    std::thread::scope(|threads| {
        let held: Vec<_> = (0..4)
            .map(|_| threads.spawn(|| server.as_the_core(LIFECYCLE).get(url)))
            .collect();
        held.into_iter()
            .map(|call| call.join().unwrap().unwrap().text())
            .collect()
    })
}

#[test]
fn a_module_with_four_instances_migrates_registers_and_enables_once() {
    let server = Server::new("component-startup-once", NetworkAction::Direct);
    let core = server.core_hearing();
    database_at_schema_one(&server);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), FOUR);
    let file = server.data_dir.join("databases").join(LIFECYCLE).join("module.sqlite");

    let mut names = BTreeSet::new();
    let all_four_answered = wait_until(|| {
        names.extend(four_held_at_once(&server, &endpoint.url("/hold")));
        names.len() >= 4
    });

    assert!(all_four_answered, "{names:?}");
    assert_eq!(count(&file, "steps"), 1);
    assert!(file.with_file_name("module.sqlite.pre-v1").exists());
    assert_eq!(core.count("/api/_host/register-job"), 2);
    assert_eq!(core.count("/api/_host/register-events"), 1);
    assert_eq!(count(&file, "enabled"), 1);
}

#[test]
fn a_module_the_core_refuses_to_register_still_answers_and_says_what_was_refused() {
    let server = Server::new("component-startup-refused", NetworkAction::Direct);
    let core = server.core_answering(axum::http::StatusCode::FORBIDDEN);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), ONE);

    let answer = server
        .as_the_core(LIFECYCLE)
        .get(&endpoint.url("/state"))
        .unwrap()
        .text();

    assert!(answer.starts_with("primary enabled"), "{answer}");
    assert_eq!(core.count("/api/_host/register-events"), 1);
    let said = server.said.lock().unwrap();
    assert!(
        said.iter()
            .any(|line| line.starts_with("WARN the core refused register-events: 403")),
        "{said:?}"
    );
}

#[test]
fn a_module_that_crashed_gets_a_new_primary_and_is_registered_once() {
    let server = Server::new("component-startup-crashed", NetworkAction::Direct);
    let core = server.core_hearing();
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), FOUR);
    let get = |path: &str| server.as_the_core(LIFECYCLE).get(&endpoint.url(path));
    let mut answer = String::new();
    let mut primary_answered = || {
        wait_until(|| {
            answer = get("/state").unwrap().text();
            answer.starts_with("primary")
        })
    };
    assert!(primary_answered());

    let crashed = wait_until(|| get("/crash").map_or(500, |answer| answer.status) != 200);
    let another_answered = primary_answered();

    assert!(crashed && another_answered);
    assert_eq!(answer, "primary enabled 1");
    assert_eq!(core.count("/api/_host/register-events"), 1);
}

#[test]
fn an_instance_whose_start_failed_starts_again_on_a_later_call() {
    let server = Server::new("component-startup-again", NetworkAction::Direct);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), FOUR);
    let file = server.data_dir.join("databases").join(LIFECYCLE).join("module.sqlite");
    let another_name = file.with_file_name("another-name");
    let state = || server.as_the_core(LIFECYCLE).get(&endpoint.url("/state")).unwrap().text();
    let refused = |answer: &String| answer.contains("has another name on this disk");
    assert!(wait_until(|| state().starts_with("primary")));

    std::fs::hard_link(&file, &another_name).unwrap();
    let while_linked = four_held_at_once(&server, &endpoint.url("/hold"));
    std::fs::remove_file(&another_name).unwrap();
    let afterwards = four_held_at_once(&server, &endpoint.url("/hold"));

    assert!(while_linked.iter().any(refused), "{while_linked:?}");
    assert!(!afterwards.iter().any(refused), "{afterwards:?}");
}

fn calls_counted_by(answers: &[String], instance: &str) -> Vec<u32> {
    answers
        .iter()
        .filter_map(|answer| answer.strip_prefix(instance)?.parse().ok())
        .collect()
}

#[test]
fn the_primary_keeps_its_state_while_a_worker_answers_beside_it() {
    let server = Server::new("component-startup-roles", NetworkAction::Direct);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), FOUR);
    let get = |path: &str| {
        server
            .as_the_core(LIFECYCLE)
            .get(&endpoint.url(path))
            .unwrap()
            .text()
    };

    let mut answers = Vec::new();
    let both_answered = wait_until(|| {
        answers.extend([get("/state"), get("/state")]);
        std::thread::scope(|threads| {
            let held = threads.spawn(|| get("/hold"));
            while !held.is_finished() {
                answers.push(get("/state"));
            }
        });
        calls_counted_by(&answers, "primary enabled ").len() >= 2
            && !calls_counted_by(&answers, "worker idle ").is_empty()
    });

    let primary = calls_counted_by(&answers, "primary enabled ");
    assert!(both_answered, "{answers:?}");
    assert_eq!(
        primary,
        (1..=primary.len() as u32).collect::<Vec<_>>(),
        "{answers:?}"
    );
    assert!(
        answers.iter().all(
            |answer| answer.starts_with("primary enabled") || answer.starts_with("worker idle")
        ),
        "{answers:?}"
    );
}
