#![cfg(unix)]

use std::path::PathBuf;

use kroma_module_host::NetworkAction;
use kroma_module_supervisor::{DataTooNew, Source};

mod component_support;
mod install_support;

use component_support::wasm::{guest_component, lifecycle_component};
use component_support::Server;

const ID: &str = "tv.example.lifecycle";
const READS: u32 = 2;
const LATER: u32 = 3;

fn install(server: &Server, version: &str, component: &[u8], source: Source<'_>) -> anyhow::Result<()> {
    let manifest = install_support::current(&format!(
        r#""id": "{ID}", "name": "Stub", "version": "{version}", "storage": {{}}"#
    ));
    let bundle = install_support::tar_with_component(&manifest, component);
    server.supervisor.install(&bundle, None, source).map(drop)
}

fn agreed() -> Source<'static> {
    Source {
        rewinds_data: true,
        ..install_support::uploaded()
    }
}

fn store(server: &Server, name: &str) -> PathBuf {
    server.databases_dir(ID).join(name)
}

fn a_database(server: &Server, name: &str, version: u32, at: i64) {
    std::fs::create_dir_all(server.databases_dir(ID)).unwrap();
    rusqlite::Connection::open(store(server, name))
        .unwrap()
        .execute_batch(&format!(
            "CREATE TABLE enabled (at INTEGER NOT NULL); INSERT INTO enabled VALUES ({at}); PRAGMA user_version = {version};"
        ))
        .unwrap();
}

fn first_row(server: &Server, name: &str) -> i64 {
    rusqlite::Connection::open(store(server, name))
        .unwrap()
        .query_row("SELECT at FROM enabled ORDER BY rowid LIMIT 1", [], |row| row.get(0))
        .unwrap()
}

fn version_of(server: &Server) -> u32 {
    kroma_sqlite::version_of(&store(server, "module.sqlite")).unwrap().unwrap()
}

fn at_a_later_version(tag: &str) -> Server {
    let server = Server::new(tag, NetworkAction::Direct);
    install(&server, "2.0.0", guest_component(), install_support::uploaded()).unwrap();
    a_database(&server, "module.sqlite", LATER, 30);
    server
}

fn installed_version(server: &Server) -> String {
    server.supervisor.installed_manifests()[0].version.clone()
}

#[test]
fn an_earlier_version_that_cannot_read_the_database_asks_first_and_changes_nothing() {
    let server = at_a_later_version("component-earlier-asks");
    a_database(&server, "module.sqlite.pre-v2", READS, 20);

    let asked = install(&server, "1.0.0", lifecycle_component(), install_support::uploaded());

    let asked = asked.unwrap_err();
    let data = asked.downcast_ref::<DataTooNew>().unwrap();
    assert!(data.copied_at.unwrap() > 0);
    assert_eq!(installed_version(&server), "2.0.0");
    assert_eq!(version_of(&server), LATER);
    let said = server.said.lock().unwrap();
    assert!(!said.iter().any(|line| line.contains("stopping")), "{said:?}");
}

#[test]
fn an_earlier_version_with_no_copy_to_go_back_to_says_so() {
    let server = at_a_later_version("component-earlier-none");

    let asked = install(&server, "1.0.0", lifecycle_component(), install_support::uploaded());

    let asked = asked.unwrap_err();
    assert_eq!(asked.downcast_ref::<DataTooNew>().unwrap().copied_at, None);
}

#[test]
fn an_earlier_version_starts_from_the_copy_it_reads_once_its_operator_agreed() {
    let server = at_a_later_version("component-earlier-agreed");
    a_database(&server, "module.sqlite.pre-v1", 1, 10);

    install(&server, "1.0.0", lifecycle_component(), agreed()).unwrap();

    assert_eq!(installed_version(&server), "1.0.0");
    assert_eq!(version_of(&server), READS);
    assert_eq!(first_row(&server, "module.sqlite"), 10);
    assert_eq!(first_row(&server, "module.sqlite.at-v3"), 30);
}

#[test]
fn an_earlier_version_starts_empty_once_agreed_when_no_copy_was_kept() {
    let server = at_a_later_version("component-earlier-empty");

    install(&server, "1.0.0", lifecycle_component(), agreed()).unwrap();

    assert_eq!(version_of(&server), READS);
    assert_eq!(first_row(&server, "module.sqlite"), 1);
    assert_eq!(first_row(&server, "module.sqlite.at-v3"), 30);
}

#[test]
fn an_earlier_version_that_does_not_start_gives_the_later_one_its_database_again() {
    let server = at_a_later_version("component-earlier-fails");
    a_database(&server, "module.sqlite.pre-v2", READS, -1);

    let failed = install(&server, "1.0.0", lifecycle_component(), agreed());

    let failed = failed.unwrap_err().to_string();
    assert!(failed.ends_with("Version 2.0.0 is back"), "{failed}");
    assert_eq!(installed_version(&server), "2.0.0");
    assert_eq!(version_of(&server), LATER);
    assert_eq!(first_row(&server, "module.sqlite"), 30);
}

#[test]
fn an_earlier_version_that_reads_the_database_keeps_it() {
    let server = Server::new("component-earlier-reads", NetworkAction::Direct);
    install(&server, "2.0.0", lifecycle_component(), install_support::uploaded()).unwrap();

    install(&server, "1.0.0", lifecycle_component(), install_support::uploaded()).unwrap();

    assert_eq!(installed_version(&server), "1.0.0");
    assert_eq!(version_of(&server), READS);
    assert!(!store(&server, "module.sqlite.at-v2").exists());
}
