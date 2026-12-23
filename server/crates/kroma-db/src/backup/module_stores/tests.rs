use super::*;
use crate::backup::test_support::*;
use crate::backup::{export_portable, import_portable};

#[test]
fn a_modules_own_database_travels_with_the_backup() {
    // The indexer API keys and download-client passwords moved out of the
    // core database, and losing them in a restore would be the whole point
    // of a backup gone.
    let src = fresh_pool("mod-src");
    let src_dir = data_dir(&src);
    seed_indexer_store(
        &src_dir,
        "INSERT INTO indexers VALUES ('ix1','Jackett','secret',1);",
    );

    let doc = export_portable(&src, &src_dir).unwrap();
    let dumped = &doc.modules["tv.kroma.indexer"]["indexers"];
    assert_eq!(dumped.len(), 1);
    assert_eq!(dumped[0]["api_key"], Value::from("secret"));

    // The target has the module installed and started, so its schema exists.
    let dst = fresh_pool("mod-dst");
    let dst_dir = data_dir(&dst);
    let dst_store = seed_indexer_store(&dst_dir, "");

    let summary = import_portable(&dst, &dst_dir, &doc, false).unwrap();
    assert!(
        summary.contains(&("tv.kroma.indexer/indexers".to_string(), 1)),
        "{summary:?}"
    );
    assert_eq!(store_count(&dst_store, "indexers"), 1);
    let key: String = Connection::open(&dst_store)
        .unwrap()
        .query_row("SELECT api_key FROM indexers WHERE id='ix1'", [], |r| {
            r.get(0)
        })
        .unwrap();
    assert_eq!(key, "secret");
}

#[test]
fn rows_for_a_module_this_server_does_not_have_are_left_in_the_document() {
    // Restoring onto a server where the module is not installed must not
    // fail the restore, and must not invent a database for it either.
    let dst = fresh_pool("mod-absent");
    let dir = data_dir(&dst);
    let mut doc = empty_doc();
    doc.modules.insert(
        "tv.kroma.indexer".into(),
        BTreeMap::from([(
            "indexers".to_string(),
            vec![Map::from_iter([("id".to_string(), Value::from("ix1"))])],
        )]),
    );

    assert!(import_portable(&dst, &dir, &doc, false).unwrap().is_empty());
    assert!(!dir
        .join("databases/tv.kroma.indexer/module.sqlite")
        .exists());
}

#[test]
fn a_module_id_that_is_a_path_never_becomes_one() {
    let dst = fresh_pool("mod-traversal");
    let dir = data_dir(&dst);
    let outside = dir.join("outside");
    let store = seed_indexer_store(&outside, "");
    let mut doc = empty_doc();
    doc.modules.insert(
        "../outside/databases/tv.kroma.indexer".into(),
        BTreeMap::from([(
            "indexers".to_string(),
            vec![Map::from_iter([
                ("id".to_string(), Value::from("ix1")),
                ("name".to_string(), Value::from("J")),
                ("api_key".to_string(), Value::from("k")),
                ("created_at".to_string(), Value::from(1)),
            ])],
        )]),
    );

    assert!(import_portable(&dst, &dir, &doc, false).unwrap().is_empty());
    assert_eq!(store_count(&store, "indexers"), 0);
}

#[cfg(unix)]
fn indexer_rows() -> BTreeMap<String, Vec<Map<String, Value>>> {
    BTreeMap::from([(
        "indexers".to_string(),
        vec![Map::from_iter([
            ("id".to_string(), Value::from("ix1")),
            ("name".to_string(), Value::from("J")),
            ("api_key".to_string(), Value::from("k")),
            ("created_at".to_string(), Value::from(1)),
        ])],
    )])
}

#[cfg(unix)]
#[test]
fn an_export_never_follows_a_link_named_like_a_modules_database() {
    let src = fresh_pool("mod-export-link");
    let dir = data_dir(&src);
    let store = kroma_sqlite::module_databases_dir(&dir, "tv.kroma.indexer");
    std::fs::create_dir_all(&store).unwrap();
    std::os::unix::fs::symlink(src.path(), store.join("module.sqlite")).unwrap();

    let doc = export_portable(&src, &dir).unwrap();

    assert!(doc.modules.is_empty(), "{:?}", doc.modules.keys());
}

#[cfg(unix)]
#[test]
fn a_restore_never_writes_through_a_link() {
    let dst = fresh_pool("mod-restore-link");
    let dir = data_dir(&dst);
    let outside = seed_indexer_store(&dir.join("outside"), "");
    let store = kroma_sqlite::module_databases_dir(&dir, "tv.kroma.indexer");
    std::fs::create_dir_all(&store).unwrap();
    std::os::unix::fs::symlink(&outside, store.join("module.sqlite")).unwrap();
    let mut doc = empty_doc();
    doc.modules
        .insert("tv.kroma.indexer".into(), indexer_rows());

    let summary = import_portable(&dst, &dir, &doc, true).unwrap();

    assert!(summary.is_empty(), "{summary:?}");
    assert_eq!(store_count(&outside, "indexers"), 0);
}

#[cfg(unix)]
#[test]
fn a_restore_never_writes_through_a_journal_that_is_a_link() {
    let dst = fresh_pool("mod-restore-journal-link");
    let dir = data_dir(&dst);
    let store = seed_indexer_store(&dir, "");
    let elsewhere = dir.join("elsewhere");
    std::fs::write(&elsewhere, "untouched").unwrap();
    std::os::unix::fs::symlink(&elsewhere, kroma_sqlite::journal_of(&store, "-wal")).unwrap();
    let mut doc = empty_doc();
    doc.modules
        .insert("tv.kroma.indexer".into(), indexer_rows());

    let summary = import_portable(&dst, &dir, &doc, false).unwrap();

    assert!(summary.is_empty(), "{summary:?}");
    assert_eq!(std::fs::read_to_string(&elsewhere).unwrap(), "untouched");
}
