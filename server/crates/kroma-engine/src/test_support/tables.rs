//! Which tables a read of the database opens, to compare with the ones a held
//! value is let go by.

use std::collections::BTreeSet;

use kroma_perf::{Window, profiler};

use crate::db::Pool;

/// The tables `read` opens, itself or through an index. One whose writes nobody
/// is told of is named `without rowid`. `job` names the read in the profiler, so
/// it is said once in a test run, and [`kroma_perf::install`] is called before
/// the pool is opened.
pub(crate) fn tables_read(pool: &Pool, job: &str, read: impl FnOnce()) -> BTreeSet<String> {
    kroma_perf::job(job, read);
    let scopes = profiler().window(Window::Hour).scopes;
    let (_, run) = scopes.iter().find(|(scope, _)| scope.name == job).unwrap();
    let ran = run.parts.keys().filter_map(|key| profiler().describe(*key));
    ran.filter(|part| part.kind == "sql" && reads(&part.label))
        .flat_map(|part| tables_opened(pool, &part.label))
        .collect()
}

/// Those of the tables `read` that are not `watched`.
pub(crate) fn unwatched(read: &BTreeSet<String>, watched: &[&str]) -> Vec<String> {
    assert!(!read.is_empty(), "nothing was measured");
    read.iter()
        .filter(|table| !watched.contains(&table.as_str()))
        .cloned()
        .collect()
}

fn reads(statement: &str) -> bool {
    ["SELECT", "WITH"].iter().any(|word| statement.starts_with(word))
}

fn tables_opened(pool: &Pool, statement: &str) -> Vec<String> {
    let conn = pool.get().unwrap();
    let explained = format!("EXPLAIN {}", statement.replace("?…", "?"));
    let mut explain = conn.prepare(&explained).unwrap();
    let mut steps = explain.raw_query();
    let mut opened = Vec::new();
    while let Some(step) = steps.next().unwrap() {
        if step.get::<_, String>(1).unwrap() == "OpenRead" {
            let root: i64 = step.get(3).unwrap();
            let named = "SELECT s.tbl_name || iif(t.wr, ' without rowid', '') \
                FROM sqlite_schema s JOIN pragma_table_list t ON t.schema = 'main' AND t.name = s.tbl_name \
                WHERE s.rootpage = ?1";
            opened.push(conn.query_row(named, [root], |r| r.get(0)).unwrap());
        }
    }
    opened
}
