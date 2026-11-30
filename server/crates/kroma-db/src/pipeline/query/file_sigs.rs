use std::collections::HashMap;

use anyhow::Result;

use crate::Pool;

/// What the last scan recorded of every catalogued file, keyed by its absolute
/// path: `mtime:size`, the text a stage would build from a fresh `stat` of an
/// unchanged file. A file the scan recorded no mtime or size for is left out.
pub fn recorded_file_sigs(pool: &Pool) -> Result<HashMap<String, String>> {
    let conn = pool.get()?;
    let mut stmt = conn.prepare(
        "SELECT abs_path, mtime || ':' || size FROM files \
         WHERE mtime IS NOT NULL AND size IS NOT NULL",
    )?;
    let rows = stmt.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, String>(1)?)))?;
    Ok(rows.collect::<rusqlite::Result<_>>()?)
}

#[cfg(test)]
mod tests {
    use rusqlite::params;

    use super::*;
    use crate::pipeline::query::test_support::pool;

    fn file(pool: &Pool, path: &str, size: Option<i64>, mtime: Option<i64>) {
        let conn = pool.get().unwrap();
        conn.execute(
            "INSERT OR IGNORE INTO libraries (id,name,kind,path,added_at) VALUES ('l','L','movies','/l','t')",
            [],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO items (id,kind,title,container,library,added_at) VALUES (?1,'movie','T','mkv','l','t')",
            params![path],
        )
        .unwrap();
        conn.execute(
            "INSERT INTO files (id,item_id,abs_path,size,mtime) VALUES (?1,?1,?1,?2,?3)",
            params![path, size, mtime],
        )
        .unwrap();
    }

    #[test]
    fn a_scanned_file_reads_as_its_mtime_then_its_size() {
        let p = pool();
        file(&p, "/media/heat.mkv", Some(4_096), Some(1_795_000_000));

        let sigs = recorded_file_sigs(&p).unwrap();

        assert_eq!(sigs.get("/media/heat.mkv").map(String::as_str), Some("1795000000:4096"));
    }

    #[test]
    fn a_file_missing_its_mtime_or_its_size_is_left_out() {
        let p = pool();
        file(&p, "/media/no-mtime.mkv", Some(4_096), None);
        file(&p, "/media/no-size.mkv", None, Some(1_795_000_000));

        assert!(recorded_file_sigs(&p).unwrap().is_empty());
    }
}
