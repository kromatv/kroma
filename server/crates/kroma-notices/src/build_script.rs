use std::ffi::OsString;
use std::fs;
use std::path::{Path, PathBuf};

use crate::{notices, Collected, Manifest, Metadata};

struct Build<'a> {
    set: &'a dyn Fn(&str) -> Option<OsString>,
}

impl Build<'_> {
    fn var(&self, key: &str) -> String {
        let value = (self.set)(key).and_then(|value| value.into_string().ok());
        value.unwrap_or_else(|| panic!("cargo sets {key} for a build script"))
    }

    fn metadata(&self) -> Result<Metadata, crate::Error> {
        let manifest = Path::new(&self.var("CARGO_MANIFEST_DIR")).join("Cargo.toml");
        Metadata::read(Path::new(&self.var("CARGO")), &manifest, &self.var("TARGET"))
    }

    fn write(&self, file: &str) -> Option<String> {
        let (manifest, warning) = match self.metadata() {
            Ok(metadata) => warned(notices(&metadata)),
            Err(err) => (Manifest::default(), Some(format!("third-party notices left empty: {err}"))),
        };
        let json = serde_json::to_string(&manifest).expect("the notices serialize");
        let path = PathBuf::from(self.var("OUT_DIR")).join(file);
        fs::write(&path, json).unwrap_or_else(|err| panic!("writing {}: {err}", path.display()));
        warning.map(|message| warning_line(&message, (self.set)("CI").is_some()))
    }
}

fn warned(Collected { manifest, unresolved }: Collected) -> (Manifest, Option<String>) {
    let named = unresolved.join(", ");
    let warning = format!("third-party notices: no license text found for {named}; add its license to kroma-notices/spdx");
    (manifest, (!unresolved.is_empty()).then_some(warning))
}

fn warning_line(message: &str, ci: bool) -> String {
    assert!(!ci, "{message}");
    format!("cargo:warning={message}")
}

/// For the build script of a workspace's root package: writes the notices of
/// every crate it links on the target being built to `$OUT_DIR/<file>`, for
/// `include_str!`. A crate with no text, or no `cargo metadata` at all, is a
/// warning, and fails the build when `CI` is set.
pub fn emit(file: &str) {
    println!("cargo:rerun-if-changed=Cargo.lock\ncargo:rerun-if-env-changed=CI");
    let set = |key: &str| std::env::var_os(key);
    Build { set: &set }.write(file).iter().for_each(|line| println!("{line}"));
}

#[cfg(test)]
mod tests {
    use kroma_testing::TempDir;

    use super::*;

    fn build(crate_dir: &Path, ci: Option<&str>) -> (TempDir, Option<String>) {
        let out = kroma_testing::temp_dir("notices-out");
        let cargo = std::env::var_os("CARGO").unwrap_or_else(|| "cargo".into());
        let set = |key: &str| match key {
            "CARGO" => Some(cargo.clone()),
            "CARGO_MANIFEST_DIR" => Some(crate_dir.into()),
            "TARGET" => Some("x86_64-unknown-linux-gnu".into()),
            "OUT_DIR" => Some(out.path().into()),
            _ => ci.map(Into::into),
        };
        let warning = Build { set: &set }.write("notices.json");
        (out, warning)
    }

    fn entries(out: &TempDir) -> Vec<serde_json::Value> {
        let json = fs::read_to_string(out.path().join("notices.json")).unwrap();
        let written: serde_json::Value = serde_json::from_str(&json).unwrap();
        written["entries"].as_array().unwrap().clone()
    }

    #[test]
    fn writes_the_crates_this_crate_links() {
        let (out, warning) = build(Path::new(env!("CARGO_MANIFEST_DIR")), Some("true"));

        let entries = entries(&out);
        assert_eq!(warning, None);
        assert!(entries.iter().any(|entry| entry["name"] == "serde_json"));
        assert!(entries.iter().all(|entry| entry["texts"] != serde_json::json!([])));
    }

    #[test]
    fn warns_and_lists_nothing_when_cargo_metadata_fails() {
        let empty = kroma_testing::temp_dir("notices-build");

        let (out, warning) = build(empty.path(), None);

        assert_eq!(entries(&out), Vec::<serde_json::Value>::new());
        assert!(warning.unwrap().starts_with("cargo:warning=third-party notices left empty"));
    }

    #[test]
    #[should_panic(expected = "third-party notices left empty")]
    fn fails_the_build_under_ci() {
        build(kroma_testing::temp_dir("notices-ci").path(), Some("true"));
    }

    #[test]
    #[should_panic(expected = "cargo sets TARGET for a build script")]
    fn a_program_cargo_did_not_start_is_no_build_script() {
        emit("notices.json");
    }

    #[test]
    fn a_crate_with_no_license_text_is_named() {
        let unresolved = vec!["a 1.0.0".to_owned(), "b 2.0.0".to_owned()];

        let (_, warning) = warned(Collected { manifest: Manifest::default(), unresolved });

        assert!(warning.unwrap().contains("no license text found for a 1.0.0, b 2.0.0;"));
    }
}
