use std::path::Path;

pub(crate) fn expansion(manifest_dir: Option<String>, field: &str) -> String {
    let Some(manifest_dir) = manifest_dir else {
        return compile_error("module_field!(): CARGO_MANIFEST_DIR is not set");
    };
    let manifest = Path::new(&manifest_dir).join("..").join("module.json");
    let Ok(json) = std::fs::read_to_string(&manifest) else {
        return compile_error(&format!(
            "module_field!(): no module.json at {}",
            manifest.display()
        ));
    };
    match value_of(&json, field) {
        Some(value) => format!(
            "{{ const _: &str = include_str!({path:?}); {value:?} }}",
            path = manifest.to_string_lossy()
        ),
        None => compile_error(&format!(
            "module_field!(): {} names no `{field}` string",
            manifest.display()
        )),
    }
}

pub(crate) fn compile_error(message: &str) -> String {
    format!("compile_error!({message:?})")
}

fn value_of(json: &str, field: &str) -> Option<String> {
    let manifest: serde_json::Value = serde_json::from_str(json).ok()?;
    Some(manifest.get(field)?.as_str()?.to_owned())
}

#[cfg(test)]
mod tests {
    use kroma_testing::TempDir;

    use super::*;

    fn module(tag: &str, manifest: Option<&str>) -> (TempDir, String) {
        let root = kroma_testing::temp_dir(tag);
        let server = root.path().join("server");
        std::fs::create_dir_all(&server).unwrap();
        if let Some(manifest) = manifest {
            std::fs::write(root.path().join("module.json"), manifest).unwrap();
        }
        (root, server.to_string_lossy().into_owned())
    }

    #[test]
    fn a_field_expands_to_its_string_and_tracks_the_manifest() {
        let (_root, server) = module(
            "field",
            Some(r#"{"id":"com.example.demo","version":"0.3.22"}"#),
        );

        let out = expansion(Some(server), "version");

        assert!(out.ends_with(r#"; "0.3.22" }"#), "{out}");
        assert!(out.contains("include_str!("), "{out}");
    }

    #[test]
    fn a_field_the_manifest_lacks_fails_the_compile_by_name() {
        let (_root, server) = module("field-missing", Some(r#"{"id":"com.example.demo"}"#));

        let out = expansion(Some(server), "version");

        assert!(out.starts_with("compile_error!"), "{out}");
        assert!(out.contains("`version`"), "{out}");
    }

    #[test]
    fn a_crate_with_no_module_beside_it_says_where_it_looked() {
        let (_root, server) = module("field-no-manifest", None);

        let out = expansion(Some(server), "id");

        assert!(out.contains("no module.json"), "{out}");
    }

    #[test]
    fn a_build_that_names_no_crate_directory_fails_the_compile_by_name() {
        let out = expansion(None, "id");

        assert!(out.contains("CARGO_MANIFEST_DIR"), "{out}");
    }
}
