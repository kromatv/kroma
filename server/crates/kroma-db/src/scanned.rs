use std::collections::HashSet;

use rusqlite::{Params, Transaction};

use crate::{Pool, Result};

pub(crate) struct Rewrite<'a> {
    pub table: &'a str,
    pub columns: &'a [&'a str],
    pub key: &'a [&'a str],
    pub kept: &'a HashSet<String>,
}

pub(crate) fn rewrite<P: Params>(
    pool: &Pool,
    rewrite: Rewrite<'_>,
    rows: impl IntoIterator<Item = P>,
) -> Result<usize> {
    let mut conn = pool.get()?;
    let tx = conn.transaction()?;
    let sql = Sql::of(&rewrite);
    found_only(&tx, &sql, rows)?;
    tx.execute(&sql.remove_unfound, [serde_json::to_string(rewrite.kept)?])?;
    let written = tx.execute(&sql.write_changed, [])?;
    tx.commit()?;
    Ok(written)
}

struct Sql {
    create: String,
    index: String,
    clear: String,
    insert: String,
    remove_unfound: String,
    write_changed: String,
}

impl Sql {
    fn of(rewrite: &Rewrite<'_>) -> Self {
        let table = rewrite.table;
        let found = format!("found_{table}");
        let columns = rewrite.columns.join(", ");
        let key = rewrite.key.join(", ");
        let values: Vec<String> = (1..=rewrite.columns.len())
            .map(|n| format!("?{n}"))
            .collect();
        Self {
            create: format!(
                "CREATE TEMP TABLE IF NOT EXISTS {found} AS SELECT {columns} FROM main.{table} WHERE 0"
            ),
            index: format!("CREATE UNIQUE INDEX IF NOT EXISTS temp.{found}_key ON {found} ({key})"),
            clear: format!("DELETE FROM temp.{found}"),
            insert: format!(
                "INSERT OR REPLACE INTO temp.{found} ({columns}) VALUES ({})",
                values.join(", ")
            ),
            remove_unfound: format!(
                "DELETE FROM main.{table} WHERE library NOT IN (SELECT value FROM json_each(?1)) \
                 AND ({key}) NOT IN (SELECT {key} FROM temp.{found})"
            ),
            write_changed: format!(
                "INSERT OR REPLACE INTO main.{table} ({columns}) \
                 SELECT {columns} FROM temp.{found} EXCEPT SELECT {columns} FROM main.{table}"
            ),
        }
    }
}

fn found_only<P: Params>(
    tx: &Transaction<'_>,
    sql: &Sql,
    rows: impl IntoIterator<Item = P>,
) -> Result<()> {
    tx.execute(&sql.create, [])?;
    tx.execute(&sql.index, [])?;
    tx.execute(&sql.clear, [])?;
    let mut insert = tx.prepare(&sql.insert)?;
    for row in rows {
        insert.execute(row)?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
