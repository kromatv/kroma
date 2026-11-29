//! The chapters the last probe read in each file.

use kroma_domain::Chapter;
use rusqlite::OptionalExtension;

use crate::{Pool, Result, params};

/// Replaces the chapters kept for `file_id`. An empty list is kept too: it says
/// the file was probed and names none.
pub fn set_file_chapters(pool: &Pool, file_id: &str, chapters: &[Chapter]) -> Result<()> {
    let json = serde_json::to_string(chapters)?;
    pool.get()?.execute(
        "INSERT OR REPLACE INTO file_chapters (file_id, chapters) VALUES (?1, ?2)",
        params![file_id, json],
    )?;
    Ok(())
}

/// The chapters kept for `file_id`, or `None` when it was probed before chapters
/// were kept. A row that no longer parses reads as `None` too.
pub fn file_chapters(pool: &Pool, file_id: &str) -> Result<Option<Vec<Chapter>>> {
    let json: Option<String> = pool
        .get()?
        .query_row(
            "SELECT chapters FROM file_chapters WHERE file_id = ?1",
            params![file_id],
            |r| r.get(0),
        )
        .optional()?;
    Ok(json.and_then(|json| serde_json::from_str(&json).ok()))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::{TempPool, temp_pool};

    fn pool_with_file() -> TempPool {
        let pool = temp_pool("chapters");
        let conn = pool.get().unwrap();
        conn.execute_batch(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t');
             INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m','movie','M','mkv','lib','t');
             INSERT INTO files (id,item_id,abs_path) VALUES ('f','m','/x/m.mkv');",
        )
        .unwrap();
        drop(conn);
        pool
    }

    fn chapter(start_ms: u64, end_ms: u64, title: Option<&str>) -> Chapter {
        Chapter {
            start_ms,
            end_ms,
            title: title.map(String::from),
        }
    }

    #[test]
    fn reads_nothing_for_a_file_probed_before_chapters_were_kept() {
        let pool = pool_with_file();

        let kept = file_chapters(&pool, "f").unwrap();

        assert_eq!(kept, None);
    }

    #[test]
    fn reads_an_empty_list_for_a_file_that_names_no_chapter() {
        let pool = pool_with_file();
        set_file_chapters(&pool, "f", &[]).unwrap();

        let kept = file_chapters(&pool, "f").unwrap();

        assert_eq!(kept, Some(Vec::new()));
    }

    #[test]
    fn replaces_the_chapters_kept_before() {
        let pool = pool_with_file();
        set_file_chapters(&pool, "f", &[chapter(0, 60_000, Some("Old"))]).unwrap();
        let probed = [
            chapter(0, 96_000, Some("Opening")),
            chapter(96_000, 2_760_000, None),
        ];

        set_file_chapters(&pool, "f", &probed).unwrap();

        assert_eq!(file_chapters(&pool, "f").unwrap(), Some(probed.to_vec()));
    }

    #[test]
    fn forgets_the_chapters_of_a_file_that_is_gone() {
        let pool = pool_with_file();
        set_file_chapters(&pool, "f", &[chapter(0, 60_000, None)]).unwrap();

        pool.get()
            .unwrap()
            .execute("DELETE FROM files WHERE id = 'f'", [])
            .unwrap();

        assert_eq!(file_chapters(&pool, "f").unwrap(), None);
    }
}
