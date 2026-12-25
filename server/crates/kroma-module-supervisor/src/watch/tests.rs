use std::collections::HashSet;
use std::time::SystemTime;

use super::*;
use crate::test_support::{install, supervisor};

const ID: &str = "tv.example.m";

fn component_at(supervisor: &Supervisor, seconds: u64) {
    let path = supervisor.installed_dir(ID).join(MODULE_COMPONENT);
    std::fs::write(&path, "no component").unwrap();
    let file = std::fs::File::options().write(true).open(&path).unwrap();
    file.set_modified(SystemTime::UNIX_EPOCH + Duration::from_secs(seconds))
        .unwrap();
}

#[test]
fn only_a_component_that_changed_since_it_was_seen_is_started_again() {
    let dir = kroma_testing::temp_dir("reload-changed");
    install(dir.path(), ID, r#""storage": {}"#);
    let supervisor = supervisor(dir.path());
    let (mut seen, mut down) = (HashMap::new(), HashSet::new());

    let failed = [1, 1, 2].map(|seconds| {
        component_at(&supervisor, seconds);
        supervisor.reload_if_changed(ID, &mut seen, &mut down);
        down.contains(ID)
    });

    assert_eq!(failed, [false, false, true]);
    let accepted = supervisor.origin(ID).component_sha256;
    assert_eq!(accepted, Some(crate::origin::sha256_hex(b"no component")));
}

#[test]
fn a_module_still_broken_is_tried_again_at_the_next_poll() {
    let dir = kroma_testing::temp_dir("reload-broken");
    install(dir.path(), ID, r#""storage": {}"#);
    let supervisor = supervisor(dir.path());
    component_at(&supervisor, 1);
    let mut down = HashSet::from([ID.to_string()]);

    supervisor.retry_failed_reloads(&mut down);

    assert!(down.contains(ID));
}

#[test]
fn a_module_that_started_before_the_first_library_starts_again_once_it_is_there() {
    let library = vec![PathBuf::from("/films")];

    assert!(moved(Some(&Vec::new()), &library));
    assert!(moved(Some(&library), &[]));
    assert!(!moved(Some(&library), &library));
    assert!(!moved(None, &library));
}
