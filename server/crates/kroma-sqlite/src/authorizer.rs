//! The authorizer behind a scoped pool. SQLite calls it for every action while a
//! statement is prepared.

use std::collections::{BTreeMap, BTreeSet};
use std::sync::Arc;

use anyhow::Result;
use rusqlite::hooks::{AuthAction, AuthContext, Authorization};
use rusqlite::Connection;

use crate::Grant;

/// Reading a table's schema is not reading its data, and denying it breaks
/// `PRAGMA table_info` and rusqlite's own column lookups for statements that are
/// otherwise allowed.
const SCHEMA_TABLES: [&str; 3] = ["sqlite_master", "sqlite_schema", "sqlite_temp_master"];

const OWN_FILE_PRAGMAS: [&str; 12] = [
    "user_version",
    "foreign_keys",
    "foreign_key_check",
    "foreign_key_list",
    "table_info",
    "table_xinfo",
    "index_list",
    "index_info",
    "journal_mode",
    "busy_timeout",
    "synchronous",
    "defer_foreign_keys",
];

// `None` as the column set means the whole table.
type Tables = BTreeMap<String, Option<BTreeSet<String>>>;

struct Compiled {
    read: Tables,
    write: Tables,
}

fn columns_by_table(entries: &[String]) -> Tables {
    let mut out: Tables = BTreeMap::new();
    for entry in entries {
        let entry = entry.trim();
        if entry.is_empty() {
            continue;
        }
        match entry.split_once('.') {
            None => {
                out.insert(entry.to_ascii_lowercase(), None);
            }
            Some((table, column)) => {
                let slot = out
                    .entry(table.trim().to_ascii_lowercase())
                    .or_insert_with(|| Some(BTreeSet::new()));
                // A whole-table entry beside a column entry keeps the wider one.
                if let Some(cols) = slot {
                    cols.insert(column.trim().to_ascii_lowercase());
                }
            }
        }
    }
    out
}

fn allows(tables: &Tables, table: &str, column: &str) -> bool {
    match tables.get(&table.to_ascii_lowercase()) {
        None => false,
        Some(None) => true,
        // SQLite passes an empty column for a table-level touch (`count(*)`).
        Some(Some(cols)) => column.is_empty() || cols.contains(&column.to_ascii_lowercase()),
    }
}

// INSERT writes every column of a row and DELETE removes every column of one,
// so neither is expressible as a column grant: they need the whole table.
fn allows_whole_table(tables: &Tables, table: &str) -> bool {
    matches!(tables.get(&table.to_ascii_lowercase()), Some(None))
}

/// Where a denial happened, for the log line. A bare `SQLITE_AUTH` says only
/// "not authorized", which is unhelpful three layers down a module's data access.
fn describe(action: &AuthAction<'_>) -> String {
    match action {
        AuthAction::Read {
            table_name,
            column_name,
        } => format!("read {table_name}.{column_name}"),
        AuthAction::Insert { table_name } => format!("insert into {table_name}"),
        AuthAction::Update {
            table_name,
            column_name,
        } => {
            format!("update {table_name}.{column_name}")
        }
        AuthAction::Delete { table_name } => format!("delete from {table_name}"),
        AuthAction::Attach { filename } => format!("attach {filename}"),
        AuthAction::Pragma { pragma_name, .. } => format!("pragma {pragma_name}"),
        other => format!("{other:?}"),
    }
}

fn granted(grant: &Compiled, action: &AuthAction<'_>) -> bool {
    match action {
        // The umbrella actions a legal statement always raises. They carry no
        // table, so the per-table checks below are what actually gate the data.
        AuthAction::Select
        | AuthAction::Function { .. }
        | AuthAction::Transaction { .. }
        | AuthAction::Savepoint { .. } => true,

        AuthAction::Read {
            table_name,
            column_name,
        } => SCHEMA_TABLES.contains(table_name) || allows(&grant.read, table_name, column_name),
        AuthAction::Insert { table_name } | AuthAction::Delete { table_name } => {
            allows_whole_table(&grant.write, table_name)
        }
        AuthAction::Update {
            table_name,
            column_name,
        } => allows(&grant.write, table_name, column_name),

        // Everything else -- DDL, ATTACH, PRAGMA, extension loading, REINDEX --
        // is denied outright. A module's own schema belongs in its own file, and
        // ATTACH would otherwise re-open the core database under a name the
        // per-table rules above never see.
        _ => false,
    }
}

fn stays_in_its_file(action: &AuthAction<'_>) -> bool {
    match action {
        AuthAction::Attach { .. } | AuthAction::Detach { .. } => false,
        AuthAction::Pragma { pragma_name, .. } => OWN_FILE_PRAGMAS
            .iter()
            .any(|allowed| allowed.eq_ignore_ascii_case(pragma_name)),
        AuthAction::Function { function_name } => {
            !function_name.eq_ignore_ascii_case("load_extension")
        }
        _ => true,
    }
}

enum Rule {
    Granted(Compiled),
    OwnFile,
}

impl Rule {
    fn allows(&self, action: &AuthAction<'_>) -> bool {
        match self {
            Self::Granted(grant) => granted(grant, action),
            Self::OwnFile => stays_in_its_file(action),
        }
    }

    fn refusal(&self) -> &'static str {
        match self {
            Self::Granted(_) => "module storage grant does not cover this statement",
            Self::OwnFile => "a module asked for something outside its own database",
        }
    }
}

fn decide(module_id: &str, rule: &Rule, action: &AuthAction<'_>) -> Authorization {
    if rule.allows(action) {
        return Authorization::Allow;
    }
    let refusal = rule.refusal();
    tracing::warn!(module = %module_id, denied = %describe(action), "{refusal}");
    Authorization::Deny
}

/// The authorizer a scoped [`crate::Pool`] installs on each connection it opens.
pub(crate) struct Scope {
    module_id: String,
    rule: Arc<Rule>,
}

impl Scope {
    pub(crate) fn granted(module_id: &str, grant: &Grant) -> Self {
        Self::ruled(module_id, Rule::Granted(compile(grant)))
    }

    pub(crate) fn own_file(module_id: &str) -> Self {
        Self::ruled(module_id, Rule::OwnFile)
    }

    fn ruled(module_id: &str, rule: Rule) -> Self {
        Self {
            module_id: module_id.to_string(),
            rule: Arc::new(rule),
        }
    }

    pub(crate) fn is_own_file(&self) -> bool {
        matches!(*self.rule, Rule::OwnFile)
    }

    pub(crate) fn install(&self, conn: &Connection) -> Result<()> {
        let module_id = self.module_id.clone();
        let rule = Arc::clone(&self.rule);
        conn.authorizer(Some(move |asked: AuthContext<'_>| {
            decide(&module_id, &rule, &asked.action)
        }))?;
        Ok(())
    }
}

// Unparseable entries are dropped rather than failing the module: a typo in a
// manifest costs that one grant, loudly, not the whole boot.
fn compile(grant: &Grant) -> Compiled {
    Compiled {
        read: columns_by_table(&grant.read),
        write: columns_by_table(&grant.write),
    }
}

#[cfg(test)]
mod tests;
