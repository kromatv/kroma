#![cfg(test)]

use kroma_module_sdk::db::Migrations;

const VERSION: &str = kroma_macros::module_field!(version);
const SCHEMA: Migrations = kroma_module_sdk::migrations!();

#[test]
fn a_module_reads_its_version_from_the_manifest_beside_its_crate() {
    assert_eq!(VERSION, "1.2.0");
}

#[test]
fn a_module_reads_its_schema_from_the_migrations_beside_its_crate() {
    let steps: Vec<&str> = SCHEMA.steps.iter().map(|step| step.name).collect();

    assert!(SCHEMA.baseline.starts_with("CREATE TABLE notes"));
    assert_eq!(steps, ["0002_pinned"]);
}
