use std::collections::HashSet;

use rusqlite::{Connection, Params, TransactionBehavior};

use crate::{Pool, Result};

pub(crate) struct Table {
    pub name: &'static str,
    pub columns: &'static [&'static str],
    pub key: usize,
}

pub(crate) struct Rewrite<'a> {
    pub table: &'a Table,
    pub kept: &'a HashSet<String>,
}

pub(crate) fn rewrite<P: Params>(
    pool: &Pool,
    rewrite: Rewrite<'_>,
    rows: impl IntoIterator<Item = P>,
) -> Result<usize> {
    let mut conn = pool.get()?;
    let sql = Sql::of(rewrite.table);
    stage(&mut conn, &sql, rows)?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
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
    fn of(scanned: &Table) -> Self {
        let table = scanned.name;
        let found = format!("found_{table}");
        let columns = scanned.columns.join(", ");
        let key = scanned.columns[..scanned.key].join(", ");
        let values: Vec<String> = (1..=scanned.columns.len())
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

fn stage<P: Params>(
    conn: &mut Connection,
    sql: &Sql,
    rows: impl IntoIterator<Item = P>,
) -> Result<()> {
    conn.execute(&sql.create, [])?;
    conn.execute(&sql.index, [])?;
    let tx = conn.transaction()?;
    tx.execute(&sql.clear, [])?;
    {
        let mut insert = tx.prepare(&sql.insert)?;
        for row in rows {
            insert.execute(row)?;
        }
    }
    tx.commit()?;
    Ok(())
}

#[cfg(test)]
mod tests;
