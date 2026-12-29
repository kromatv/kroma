#![cfg(unix)]

use std::io::Read;
use std::os::unix::net::UnixStream;
use std::sync::atomic::{AtomicBool, Ordering};

use kroma_module_host::NetworkAction;

mod component_support;

use component_support::wasm::{guest_component, lifecycle_component};
use component_support::{DECLARES, FIRST_PARTY, GUEST, Server, place_component};

const LIFECYCLE: &str = "tv.example.lifecycle";
const STORES: &str = r#", "storage": {}"#;

fn compiled_and_stopped(tag: &str) -> Server {
    let server = Server::new(tag, NetworkAction::Direct);
    server.started(GUEST, guest_component(), DECLARES);
    server.supervisor.stop(GUEST);
    record_as_an_install_does(&server);
    server
}

fn record_as_an_install_does(server: &Server) {
    let dir = server.installed_dir(GUEST);
    let component = std::fs::metadata(dir.join("module.wasm")).unwrap();
    let origin = dir.join("origin.json");
    let mut recorded: serde_json::Value =
        serde_json::from_slice(&std::fs::read(&origin).unwrap()).unwrap();
    recorded["bin"] = serde_json::json!({
        "size": component.len(),
        "mtime": kroma_primitives::changed_secs(&component),
    });
    std::fs::write(origin, recorded.to_string()).unwrap();
}

fn said(server: &Server, words: &str) -> usize {
    let lines = server.said.lock().unwrap();
    lines.iter().filter(|line| line.contains(words)).count()
}

#[test]
fn a_call_made_before_a_compiled_module_is_up_waits_for_it_and_is_answered() {
    let server = compiled_and_stopped("component-boot-waits");
    server.supervisor.expect_enabled(&|_| true);
    let expected = server.supervisor.endpoint_of(GUEST).unwrap();

    let answered = std::thread::scope(|threads| {
        let call = threads.spawn(|| server.get(&expected, "/echo").text());
        server.supervisor.spawn_enabled(&|_| true);
        call.join().unwrap()
    });

    assert_eq!(answered, "still here");
    assert_eq!(server.supervisor.endpoint_of(GUEST), Some(expected));
    assert_eq!(said(&server, "from its compiled copy"), 1);
}

#[test]
fn a_module_to_compile_first_lets_its_callers_go_before_it_is_compiled() {
    let server = Server::new("component-boot-compiles", NetworkAction::Direct);
    let installed = server.installed(LIFECYCLE, STORES, FIRST_PARTY);
    place_component(&installed, lifecycle_component(), FIRST_PARTY);
    server.supervisor.expect_enabled(&|_| true);
    let expected = server.supervisor.endpoint_of(LIFECYCLE).unwrap();
    let waiting = UnixStream::connect(&expected.socket).unwrap();

    server.supervisor.spawn_enabled(&|_| true);
    let answered = (&waiting).read(&mut [0; 1]).unwrap_or_default();

    assert_eq!(answered, 0);
    assert!(server.supervisor.is_running(LIFECYCLE));
}

#[test]
fn a_folder_that_holds_no_module_is_not_expected_for_long() {
    let server = Server::new("component-boot-no-module", NetworkAction::Direct);
    std::fs::create_dir_all(server.installed_dir("tv.example.empty")).unwrap();

    server.supervisor.expect_enabled(&|_| true);
    server.supervisor.spawn_enabled(&|_| true);

    assert!(server.supervisor.endpoint_of("tv.example.empty").is_none());
}

#[test]
fn a_module_its_operator_turned_off_is_neither_expected_nor_started() {
    let server = compiled_and_stopped("component-boot-off");

    server.supervisor.expect_enabled(&|id| id != GUEST);
    let expected = server.supervisor.endpoint_of(GUEST);
    server.supervisor.spawn_enabled(&|id| id != GUEST);

    assert!(expected.is_none());
    assert!(!server.supervisor.is_running(GUEST));
    assert_eq!(said(&server, "contained:"), 1);
}

#[test]
fn a_module_turned_off_before_its_turn_came_is_not_started_and_lets_its_callers_go() {
    let server = compiled_and_stopped("component-boot-turned-off");
    server.supervisor.expect_enabled(&|_| true);
    let expected = server.supervisor.endpoint_of(GUEST).unwrap();
    let asked_before = AtomicBool::new(false);
    let enabled = |_: &str| !asked_before.swap(true, Ordering::SeqCst);

    let refused = std::thread::scope(|threads| {
        let call = threads.spawn(|| {
            server.as_the_core(GUEST).get(&expected.url("/echo")).is_err()
        });
        server.supervisor.spawn_enabled(&enabled);
        call.join().unwrap()
    });

    assert!(refused);
    assert!(!server.supervisor.is_running(GUEST));
    assert_eq!(said(&server, "contained:"), 1);
}

#[test]
fn a_module_turned_off_while_it_started_ends_stopped() {
    let server = compiled_and_stopped("component-boot-stopped");
    let enabled = |id: &str| said(&server, "contained:") < 2 && id == GUEST;

    server.supervisor.spawn_enabled(&enabled);

    assert_eq!(said(&server, "contained:"), 2);
    assert!(!server.supervisor.is_running(GUEST));
}

#[test]
fn a_module_that_does_not_start_lets_its_callers_go_and_says_why() {
    let server = compiled_and_stopped("component-boot-refused");
    server.supervisor.expect_enabled(&|_| true);
    let expected = server.supervisor.endpoint_of(GUEST).unwrap();
    std::fs::remove_file(server.installed_dir(GUEST).join("module.wasm")).unwrap();
    std::fs::write(server.installed_dir(GUEST).join("module.wasm"), b"another").unwrap();

    let refused = std::thread::scope(|threads| {
        let call = threads.spawn(|| {
            server.as_the_core(GUEST).get(&expected.url("/echo")).is_err()
        });
        server.supervisor.spawn_enabled(&|_| true);
        call.join().unwrap()
    });

    assert!(refused);
    assert!(server.supervisor.endpoint_of(GUEST).is_none());
    assert_eq!(said(&server, "ERROR module did not start: "), 1);
}

#[test]
fn a_module_asked_to_start_twice_at_once_starts_once() {
    let server = compiled_and_stopped("component-boot-twice");

    let endpoints = std::thread::scope(|threads| {
        let asked = [(); 2].map(|()| threads.spawn(|| server.supervisor.spawn(GUEST).unwrap()));
        asked.map(|start| start.join().unwrap())
    });

    assert_eq!(endpoints[0], endpoints[1]);
    assert_eq!(said(&server, "contained:"), 2);
}

#[test]
fn a_server_that_stops_starts_no_module_after_it() {
    let server = compiled_and_stopped("component-boot-closing");
    server.supervisor.expect_enabled(&|_| true);

    server.supervisor.stop_all();
    server.supervisor.spawn_enabled(&|_| true);
    let refused = server.supervisor.spawn(GUEST).unwrap_err().to_string();

    assert!(server.supervisor.is_closing());
    assert!(!server.supervisor.is_running(GUEST));
    assert_eq!(refused, "the server is stopping");
}

#[test]
fn a_component_replaced_by_hand_does_not_start_from_the_copy_of_the_one_before() {
    let server = compiled_and_stopped("component-boot-replaced");
    std::fs::write(
        server.installed_dir(GUEST).join("module.wasm"),
        lifecycle_component(),
    )
    .unwrap();

    let refused = server.supervisor.spawn(GUEST).unwrap_err().to_string();

    assert!(refused.contains("install it again"), "{refused}");
}
