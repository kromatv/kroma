mod install_support;

use install_support::{current, supervisor, tar_with_files, temp_modules_dir, uploaded};

const ID: &str = "com.example.demo";

fn frontend_dir(data_dir: &std::path::Path, id: &str) -> std::path::PathBuf {
    data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR)
        .join(id)
        .join("fe")
}

fn bundle(files: &[(&str, &str)]) -> Vec<u8> {
    bundle_of(ID, files)
}

fn bundle_of(id: &str, files: &[(&str, &str)]) -> Vec<u8> {
    let manifest = current(&format!(
        r#""id": "{id}", "name": "Demo", "version": "1.0.0", "library": true"#
    ));
    let mut all = vec![("module.json", manifest.as_str())];
    all.extend_from_slice(files);
    tar_with_files(&all)
}

#[test]
fn a_bundle_without_an_entry_has_no_frontend() {
    let scratch = temp_modules_dir("fe-none");
    let sup = supervisor(scratch.path(), "0.1.4");

    sup.install(
        &bundle(&[("fe/assets/Page-BKMFTghM.js", "1")]),
        None,
        uploaded(),
    )
    .unwrap();

    assert_eq!(sup.frontend(ID), None);
    assert_eq!(sup.frontend("com.example.absent"), None);
    assert_eq!(sup.frontend("../escape"), None);
}

#[test]
fn a_frontend_carries_what_its_build_declared_it_reads() {
    let scratch = temp_modules_dir("fe-shared");
    let sup = supervisor(scratch.path(), "0.1.4");

    sup.install(
        &bundle(&[
            ("fe/remoteEntry.js", "export default 1;"),
            (
                "fe/shared.json",
                r#"{ "@kromatv/module-sdk": ["defineModule"] }"#,
            ),
        ]),
        None,
        uploaded(),
    )
    .unwrap();

    let frontend = sup.frontend(ID).unwrap();
    assert_eq!(frontend.revision.len(), 16);
    assert!(frontend.revision.bytes().all(|b| b.is_ascii_hexdigit()));
    assert_eq!(
        serde_json::to_value(&frontend.shared).unwrap(),
        serde_json::json!({ "@kromatv/module-sdk": ["defineModule"] })
    );
}

#[test]
fn a_declaration_that_is_not_one_is_left_out_rather_than_guessed() {
    let scratch = temp_modules_dir("fe-bad-shared");
    let sup = supervisor(scratch.path(), "0.1.4");

    sup.install(
        &bundle(&[
            ("fe/remoteEntry.js", "export default 1;"),
            ("fe/shared.json", r#"{ "react": "everything" }"#),
        ]),
        None,
        uploaded(),
    )
    .unwrap();

    assert_eq!(sup.frontend(ID).unwrap().shared, None);
}

#[test]
fn a_declaration_past_its_ceiling_is_left_out() {
    let scratch = temp_modules_dir("fe-long-shared");
    let sup = supervisor(scratch.path(), "0.1.4");
    let declared = |size: usize| {
        let shared = r#"{ "react": ["useState"] }"#;
        let shared = shared.to_string() + &" ".repeat(size - shared.len());
        let files = [("fe/remoteEntry.js", "export default 1;"), ("fe/shared.json", &shared)];
        sup.install(&bundle(&files), None, uploaded()).unwrap();
        sup.frontend(ID).unwrap().shared.is_some()
    };

    assert!(declared(64 * 1024));
    assert!(!declared(64 * 1024 + 1));
}

#[test]
fn the_revision_moves_with_any_file_and_holds_while_none_does() {
    let scratch = temp_modules_dir("fe-revision");
    let sup = supervisor(scratch.path(), "0.1.4");
    let first = bundle(&[
        ("fe/remoteEntry.js", "export default 1;"),
        ("fe/assets/Page-BKMFTghM.js", "page one"),
    ]);
    let chunk_changed = bundle(&[
        ("fe/remoteEntry.js", "export default 1;"),
        ("fe/assets/Page-BKMFTghM.js", "page two"),
    ]);

    sup.install(&first, None, uploaded()).unwrap();
    let installed = sup.frontend(ID).unwrap().revision;
    sup.install(&first, None, uploaded()).unwrap();
    let reinstalled = sup.frontend(ID).unwrap().revision;
    sup.install(&chunk_changed, None, uploaded()).unwrap();
    let updated = sup.frontend(ID).unwrap().revision;

    assert_eq!(installed, reinstalled);
    assert_ne!(installed, updated);
}

#[test]
fn an_uninstalled_module_has_no_frontend_left() {
    let scratch = temp_modules_dir("fe-uninstall");
    let sup = supervisor(scratch.path(), "0.1.4");
    sup.install(&bundle(&[("fe/remoteEntry.js", "1")]), None, uploaded())
        .unwrap();
    assert!(sup.frontend(ID).is_some());

    sup.uninstall(ID).unwrap();

    assert_eq!(sup.frontend(ID), None);
}

#[test]
fn a_frontend_once_hashed_is_answered_without_looking_at_its_files() {
    let scratch = temp_modules_dir("fe-held");
    let sup = supervisor(scratch.path(), "0.1.4");
    sup.install(&bundle(&[("fe/remoteEntry.js", "1")]), None, uploaded())
        .unwrap();
    let hashed = sup.frontend(ID).unwrap();

    std::fs::remove_dir_all(frontend_dir(scratch.path(), ID)).unwrap();
    let held = sup.frontend(ID);

    assert_eq!(held, Some(hashed));
}

#[test]
fn every_installed_frontend_can_be_hashed_ahead_of_the_first_ask() {
    let scratch = temp_modules_dir("fe-ahead");
    let sup = supervisor(scratch.path(), "0.1.4");
    sup.install(&bundle(&[("fe/remoteEntry.js", "1")]), None, uploaded())
        .unwrap();
    let restarted = supervisor(scratch.path(), "0.1.4");

    restarted.read_listings_ahead();
    std::fs::remove_dir_all(frontend_dir(scratch.path(), ID)).unwrap();
    let held = restarted.frontend(ID);

    assert!(held.is_some_and(|frontend| frontend.revision.len() == 16));
}

#[test]
fn after_an_install_every_frontend_is_answered_without_looking_at_its_files() {
    let other = "com.example.other";
    let files = [("fe/remoteEntry.js", "1")];
    let scratch = temp_modules_dir("fe-after-install");
    let sup = supervisor(scratch.path(), "0.1.4");

    sup.install(&bundle_of(other, &files), None, uploaded()).unwrap();
    sup.install(&bundle(&files), None, uploaded()).unwrap();
    std::fs::remove_dir_all(frontend_dir(scratch.path(), other)).unwrap();
    std::fs::remove_dir_all(frontend_dir(scratch.path(), ID)).unwrap();

    assert!(sup.frontend(other).is_some());
    assert!(sup.frontend(ID).is_some());
}

#[test]
fn a_module_that_comes_or_goes_leaves_the_others_answered_from_memory() {
    let says = current(&format!(
        r#""id": "{ID}", "name": "Demo", "version": "1.0.0", "library": true, "notifications": [
            {{ "type": "{ID}/done", "category": "downloads", "titleKey": "done", "bodyKey": "done" }}]"#
    ));
    let says = tar_with_files(&[("module.json", &says), ("locales/en.json", r#"{ "done": "Done" }"#)]);
    let other = "com.example.other";
    let scratch = temp_modules_dir("catalogs-kept");
    let sup = supervisor(scratch.path(), "0.1.4");
    let locales = frontend_dir(scratch.path(), ID).with_file_name("locales");
    let english = || {
        let types = sup.notification_types();
        types.iter().any(|m| m.catalogs.iter().any(|(code, _)| code == "en"))
    };

    sup.install(&says, None, uploaded()).unwrap();
    sup.install(&bundle_of(other, &[]), None, uploaded()).unwrap();
    std::fs::rename(&locales, locales.with_extension("away")).unwrap();
    let after_an_install = english();
    std::fs::rename(locales.with_extension("away"), &locales).unwrap();
    sup.uninstall(other).unwrap();
    std::fs::remove_dir_all(&locales).unwrap();
    let after_an_uninstall = english();

    assert!(after_an_install && after_an_uninstall);
}

#[test]
fn a_frontend_says_whether_its_bundle_carries_a_native_script() {
    let scratch = temp_modules_dir("fe-native");
    let sup = supervisor(scratch.path(), "0.1.4");
    let with_native = bundle(&[
        ("fe/remoteEntry.js", "export default 1;"),
        ("fe/native.js", "exports.default = 1;"),
    ]);
    let without = bundle(&[("fe/remoteEntry.js", "export default 1;")]);

    sup.install(&with_native, None, uploaded()).unwrap();
    let carried = sup.frontend(ID).unwrap().native;
    sup.install(&without, None, uploaded()).unwrap();
    let dropped = sup.frontend(ID).unwrap().native;

    assert!(carried);
    assert!(!dropped);
}
