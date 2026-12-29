use super::*;
use crate::db::testing::{temp_pool, TempPool};
use crate::test_support::tables::{tables_read, unwatched};

fn library_of_one_film(name: &str) -> TempPool {
    let pool = temp_pool(name);
    pool.execute(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('films','Films','movies','/x','t')",
        [],
    )
    .unwrap();
    add_film(&pool, "one");
    pool
}

fn add_film(pool: &Pool, id: &str) {
    pool.execute(
        "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
         VALUES (?1,'movie',?1,'mkv','films','t','{\"posterUrl\":\"/p.webp\"}')",
        [id],
    )
    .unwrap();
    pool.execute(
        "INSERT INTO files (id,item_id,abs_path,size) VALUES (?1 || '-f',?1,'/x/' || ?1,1000)",
        [id],
    )
    .unwrap();
}

fn told(totals: &Totals, pool: &Pool) -> (usize, usize, i64, i64, usize) {
    let (_, items, _) = totals.counts(pool).unwrap();
    let (described, _, _) = totals.described(pool).unwrap();
    (
        items,
        totals.libraries(pool).unwrap()[0].item_count,
        totals.media_bytes(pool).unwrap(),
        described,
        totals.lean(pool).unwrap().items.len(),
    )
}

#[test]
fn a_film_that_comes_is_in_every_total_at_once() {
    let pool = library_of_one_film("totals-again");
    let totals = Totals::new(&pool);

    let before = told(&totals, &pool);
    add_film(&pool, "two");
    let after = told(&totals, &pool);

    assert_eq!(before, (1, 1, 1000, 1, 1));
    assert_eq!(after, (2, 2, 2000, 2, 2));
}

#[test]
fn a_total_asked_for_again_is_not_read_again() {
    kroma_perf::install();
    let pool = library_of_one_film("totals-held");
    let totals = Totals::new(&pool);
    told(&totals, &pool);

    let read = tables_read(&pool, "totals.test.held", || {
        told(&totals, &pool);
    });

    assert!(read.is_empty(), "{read:?}");
}

fn unwatched_by(watched: &[&str], (pool, name): (&Pool, &str), read: fn(&Pool)) -> Vec<String> {
    let job = format!("totals.test.{name}");
    unwatched(&tables_read(pool, &job, || read(pool)), watched)
}

#[test]
fn every_table_a_total_reads_is_watched() {
    kroma_perf::install();
    let pool = library_of_one_film("totals-tables");

    let counts = unwatched_by(db::COUNTED_FROM, (&pool, "counts"), |pool| {
        db::counts(pool).unwrap();
    });
    let libraries = unwatched_by(db::LIBRARIES_FROM, (&pool, "libraries"), |pool| {
        db::list_libraries(pool).unwrap();
    });
    let bytes = unwatched_by(db::MEDIA_BYTES_FROM, (&pool, "bytes"), |pool| {
        db::total_media_bytes(pool).unwrap();
    });
    let described = unwatched_by(db::DESCRIBED_FROM, (&pool, "described"), |pool| {
        db::metadata_counts(pool).unwrap();
    });
    let lean = unwatched_by(db::pipeline::LEAN_FROM, (&pool, "lean"), |pool| {
        raw_items(pool).unwrap();
        raw_shows(pool).unwrap();
    });

    assert_eq!(
        [counts, libraries, bytes, described, lean].concat(),
        [""; 0]
    );
}
