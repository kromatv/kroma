mod install_support;

use install_support::{current, supervisor, tar_with_manifest, temp_modules_dir, uploaded};
use kroma_module_supervisor::{Accept, Source, INSTALLED_DIR};

#[test]
fn upgrading_a_module_keeps_the_database_it_owns() {
    let scratch = temp_modules_dir("keep-store");
    let dir = scratch.path();
    let sup = supervisor(dir, "0.1.4");
    let bundle = |version: &str| {
        tar_with_manifest(&current(&format!(
            r#""id": "com.example.demo", "name": "Demo", "version": "{version}",
                 "storage": {{}}, "library": true"#
        )))
    };

    sup.install(&bundle("1.0.0"), None, uploaded()).unwrap();
    let store = dir.join("com.example.demo").join("module.sqlite");
    std::fs::create_dir_all(store.parent().unwrap()).unwrap();
    std::fs::write(&store, b"the module's own rows").unwrap();
    sup.install(&bundle("2.0.0"), None, uploaded()).unwrap();

    assert_eq!(std::fs::read(&store).unwrap(), b"the module's own rows");
    assert_eq!(sup.installed_manifests()[0].version, "2.0.0");
}

#[test]
fn a_module_remembers_whether_the_official_catalog_served_it() {
    let scratch = temp_modules_dir("origin-official");
    let dir = scratch.path();
    let sup = supervisor(dir, "9.9.9");
    let bundle = tar_with_manifest(&current(
        r#""id": "com.example.demo", "name": "Demo", "version": "1.0.0", "library": true"#,
    ));

    sup.install(
        &bundle,
        Some("com.example.demo"),
        Source::registry(
            "https://github.com/owner/repo/releases/download/x/demo.kmod",
            true,
            Accept::Anything,
        ),
    )
    .unwrap();

    assert!(
        sup.origin("com.example.demo").official,
        "an artifact URL names a release host, not the catalog that listed it"
    );

    sup.install(&bundle, Some("com.example.demo"), uploaded())
        .unwrap();
    assert!(!sup.origin("com.example.demo").official);
}

#[test]
fn a_module_remembers_the_key_that_signed_it_until_an_upload_replaces_it() {
    let scratch = temp_modules_dir("origin-signer");
    let dir = scratch.path();
    let sup = supervisor(dir, "9.9.9");
    let bundle = tar_with_manifest(&current(
        r#""id": "com.example.demo", "name": "Demo", "version": "1.0.0", "library": true"#,
    ));
    sup.install(
        &bundle,
        Some("com.example.demo"),
        Source {
            signer: Some("ed25519-key"),
            ..Source::registry("https://r.example/demo.kmod", false, Accept::Anything)
        },
    )
    .unwrap();
    let pinned = sup.origin("com.example.demo").signer;

    sup.install(&bundle, Some("com.example.demo"), uploaded())
        .unwrap();

    assert_eq!(pinned.as_deref(), Some("ed25519-key"));
    assert_eq!(sup.origin("com.example.demo").signer, None);
}

fn tar_with_frontend(manifest: &str, entry: &str) -> Vec<u8> {
    let mut builder = tar::Builder::new(Vec::new());
    for (path, body) in [("module.json", manifest), ("fe/remoteEntry.js", entry)] {
        let mut header = tar::Header::new_gnu();
        header.set_size(body.len() as u64);
        header.set_mode(0o600);
        header.set_mtime(0);
        header.set_cksum();
        builder
            .append_data(&mut header, path, body.as_bytes())
            .unwrap();
    }
    builder.into_inner().unwrap()
}

#[test]
fn an_installed_frontend_is_dated_by_the_install_rather_than_by_the_bundle() {
    let scratch = temp_modules_dir("fe-date");
    let dir = scratch.path();
    let sup = supervisor(dir, "0.1.4");
    let bundle = tar_with_frontend(
        &current(
            r#""id": "com.example.demo", "name": "Demo", "version": "1.0.0", "library": true"#,
        ),
        "export {};",
    );
    let started = std::time::SystemTime::now() - std::time::Duration::from_secs(60);

    sup.install(&bundle, None, uploaded()).unwrap();

    let entry = dir
        .join(INSTALLED_DIR)
        .join("com.example.demo")
        .join("fe")
        .join("remoteEntry.js");
    assert!(std::fs::metadata(entry).unwrap().modified().unwrap() > started);
}

const DEMO: &str = "com.example.demo";

fn library(version: &str) -> Vec<u8> {
    tar_with_manifest(&current(&format!(
        r#""id": "{DEMO}", "name": "Demo", "version": "{version}", "library": true"#
    )))
}

#[test]
fn a_module_an_interrupted_install_had_set_aside_is_back_at_the_next_start() {
    let scratch = temp_modules_dir("interrupted-aside");
    let installed = scratch.path().join(INSTALLED_DIR);
    supervisor(scratch.path(), "0.1.4")
        .install(&library("1.0.0"), None, uploaded())
        .unwrap();
    std::fs::rename(installed.join(DEMO), installed.join(format!(".previous-{DEMO}"))).unwrap();
    std::fs::create_dir_all(installed.join(".staging-1")).unwrap();

    let sup = supervisor(scratch.path(), "0.1.4");

    assert_eq!(sup.installed_manifests()[0].version, "1.0.0");
    assert_eq!(std::fs::read_dir(&installed).unwrap().count(), 1);
}

#[test]
fn the_version_an_interrupted_install_had_replaced_is_cleared_at_the_next_start() {
    let scratch = temp_modules_dir("interrupted-replaced");
    let installed = scratch.path().join(INSTALLED_DIR);
    let sup = supervisor(scratch.path(), "0.1.4");
    sup.install(&library("1.0.0"), None, uploaded()).unwrap();
    std::fs::rename(installed.join(DEMO), installed.join(format!(".previous-{DEMO}"))).unwrap();
    sup.install(&library("2.0.0"), None, uploaded()).unwrap();

    let sup = supervisor(scratch.path(), "0.1.4");

    assert_eq!(sup.installed_manifests()[0].version, "2.0.0");
    assert_eq!(std::fs::read_dir(&installed).unwrap().count(), 1);
}

#[test]
fn a_module_kept_at_its_version_says_so_until_another_install_replaces_it() {
    let scratch = temp_modules_dir("origin-held");
    let sup = supervisor(scratch.path(), "9.9.9");
    let kept = Source {
        held: true,
        ..uploaded()
    };
    sup.install(&library("1.0.0"), None, kept).unwrap();
    let held = sup.origin(DEMO).held;

    sup.install(&library("2.0.0"), None, uploaded()).unwrap();

    assert!(held);
    assert!(!sup.origin(DEMO).held);
}

#[test]
fn an_installed_module_is_kept_at_its_version_and_released_again() {
    let scratch = temp_modules_dir("origin-hold");
    let sup = supervisor(scratch.path(), "9.9.9");
    sup.install(&library("1.0.0"), None, uploaded()).unwrap();

    sup.hold(DEMO, true).unwrap();
    let held = sup.shipped(DEMO).origin.clone();
    sup.hold(DEMO, false).unwrap();

    assert!(held.held);
    assert_eq!(held.kind, "upload");
    assert!(!sup.shipped(DEMO).origin.held);
}
