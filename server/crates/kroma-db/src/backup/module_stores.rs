//! A module's own database, dumped whole and put back where it came from.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};

use anyhow::{ensure, Context, Result};
use rusqlite::{Connection, TransactionBehavior};
use serde_json::{Map, Value};

use super::rows::{dump_query, is_ident, restore_rows};
use super::{table_exists, BackupDoc, Restored};
use crate::Statements;

pub(super) const MODULE_STORE: &str = "module.sqlite";

/// Every installed module's own database, as `(module id, path)`. Empty when
/// nothing is installed, which is the zero-module base build.
pub(super) fn module_stores(data_dir: &Path) -> std::io::Result<Vec<(String, PathBuf)>> {
    let entries = match std::fs::read_dir(data_dir.join(kroma_sqlite::MODULE_DATABASES_DIR)) {
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(Vec::new()),
        entries => entries?,
    };
    let mut out = Vec::new();
    for entry in entries {
        let entry = entry?;
        let store = entry.path().join(MODULE_STORE);
        let id = entry.file_name().into_string().unwrap_or_default();
        if is_module_id(&id) && is_regular(&store) {
            out.push((id, store));
        }
    }
    out.sort();
    Ok(out)
}

fn is_regular(path: &Path) -> bool {
    std::fs::symlink_metadata(path).is_ok_and(|meta| meta.file_type().is_file())
}

#[cfg(not(target_family = "wasm"))]
fn open_store(path: &Path) -> Result<Connection> {
    kroma_sqlite::open_owned(path)
}

#[cfg(target_family = "wasm")]
fn open_store(path: &Path) -> Result<Connection> {
    Ok(Connection::open(path)?)
}

type StoreRows = BTreeMap<String, Vec<Map<String, Value>>>;
pub(super) type ModuleRows = BTreeMap<String, StoreRows>;

// One unreadable module store must not cost the operator the rest of the backup:
// it is named in the second list and the export goes on.
pub(super) fn dump_modules(data_dir: &Path) -> (ModuleRows, Vec<String>) {
    let stores = match module_stores(data_dir) {
        Ok(stores) => stores,
        Err(error) => {
            tracing::warn!(%error, "module databases not backed up");
            return (ModuleRows::new(), vec!["every module".to_string()]);
        }
    };
    let (mut modules, mut missing) = (ModuleRows::new(), Vec::new());
    for (id, path) in stores {
        match dump_store(&path) {
            Ok(store) if store.is_empty() => {}
            Ok(store) => {
                modules.insert(id, store);
            }
            Err(error) => {
                tracing::warn!(module = %id, %error, "a module database cannot be read: its rows are not in the backup");
                missing.push(id);
            }
        }
    }
    (modules, missing)
}

const USER_TABLES: &str = "SELECT name FROM sqlite_master \
     WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name";

// Every user table in one module's database, whatever they are: the core does
// not know a module's schema and has no business learning it.
pub(super) fn dump_store(path: &Path) -> Result<StoreRows> {
    let conn = open_store(path)?;
    let names: Vec<String> = conn.column(USER_TABLES, [])?;
    let mut out = BTreeMap::new();
    for name in names {
        out.insert(
            name.clone(),
            dump_query(&conn, &format!("SELECT * FROM \"{name}\""))?,
        );
    }
    Ok(out)
}

pub(super) fn restore_modules(data_dir: &Path, doc: &BackupDoc, reset: bool) -> Restored {
    let mut restored = Restored {
        counts: Vec::new(),
        left_out: doc.missing_modules.clone(),
    };
    for (id, tables) in &doc.modules {
        let counts = installed_store(data_dir, id)
            .and_then(|store| restore_store(&store, tables, reset))
            .unwrap_or_else(|error| {
                tracing::warn!(module = %id, %error, "module rows not restored");
                Vec::new()
            });
        if counts.is_empty() && tables.values().any(|rows| !rows.is_empty()) {
            restored.left_out.push(id.clone());
        }
        restored
            .counts
            .extend(counts.into_iter().map(|(t, n)| (format!("{id}/{t}"), n)));
    }
    // The document is an uploaded file: what it calls a module may be anything.
    restored.left_out.retain(|id| is_module_id(id));
    restored
}

// The id is untrusted and lands in a path: anything but a reverse-DNS id could
// walk out of the data directory.
fn installed_store(data_dir: &Path, id: &str) -> Result<PathBuf> {
    ensure!(is_module_id(id), "not a module id");
    let store = data_dir
        .join(kroma_sqlite::MODULE_DATABASES_DIR)
        .join(id)
        .join(MODULE_STORE);
    ensure!(is_regular(&store), "the module is not installed here");
    Ok(store)
}

fn restore_store(path: &Path, tables: &StoreRows, reset: bool) -> Result<Vec<(String, usize)>> {
    let mut conn = open_store(path)?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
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
