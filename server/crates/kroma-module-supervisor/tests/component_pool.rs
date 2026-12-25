#![cfg(unix)]

use std::collections::BTreeSet;
use std::sync::Mutex;
use std::time::Duration;

use kroma_module_host::NetworkAction;
use kroma_module_supervisor::Endpoint;

mod component_support;

use component_support::wasm::guest_component;
use component_support::{DECLARES, GUEST, Server, wait_until};

const TWO_INSTANCES: &str = r#", "storage": {}, "component": { "instances": 2 }"#;
const THREE_INSTANCES: &str = r#", "storage": {}, "component": { "instances": 3 }"#;
const WORKER_LIFETIME: Duration = Duration::from_millis(200);
const PRIMARY_LIFETIME: Duration = Duration::from_secs(1);

fn instances_answering(server: &Server, endpoint: &Endpoint) -> BTreeSet<String> {
    let names = Mutex::new(BTreeSet::new());
    std::thread::scope(|threads| {
        for _ in 0..4 {
            threads.spawn(|| {
                for _ in 0..40 {
                    let name = server.get(endpoint, "/who").text();
                    names.lock().unwrap().insert(name);
                }
            });
        }
    });
    names.into_inner().unwrap()
}

#[test]
fn a_component_that_panics_is_reported_and_the_next_call_gets_a_fresh_one() {
    let server = Server::new("component-trap", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);

    let exploded = server.as_the_core(GUEST).get(&endpoint.url("/explode"));
    let after = server.get(&endpoint, "/echo");

    assert_ne!(exploded.map(|response| response.status).unwrap_or(500), 200);
    assert_eq!(after.text(), "still here");
    assert!(
        server
            .said
            .lock()
            .unwrap()
            .iter()
            .any(|line| line.contains("component stopped"))
    );
    assert!(server.supervisor.is_running(GUEST));
}

#[test]
fn a_call_its_caller_gave_up_on_keeps_the_only_instance_until_it_ends() {
    let server = Server::new("component-abandoned", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let before = server.get(&endpoint, "/who").text();

    let abandoned = server
        .as_the_core(GUEST)
        .max_time(1)
        .get(&endpoint.url("/slow"));
    let after = server.get(&endpoint, "/who").text();

    assert!(abandoned.is_err());
    assert_eq!(after, before);
}

#[test]
fn what_a_component_leaves_running_advances_between_calls() {
    let server = Server::new("component-tick", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    server.get(&endpoint, "/background");
    let count = || -> u32 { server.get(&endpoint, "/background/count").text().parse().unwrap() };
    let mut before = count();

    let advanced = wait_until(|| {
        std::thread::sleep(Duration::from_secs(1));
        let now = count();
        now - std::mem::replace(&mut before, now) > 3
    });

    assert!(advanced);
}

#[test]
fn the_instances_of_a_busy_component_never_outnumber_what_it_declares() {
    let server = Server::new("component-instances", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), TWO_INSTANCES);
    server.get(&endpoint, "/background");

    let names = instances_answering(&server, &endpoint);

    assert_eq!(names.len(), 2);
}

#[test]
fn an_idle_worker_is_dropped_after_its_lifetime_while_another_instance_keeps_running() {
    let server = Server::new("component-worker-dropped", NetworkAction::Direct);
    server.supervisor.keep_idle_workers_for(WORKER_LIFETIME);
    let endpoint = server.started(GUEST, guest_component(), THREE_INSTANCES);
    server.get(&endpoint, "/background");
    let before = instances_answering(&server, &endpoint);

    let mut after = BTreeSet::new();
    let replaced = wait_until(|| {
        std::thread::sleep(WORKER_LIFETIME * 5);
        after = instances_answering(&server, &endpoint);
        !after.is_subset(&before)
    });

    assert!(replaced, "{before:?} {after:?}");
    assert!(!after.is_disjoint(&before), "{before:?} {after:?}");
}

#[test]
fn a_worker_used_within_its_lifetime_is_kept() {
    let server = Server::new("component-worker-kept", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), TWO_INSTANCES);
    server.get(&endpoint, "/background");
    let before = instances_answering(&server, &endpoint);

    let after = instances_answering(&server, &endpoint);

    assert_eq!(after, before);
}

fn dropped_once_idle(server: &Server) -> bool {
    let mut empty = 0;
    wait_until(|| {
        let kept: usize = server.supervisor.memory().iter().map(|module| module.instances).sum();
        empty = if kept == 0 { empty + 1 } else { 0 };
        empty == 3
    })
}

fn primary_once_quiet(server: &Server, threshold: usize, declares: &str) -> (Endpoint, String) {
    server.supervisor.keep_idle_workers_for(WORKER_LIFETIME / 2);
    server.supervisor.keep_idle_primaries_for(PRIMARY_LIFETIME, threshold);
    let endpoint = server.started(GUEST, guest_component(), declares);
    server.get(&endpoint, "/who");
    std::thread::sleep(WORKER_LIFETIME * 2);
    let primary = server.get(&endpoint, "/who").text();
    (endpoint, primary)
}

#[test]
fn the_idle_primary_of_a_module_running_more_than_one_instance_is_dropped_and_the_next_call_starts_another() {
    let server = Server::new("component-primary-dropped", NetworkAction::Direct);
    let (endpoint, before) = primary_once_quiet(&server, 1, TWO_INSTANCES);

    let dropped = dropped_once_idle(&server);
    let after = server.get(&endpoint, "/who").text();

    assert!(dropped);
    assert_ne!(after, before);
}

#[test]
fn a_primary_started_again_after_a_drop_is_dropped_again_once_idle() {
    let server = Server::new("component-primary-dropped-twice", NetworkAction::Direct);
    let (endpoint, first) = primary_once_quiet(&server, 1, TWO_INSTANCES);
    let dropped = dropped_once_idle(&server);
    let second = server.get(&endpoint, "/who").text();

    let dropped_again = dropped_once_idle(&server);
    let third = server.get(&endpoint, "/who").text();

    assert!(dropped && dropped_again);
    assert_ne!(second, first);
    assert_ne!(third, second);
}

#[test]
fn an_instance_that_took_a_while_to_answer_is_still_dropped_once_idle() {
    let server = Server::new("component-slow-dropped", NetworkAction::Direct);
    let (endpoint, _) = primary_once_quiet(&server, 1, TWO_INSTANCES);
    server.get(&endpoint, "/slow");

    let dropped = dropped_once_idle(&server);

    assert!(dropped, "{:?}", server.supervisor.memory());
}

#[test]
fn the_primary_of_a_module_running_one_instance_stays_however_long_it_waits() {
    let server = Server::new("component-primary-kept", NetworkAction::Direct);
    let (endpoint, before) = primary_once_quiet(&server, 1, DECLARES);
    std::thread::sleep(PRIMARY_LIFETIME * 3);

    let after = server.get(&endpoint, "/who").text();

    assert_eq!(after, before);
}

#[test]
fn a_primary_holding_less_than_the_threshold_stays() {
    let server = Server::new("component-primary-small", NetworkAction::Direct);
    let (endpoint, before) = primary_once_quiet(&server, usize::MAX, TWO_INSTANCES);
    std::thread::sleep(PRIMARY_LIFETIME * 3);

    let after = server.get(&endpoint, "/who").text();

    assert_eq!(after, before);
}

#[test]
fn a_running_module_reports_the_memory_its_waiting_instances_hold() {
    let server = Server::new("component-memory", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    server.get(&endpoint, "/echo");

    let reported = wait_until(|| {
        server
            .supervisor
            .memory()
            .iter()
            .any(|module| module.id == GUEST && module.instances == 1 && module.bytes > 0)
    });

    assert!(reported, "{:?}", server.supervisor.memory());
}
