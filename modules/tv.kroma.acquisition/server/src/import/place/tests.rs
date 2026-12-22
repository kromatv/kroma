use super::*;
use kroma::host::testing::StubHost;

fn write(path: &Path, body: &str) {
    if let Some(parent) = path.parent() {
        std::fs::create_dir_all(parent).unwrap();
    }
    std::fs::write(path, body).unwrap();
}

fn placer(host: &StubHost, mode: Placement) -> Placer<'_> {
    Placer { host, mode }
}

fn tmp(name: &str) -> kroma::testing::TempDir {
    kroma::testing::temp_dir(&format!("import-{name}"))
}

#[test]
fn a_plain_import_leaves_an_existing_destination_alone() {
    let scratch = tmp("plain");
    let (src, dest) = (
        scratch.path().join("new.mkv"),
        scratch.path().join("out/old.mkv"),
    );
    write(&src, "new");
    write(&dest, "old");

    let at = placer(&StubHost::new(), Placement::Skip)
        .place(&src, &dest)
        .unwrap();
    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "old");
    assert_eq!(at, dest);
}

#[test]
fn an_upgrade_overwrites_a_same_named_destination() {
    let scratch = tmp("upgrade");
    let (src, dest) = (
        scratch.path().join("new.mkv"),
        scratch.path().join("out/same.mkv"),
    );
    write(&src, "new");
    write(&dest, "old");

    let at = placer(&StubHost::new(), Placement::Replace)
        .place(&src, &dest)
        .unwrap();
    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "new");
    assert_eq!(at, dest);
    assert!(
        !dest.with_extension("kroma-upgrade").exists(),
        "the staging file is renamed away"
    );
}

#[test]
fn an_upgrade_that_must_not_replace_keeps_both_files() {
    let scratch = tmp("beside");
    let (src, dest) = (
        scratch.path().join("new.mkv"),
        scratch.path().join("out/same.mkv"),
    );
    write(&src, "new");
    write(&dest, "old");

    let at = placer(&StubHost::new(), Placement::Beside)
        .place(&src, &dest)
        .unwrap();
    assert_eq!(
        std::fs::read_to_string(&dest).unwrap(),
        "old",
        "the original survives"
    );
    assert_ne!(at, dest);
    assert_eq!(
        std::fs::read_to_string(&at).unwrap(),
        "new",
        "and the upgrade lands"
    );
}

#[test]
fn keeping_both_twice_does_not_collide() {
    let scratch = tmp("beside-twice");
    let (src, dest) = (
        scratch.path().join("new.mkv"),
        scratch.path().join("out/same.mkv"),
    );
    write(&src, "new");
    write(&dest, "old");

    let first = placer(&StubHost::new(), Placement::Beside)
        .place(&src, &dest)
        .unwrap();
    let second = placer(&StubHost::new(), Placement::Beside)
        .place(&src, &dest)
        .unwrap();
    assert_ne!(first, second);
    assert!(first.exists() && second.exists());
}

#[test]
fn placing_into_a_missing_folder_creates_it() {
    let scratch = tmp("mkdir");
    let (src, dest) = (
        scratch.path().join("new.mkv"),
        scratch.path().join("a/b/c.mkv"),
    );
    write(&src, "new");

    let at = placer(&StubHost::new(), Placement::Skip)
        .place(&src, &dest)
        .unwrap();
    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "new");
    assert_eq!(at, dest);
}

#[test]
fn a_same_name_replacement_sends_the_file_it_overwrites_to_the_bin() {
    let scratch = tmp("replace-bin");
    let bin = tmp("replace-bin-target");
    let host = StubHost::new().with_setting(
        "acqRecycleBin",
        serde_json::json!(bin.path().to_string_lossy()),
    );
    let (src, dest) = (
        scratch.path().join("new.mkv"),
        scratch.path().join("out/same.mkv"),
    );
    write(&src, "new");
    write(&dest, "old");

    placer(&host, Placement::Replace)
        .place(&src, &dest)
        .unwrap();

    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "new");
    let recycled: Vec<_> = walkdir::WalkDir::new(bin.path())
        .into_iter()
        .flatten()
        .filter(|e| e.file_type().is_file())
        .map(|e| std::fs::read_to_string(e.path()).unwrap())
        .collect();
    assert_eq!(recycled, ["old"]);
}

#[test]
fn a_replacement_that_cannot_be_copied_leaves_the_old_file_in_place() {
    let scratch = tmp("replace-missing");
    let (src, dest) = (
        scratch.path().join("gone.mkv"),
        scratch.path().join("out/same.mkv"),
    );
    write(&dest, "old");

    let failed = placer(&StubHost::new(), Placement::Replace).place(&src, &dest);

    assert!(failed.is_err());
    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "old");
}

#[test]
fn a_staged_copy_an_earlier_import_left_behind_does_not_stop_the_next() {
    let scratch = tmp("replace-staged");
    let (src, dest) = (
        scratch.path().join("new.mkv"),
        scratch.path().join("out/same.mkv"),
    );
    write(&src, "new");
    write(&dest, "old");
    write(&dest.with_extension("kroma-upgrade"), "half a file");

    placer(&StubHost::new(), Placement::Replace)
        .place(&src, &dest)
        .unwrap();

    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "new");
    assert!(!dest.with_extension("kroma-upgrade").exists());
}
