#![cfg(unix)]

use std::path::Path;
use std::sync::Arc;

use kroma_module_host::NetworkAction;
use kroma_module_supervisor::{MODULE_COMPONENT, Source};

mod component_support;
mod install_support;

use component_support::wasm::{guest_component, lifecycle_component, relaxed_component};
use component_support::{DECLARES, FIRST_PARTY, GUEST, STORES, Server, place_component, seed_core};

const HOST_FILES: [&str; 5] = ["module.json", "origin.json", MODULE_COMPONENT, "module.cwasm", "module.stamp"];

fn ask(server: &Server, how: &str, path: &Path) -> String {
    let endpoint = server.supervisor.endpoint_of(GUEST).unwrap();
    server
        .get(&endpoint, &format!("/{how}?{}", path.display()))
        .text()
}

#[test]
fn a_module_holding_its_own_folder_reaches_none_of_what_the_host_installed() {
    let server = Server::new("component-installed-apart", NetworkAction::Direct);
    seed_core(&server);
    let endpoint = server.started(GUEST, guest_component(), STORES);
    let installed = server.installed_dir(GUEST);
    let before: Vec<Vec<u8>> = HOST_FILES
        .iter()
        .map(|name| std::fs::read(installed.join(name)).unwrap())
        .collect();

    let kept = server.get(&endpoint, "/keep").text();
    let reached: Vec<String> = HOST_FILES
        .iter()
        .flat_map(|name| ["read", "write"].map(|how| ask(&server, how, &installed.join(name))))
        .collect();

    assert_eq!(kept, r#"Ok("kept")"#);
    assert!(reached.iter().all(|answer| answer.starts_with("Err(")), "{reached:?}");
    let after: Vec<Vec<u8>> = HOST_FILES
        .iter()
        .map(|name| std::fs::read(installed.join(name)).unwrap())
        .collect();
    assert_eq!(before, after);
}

#[test]
fn a_component_built_against_another_interface_does_not_start_and_says_which() {
    let server = Server::new("component-installed-interface", NetworkAction::Direct);
    let installed = server.installed(GUEST, DECLARES, FIRST_PARTY);
    place_component(
        &installed,
        &install_support::component_importing("kroma:module/net@9.0.0"),
        FIRST_PARTY,
    );

    let refused = server.supervisor.spawn(GUEST).unwrap_err().to_string();

    assert_eq!(
        refused,
        format!(
            "'{GUEST}' was built against module interface 9.0.0 (this server implements {})",
            kroma_module_manifest::HOST_INTERFACE
        )
    );
    assert!(!server.supervisor.is_running(GUEST));
}

#[test]
fn a_component_changed_after_its_install_does_not_start() {
    let server = Server::new("component-installed-changed", NetworkAction::Direct);
    let installed = server.installed(GUEST, DECLARES, FIRST_PARTY);
    place_component(&installed, guest_component(), FIRST_PARTY);
    let mut changed = guest_component().to_vec();
    changed.extend_from_slice(b"\0");
    std::fs::write(installed.join(MODULE_COMPONENT), changed).unwrap();

    let refused = server.supervisor.spawn(GUEST).unwrap_err().to_string();

    assert!(
        refused.contains("does not match the sha256 recorded when it was installed"),
        "{refused}"
    );
    assert!(!server.supervisor.is_running(GUEST));
}

#[test]
fn a_compiled_copy_changed_after_it_was_kept_is_compiled_again() {
    let server = Server::new("component-installed-copy", NetworkAction::Direct);
    server.started(GUEST, guest_component(), DECLARES);
    server.supervisor.stop(GUEST);
    let copy = server.installed_dir(GUEST).join("module.cwasm");
    let mut changed = std::fs::read(&copy).unwrap();
    let last = changed.len() - 1;
    changed[last] ^= 0xff;
    let replacement = copy.with_extension("cwasm.new");
    std::fs::write(&replacement, changed).unwrap();
    std::fs::rename(&replacement, &copy).unwrap();

    let endpoint = server.supervisor.spawn(GUEST).unwrap();
    let answered = server.get(&endpoint, "/echo");

    assert_eq!(answered.text(), "still here");
    let said = server.said.lock().unwrap();
    assert!(
        said.iter().any(|line| line.contains("is not the one recorded beside it")),
        "{said:?}"
    );
    assert!(!said.iter().any(|line| line.contains("from its compiled copy")), "{said:?}");
}

fn install_guest_from(server: &Server, component: &[u8], source: Source<'_>) {
    let manifest = install_support::current(&format!(
        r#""id": "{GUEST}", "name": "Stub", "version": "1.0.0" {DECLARES}"#
    ));
    let bundle = install_support::tar_with_component(&manifest, component);
    server.supervisor.install(&bundle, None, source).unwrap();
}

fn install_guest(server: &Server, component: &[u8]) {
    install_guest_from(server, component, install_support::uploaded());
}

fn install_guest_from_dev(server: &Server, component: &[u8]) {
    install_guest_from(server, component, install_support::uploaded_by_dev());
}

fn starts(server: &Server) -> Vec<String> {
    let said = server.said.lock().unwrap();
    said.iter()
        .filter(|line| line.contains("contained:"))
        .cloned()
        .collect()
}

fn compiles(server: &Server) -> Vec<String> {
    let said = server.said.lock().unwrap();
    said.iter()
        .filter(|line| line.contains(" compiled ") && !line.contains("from its compiled copy"))
        .cloned()
        .collect()
}

#[test]
fn an_update_leaves_a_module_its_operator_turned_off_stopped() {
    let server = Server::new("component-installed-off", NetworkAction::Direct);
    server.supervisor.start_installs_when(Arc::new(|id: &str| id != GUEST));
    install_guest(&server, guest_component());

    install_guest(&server, guest_component());

    assert!(!server.supervisor.is_running(GUEST));
    assert!(starts(&server).is_empty());
}

#[test]
fn an_update_starts_a_module_its_operator_turned_on() {
    let server = Server::new("component-installed-on", NetworkAction::Direct);
    server.supervisor.start_installs_when(Arc::new(|id: &str| id == GUEST));

    install_guest(&server, guest_component());

    assert!(server.supervisor.is_running(GUEST));
}

#[test]
fn a_bundle_installed_again_with_the_same_component_starts_from_its_compiled_copy() {
    let server = Server::new("component-installed-again", NetworkAction::Direct);

    install_guest(&server, guest_component());
    install_guest(&server, guest_component());
    let endpoint = server.supervisor.endpoint_of(GUEST).unwrap();

    assert_eq!(server.get(&endpoint, "/echo").text(), "still here");
    let started = starts(&server);
    assert_eq!(started.len(), 2, "{started:?}");
    assert!(started[1].contains("from its compiled copy"), "{started:?}");
}

#[test]
fn a_bundle_installed_with_another_component_compiles_it() {
    let server = Server::new("component-installed-other", NetworkAction::Direct);

    install_guest(&server, guest_component());
    install_guest(&server, lifecycle_component());

    assert_eq!(starts(&server).len(), 2);
    let compiled = compiles(&server);
    assert_eq!(compiled.len(), 2, "{compiled:?}");
}

#[test]
fn a_dev_install_compiles_its_component_quickly_and_serves_it() {
    let server = Server::new("component-installed-dev", NetworkAction::Direct);

    install_guest_from_dev(&server, guest_component());
    let endpoint = server.supervisor.endpoint_of(GUEST).unwrap();

    assert_eq!(server.get(&endpoint, "/echo").text(), "still here");
    let started = starts(&server);
    assert!(started[0].contains("compiled quickly for kroma dev"), "{started:?}");
}

#[test]
fn an_install_after_a_dev_install_of_the_same_component_compiles_it_again() {
    let server = Server::new("component-installed-after-dev", NetworkAction::Direct);
    install_guest_from_dev(&server, guest_component());

    install_guest(&server, guest_component());

    assert_eq!(starts(&server).len(), 2);
    let compiled = compiles(&server);
    assert_eq!(compiled.len(), 2, "{compiled:?}");
    assert!(compiled[1].contains("is compiled in"), "{compiled:?}");
}

#[test]
fn a_dev_install_after_an_install_of_the_same_component_compiles_it_again() {
    let server = Server::new("component-installed-dev-after", NetworkAction::Direct);
    install_guest(&server, guest_component());

    install_guest_from_dev(&server, guest_component());

    assert_eq!(starts(&server).len(), 2);
    let compiled = compiles(&server);
    assert_eq!(compiled.len(), 2, "{compiled:?}");
    assert!(compiled[1].contains("compiled quickly for kroma dev"), "{compiled:?}");
}

#[test]
fn a_dev_install_of_the_same_component_again_starts_from_its_compiled_copy() {
    let server = Server::new("component-installed-dev-again", NetworkAction::Direct);
    install_guest_from_dev(&server, guest_component());

    install_guest_from_dev(&server, guest_component());

    let started = starts(&server);
    assert_eq!(started.len(), 2, "{started:?}");
    assert!(started[1].contains("from its compiled copy"), "{started:?}");
}

#[test]
fn a_dev_install_started_again_runs_from_its_compiled_copy() {
    let server = Server::new("component-installed-dev-restart", NetworkAction::Direct);
    install_guest_from_dev(&server, guest_component());
    server.supervisor.stop(GUEST);

    server.supervisor.spawn(GUEST).unwrap();

    let started = starts(&server);
    assert_eq!(started.len(), 2, "{started:?}");
    assert!(started[1].contains("from its compiled copy"), "{started:?}");
}

#[test]
fn a_dev_install_the_quick_compiler_refuses_is_compiled_optimised_and_served() {
    let server = Server::new("component-installed-dev-refused", NetworkAction::Direct);

    install_guest_from_dev(&server, relaxed_component());
    let endpoint = server.supervisor.endpoint_of(GUEST).unwrap();

    assert_eq!(server.get(&endpoint, "/echo").text(), "still here 2");
    let said = server.said.lock().unwrap();
    assert!(said.iter().any(|line| line.contains("WARN not compiled quickly")), "{said:?}");
    assert!(said.iter().any(|line| line.contains("a WebAssembly component, compiled in")), "{said:?}");
}

#[test]
fn a_module_installed_before_the_host_kept_its_files_apart_starts_with_its_database() {
    let server = Server::laid_out("component-installed-moved", |data_dir| {
        let old = data_dir.join("modules").join(GUEST);
        std::fs::create_dir_all(&old).unwrap();
        std::fs::write(
            old.join("module.json"),
            format!(
                r#"{{ "schemaVersion": {}, "id": "{GUEST}", "name": "Stub", "version": "1.0.0" {STORES} }}"#,
                kroma_module_manifest::MODULE_SCHEMA_VERSION
            ),
        )
        .unwrap();
        std::fs::write(old.join("origin.json"), FIRST_PARTY).unwrap();
        std::fs::write(old.join(MODULE_COMPONENT), guest_component()).unwrap();
        rusqlite::Connection::open(old.join("module.sqlite"))
            .unwrap()
            .execute_batch(
                "CREATE TABLE mine (id INTEGER PRIMARY KEY, name TEXT);
                 INSERT INTO mine (name) VALUES ('before'), ('the move');",
            )
            .unwrap();
    });
    seed_core(&server);

    let endpoint = server.supervisor.spawn(GUEST).unwrap();
    let counted = server.get(&endpoint, "/own").text();

    assert_eq!(counted, "Ok(3)");
    assert!(server.supervisor.origin(GUEST).official);
    assert!(!server.own_dir(GUEST).join("module.json").exists());
    assert!(!server.own_dir(GUEST).join("module.sqlite").exists());
    assert!(server.databases_dir(GUEST).join("module.sqlite").is_file());
}
