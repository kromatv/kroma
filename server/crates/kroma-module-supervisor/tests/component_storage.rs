#![cfg(unix)]

use kroma_module_host::NetworkAction;

mod component_support;

use component_support::wasm::guest_component;
use component_support::{DECLARES, GUEST, STORES, Server, THIRD_PARTY, place_component, seed_core};

const NO_STORAGE: &str =
    r#", "permissions": { "net": { "connect": [{ "purpose": "probe", "to": ["lan"] }] } }"#;
const READS_SESSIONS: &str = r#", "storage": { "core": { "read": ["sessions"] } }"#;
const ADOPTS: &str = r#", "storage": { "adopt": ["indexers"] }"#;
const WRITES_THE_ADDRESS: &str = r#", "storage": {}, "settings": { "write": ["remoteUrl"] }"#;
const BUILT_BY_KROMA_DEV: &str = r#"{"kind":"upload","installedAt":0,"dev":true}"#;

fn holding_a_legacy_table(tag: &str) -> Server {
    let server = Server::new(tag, NetworkAction::Direct);
    server
        .core_database()
        .execute_batch(
            "CREATE TABLE indexers (id TEXT, api_key TEXT); INSERT INTO indexers VALUES ('x', 'key');",
        )
        .unwrap();
    server
}

fn core_holds_indexers(server: &Server) -> bool {
    server
        .core_database()
        .query_row(
            "SELECT count(*) FROM sqlite_master WHERE type = 'table' AND name = 'indexers'",
            [],
            |row| row.get::<_, i64>(0),
        )
        .unwrap()
        == 1
}

#[test]
fn a_component_cannot_reach_a_file_of_the_machine() {
    let server = Server::new("component-file", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);

    let read = server.get(&endpoint, "/file");

    assert!(read.text().starts_with("Err("), "{}", read.text());
}

#[test]
fn a_component_keeps_rows_in_its_own_database_across_calls() {
    let server = Server::new("component-own-db", NetworkAction::Direct);
    seed_core(&server);
    let endpoint = server.started(GUEST, guest_component(), STORES);

    let first = server.get(&endpoint, "/own");
    let second = server.get(&endpoint, "/own");

    assert_eq!(first.text(), "Ok(1)");
    assert_eq!(second.text(), "Ok(2)");
    assert!(server.databases_dir(GUEST).join("module.sqlite").is_file());
    assert!(!server.own_dir(GUEST).join("module.sqlite").exists());
}

#[test]
fn a_component_reads_the_core_tables_it_declares_and_no_other() {
    let server = Server::new("component-core-db", NetworkAction::Direct);
    seed_core(&server);
    let endpoint = server.started(GUEST, guest_component(), STORES);

    let granted = server.get(&endpoint, "/core/granted");
    let secret = server.get(&endpoint, "/core/secret");

    assert_eq!(granted.text(), "rows 2");
    assert!(secret.text().starts_with("refused"), "{}", secret.text());
}

#[test]
fn a_component_that_declares_no_storage_has_no_database() {
    let server = Server::new("component-no-db", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), NO_STORAGE);

    let own = server.get(&endpoint, "/own");

    assert!(
        own.status >= 500 || own.text().starts_with("Err"),
        "{}",
        own.text()
    );
}

#[test]
fn a_component_writes_in_its_own_folder() {
    let server = Server::new("component-own-folder", NetworkAction::Direct);
    seed_core(&server);
    let endpoint = server.started(GUEST, guest_component(), STORES);

    let kept = server.get(&endpoint, "/keep");

    assert_eq!(kept.text(), "Ok(\"kept\")");
}

#[test]
fn a_third_party_component_that_declares_sessions_does_not_start() {
    let server = Server::new("component-third-party-sessions", NetworkAction::Direct);
    let module = server.installed(GUEST, READS_SESSIONS, THIRD_PARTY);
    place_component(&module, guest_component(), THIRD_PARTY);

    let started = server.supervisor.spawn(GUEST);

    let refused = started.unwrap_err().to_string();
    assert!(refused.contains("sessions"), "{refused}");
    assert!(!server.supervisor.is_running(GUEST));
}

#[test]
fn a_first_party_component_takes_the_table_it_adopts_out_of_the_core_database() {
    let server = holding_a_legacy_table("component-adopt-first-party");

    server.started(GUEST, guest_component(), ADOPTS);

    assert!(!core_holds_indexers(&server));
}

#[test]
fn a_third_party_component_leaves_the_table_it_adopts_in_the_core_database() {
    let server = holding_a_legacy_table("component-adopt-third-party");

    server.started_from(GUEST, guest_component(), ADOPTS, THIRD_PARTY);

    assert!(core_holds_indexers(&server));
}

#[test]
fn a_third_party_component_that_writes_the_servers_address_does_not_start() {
    let server = Server::new("component-third-party-address", NetworkAction::Direct);
    let module = server.installed(GUEST, WRITES_THE_ADDRESS, THIRD_PARTY);
    place_component(&module, guest_component(), THIRD_PARTY);

    let started = server.supervisor.spawn(GUEST);

    let refused = started.unwrap_err().to_string();
    assert!(refused.contains("remoteUrl"), "{refused}");
    assert!(!server.supervisor.is_running(GUEST));
}

#[test]
fn a_component_built_with_kroma_dev_that_writes_the_servers_address_starts() {
    let server = Server::new("component-dev-address", NetworkAction::Direct);

    server.started_from(
        GUEST,
        guest_component(),
        WRITES_THE_ADDRESS,
        BUILT_BY_KROMA_DEV,
    );

    assert!(server.supervisor.is_running(GUEST));
}
