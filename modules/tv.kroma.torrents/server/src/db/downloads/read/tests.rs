use super::super::write::*;
use super::*;
use crate::db::test_support::{download, test_db};

#[test]
fn active_completed_and_dedup_queries() {
    let pool = test_db();
    for (id, status, at) in [
        ("d_q", "queued", 10),
        ("d_d", "downloading", 20),
        ("d_s", "seeding", 30),
        ("d_p", "paused", 40),
        ("d_c", "completed", 50),
        ("d_f", "failed", 60),
        ("d_r", "removed", 70),
        ("d_i", "imported", 80),
    ] {
        insert_download(&pool, &download(id, status, at)).unwrap();
    }
    let conn = pool.get().unwrap();

    let active: Vec<String> = active_downloads(&conn)
        .unwrap()
        .into_iter()
        .map(|d| d.id)
        .collect();
    assert_eq!(
        active,
        vec!["d_q".to_string(), "d_d".into(), "d_s".into(), "d_p".into()]
    );

    let completed: Vec<String> = completed_downloads(&conn)
        .unwrap()
        .into_iter()
        .map(|d| d.id)
        .collect();
    assert_eq!(completed, vec!["d_c".to_string()]);

    assert_eq!(
        active_download_by_url(&conn, "magnet:?xt=urn:btih:d_d")
            .unwrap()
            .map(|d| d.id),
        Some("d_d".to_string())
    );
    assert!(active_download_by_url(&conn, "magnet:?xt=urn:btih:d_f")
        .unwrap()
        .is_none());
    assert!(active_download_by_url(&conn, "magnet:?xt=urn:btih:none")
        .unwrap()
        .is_none());
}

#[test]
fn other_active_download_with_ref_dedups_by_engine_ref() {
    let pool = test_db();
    let mut a = download("a", "downloading", 10);
    a.client_ref = "ref-a".into();
    let mut b = download("b", "downloading", 20);
    b.client_ref = "ref-a".into();
    let mut c = download("c", "failed", 30);
    c.client_ref = "ref-b".into();
    insert_download(&pool, &a).unwrap();
    insert_download(&pool, &b).unwrap();
    insert_download(&pool, &c).unwrap();

    let conn = pool.get().unwrap();
    assert_eq!(
        other_active_download_with_ref(&conn, "a", "ref-a")
            .unwrap()
            .map(|d| d.id),
        Some("b".to_string())
    );
    assert!(other_active_download_with_ref(&conn, "a", "")
        .unwrap()
        .is_none());
    assert!(other_active_download_with_ref(&conn, "x", "ref-b")
        .unwrap()
        .is_none());
}
