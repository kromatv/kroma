use kroma_module_host::testing::StubHost;
use kroma_testing::TempDir;

use super::*;
use crate::INSTALLED_DIR;
use crate::test_support::{install, supervisor};

const NOTES: &str = "tv.kroma.notes";

fn with_notes() -> (StubHost, TempDir) {
    let dir = kroma_testing::temp_dir("installed");
    install(dir.path(), NOTES, r#""description": "Notes""#);
    (StubHost::new().with_service(supervisor(dir.path())), dir)
}

#[test]
fn a_host_that_runs_no_module_has_nothing_installed() {
    let host = StubHost::new();

    read_listings_ahead(&host);

    assert!(manifests(&host).is_empty());
    assert!(icon(&host, NOTES).is_none() && frontend(&host, NOTES).is_none());
}

#[test]
fn an_installed_module_is_listed_and_one_nobody_can_read_is_not() {
    let (host, dir) = with_notes();
    let broken = dir.path().join(INSTALLED_DIR).join("tv.kroma.broken");
    std::fs::create_dir_all(&broken).unwrap();
    std::fs::write(broken.join("module.json"), r#"{ "name": "no id" }"#).unwrap();

    let listed = manifests(&host);

    assert_eq!(listed.len(), 1);
    assert_eq!((listed[0].id.as_str(), listed[0].version.as_str()), (NOTES, "1.0.0"));
}

#[test]
fn an_icon_is_read_from_the_folder_of_its_module() {
    let (host, dir) = with_notes();
    let file = dir.path().join(INSTALLED_DIR).join(NOTES).join("icon.svg");
    std::fs::write(file, b"<svg/>").unwrap();

    assert_eq!(icon(&host, NOTES), Some(("image/svg+xml", b"<svg/>".to_vec())));
    assert_eq!(icon(&host, "tv.kroma.absent"), None);
}

#[test]
fn a_frontend_is_hashed_ahead_and_answered_from_memory() {
    let (host, dir) = with_notes();
    let files = dir.path().join(INSTALLED_DIR).join(NOTES).join("fe");
    std::fs::create_dir_all(&files).unwrap();
    std::fs::write(files.join("remoteEntry.js"), "export default 1;").unwrap();

    read_listings_ahead(&host);
    std::fs::remove_dir_all(&files).unwrap();

    assert!(frontend(&host, NOTES).is_some());
}
