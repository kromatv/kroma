use rusqlite::Connection;

use super::super::tests::{ADD_PINNED, BASELINE, SCHEMA};
use super::super::{migrate, Schema};
use super::snapshot_path;

#[test]
fn an_upgrade_keeps_a_copy_of_the_file_and_only_the_last_two() {
    let dir = kroma_testing::temp_dir("migrate-snapshots");
    let path = dir.path().join("notes.db");
    let mut conn = Connection::open(&path).unwrap();
    conn.execute_batch(BASELINE).unwrap();
    let mut seen = Vec::new();

    for version in 1..=3 {
        conn.pragma_update(None, "user_version", version).unwrap();
        let schema = Schema {
            baseline_version: version,
            steps: &[ADD_PINNED],
            ..SCHEMA
        };
        let _ = conn.execute_batch("ALTER TABLE notes DROP COLUMN pinned");
        migrate(&mut conn, &schema, Some(&path)).unwrap();
        std::thread::sleep(std::time::Duration::from_millis(20));
        seen.push(snapshot_path(&path, version).exists());
    }

    assert_eq!(seen, [true, true, true]);
    assert!(!snapshot_path(&path, 1).exists());
    assert!(snapshot_path(&path, 2).exists());
    assert!(snapshot_path(&path, 3).exists());
}
