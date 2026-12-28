use std::collections::HashMap;

use kroma_domain::MediaItem;

use super::*;
use crate::ingest::test_support::*;
use crate::{sync_all, Pool};

const MADE_AGAIN: [&str; 10] = [
    "art_beside",
    "files",
    "for_you_shown",
    "item_suggestions",
    "markers",
    "metadata_core",
    "pipeline_tasks",
    "seasons_beside",
    "text_beside",
    "translations",
];

const OF_ANOTHER_SERVER: [&str; 2] = ["import_titles", "import_unmatched"];

fn film(id: &str, paths: &[&str]) -> MediaItem {
    let files = paths.iter().map(|path| file(path, path, false)).collect();
    movie(id, "Blade Runner", "lib", files)
}

fn scan(p: &Pool, items: &[MediaItem]) {
    let shows = [show("s1", "lib"), show("s2", "lib")];
    sync_all(p, &[lib("lib")], &shows, items, &HashMap::new()).unwrap();
}

fn texts(p: &Pool, sql: &str) -> Vec<String> {
    let conn = p.get().unwrap();
    let mut read = conn.prepare(sql).unwrap();
    let rows = read.query_map([], |row| row.get(0)).unwrap();
    rows.collect::<rusqlite::Result<_>>().unwrap()
}

fn keep(p: &Pool, (table, column): (&str, &str), title: &str) {
    let needed = texts(
        p,
        &format!(
            "SELECT name FROM pragma_table_info('{table}') \
             WHERE (\"notnull\" AND dflt_value IS NULL) OR name = '{column}'"
        ),
    );
    let values: Vec<String> = needed
        .iter()
        .map(|name| match name.as_str() {
            "user_id" => "(SELECT id FROM users)".to_string(),
            name if name == column => format!("'{title}'"),
            _ => "1".to_string(),
        })
        .collect();
    let row = format!(
        "INSERT INTO {table} ({}) VALUES ({})",
        needed.join(","),
        values.join(",")
    );
    p.execute(&row, []).expect(table);
}

fn viewer(p: &Pool) -> String {
    let user = crate::create_user(p, "viewer@example.test", "viewer", "x", &[]);
    user.unwrap().id
}

fn keep_everything(p: &Pool, title: &str) {
    viewer(p);
    for kept in KEPT {
        keep(p, kept, title);
    }
}

fn holders(p: &Pool) -> Vec<String> {
    let mut titles: Vec<String> = KEPT
        .iter()
        .flat_map(|(table, column)| texts(p, &format!("SELECT {column} FROM {table}")))
        .collect();
    titles.dedup();
    titles
}

#[test]
fn everything_kept_of_a_title_goes_with_its_file_to_the_title_its_name_reads_as() {
    let p = pool();
    scan(&p, &[film("m1", &["/media/a.mkv"])]);
    keep_everything(&p, "m1");

    scan(&p, &[film("m2", &["/media/a.mkv"])]);

    assert_eq!(holders(&p), ["m2"]);
}

#[test]
fn a_title_that_still_has_a_file_keeps_everything() {
    let p = pool();
    scan(&p, &[film("m1", &["/media/a.mkv", "/media/b.mkv"])]);
    keep_everything(&p, "m1");

    scan(
        &p,
        &[film("m1", &["/media/a.mkv"]), film("m2", &["/media/b.mkv"])],
    );

    assert_eq!(holders(&p), ["m1"]);
}

#[test]
fn what_the_other_title_already_holds_stays() {
    let p = pool();
    let other = film("m2", &["/media/b.mkv"]);
    scan(&p, &[film("m1", &["/media/a.mkv"]), other]);
    let viewer = viewer(&p);
    crate::upsert_progress(&p, &viewer, "m1", 1_000, None).unwrap();
    crate::upsert_progress(&p, &viewer, "m2", 2_000, None).unwrap();

    scan(&p, &[film("m2", &["/media/a.mkv", "/media/b.mkv"])]);

    let stopped = texts(
        &p,
        "SELECT item_id || ' ' || position_ms FROM progress ORDER BY item_id",
    );
    assert_eq!(stopped, ["m1 1000", "m2 2000"]);
}

#[test]
fn a_show_hands_over_what_it_had_with_its_last_episode() {
    let p = pool();
    let (first, second) = (episode("e1", "s1", 1), episode("e2", "s1", 2));
    let moved = |id: &str, from: &MediaItem| MediaItem {
        id: id.into(),
        show_id: Some("s2".into()),
        ..from.clone()
    };
    scan(&p, &[first.clone(), second.clone()]);
    viewer(&p);
    keep(&p, ("my_list", "item_id"), "s1");
    let listed = || texts(&p, "SELECT item_id FROM my_list");

    scan(&p, &[moved("n1", &first), second.clone()]);
    let after_the_first = listed();
    scan(&p, &[moved("n1", &first), moved("n2", &second)]);

    assert_eq!(after_the_first, ["s1"]);
    assert_eq!(listed(), ["s2"]);
}

#[test]
fn a_title_read_anew_is_no_newer_than_the_one_it_was() {
    let p = pool();
    let on = |day: &str, title: MediaItem| MediaItem {
        added_at: day.into(),
        ..title
    };
    scan(&p, &[on("2025-01-01", film("m1", &["/media/a.mkv"]))]);

    scan(&p, &[on("2026-01-01", film("m2", &["/media/a.mkv"]))]);

    let added = texts(&p, "SELECT added_at FROM items WHERE id = 'm2'");
    assert_eq!(added, ["2025-01-01"]);
}

#[test]
fn every_table_that_names_a_title_is_kept_or_made_again() {
    let p = pool();

    let naming = texts(
        &p,
        "SELECT DISTINCT t.name FROM sqlite_master t, pragma_table_info(t.name) c \
         WHERE t.type = 'table' AND c.name IN ('item_id', 'title_id', 'subject_id') \
         ORDER BY t.name",
    );

    let mut known: Vec<&str> = KEPT.iter().map(|(table, _)| *table).collect();
    known.extend(MADE_AGAIN);
    known.extend(OF_ANOTHER_SERVER);
    known.sort_unstable();
    assert_eq!(naming, known);
}
