use super::{stat_sig, FileSigs};
use crate::db::pipeline::UNREADABLE_SIG;
use crate::services::scan::{rescan_sync, uninterrupted, WalkTurn};
use crate::services::settings::{set_library_defs, LibraryDef};
use crate::test_support::{seed_movie, test_state};

fn films(folder: &std::path::Path) -> LibraryDef {
    LibraryDef {
        id: "lib-films".into(),
        name: "Films".into(),
        kind: "movies".into(),
        folders: vec![folder.to_string_lossy().into_owned()],
        auto_scan: true,
        languages: Default::default(),
    }
}

#[test]
fn a_file_the_scan_recorded_is_never_looked_up_on_the_disk() {
    let state = test_state();
    seed_movie(&state, "heat");
    state.sql("UPDATE files SET size = 4096, mtime = 1795000000 WHERE item_id = 'heat'");

    let sigs = FileSigs::recorded(&state).unwrap();

    assert_eq!(sigs.of("/media/heat.mkv"), "1795000000:4096");
}

#[test]
fn a_file_the_scan_has_not_recorded_is_looked_up_on_the_disk() {
    let dir = kroma_testing::temp_dir("filesigs-unrecorded");
    let path = dir.path().join("Heat (1995).mkv");
    std::fs::write(&path, b"hello").unwrap();
    let abs = path.to_string_lossy();

    let sigs = FileSigs::default();

    assert_eq!(sigs.of(&abs), stat_sig(&abs));
    assert!(sigs.of(&abs).ends_with(":5"));
    assert_eq!(sigs.of("/no/such/kroma/file.mkv"), UNREADABLE_SIG);
}

#[test]
fn what_else_an_answer_hangs_on_changes_its_signature_unless_the_file_is_out_of_reach() {
    let sigs = FileSigs([("/m.mkv", "10:20"), ("/n.mkv", "11:20")].map(|(path, sig)| (path.into(), sig.into())).into());

    let first = sigs.with("/m.mkv", "7");

    assert_eq!(first, sigs.with("/m.mkv", "7"));
    assert_ne!(first, sigs.with("/m.mkv", "7,9"));
    assert_ne!(first, sigs.with("/n.mkv", "7"));
    assert_eq!(sigs.with("/no/such/kroma/file.mkv", "7"), UNREADABLE_SIG);
}

#[test]
fn a_scanned_file_reads_the_same_from_the_catalog_as_from_the_disk() {
    let state = test_state();
    let dir = kroma_testing::temp_dir("filesigs-scanned");
    let path = dir.path().join("Heat (1995).mkv");
    std::fs::write(&path, b"not really a film").unwrap();
    set_library_defs(&state.settings, &state.db, &[films(dir.path())]);
    rescan_sync(&WalkTurn::wait(), &state, &mut uninterrupted).unwrap();
    let abs = path.to_string_lossy();

    let sigs = FileSigs::recorded(&state).unwrap();

    assert!(sigs.0.contains_key(abs.as_ref()));
    assert_eq!(sigs.of(&abs), stat_sig(&abs));
}
