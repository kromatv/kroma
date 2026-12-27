use std::collections::BTreeMap;

use kroma_sqlite::Run;

use super::history::blessed;
use super::steps::STEPS;

const LOCK: &str = include_str!("shipped_steps.json");

fn fingerprints() -> BTreeMap<String, String> {
    let sql = STEPS.iter().filter_map(|step| match step.run {
        Run::Sql(sql) => Some((step.name.to_string(), sql)),
        Run::Code(_) => None,
    });
    sql.map(|(name, sql)| (name, kroma_primitives::sha256_hex(sql)))
        .collect()
}

#[test]
fn a_step_that_shipped_is_never_edited() {
    let shipped: BTreeMap<String, String> = serde_json::from_str(LOCK).unwrap();
    let now = fingerprints();

    let edited: Vec<_> = shipped
        .iter()
        .filter(|(name, was)| now.get(*name) != Some(*was))
        .map(|(name, _)| name)
        .collect();

    assert!(
        edited.is_empty(),
        "{edited:?} changed after some servers ran it, and they never run it again: \
         put it back and add a new step. A step that no build of main carries yet can lose \
         its line in schema/shipped_steps.json instead"
    );
}

#[test]
fn every_step_is_locked_once_it_is_written() {
    let mut locked: BTreeMap<String, String> = serde_json::from_str(LOCK).unwrap();
    for (name, now) in fingerprints() {
        locked.entry(name).or_insert(now);
    }
    let all = format!("{}\n", serde_json::to_string_pretty(&locked).unwrap());

    assert!(
        all == blessed("shipped_steps.json", &all),
        "a new step is not in schema/shipped_steps.json; add it with \
         KROMA_BLESS_SCHEMA=1 cargo test -p kroma-db every_step_is_locked"
    );
}
