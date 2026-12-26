use kroma_testing::TempDir;
use serde_json::json;

use super::*;

fn module_root(tag: &str, at: &str) -> (TempDir, String) {
    let root = kroma_testing::temp_dir(tag);
    let server = root.path().join("server");
    std::fs::create_dir_all(root.path().join(at)).unwrap();
    std::fs::create_dir_all(&server).unwrap();
    let file = json!({ "definer": DEFINER, "points": one_method(json!({ "answer": "unit" })) });
    std::fs::write(
        root.path().join(at).join(format!("{DEFINER}.json")),
        file.to_string(),
    )
    .unwrap();
    (root, server.to_string_lossy().into_owned())
}

#[test]
fn the_contract_is_found_beside_the_module_and_tracked() {
    let (_root, server) = module_root("contract-module", "points");

    let out = expansion_at(Some(server), &format!("{DEFINER:?}"));

    assert!(out.starts_with("const _: &str = include_str!("), "{out}");
    assert!(out.contains("pub mod job"), "{out}");
}

#[test]
fn a_crate_with_no_contract_says_where_it_looked() {
    let (_root, server) = module_root("contract-none", "elsewhere");

    let out = expansion_at(Some(server), &format!("{DEFINER:?}"));

    assert!(out.contains("no points/test.kroma.sample.json"), "{out}");
}

#[test]
fn a_definer_that_is_not_a_plain_string_is_refused() {
    let out = expansion_at(Some(String::from(".")), "\"../secrets\"");
    let nowhere = expansion_at(None, &format!("{DEFINER:?}"));

    assert!(out.contains("name the definer as a string"), "{out}");
    assert!(nowhere.contains("CARGO_MANIFEST_DIR"), "{nowhere}");
}
