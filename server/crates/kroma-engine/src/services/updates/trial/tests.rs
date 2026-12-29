use serde_json::json;

use super::aside::{hide, sweep};
use super::keep::keep;
use super::*;
use crate::services::updates::{recover, status, Channel, OPERATION_KEY};
use crate::test_support::test_state_as_package;

const NEXT: u64 = 3_700_000;

fn next() -> Target {
    Target {
        channel: Channel::Stable,
        version: "999.0.0".into(),
        build: NEXT,
    }
}

fn package() -> (SharedState, std::path::PathBuf) {
    let state = test_state_as_package("http://127.0.0.1:9");
    let releases = state.config.self_update_dir.clone().unwrap();
    (state, releases)
}

fn payload(dir: &Path, server: &str) -> std::path::PathBuf {
    let bin = dir.join("bin");
    std::fs::create_dir_all(&bin).unwrap();
    std::fs::write(bin.join("kroma-server"), server).unwrap();
    bin.join("kroma-server")
}

fn names_in(dir: &Path) -> Vec<String> {
    let entries = std::fs::read_dir(dir).unwrap();
    let mut names: Vec<String> = entries
        .map(|entry| entry.unwrap().file_name().into_string().unwrap())
        .collect();
    names.sort();
    names
}

fn came_back(state: &SharedState) -> String {
    let op = json!({
        "id": "next", "target": next(), "phase": "restarting",
        "message": null, "requestedAt": "2026-12-26T12:00:00Z", "automatic": true,
    });
    state
        .settings
        .set_internal(&state.db, OPERATION_KEY, op)
        .unwrap();
    recover(state).unwrap();
    status(state).operation.unwrap().message.unwrap()
}

#[test]
fn only_a_build_the_update_would_delete_is_kept() {
    let (_state, releases) = package();
    let releases = releases.canonicalize().unwrap();
    let unpacked = payload(&releases.join("3600000"), "running");
    let packaged = payload(&releases.with_file_name("target"), "running");

    assert_eq!(
        payload_in(&releases, &unpacked),
        unpacked.ancestors().nth(2)
    );
    assert_eq!(payload_in(&releases, &packaged), None);
}

#[test]
fn the_kept_files_replace_the_last_ones_and_outlive_the_ones_they_came_from() {
    let (_state, releases) = package();
    let running = releases.join("3600000");
    payload(&releases.join(KEPT), "older");
    payload(&running, "running");

    keep(Some(&running), &releases.join(KEPT)).unwrap();
    std::fs::remove_dir_all(&running).unwrap();

    let kept = std::fs::read_to_string(releases.join(KEPT).join("bin/kroma-server"));
    assert_eq!(kept.unwrap(), "running");
}

#[test]
fn a_replaced_build_is_hidden_when_it_stops_and_deleted_by_the_one_that_took_over() {
    let (state, releases) = package();
    let releases = releases.canonicalize().unwrap();
    let running = payload(&releases.join("3600000"), "running");
    payload(&releases.join(NEXT.to_string()), "next");
    hand_over(&state, &releases, &next());

    hide(&running, &releases);
    let hidden = names_in(&releases);
    sweep(&releases);

    let replaced = format!(".replaced-{}", build_info().number);
    assert_eq!(hidden, [NOTE, &replaced, &NEXT.to_string()]);
    assert_eq!(names_in(&releases), [NOTE, &NEXT.to_string()]);
}

#[test]
fn a_build_stays_in_place_when_none_is_there_to_take_over() {
    let (state, releases) = package();
    let releases = releases.canonicalize().unwrap();
    let running = payload(&releases.join("3600000"), "running");

    hide(&running, &releases);
    hand_over(&state, &releases, &next());
    hide(&running, &releases);

    assert_eq!(names_in(&releases), [NOTE, "3600000"]);
}

#[test]
fn a_server_that_runs_from_elsewhere_hides_nothing() {
    let (state, releases) = package();
    payload(&releases.join(NEXT.to_string()), "next");
    hand_over(&state, &releases, &next());

    step_aside(&state.config);

    assert_eq!(names_in(&releases), [NOTE, &NEXT.to_string()]);
}

#[test]
fn an_update_leaves_a_hidden_note_of_what_the_build_it_replaces_reads() {
    let (state, releases) = package();

    hand_over(&state, &releases, &next());

    let note: Trial = read(&releases.join(NOTE)).unwrap();
    let version = kroma_db::schema_version();
    assert_eq!((note.build, note.previous), (NEXT, build_info().number));
    assert_eq!((note.schema, note.database), (version, version));
    assert_eq!(note.starts, 0);
    assert_eq!(names_in(&releases), [NOTE]);
}

#[test]
fn a_note_that_cannot_be_written_keeps_nothing_and_stops_nothing() {
    let (state, releases) = package();
    std::fs::create_dir(releases.join(NOTE)).unwrap();

    hand_over(&state, &releases, &next());

    assert!(read::<Trial>(&releases.join(NOTE)).is_none());
    assert!(!releases.join(KEPT).exists());
}

#[test]
fn the_owner_is_told_once_why_the_new_build_gave_its_place_back() {
    let (state, releases) = package();
    let word = json!({ "build": NEXT, "reason": "step 71 (0071_more) failed" });
    write(&releases.join(WORD), &word).unwrap();

    let first = came_back(&state);
    let second = came_back(&state);

    assert!(first.contains("step 71 (0071_more) failed"), "{first}");
    assert!(second.contains("previous build"), "{second}");
}

#[test]
fn what_another_build_said_is_not_told_of_this_one() {
    let (state, releases) = package();
    write(
        &releases.join(WORD),
        &json!({ "build": 1, "reason": "old news" }),
    )
    .unwrap();

    let message = came_back(&state);

    assert!(message.contains("previous build"), "{message}");
}
