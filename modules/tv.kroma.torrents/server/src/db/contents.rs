//! The files a torrent itself holds, recorded when it finishes.

use anyhow::Result;
use rusqlite::params;

use crate::db::Pool;

const SET_CONTENTS: &str = "INSERT INTO download_contents (download_id, paths) VALUES (?1, ?2) \
    ON CONFLICT(download_id) DO UPDATE SET paths = excluded.paths";

/// Records the paths a torrent holds, relative to its save path, replacing
/// whatever an earlier poll saw.
pub fn set_download_contents(pool: &Pool, id: &str, paths: &[String]) -> Result<()> {
    let paths = serde_json::to_string(paths)?;
    pool.write(SET_CONTENTS, params![id, paths])
}

const CONTENTS: &str = "SELECT paths FROM download_contents WHERE download_id = ?1";

/// What the torrent holds. Empty when no poll has seen its file list.
pub fn download_contents(pool: &Pool, id: &str) -> Result<Vec<String>> {
    let stored: Option<String> = pool.query_optional(CONTENTS, params![id], |r| r.get(0))?;
    Ok(stored
        .and_then(|paths| serde_json::from_str(&paths).ok())
        .unwrap_or_default())
}

const FORGET_CONTENTS: &str = "DELETE FROM download_contents WHERE download_id = ?1";

pub fn forget_download_contents(pool: &Pool, id: &str) -> Result<()> {
    pool.write(FORGET_CONTENTS, params![id])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::db::test_support::test_db;

    #[test]
    fn the_files_a_torrent_holds_are_kept_beside_its_row_and_cleared_with_it() {
        let pool = test_db();

        set_download_contents(&pool, "d1", &["Pack/a.mkv".into(), "Pack/b.mkv".into()]).unwrap();

        assert_eq!(
            download_contents(&pool, "d1").unwrap(),
            ["Pack/a.mkv", "Pack/b.mkv"]
        );
        forget_download_contents(&pool, "d1").unwrap();
        assert!(download_contents(&pool, "d1").unwrap().is_empty());
    }

    #[test]
    fn a_second_poll_replaces_what_the_first_one_saw() {
        let pool = test_db();
        set_download_contents(&pool, "d1", &["one.mkv".into()]).unwrap();

        set_download_contents(&pool, "d1", &["one.mkv".into(), "two.mkv".into()]).unwrap();

        assert_eq!(
            download_contents(&pool, "d1").unwrap(),
            ["one.mkv", "two.mkv"]
        );
    }

    #[test]
    fn a_download_nothing_recorded_for_holds_no_file() {
        let pool = test_db();

        assert!(download_contents(&pool, "never-seen").unwrap().is_empty());
    }
}
