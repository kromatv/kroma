//! Reading an id list back in batches SQLite can bind.

use anyhow::Result;
use rusqlite::{params_from_iter, Connection, Row};

use crate::{placeholders, Statements, IN_CHUNK};

/// Run a `subject_kind = ? AND subject_id IN (…)` lookup over `ids` in
/// [`IN_CHUNK`]-sized batches, prepending `kind` to each chunk's bound params
/// and appending `tail`. `build_sql` receives the `?,?,…` placeholder list and
/// returns the full statement; `map` turns each row into a `T`. Rows come back
/// flat in DB order, for the caller to fold into whatever shape it needs.
pub(crate) fn query_by_subject_ids<T>(
    conn: &Connection,
    kind: &str,
    ids: &[&str],
    tail: &[&str],
    build_sql: impl Fn(&str) -> String,
    mut map: impl FnMut(&Row) -> rusqlite::Result<T>,
) -> Result<Vec<T>> {
    let mut out = Vec::new();
    for chunk in ids.chunks(IN_CHUNK) {
        let bound = std::iter::once(kind)
            .chain(chunk.iter().copied())
            .chain(tail.iter().copied());
        let found: Vec<T> = conn.query_map(
            &build_sql(&placeholders(chunk.len())),
            params_from_iter(bound),
            &mut map,
        )?;
        out.extend(found);
    }
    Ok(out)
}
