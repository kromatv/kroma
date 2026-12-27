#![cfg(unix)]

use std::path::PathBuf;
use std::sync::Arc;

use kroma_module_host::NetworkAction;

mod component_support;
mod install_support;

use component_support::wasm::{guest_component, lifecycle_component};
use component_support::Server;
use kroma_module_supervisor::Source;

const ID: &str = "tv.example.lifecycle";
const STORES: &str = r#", "storage": {}"#;
const NO_STORAGE: &str = "";

fn bundle(version: &str, declares: &str, component: &[u8]) -> Vec<u8> {
    let manifest = install_support::current(&format!(
        r#""id": "{ID}", "name": "Stub", "version": "{version}" {declares}"#
    ));
    install_support::tar_with_component(&manifest, component)
}

fn install(server: &Server, version: &str, declares: &str, component: &[u8]) -> Result<(), String> {
    install_from(server, &bundle(version, declares, component), install_support::uploaded())
}

fn install_from(server: &Server, bundle: &[u8], source: Source<'_>) -> Result<(), String> {
    server
        .supervisor
        .install(bundle, None, source)
        .map(drop)
        .map_err(|error| format!("{error:#}"))
}

fn installed_version(server: &Server) -> String {
    let manifests = server.supervisor.installed_manifests();
    assert_eq!(manifests.len(), 1, "{manifests:?}");
    manifests[0].version.clone()
}

fn answered(server: &Server, path: &str) -> String {
    let endpoint = server.supervisor.endpoint_of(ID).unwrap();
    server.as_the_core(ID).get(&endpoint.url(path)).unwrap().text()
}

fn left_beside(server: &Server) -> Vec<String> {
    let installed = server.installed_dir(ID);
    std::fs::read_dir(installed.parent().unwrap())
        .unwrap()
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect()
}

fn store(server: &Server) -> PathBuf {
    server.databases_dir(ID).join("module.sqlite")
}

fn holding_a_row_that_breaks_the_update(server: &Server) {
    std::fs::create_dir_all(server.databases_dir(ID)).unwrap();
    rusqlite::Connection::open(store(server))
        .unwrap()
        .execute_batch(
            "CREATE TABLE enabled (at INTEGER NOT NULL); INSERT INTO enabled VALUES (-1); PRAGMA user_version = 1;",
        )
        .unwrap();
}

fn schema(server: &Server) -> u32 {
    kroma_sqlite::version_of(&store(server)).unwrap().unwrap()
}

#[test]
fn an_update_that_does_not_start_puts_the_version_it_replaced_back() {
    let server = Server::new("component-back", NetworkAction::Direct);
    install(&server, "1.0.0", STORES, lifecycle_component()).unwrap();

    let updated = install(&server, "2.0.0", NO_STORAGE, lifecycle_component());

    assert_eq!(
        updated.unwrap_err(),
        format!(
            "'{ID}' did not start: it declares a schema, and its manifest declares no storage. Version 1.0.0 is back"
        )
    );
    assert_eq!(installed_version(&server), "1.0.0");
    assert!(answered(&server, "/state").starts_with("primary enabled"));
    assert_eq!(left_beside(&server), [ID]);
}

#[test]
fn an_update_that_starts_leaves_nothing_of_the_version_it_replaced() {
    let server = Server::new("component-back-none", NetworkAction::Direct);
    install(&server, "1.0.0", STORES, lifecycle_component()).unwrap();

    install(&server, "2.0.0", STORES, lifecycle_component()).unwrap();

    assert_eq!(installed_version(&server), "2.0.0");
    assert_eq!(left_beside(&server), [ID]);
}

#[test]
fn a_database_an_update_that_did_not_start_had_upgraded_goes_back_with_the_module() {
    let server = Server::new("component-back-database", NetworkAction::Direct);
    install(&server, "1.0.0", STORES, guest_component()).unwrap();
    holding_a_row_that_breaks_the_update(&server);

    let updated = install(&server, "2.0.0", STORES, lifecycle_component());

    assert!(updated.unwrap_err().ends_with("Version 1.0.0 is back"));
    assert_eq!(installed_version(&server), "1.0.0");
    assert_eq!(answered(&server, "/echo"), "still here");
    assert_eq!(schema(&server), 1);
}

#[test]
fn an_update_that_cannot_copy_the_database_first_leaves_it_as_it_was() {
    let server = Server::new("component-back-no-copy", NetworkAction::Direct);
    install(&server, "1.0.0", STORES, guest_component()).unwrap();
    holding_a_row_that_breaks_the_update(&server);
    std::fs::create_dir_all(store(&server).with_file_name("module.sqlite.pre-v1")).unwrap();

    let updated = install(&server, "2.0.0", STORES, lifecycle_component());

    let refused = updated.unwrap_err();
    assert!(refused.contains("was left at version 1"), "{refused}");
    assert!(refused.ends_with("Version 1.0.0 is back"), "{refused}");
    assert_eq!(installed_version(&server), "1.0.0");
    assert_eq!(schema(&server), 1);
}

#[test]
fn a_dev_upload_that_does_not_start_stays_to_be_looked_at() {
    let server = Server::new("component-back-dev", NetworkAction::Direct);
    install(&server, "1.0.0", STORES, lifecycle_component()).unwrap();
    let broken = bundle("2.0.0", NO_STORAGE, lifecycle_component());

    let updated = install_from(&server, &broken, install_support::uploaded_by_dev());

    assert_eq!(updated, Ok(()));
    assert_eq!(installed_version(&server), "2.0.0");
    assert_eq!(left_beside(&server), [ID]);
}

#[test]
fn an_update_of_a_module_its_operator_turned_off_is_kept_without_starting_it() {
    let server = Server::new("component-back-off", NetworkAction::Direct);
    server.supervisor.start_installs_when(Arc::new(|_: &str| false));
    install(&server, "1.0.0", STORES, lifecycle_component()).unwrap();

    install(&server, "2.0.0", NO_STORAGE, lifecycle_component()).unwrap();

    assert_eq!(installed_version(&server), "2.0.0");
    assert_eq!(left_beside(&server), [ID]);
}
