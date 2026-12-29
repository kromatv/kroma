use std::collections::BTreeSet;

use kroma_testing::{temp_dir, TempDir};

use super::*;

const DAY: i64 = 24 * 60 * 60;
const MONDAY: i64 = 1_798_000_000;

fn build(files: &[&str]) -> TempDir {
    let web = temp_dir("web");
    let assets = web.path().join("assets");
    std::fs::create_dir(&assets).unwrap();
    std::fs::write(web.path().join("_shell.html"), files.join(" ")).unwrap();
    for file in files {
        std::fs::write(assets.join(file), *file).unwrap();
    }
    web
}

fn start(web: &TempDir, data: &TempDir, now: i64) {
    keep(web.path(), data.path(), now).unwrap();
}

fn has(data: &TempDir, name: &str) -> bool {
    file(data.path(), name).is_some_and(|found| std::fs::read_to_string(found).unwrap() == name)
}

#[test]
fn the_parts_of_the_build_before_are_still_there_after_an_update() {
    let data = temp_dir("data");

    start(&build(&["films-AAAA1111.js", "app-AAAA1111.js"]), &data, MONDAY);
    start(&build(&["films-BBBB2222.js", "app-AAAA1111.js"]), &data, MONDAY + DAY);

    for name in ["films-AAAA1111.js", "films-BBBB2222.js", "app-AAAA1111.js"] {
        assert!(has(&data, name), "{name}");
    }
    assert!(!has(&data, "films-CCCC3333.js"));
}

#[test]
fn a_build_goes_a_week_after_it_was_replaced_however_long_it_served() {
    let data = temp_dir("data");
    let (first, second) = (build(&["a-AAAA1111.js"]), build(&["a-BBBB2222.js"]));

    start(&first, &data, MONDAY);
    start(&second, &data, MONDAY + 60 * DAY);
    start(&second, &data, MONDAY + 67 * DAY);
    assert!(has(&data, "a-AAAA1111.js"));

    start(&second, &data, MONDAY + 67 * DAY + 1);
    assert!(!has(&data, "a-AAAA1111.js"));
    assert!(has(&data, "a-BBBB2222.js"));
}

#[test]
fn the_same_build_started_again_is_kept_once() {
    let data = temp_dir("data");
    let web = build(&["a-AAAA1111.js"]);

    start(&web, &data, MONDAY);
    start(&web, &data, MONDAY + DAY);

    assert_eq!(builds_in(&data.path().join(BUILDS)).len(), 1);
}

#[test]
fn only_the_latest_builds_stay_when_they_come_one_after_the_other() {
    let data = temp_dir("data");
    let named = |nth: i64| format!("a-AAAA{nth:04}.js");

    for nth in 0..=21 {
        start(&build(&[&named(nth)]), &data, MONDAY + nth);
    }

    let gone: BTreeSet<i64> = (0..=21).filter(|nth| !has(&data, &named(*nth))).collect();
    assert_eq!(gone, BTreeSet::from([0]));
}

#[test]
fn the_compressed_copies_are_left_out_and_a_copy_cut_short_starts_again() {
    let data = temp_dir("data");
    let partial = data.path().join(BUILDS).join(PARTIAL);
    std::fs::create_dir_all(&partial).unwrap();
    std::fs::write(partial.join("cut-AAAA1111.js"), "").unwrap();

    start(&build(&["a-AAAA1111.js", "a-AAAA1111.js.br", "a-AAAA1111.js.gz"]), &data, MONDAY);

    assert!(has(&data, "a-AAAA1111.js"));
    for name in ["a-AAAA1111.js.br", "a-AAAA1111.js.gz", "cut-AAAA1111.js"] {
        assert!(!has(&data, name), "{name}");
    }
}

#[test]
fn a_file_in_two_builds_takes_its_room_once() {
    let data = temp_dir("data");
    let copied = |to: &str| data.path().join(to);
    std::fs::write(copied("before"), "same").unwrap();

    put(&copied("gone"), Some(&copied("before")), &copied("linked")).unwrap();

    assert_eq!(std::fs::read_to_string(copied("linked")).unwrap(), "same");
}

#[test]
fn a_name_that_leads_to_another_folder_is_no_file_of_a_build() {
    let data = temp_dir("data");
    start(&build(&["a-AAAA1111.js"]), &data, MONDAY);

    for name in ["../../secret-AAAA1111.js", "x/a-AAAA1111.js", "..", ""] {
        assert_eq!(file(data.path(), name), None, "{name}");
    }
}

#[tokio::test(start_paused = true)]
async fn the_build_that_is_served_is_kept_a_minute_after_the_start() {
    let (data, web) = (temp_dir("data"), build(&["a-AAAA1111.js"]));
    let config = Config {
        web_dir: Some(web.path().to_path_buf()),
        data_dir: data.path().to_path_buf(),
        ..Config::default()
    };

    spawn(&config);
    tokio::time::sleep(AFTER_START - Duration::from_secs(1)).await;
    assert!(!has(&data, "a-AAAA1111.js"));

    while !has(&data, "a-AAAA1111.js") {
        tokio::time::sleep(Duration::from_millis(100)).await;
    }
}

#[tokio::test]
async fn a_server_with_no_web_client_keeps_nothing() {
    let data = temp_dir("data");

    spawn(&Config {
        data_dir: data.path().to_path_buf(),
        ..Config::default()
    });

    assert!(!data.path().join(BUILDS).exists());
}

#[test]
fn a_file_that_cannot_be_linked_is_copied() {
    let web = build(&["a-AAAA1111.js"]);
    let taken = web.path().join("taken.js");
    std::fs::write(&taken, "of another build").unwrap();

    put(&web.path().join("assets/a-AAAA1111.js"), None, &taken).unwrap();

    assert_eq!(std::fs::read_to_string(taken).unwrap(), "a-AAAA1111.js");
}
