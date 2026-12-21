use rusqlite::Connection;

use super::*;
use crate::db::test_support::{download, test_db};

fn seed_request(conn: &Connection, title: &str, poster: Option<&str>) {
    conn.execute(
        "INSERT INTO requests (id,kind,tmdb_id,title,poster_url,status,created_at,updated_at) \
         VALUES ('r1','movie',42,?1,?2,'approved',0,0)",
        rusqlite::params![title, poster],
    )
    .unwrap();
}

fn seed_catalog(conn: &Connection) {
    conn.execute_batch(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('films','Films','movies','/m','t');\
         INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('series','Series','shows','/s','t');\
         INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m1','movie','Dune','mkv','films','t');\
         INSERT INTO shows (id,title,library,added_at) VALUES ('s1','The Office','series','t');\
         INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,updated_at) VALUES ('item','m1',42,0);\
         INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,updated_at) VALUES ('show','s1',2316,0);",
    )
    .unwrap();
}

#[test]
fn a_linked_row_shows_its_pinned_title_and_an_unlinked_one_shows_the_release() {
    let pool = test_db();
    let conn = pool.get().unwrap();
    let linked = download("d1", "completed", 0);
    let mut orphan = download("d2", "completed", 0);
    orphan.tmdb_id = None;
    orphan.title = Some("stale guess".into());

    assert_eq!(about(&conn, &linked).title, "Dune");
    assert_eq!(about(&conn, &orphan).title, "Rel.d2.mkv");
}

#[test]
fn a_blank_pinned_title_falls_back_to_the_release() {
    let pool = test_db();
    let conn = pool.get().unwrap();
    let mut row = download("d1", "completed", 0);
    row.title = Some("  ".into());

    assert_eq!(about(&conn, &row).title, "Rel.d1.mkv");
}

#[test]
fn the_request_names_the_title_and_lends_its_poster() {
    let pool = test_db();
    let conn = pool.get().unwrap();
    seed_request(
        &conn,
        "Dune: Part One",
        Some("https://image.tmdb.org/t/p/w500/dune.jpg"),
    );
    let mut row = download("d1", "completed", 0);
    row.request_id = Some("r1".into());

    let found = about(&conn, &row);

    assert_eq!(found.title, "Dune: Part One");
    assert_eq!(
        found.poster_url.as_deref(),
        Some("https://image.tmdb.org/t/p/w500/dune.jpg")
    );
}

#[test]
fn a_row_with_no_request_has_no_poster() {
    let pool = test_db();
    let conn = pool.get().unwrap();

    assert_eq!(
        about(&conn, &download("d1", "completed", 0)).poster_url,
        None
    );
}

#[test]
fn a_title_the_library_holds_has_a_page_on_its_shelf() {
    let pool = test_db();
    let conn = pool.get().unwrap();
    seed_catalog(&conn);
    let movie = download("d1", "completed", 0);
    let mut episode = download("d2", "completed", 0);
    episode.kind = "show".into();
    episode.tmdb_id = Some(2316);

    assert_eq!(
        about(&conn, &movie).page(&movie.kind).as_deref(),
        Some("/movies/m1")
    );
    assert_eq!(
        about(&conn, &episode).page(&episode.kind).as_deref(),
        Some("/shows/s1")
    );
}

#[test]
fn a_title_the_library_lacks_has_no_page() {
    let pool = test_db();
    let conn = pool.get().unwrap();

    assert_eq!(
        about(&conn, &download("d1", "completed", 0)).page("movie"),
        None
    );
}

#[test]
fn a_row_without_a_tmdb_id_is_not_matched_to_a_title_stored_without_one() {
    let pool = test_db();
    let conn = pool.get().unwrap();
    conn.execute_batch(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('films','Films','movies','/m','t');\
         INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m0','movie','Home video','mkv','films','t');\
         INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,updated_at) VALUES ('item','m0',0,0);",
    )
    .unwrap();
    let mut unmatched = download("d1", "completed", 0);
    unmatched.tmdb_id = Some(0);

    assert_eq!(about(&conn, &unmatched).local_id, None);
}
