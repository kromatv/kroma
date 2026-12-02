use kroma_sqlite::Change;
use rusqlite::Connection;

use super::CORE;

fn before_reactions() -> Connection {
    let conn = Connection::open_in_memory().unwrap();
    conn.execute_batch(CORE.baseline).unwrap();
    for step in CORE
        .steps
        .iter()
        .take_while(|step| step.name != "0057_reactions")
    {
        step.apply(&conn).unwrap();
    }
    conn
}

fn reactions_step() -> &'static kroma_sqlite::Step {
    CORE.steps
        .iter()
        .find(|step| step.name == "0057_reactions")
        .unwrap()
}

#[test]
fn every_title_a_viewer_was_not_interested_in_becomes_not_for_me() {
    let conn = before_reactions();
    conn.execute_batch(
        "PRAGMA foreign_keys = OFF; \
         INSERT INTO not_interested (user_id, title_id, at) VALUES ('u1', 'dune', 10), ('u2', 'heat', 20);",
    )
    .unwrap();

    reactions_step().apply(&conn).unwrap();

    let rows: Vec<(String, String, i64, i64)> = conn
        .prepare("SELECT user_id, title_id, score, at FROM reactions ORDER BY at")
        .unwrap()
        .query_map([], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?, r.get(3)?)))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    assert_eq!(
        rows,
        [
            ("u1".into(), "dune".into(), -1, 10),
            ("u2".into(), "heat".into(), -1, 20)
        ]
    );
}
