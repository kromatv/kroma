use rusqlite::{params, Connection};

use kroma::db::testing::TempPool;

use super::{apply_migrations, DownloadClientRow, DownloadRow, Pool, Run, MIGRATIONS, STEPS};

// A fresh temp DB with the core schema (via `temp_pool`, so the `requests`
// table the downloads FK points at exists) plus this module's own tables.
pub(crate) fn test_db() -> TempPool {
    let pool = kroma::db::testing::temp_pool("torrents-test");
    own_schema(&pool.get().unwrap());
    pool
}

pub(crate) fn own_schema(conn: &Connection) {
    apply_migrations(conn, MIGRATIONS).unwrap();
    for step in STEPS {
        if let Run::Sql(sql) = step.run {
            apply_migrations(conn, sql).unwrap();
        }
    }
}

pub(crate) fn client(id: &str, priority: i32, enabled: bool, created_at: i64) -> DownloadClientRow {
    DownloadClientRow {
        id: id.into(),
        kind: "rqbit".into(),
        name: format!("Client {id}"),
        url: "http://host".into(),
        username: "user".into(),
        password: "secret".into(),
        settings: Default::default(),
        folders: Default::default(),
        enabled,
        priority,
        created_at,
    }
}

pub(crate) fn download(id: &str, status: &str, grabbed_at: i64) -> DownloadRow {
    DownloadRow {
        id: id.into(),
        client_id: "embedded".into(),
        kind: "movie".into(),
        tmdb_id: Some(42),
        title: Some("Dune".into()),
        year: Some(2021),
        release_title: format!("Rel.{id}.mkv"),
        magnet_or_url: format!("magnet:?xt=urn:btih:{id}"),
        size_bytes: Some(1024),
        score: Some(5),
        status: status.into(),
        grabbed_at,
        protocol: "torrent".into(),
        ..DownloadRow::default()
    }
}

// Seeds a bare `requests` row so a download's `request_id` FK is satisfiable.
pub(super) fn seed_request(pool: &Pool, id: &str, title: &str) {
    pool.execute(
        "INSERT INTO requests (id,kind,tmdb_id,title,status,created_at,updated_at) \
             VALUES (?1,'movie',1,?2,'pending',0,0)",
        params![id, title],
    )
    .unwrap();
}

pub(super) fn seeded_ledger() -> TempPool {
    let pool = test_db();
    for (id, status, at) in [
        ("d_q", "queued", 10),
        ("d_d", "downloading", 20),
        ("d_s", "seeding", 30),
        ("d_c", "completed", 40),
        ("d_f", "failed", 50),
    ] {
        super::insert_download(&pool, &download(id, status, at)).unwrap();
    }
    pool
}
