#![cfg(unix)]

use std::collections::BTreeSet;
use std::time::Duration;

use kroma_module_host::NetworkAction;
use kroma_module_supervisor::Endpoint;

mod component_support;

use component_support::wasm::lifecycle_component;
use component_support::{Server, wait_until};

const LIFECYCLE: &str = "tv.example.lifecycle";
const ONE: &str = r#", "storage": {}"#;
const TWO: &str = r#", "storage": {}, "component": { "instances": 2 }"#;
const READER_LIFETIME: Duration = Duration::from_millis(200);

fn get(server: &Server, endpoint: &Endpoint, path: &str) -> String {
    server
        .as_the_core(LIFECYCLE)
        .get(&endpoint.url(path))
        .unwrap()
        .text()
}

fn answers_while_held(server: &Server, endpoint: &Endpoint, path: &str) -> Vec<String> {
    let mut answers = Vec::new();
    std::thread::scope(|threads| {
        let held = threads.spawn(|| get(server, endpoint, "/hold"));
        std::thread::sleep(Duration::from_millis(100));
        while !held.is_finished() {
            answers.push(get(server, endpoint, path));
        }
    });
    answers
}

fn instances(server: &Server) -> usize {
    server
        .supervisor
        .memory()
        .iter()
        .map(|module| module.instances)
        .sum()
}

fn runs_no_more_than(server: &Server, most: usize) -> bool {
    let never_above = (0..50).all(|_| {
        std::thread::sleep(Duration::from_millis(5));
        instances(server) <= most
    });
    never_above && wait_until(|| instances(server) == most)
}

fn workers_of(answers: &[String]) -> BTreeSet<String> {
    answers
        .iter()
        .filter(|answer| answer.starts_with("worker "))
        .cloned()
        .collect()
}

#[test]
fn a_read_is_answered_by_another_instance_while_the_only_one_is_busy() {
    let server = Server::new("component-reads-busy", NetworkAction::Direct);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), ONE);
    get(&server, &endpoint, "/state");

    let answers = answers_while_held(&server, &endpoint, "/read?page=2");

    assert_eq!(workers_of(&answers).len(), 1, "{answers:?}");
    assert!(wait_until(|| instances(&server) == 2));
}

#[test]
fn a_read_goes_to_the_only_instance_while_it_is_free() {
    let server = Server::new("component-reads-free", NetworkAction::Direct);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), ONE);
    get(&server, &endpoint, "/state");

    let answered = wait_until(|| get(&server, &endpoint, "/read").starts_with("primary "));

    assert!(answered);
}

#[test]
fn a_route_no_module_names_as_a_read_waits_for_the_only_instance() {
    let server = Server::new("component-reads-other", NetworkAction::Direct);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), ONE);

    let answers = answers_while_held(&server, &endpoint, "/state");

    assert!(!answers.is_empty());
    assert!(
        answers.iter().all(|answer| answer.starts_with("primary ")),
        "{answers:?}"
    );
}

#[test]
fn a_post_to_a_read_route_waits_for_the_only_instance() {
    let server = Server::new("component-reads-post", NetworkAction::Direct);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), ONE);
    get(&server, &endpoint, "/state");

    let answer = std::thread::scope(|threads| {
        threads.spawn(|| get(&server, &endpoint, "/hold"));
        std::thread::sleep(Duration::from_millis(100));
        server
            .as_the_core(LIFECYCLE)
            .post_json(&endpoint.url("/read"), &serde_json::json!({}))
            .unwrap()
    });

    assert_eq!(answer.status, 405);
    assert!(runs_no_more_than(&server, 1));
}

#[test]
fn a_module_of_two_instances_never_runs_a_third_for_a_read() {
    let server = Server::new("component-reads-two", NetworkAction::Direct);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), TWO);
    get(&server, &endpoint, "/state");

    std::thread::scope(|threads| {
        threads.spawn(|| get(&server, &endpoint, "/hold"));
        threads.spawn(|| get(&server, &endpoint, "/hold"));
        std::thread::sleep(Duration::from_millis(100));
        get(&server, &endpoint, "/read");
    });

    assert!(runs_no_more_than(&server, 2));
}

#[test]
fn an_instance_that_only_read_is_dropped_once_idle() {
    let server = Server::new("component-reads-dropped", NetworkAction::Direct);
    server.supervisor.keep_idle_workers_for(READER_LIFETIME);
    let endpoint = server.started(LIFECYCLE, lifecycle_component(), ONE);
    get(&server, &endpoint, "/state");

    let first = workers_of(&answers_while_held(&server, &endpoint, "/read"));
    std::thread::sleep(READER_LIFETIME * 3);
    let second = workers_of(&answers_while_held(&server, &endpoint, "/read"));

    assert_eq!((first.len(), second.len()), (1, 1));
    assert!(first.is_disjoint(&second), "{first:?} {second:?}");
}
