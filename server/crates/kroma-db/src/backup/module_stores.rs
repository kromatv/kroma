//! A module's own database, dumped whole and put back where it came from.

use std::collections::BTreeMap;

use anyhow::{Context, Result};
use rusqlite::Connection;
use serde_json::{Map, Value};

use super::rows::{dump_query, is_ident, restore_rows};
use super::{table_exists, BackupDoc};

const MODULE_STORE: &str = "module.sqlite";

/// Every installed module's own database, as `(module id, path)`. Empty when
/// nothing is installed, which is the zero-module base build.
pub(super) fn module_stores(data_dir: &std::path::Path) -> Vec<(String, std::path::PathBuf)> {
    let Ok(entries) = std::fs::read_dir(data_dir.join(kroma_sqlite::MODULE_DATABASES_DIR)) else {
        return Vec::new();
    };
    let mut out: Vec<(String, std::path::PathBuf)> = entries
        .filter_map(Result::ok)
        .filter_map(|e| {
            let id = e.file_name().to_str()?.to_string();
            let store = e.path().join(MODULE_STORE);
            (is_module_id(&id) && is_regular(&store)).then_some((id, store))
        })
        .collect();
    out.sort();
    out
}

fn is_regular(path: &std::path::Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|meta| meta.file_type().is_file())
}

#[cfg(not(target_family = "wasm"))]
fn open_store(path: &std::path::Path) -> Result<Connection> {
    kroma_sqlite::open_owned(path)
}

#[cfg(target_family = "wasm")]
fn open_store(path: &std::path::Path) -> Result<Connection> {
    Ok(Connection::open(path)?)
}

// One unreadable module store must not cost the operator the rest of the backup;
// it is reported and the export goes on.
pub(super) fn dump_modules(
    data_dir: &std::path::Path,
) -> BTreeMap<String, BTreeMap<String, Vec<Map<String, Value>>>> {
    let mut modules = BTreeMap::new();
    for (id, path) in module_stores(data_dir) {
        match dump_store(&path) {
            Ok(store) if store.is_empty() => {}
            Ok(store) => {
                modules.insert(id, store);
            }
            Err(error) => {
                tracing::warn!(module = %id, %error, "module database not backed up");
            }
        }
    }
    modules
}

// Every user table in one module's database, whatever they are: the core does
// not know a module's schema and has no business learning it.
pub(super) fn dump_store(
    path: &std::path::Path,
) -> Result<BTreeMap<String, Vec<Map<String, Value>>>> {
    let conn = open_store(path)?;
    let names: Vec<String> = conn
        .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")?
        .query_map([], |r| r.get(0))?
        .collect::<std::result::Result<_, _>>()?;
    let mut out = BTreeMap::new();
    for name in names {
        out.insert(
            name.clone(),
            dump_query(&conn, &format!("SELECT * FROM \"{name}\""))?,
        );
    }
    Ok(out)
}

// A module's rows go back into that module's own database, and only into tables
// it has already created. A module absent from this server (or one that has
// never started, so its schema does not exist yet) is skipped: its rows stay in
// the document and land the next time the same backup is restored somewhere the
// module IS installed.
pub(super) fn restore_modules(
    data_dir: &std::path::Path,
    doc: &BackupDoc,
    reset: bool,
) -> Vec<(String, usize)> {
    let mut summary = Vec::new();
    for (id, tables) in &doc.modules {
        // The document is an uploaded file, so its module ids are untrusted and
        // land in a path: anything but a reverse-DNS id could walk out of the
        // data directory.
        if !is_module_id(id) {
            tracing::warn!(module = %id, "not a module id; its rows are not restored");
            continue;
        }
        let path = data_dir
            .join(kroma_sqlite::MODULE_DATABASES_DIR)
            .join(id)
            .join(MODULE_STORE);
        if !is_regular(&path) {
            tracing::info!(module = %id, "not installed here; its rows are not restored");
            continue;
        }
        match restore_store(&path, tables, reset) {
            Ok(counts) => summary.extend(counts.into_iter().map(|(t, n)| (format!("{id}/{t}"), n))),
            Err(error) => tracing::warn!(module = %id, %error, "module rows not restored"),
        }
    }
    summary
}

fn restore_store(
    path: &std::path::Path,
    tables: &BTreeMap<String, Vec<Map<String, Value>>>,
    reset: bool,
) -> Result<Vec<(String, usize)>> {
    let mut conn = open_store(path)?;
    let tx = conn.transaction()?;
    let mut summary = Vec::new();
    for (name, rows) in tables {
        if !is_ident(name) || !table_exists(&tx, name)? {
            continue;
        }
        if reset {
            tx.execute(&format!("DELETE FROM \"{name}\""), [])?;
        }
        let n = restore_rows(&tx, name, rows).with_context(|| format!("restoring {name}"))?;
        summary.push((name.clone(), n));
    }
    tx.commit()?;
    Ok(summary)
}

// A reverse-DNS module id (`tv.kroma.torrents`), which is also the name of its
// directory: no separator, no `..`, nothing a path could follow out of the data
// directory.
fn is_module_id(s: &str) -> bool {
    !s.is_empty()
        && s.len() <= 128
        && !s.starts_with('.')
        && s.split('.').all(|label| {
            !label.is_empty()
                && label
                    .bytes()
                    .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
        })
}

#[cfg(test)]
mod tests;
