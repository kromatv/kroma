#![cfg(unix)]

use std::sync::atomic::{AtomicBool, Ordering};

use kroma_module_host::NetworkAction;

mod component_support;
mod install_support;

use component_support::wasm::{guest_component, lifecycle_component};
use component_support::{Server, DECLARES, GUEST};

const CALLERS: usize = 4;
const COMPILED: &str = "contained: a WebAssembly component, compiled";
const FROM_ITS_COPY: &str = "ready from its compiled copy";

fn install(server: &Server, version: &str, component: &[u8]) -> Result<(), String> {
    let manifest = install_support::current(&format!(
        r#""id": "{GUEST}", "name": "Guest", "version": "{version}" {DECLARES}"#
    ));
    let bundle = install_support::tar_with_component(&manifest, component);
    server
        .supervisor
        .install(&bundle, None, install_support::uploaded())
        .map(drop)
        .map_err(|error| format!("{error:#}"))
}

fn running(tag: &str) -> Server {
    let server = Server::new(tag, NetworkAction::Direct);
    install(&server, "1.0.0", guest_component()).unwrap();
    server
}

fn echoed(server: &Server) -> Result<String, String> {
    let endpoint = server.supervisor.endpoint_of(GUEST).ok_or("not running")?;
    let response = server
        .as_the_core(GUEST)
        .get(&endpoint.url("/echo"))
        .map_err(|error| format!("{error:#}"))?;
    Ok(response.text())
}

fn said(server: &Server, words: &str) -> usize {
    let lines = server.said.lock().unwrap();
    lines.iter().filter(|line| line.contains(words)).count()
}

fn another_guest() -> Vec<u8> {
    let mut component = guest_component().to_vec();
    component.extend_from_slice(&[0, 6, 4, b'n', b'o', b't', b'e', 0]);
    component
}

#[test]
fn every_call_made_during_an_update_is_answered() {
    let server = running("component-update-answers");
    let updated = AtomicBool::new(false);

    let answers = std::thread::scope(|threads| {
        let calling = [(); CALLERS].map(|()| {
            threads.spawn(|| {
                let mut answers = Vec::new();
                while !updated.load(Ordering::SeqCst) {
                    answers.push(echoed(&server));
                }
                answers
            })
        });
        let update = install(&server, "2.0.0", &another_guest());
        updated.store(true, Ordering::SeqCst);
        update.unwrap();
        calling.map(|caller| caller.join().unwrap()).concat()
    });

    let failed: Vec<_> = answers
        .iter()
        .filter(|answer| answer.as_deref() != Ok("still here"))
        .collect();
    assert!(answers.len() > CALLERS, "{} calls", answers.len());
    assert!(failed.is_empty(), "{failed:?}");
}

#[test]
fn an_update_is_compiled_before_the_version_that_runs_is_stopped() {
    let server = running("component-update-compiled-first");

    install(&server, "2.0.0", &another_guest()).unwrap();

    assert_eq!(said(&server, COMPILED), 1);
    assert_eq!(said(&server, "the next version of this module is compiled in"), 1);
    assert_eq!(said(&server, FROM_ITS_COPY), 1);
    assert_eq!(echoed(&server).as_deref(), Ok("still here"));
}

#[test]
fn an_update_that_does_not_compile_leaves_the_version_that_runs_alone() {
    let server = running("component-update-refused");
    let links_nothing_here = install_support::component_importing("acme:unknown/thing@1.0.0");

    let refused = install(&server, "2.0.0", &links_nothing_here).unwrap_err();

    assert!(refused.starts_with(&format!("compile '{GUEST}': ")), "{refused}");
    assert_eq!(server.supervisor.installed_manifests()[0].version, "1.0.0");
    assert_eq!(said(&server, "stopping the module"), 0);
    assert_eq!(echoed(&server).as_deref(), Ok("still here"));
}

#[test]
fn an_update_of_a_stopped_module_is_compiled_by_its_next_start() {
    let server = running("component-update-stopped");
    server.supervisor.stop(GUEST);
    server
        .supervisor
        .start_installs_when(std::sync::Arc::new(|_: &str| false));

    install(&server, "2.0.0", lifecycle_component()).unwrap();

    assert!(!server.installed_dir(GUEST).join("module.cwasm").exists());
    assert!(!server.supervisor.is_running(GUEST));
}
