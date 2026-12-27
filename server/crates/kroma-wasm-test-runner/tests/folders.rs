#![cfg(unix)]

use std::path::{Path, PathBuf};
use std::process::{Command, Output};

use kroma_testing::TempDir;

const BEHIND_THE_LINK: &str = "tests::a_folder_behind_an_absolute_symlink_lists_its_files";
const SCRATCH: &str = "tests::the_scratch_dir_keeps_what_a_test_writes";

struct ModuleRoot {
    dir: TempDir,
}

impl ModuleRoot {
    fn with_a_folder_behind_an_absolute_symlink() -> Self {
        let dir = kroma_testing::temp_dir("wasm-runner-folders");
        let real = dir.path().join("real");
        std::fs::create_dir_all(dir.path().join("server")).unwrap();
        std::fs::create_dir_all(&real).unwrap();
        std::fs::write(real.join("episode.mkv"), b"").unwrap();
        std::os::unix::fs::symlink(&real, dir.path().join("through-link")).unwrap();
        Self { dir }
    }

    fn crate_dir(&self) -> PathBuf {
        self.dir.path().join("server")
    }
}

fn guest_test_binary(name: &str, target: Option<&str>) -> PathBuf {
    let guest = Path::new(env!("CARGO_MANIFEST_DIR")).join("tests/folders_guest");
    let mut cargo = kroma_testing::cargo();
    cargo
        .args(["test", "--no-run", "--message-format=json"])
        .current_dir(&guest)
        .env(
            "CARGO_TARGET_DIR",
            Path::new(env!("CARGO_TARGET_TMPDIR")).join("folders_guest"),
        );
    if let Some(target) = target {
        cargo.args(["--target", target]);
    }
    let out = cargo.output().expect("run cargo");
    assert!(
        out.status.success(),
        "{}",
        String::from_utf8_lossy(&out.stderr)
    );
    String::from_utf8_lossy(&out.stdout)
        .lines()
        .filter_map(|line| serde_json::from_str::<serde_json::Value>(line).ok())
        .filter(|message| message["target"]["name"] == name)
        .find_map(|message| message["executable"].as_str().map(PathBuf::from))
        .expect("cargo built a test binary")
}

fn natively(root: &ModuleRoot, test: &str) -> Output {
    Command::new(guest_test_binary("folders_guest", None))
        .args([test, "--exact"])
        .env("CARGO_MANIFEST_DIR", root.crate_dir())
        .output()
        .expect("run the native test binary")
}

fn as_a_component(root: &ModuleRoot, test: &str) -> Output {
    run_by_the_runner("folders_guest", &[test, "--exact"], |runner| {
        runner.env("CARGO_MANIFEST_DIR", root.crate_dir())
    })
}

fn run_by_the_runner(
    guest: &str,
    args: &[&str],
    prepared: impl Fn(&mut Command) -> &mut Command,
) -> Output {
    let mut runner = Command::new(env!("CARGO_BIN_EXE_kroma-wasm-test-runner"));
    runner
        .arg(guest_test_binary(guest, Some("wasm32-wasip2")))
        .args(args);
    prepared(&mut runner).output().expect("run the runner")
}

fn report(out: &Output) -> String {
    format!(
        "{}{}",
        String::from_utf8_lossy(&out.stdout),
        String::from_utf8_lossy(&out.stderr)
    )
}

fn told(guest: &str, args: &[&str]) -> (Option<i32>, String) {
    let out = run_by_the_runner(guest, args, |runner| {
        runner.env_remove("CARGO_MANIFEST_DIR")
    });
    (out.status.code(), report(&out))
}

#[test]
fn a_native_test_lists_a_folder_behind_an_absolute_symlink() {
    let root = ModuleRoot::with_a_folder_behind_an_absolute_symlink();

    let out = natively(&root, BEHIND_THE_LINK);

    let report = report(&out);
    assert!(out.status.success(), "{report}");
    assert!(report.contains("1 passed"), "{report}");
}

#[test]
fn the_same_test_fails_in_a_component_where_wasi_refuses_an_absolute_symlink() {
    let root = ModuleRoot::with_a_folder_behind_an_absolute_symlink();

    let out = as_a_component(&root, BEHIND_THE_LINK);

    let report = report(&out);
    assert!(!out.status.success(), "{report}");
    assert!(
        report.contains(&format!("{BEHIND_THE_LINK} ...")),
        "{report}"
    );
    assert!(report.contains("PermissionDenied"), "{report}");
}

#[test]
fn a_component_test_writes_in_a_scratch_dir_of_its_own() {
    let root = ModuleRoot::with_a_folder_behind_an_absolute_symlink();

    let out = as_a_component(&root, SCRATCH);

    let report = report(&out);
    assert!(out.status.success(), "{report}");
    assert!(report.contains("1 passed"), "{report}");
}

#[test]
fn a_whole_run_says_what_was_set_aside_and_shows_what_a_test_said() {
    let (code, report) = told(
        "folders_guest",
        &["a_", "the_", "--show-output", "--test-threads=1"],
    );

    assert_eq!(code, Some(101), "{report}");
    for line in [
        "running 4 tests",
        "test tests::a_test_set_aside ... ignored, it waits for a television",
        "test tests::a_test_set_aside_without_a_word ... ignored",
        "it writes in ",
        "test result: FAILED. 1 passed; 1 failed; 2 ignored",
    ] {
        assert!(report.contains(line), "{line} is not in {report}");
    }
}

#[test]
fn a_binary_that_does_not_list_its_tests_is_a_failed_run() {
    for (args, says) in [
        (
            &["--quiet"][..],
            "listing the tests exited 3: it will not say what it holds",
        ),
        (&["--stop"], "listing the tests stopped"),
        (&["--help"], "the component stopped"),
    ] {
        let (code, report) = told("stubborn", args);

        assert_eq!(code, Some(101), "{report}");
        assert!(report.contains(says), "{says} is not in {report}");
    }
}
