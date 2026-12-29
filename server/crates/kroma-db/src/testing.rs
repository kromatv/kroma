//! A throwaway core database for one test, behind the `testing` feature.

use std::path::Path;
use std::sync::LazyLock;

pub use kroma_sqlite::testing::{grant_from_manifest, TempPool};

use crate::art_beside::{self, Picture};
use crate::Pool;

static EMPTY: LazyLock<Vec<u8>> = LazyLock::new(|| {
    let dir = kroma_testing::temp_dir("empty");
    let path = dir.path().join("kroma.db");
    drop(crate::init(&path).expect("init test db"));
    std::fs::read(path).expect("read test db")
});

/// A migrated, empty core database at `path`. The migrations run once per
/// process: every later one starts from a copy of the first.
pub fn empty_at(path: &Path) -> Pool {
    std::fs::write(path, &*EMPTY).expect("copy test db");
    crate::init(path).expect("init test db")
}

/// The empty core database KROMA 0.1.40 left at `path`, and its schema version.
pub fn left_by_an_earlier_release(path: &Path) -> u32 {
    let left = rusqlite::Connection::open(path).expect("create test db");
    left.execute_batch(include_str!("schema/fixtures/v0.1.40.sql"))
        .expect("an earlier schema");
    kroma_sqlite::user_version(&left).expect("read its version")
}

/// A fresh, migrated, empty core database no other test shares. `tag` only
/// shapes the directory name, to make a stray one identifiable.
pub fn temp_pool(tag: &str) -> TempPool {
    let dir = kroma_testing::temp_dir(tag);
    let pool = empty_at(&dir.path().join("kroma.db"));
    TempPool::over(pool, dir)
}

/// Keep a picture beside the files of each `(subject kind, id, role)`, served
/// under `/api/images/beside-{id}-{role}.webp`, as a scan finds them.
pub fn keep_beside(pool: &Pool, pictures: &[(&'static str, &str, &'static str)]) {
    let pictures: Vec<Picture> = pictures
        .iter()
        .map(|(kind, id, role)| Picture {
            subject_kind: kind,
            subject_id: (*id).into(),
            library: "lib".into(),
            role,
            path: format!("/media/{id}/{role}.jpg"),
            url: format!("/api/images/beside-{id}-{role}.webp"),
        })
        .collect();
    art_beside::replace(pool, &pictures, &Default::default()).unwrap();
}
