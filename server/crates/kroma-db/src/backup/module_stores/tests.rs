use super::*;
use crate::backup::test_support::*;
use crate::backup::{export_portable, import_portable};

#[test]
fn a_modules_own_database_travels_with_the_backup() {
    let src = fresh_pool("mod-src");
    let src_dir = data_dir(&src);
    seed_indexer_store(
        &src_dir,
        "INSERT INTO indexers VALUES ('ix1','Jackett','secret',1);",
    );

    let broken = kroma_sqlite::module_databases_dir(&src_dir, "tv.kroma.broken");
    std::fs::create_dir_all(&broken).unwrap();
    std::fs::write(broken.join(MODULE_STORE), "not a database").unwrap();

    let doc = export_portable(&src, &src_dir).unwrap();
    assert_eq!(doc.modules.len(), 1);
    let dumped = &doc.modules["tv.kroma.indexer"]["indexers"];
    assert_eq!(dumped.len(), 1);
    assert_eq!(dumped[0]["api_key"], Value::from("secret"));

    let dst = fresh_pool("mod-dst");
    let dst_dir = data_dir(&dst);
    let dst_store = seed_indexer_store(&dst_dir, "");

    let summary = import_portable(&dst, &dst_dir, &doc, false).unwrap();
    assert!(
        summary
            .counts
            .contains(&("tv.kroma.indexer/indexers".to_string(), 1)),
        "{summary:?}"
    );
    assert_eq!(summary.left_out, ["tv.kroma.broken"]);
    import_portable(&dst, &dst_dir, &doc, true).unwrap();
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
fn rows_for_a_module_this_server_does_not_have_stay_in_the_backup_and_the_module_is_named() {
    let dst = fresh_pool("mod-absent");
    let dir = data_dir(&dst);
    let mut doc = empty_doc();
    doc.modules
        .insert("tv.kroma.indexer".into(), indexer_rows());
    doc.modules.insert(
        "tv.kroma.empty".into(),
        BTreeMap::from([("notes".to_string(), Vec::new())]),
    );

    let summary = import_portable(&dst, &dir, &doc, false).unwrap();

    assert!(summary.counts.is_empty(), "{summary:?}");
    assert_eq!(summary.left_out, ["tv.kroma.indexer"]);
    assert!(
        !dir.join("databases/tv.kroma.indexer/module.sqlite")
            .exists()
    );
}

#[test]
fn a_module_whose_database_has_no_place_for_any_of_the_rows_is_named() {
    let dst = fresh_pool("mod-other-tables");
    let dir = data_dir(&dst);
    seed_indexer_store(&dir, "DROP TABLE indexers;");
    let mut doc = empty_doc();
    doc.modules
        .insert("tv.kroma.indexer".into(), indexer_rows());

    let restored = import_portable(&dst, &dir, &doc, false).unwrap();

    assert_eq!(restored.counts, []);
    assert_eq!(restored.left_out, ["tv.kroma.indexer"]);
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
        indexer_rows(),
    );

    let summary = import_portable(&dst, &dir, &doc, false).unwrap();

    assert_eq!(summary, Restored::default());
    assert_eq!(store_count(&store, "indexers"), 0);
}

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

    assert!(summary.counts.is_empty(), "{summary:?}");
    assert_eq!(summary.left_out, ["tv.kroma.indexer"]);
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

    assert!(summary.counts.is_empty(), "{summary:?}");
    assert_eq!(summary.left_out, ["tv.kroma.indexer"]);
    assert_eq!(std::fs::read_to_string(&elsewhere).unwrap(), "untouched");
}

#[test]
fn a_module_id_is_words_joined_by_dots() {
    let long = "a".repeat(128);
    for id in ["tv.kroma.torrents", "a", "A_b-9.c", long.as_str()] {
        assert!(is_module_id(id), "{id}");
    }

    let too_long = "a".repeat(129);
    for id in [
        "",
        ".",
        ".hidden",
        "a..b",
        "a.",
        "tv kroma",
        "a/b",
        "tv.kroma.\u{e9}",
        too_long.as_str(),
    ] {
        assert!(!is_module_id(id), "{id}");
    }
}

#[test]
fn only_a_folder_named_like_a_module_that_holds_a_database_is_exported() {
    let src = fresh_pool("mod-folders");
    let dir = data_dir(&src);
    seed_indexer_store(&dir, "");
    let stores = dir.join(kroma_sqlite::MODULE_DATABASES_DIR);
    let store = stores.join("tv.kroma.indexer").join(MODULE_STORE);
    std::fs::create_dir_all(stores.join("not a module")).unwrap();
    std::fs::copy(&store, stores.join("not a module").join(MODULE_STORE)).unwrap();
    std::fs::create_dir_all(stores.join("tv.kroma.empty")).unwrap();

    let found = module_stores(&dir).unwrap();

    assert_eq!(found, [("tv.kroma.indexer".to_string(), store)]);
}

#[test]
fn a_database_that_cannot_be_read_is_named_and_the_others_are_exported() {
    let src = fresh_pool("mod-unread");
    let dir = data_dir(&src);
    seed_indexer_store(&dir, "");
    let broken = dir
        .join(kroma_sqlite::MODULE_DATABASES_DIR)
        .join("tv.kroma.broken");
    std::fs::create_dir_all(&broken).unwrap();
    std::fs::write(broken.join(MODULE_STORE), "not a database".repeat(100)).unwrap();

    let doc = export_portable(&src, &dir).unwrap();

    assert_eq!(doc.missing_modules, ["tv.kroma.broken"]);
    assert!(doc.modules.contains_key("tv.kroma.indexer"));
}

#[test]
fn a_folder_of_databases_that_cannot_be_listed_is_not_an_empty_one() {
    let src = fresh_pool("mod-unlisted");
    let dir = data_dir(&src);
    std::fs::write(dir.join(kroma_sqlite::MODULE_DATABASES_DIR), "a file").unwrap();

    let doc = export_portable(&src, &dir).unwrap();

    assert_eq!(doc.missing_modules, ["every module"]);
}

#[test]
fn a_table_the_module_does_not_have_is_passed_over() {
    let dst = fresh_pool("mod-tables");
    let dir = data_dir(&dst);
    let store = seed_indexer_store(&dir, "CREATE TABLE \"odd name\" (id TEXT);");
    let row = || vec![Map::from_iter([("id".to_string(), Value::from("ix1"))])];
    let tables = BTreeMap::from([("gone".to_string(), row()), ("odd name".to_string(), row())]);

    let summary = restore_store(&store, &tables, false).unwrap();

    assert!(summary.is_empty(), "{summary:?}");
}

#[test]
fn rows_restored_while_the_module_is_writing_wait_for_it() {
    let src = fresh_pool("mod-busy-src");
    let src_dir = data_dir(&src);
    seed_indexer_store(
        &src_dir,
        "INSERT INTO indexers VALUES ('ix1','Jackett','k',1);",
    );
    let doc = export_portable(&src, &src_dir).unwrap();
    let dst = fresh_pool("mod-busy-dst");
    let dst_dir = data_dir(&dst);
    let module =
        Connection::open(seed_indexer_store(&dst_dir, "PRAGMA journal_mode = WAL;")).unwrap();
    module
        .execute_batch("BEGIN IMMEDIATE; INSERT INTO indexers VALUES ('ix2','Prowlarr','k',1)")
        .unwrap();

    let restoring = std::thread::spawn(move || import_portable(&dst, &dst_dir, &doc, false));
    std::thread::sleep(std::time::Duration::from_millis(100));
    module.execute_batch("COMMIT").unwrap();
    let restored = restoring.join().unwrap().unwrap();

    assert!(restored.left_out.is_empty(), "{restored:?}");
    let held: i64 = module.value("SELECT count(*) FROM indexers", []).unwrap();
    assert_eq!(held, 2);
}
