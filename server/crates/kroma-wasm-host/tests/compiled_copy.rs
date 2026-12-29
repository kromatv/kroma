mod support;

use std::path::PathBuf;

use kroma_testing::{temp_dir, TempDir};
use kroma_wasm_host::{Compilation, Readied, WasmHost};
use sha2::Digest;
use support::{guest_wasm, probe, sandboxed_from, text};

const KEY: &str = "the-guest";

fn copy_in(dir: &TempDir) -> PathBuf {
    dir.path().join("kept").join("module.cwasm")
}

#[test]
fn a_component_compiled_once_is_ready_from_its_copy_the_next_time() {
    let dir = temp_dir("copy-reused");
    let host = WasmHost::new().unwrap();
    host.compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    let (component, readied) = host
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    assert_eq!(readied, Readied::FromCache);
    assert_eq!(
        text(&probe(&mut sandboxed_from(&component), "/ping", "")),
        "pong"
    );
}

#[test]
fn a_copy_changed_after_it_was_kept_is_compiled_again() {
    let dir = temp_dir("copy-changed");
    let host = WasmHost::new().unwrap();
    host.compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();
    let mut changed = std::fs::read(copy_in(&dir)).unwrap();
    let last = changed.len() - 1;
    changed[last] ^= 0xff;
    std::fs::write(copy_in(&dir), changed).unwrap();

    let (component, readied) = host
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    assert_eq!(readied, Readied::CopyRefused);
    assert_eq!(
        text(&probe(&mut sandboxed_from(&component), "/ping", "")),
        "pong"
    );
}

#[test]
fn a_recorded_copy_the_engine_cannot_load_is_compiled_again() {
    let dir = temp_dir("copy-unloadable");
    let host = WasmHost::new().unwrap();
    let stamp = copy_in(&dir).with_extension("stamp");
    host.compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();
    let recorded = std::fs::read_to_string(&stamp).unwrap();
    let (key, _) = recorded.rsplit_once('-').unwrap();
    let hash = hex::encode(sha2::Sha256::digest(b"no machine code"));
    std::fs::write(copy_in(&dir), b"no machine code").unwrap();
    std::fs::write(&stamp, format!("{key}-{hash}")).unwrap();

    let (_, readied) = host
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    assert_eq!(readied, Readied::Compiled);
}

#[test]
fn a_component_whose_copy_cannot_be_kept_still_runs() {
    let dir = temp_dir("copy-unkept");
    std::fs::create_dir_all(copy_in(&dir).join("in-the-way")).unwrap();

    let (component, readied) = WasmHost::new()
        .unwrap()
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    assert_eq!(readied, Readied::Compiled);
    assert_eq!(
        std::fs::read_dir(dir.path().join("kept")).unwrap().count(),
        1
    );
    assert_eq!(
        text(&probe(&mut sandboxed_from(&component), "/ping", "")),
        "pong"
    );
}

#[test]
fn a_component_compiled_quickly_runs() {
    let dir = temp_dir("copy-quick");
    let host = WasmHost::compiling(Compilation::Quick).unwrap();

    let (component, readied) = host
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    assert_eq!(readied, Readied::Compiled);
    assert_eq!(
        text(&probe(&mut sandboxed_from(&component), "/ping", "")),
        "pong"
    );
}

#[test]
fn a_copy_compiled_quickly_is_compiled_again_by_an_optimizing_host() {
    let dir = temp_dir("copy-quick-then-optimized");
    WasmHost::compiling(Compilation::Quick)
        .unwrap()
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    let (_, readied) = WasmHost::new()
        .unwrap()
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    assert_eq!(readied, Readied::Compiled);
}

#[test]
fn an_optimized_copy_is_compiled_again_by_a_quick_host() {
    let dir = temp_dir("copy-optimized-then-quick");
    WasmHost::new()
        .unwrap()
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    let (_, readied) = WasmHost::compiling(Compilation::Quick)
        .unwrap()
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    assert_eq!(readied, Readied::Compiled);
}

#[test]
fn compiling_leaves_only_the_copy_and_its_stamp_beside_each_other() {
    let dir = temp_dir("copy-alone");
    let host = WasmHost::new().unwrap();

    host.compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    let mut kept: Vec<String> = std::fs::read_dir(dir.path().join("kept"))
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().into_owned())
        .collect();
    kept.sort();
    assert_eq!(kept, ["module.cwasm", "module.stamp"]);
}

#[cfg(unix)]
#[test]
fn compiling_again_replaces_the_copy_a_running_component_reads_rather_than_writing_into_it() {
    use std::os::unix::fs::MetadataExt;

    let dir = temp_dir("copy-replaced");
    let host = WasmHost::new().unwrap();
    let (running, _) = host
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();
    let mut instance = sandboxed_from(&running);
    let first = std::fs::metadata(copy_in(&dir)).unwrap().ino();

    host.compile_keeping(guest_wasm(), &copy_in(&dir), "another-key")
        .unwrap();

    assert_ne!(std::fs::metadata(copy_in(&dir)).unwrap().ino(), first);
    assert_eq!(text(&probe(&mut instance, "/ping", "")), "pong");
}

#[cfg(target_os = "linux")]
#[test]
fn a_component_ready_from_its_copy_runs_from_the_file_mapped_in_place() {
    let dir = temp_dir("copy-mapped");
    let host = WasmHost::new().unwrap();
    host.compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    let (_component, _) = host
        .compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    let maps = std::fs::read_to_string("/proc/self/maps").unwrap();
    let copy = copy_in(&dir).canonicalize().unwrap();
    assert!(
        maps.lines()
            .any(|line| line.ends_with(&*copy.to_string_lossy())),
        "{maps}"
    );
}

#[test]
fn a_kept_copy_starts_the_component_without_the_component() {
    let dir = temp_dir("copy-alone");
    let host = WasmHost::new().unwrap();
    host.compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    let component = host.from_copy(&copy_in(&dir), KEY).unwrap();

    assert_eq!(
        text(&probe(&mut sandboxed_from(&component), "/ping", "")),
        "pong"
    );
}

#[test]
fn a_copy_is_found_only_for_the_component_it_was_compiled_from() {
    let dir = temp_dir("copy-found");
    let host = WasmHost::new().unwrap();
    let before = host.keeps(&copy_in(&dir), KEY);
    host.compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();

    let kept = [KEY, "another"].map(|key| host.keeps(&copy_in(&dir), key));
    let loaded = [KEY, "another"].map(|key| host.from_copy(&copy_in(&dir), key).is_some());

    assert!(!before);
    assert_eq!(kept, [true, false]);
    assert_eq!(loaded, [true, false]);
}

#[test]
fn a_copy_changed_after_it_was_kept_starts_nothing() {
    let dir = temp_dir("copy-tampered");
    let host = WasmHost::new().unwrap();
    host.compile_keeping(guest_wasm(), &copy_in(&dir), KEY)
        .unwrap();
    std::fs::write(copy_in(&dir), b"another program").unwrap();

    let component = host.from_copy(&copy_in(&dir), KEY);

    assert!(component.is_none());
}
