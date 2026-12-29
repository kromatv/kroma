use super::*;
use crate::housekeeping::optimize;
use crate::testing::{temp_pool, TempPool};

const WHOSE_EPISODES: &str = "SELECT i.show_id FROM progress p JOIN items i ON i.id = p.item_id \
                              WHERE p.user_id = 'u'";

fn plan(pool: &TempPool, sql: &str) -> String {
    let conn = pool.get().unwrap();
    let mut stmt = conn.prepare(&format!("EXPLAIN QUERY PLAN {sql}")).unwrap();
    let steps = stmt.query_map([], |r| r.get::<_, String>(3)).unwrap();
    steps.map(Result::unwrap).collect::<Vec<_>>().join("\n")
}

fn count_of(pool: &TempPool, index: &str) -> String {
    pool.value("SELECT stat FROM sqlite_stat1 WHERE idx = ?1", [index])
        .unwrap()
}

#[test]
fn a_database_never_counted_reads_a_titles_facts_from_the_narrow_index() {
    let pool = temp_pool("planner-new");

    let steps = plan(&pool, WHOSE_EPISODES);

    assert!(steps.contains("COVERING INDEX idx_items_slim"), "{steps}");
}

#[test]
fn a_table_given_counts_is_given_them_for_each_of_its_indexes() {
    let pool = temp_pool("planner-whole");

    let left_out: Option<String> = pool
        .value(
            "SELECT group_concat(name) FROM sqlite_schema WHERE type = 'index' \
             AND tbl_name IN (SELECT tbl FROM sqlite_stat1 WHERE stat NOT LIKE '0 %') \
             AND name NOT IN (SELECT idx FROM sqlite_stat1 WHERE idx IS NOT NULL)",
            [],
        )
        .unwrap();

    assert_eq!(left_out, None);
}

#[test]
fn a_table_that_was_counted_keeps_its_own_count() {
    let pool = temp_pool("planner-counted");
    pool.sql(
        "INSERT INTO libraries (id, name, kind, path, added_at) VALUES ('l', 'L', 'movies', '/m', 't');
         INSERT INTO items (id, kind, title, container, library, added_at) VALUES ('a', 'movie', 'A', 'mkv', 'l', 't');
         ANALYZE items;",
    );

    assume_a_library(&pool.get().unwrap()).unwrap();

    assert_eq!(count_of(&pool, "idx_items_kind"), "1 1");
    assert_eq!(count_of(&pool, "idx_files_item"), "5000 1");
}

#[test]
fn counting_an_empty_library_leaves_the_counts_of_a_filled_one() {
    let pool = temp_pool("planner-empty");
    pool.sql("ANALYZE; DELETE FROM sqlite_stat1;");

    optimize(&pool).unwrap();

    assert_eq!(count_of(&pool, "idx_items_slim"), "5000 1 1 1 1 1 1 1");
}
