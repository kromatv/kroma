use std::collections::HashMap;
use std::time::Duration;

use crate::failed_reads::library_with_a_started_episode;
use crate::testing::TempPool;
use crate::{
    drop_unconfigured_libraries, export_portable, import_portable, mark_suggestion_asked,
    note_rows_shown, prune_wanted, set_suggestion, small_downloads, unsettle_shows, PageShown,
    Pool, Result, RowHead,
};

type Write = fn(&Pool) -> Result<()>;

const READ_THEN_WRITE: &[(&str, Write)] = &[
    ("the rows a page showed", |p| {
        let on = PageShown {
            user_id: "u1".into(),
            page: "home".into(),
            day: 1,
        };
        let row = RowHead {
            section: "trending".into(),
            titles: vec!["e1".into()],
        };
        note_rows_shown(p, &on, &[row])
    }),
    ("the libraries no longer configured", |p| {
        drop_unconfigured_libraries(p, &[]).map(drop)
    }),
    ("the shows a walk left unsettled", |p| {
        unsettle_shows(p, &["s1".to_string()].into())
    }),
    ("the units no longer wanted", |p| {
        prune_wanted(p, "r1", &["w2".into()]).map(drop)
    }),
    ("the end of a wait for a small download", |p| {
        small_downloads::settle(p, "e1").map(drop)
    }),
    ("the languages a suggestion was asked in", |p| {
        mark_suggestion_asked(p, "e1", &["fr"])
    }),
    ("a backup laid over what is there", |p| {
        let folder = p.path().parent().unwrap();
        import_portable(p, folder, &export_portable(p, folder)?, false).map(drop)
    }),
];

fn library_with_something_to_change() -> TempPool {
    let pool = library_with_a_started_episode();
    pool.sql("INSERT INTO requests (id,kind,tmdb_id,title,created_at,updated_at) VALUES ('r1','show',1,'S',1,1)");
    pool.sql("INSERT INTO wanted (id,request_id,kind,tmdb_id,title,updated_at) VALUES ('w1','r1','episode',1,'S',1)");
    set_suggestion(&pool, "e1", &["s1".into()], &HashMap::new(), &["en"]).unwrap();
    pool
}

fn while_another_write_ends(pool: &TempPool, write: Write) -> Result<()> {
    let holder = pool.get()?;
    holder.execute_batch("BEGIN IMMEDIATE; UPDATE users SET username = 'eva' WHERE id = 'u1'")?;
    let shared: Pool = (**pool).clone();
    let writing = std::thread::spawn(move || write(&shared));
    std::thread::sleep(Duration::from_millis(100));
    holder.execute_batch("COMMIT")?;
    writing.join().unwrap()
}

#[test]
fn a_write_that_reads_first_waits_for_the_one_before_it() {
    let written = READ_THEN_WRITE.iter().map(|(what, write)| {
        let pool = library_with_something_to_change();
        (what, while_another_write_ends(&pool, *write))
    });
    let written: Vec<_> = written.collect();

    assert!(written.iter().all(|(_, done)| done.is_ok()), "{written:#?}");
}
