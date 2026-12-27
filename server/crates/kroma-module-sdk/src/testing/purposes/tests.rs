use super::DeclaredPurposes;
use kroma_http::Fetch;
use kroma_module_manifest::ModuleManifest;

fn declaring(permissions: serde_json::Value) -> DeclaredPurposes {
    let manifest: ModuleManifest = serde_json::from_value(serde_json::json!({
        "id": "tv.kroma.fixture",
        "name": "Fixture",
        "version": "0.1.0",
        "permissions": permissions,
    }))
    .expect("a valid manifest");
    DeclaredPurposes::of(&manifest)
}

fn tmdb_only() -> DeclaredPurposes {
    declaring(serde_json::json!({
        "net": { "connect": [{ "purpose": "metadata", "to": ["api.themoviedb.org"], "ports": [443] }] }
    }))
}

#[test]
fn a_purpose_the_manifest_declares_passes() {
    assert_eq!(tmdb_only().check("metadata"), Ok(()));
}

#[test]
fn a_dotted_child_of_the_declared_purpose_passes() {
    assert_eq!(tmdb_only().check("metadata.discover"), Ok(()));
}

#[test]
fn a_purpose_the_declaration_does_not_cover_is_refused_by_name() {
    let refusal = tmdb_only().check("metadatax").unwrap_err();

    assert!(refusal.contains("tv.kroma.fixture"), "{refusal}");
    assert!(refusal.contains("`metadatax`"), "{refusal}");
}

#[test]
fn a_module_that_declares_no_permissions_declares_no_purpose() {
    let manifest: ModuleManifest = serde_json::from_value(serde_json::json!({
        "id": "tv.kroma.fixture",
        "name": "Fixture",
        "version": "0.1.0",
    }))
    .expect("a valid manifest");

    assert!(DeclaredPurposes::of(&manifest).check("metadata").is_err());
}

#[test]
fn a_test_of_no_module_calls_out_for_whatever_purpose_it_names() {
    for purpose in ["metadata", "artwork"] {
        assert!(Fetch::new()
            .purpose(purpose)
            .get("http://127.0.0.1:1/")
            .is_err());
    }
}

#[cfg(feature = "testing")]
#[test]
fn the_same_test_run_beside_a_module_json_that_does_not_declare_the_purpose_fails() {
    let module = concat!(env!("CARGO_MANIFEST_DIR"), "/tests/purpose_fixture/server");
    let call =
        "testing::purposes::tests::a_test_of_no_module_calls_out_for_whatever_purpose_it_names";

    let held = std::process::Command::new(std::env::current_exe().unwrap())
        .args([call, "--exact", "--nocapture"])
        .env("CARGO_MANIFEST_DIR", module)
        .output()
        .unwrap();

    let said = String::from_utf8_lossy(&held.stderr);
    assert!(!held.status.success());
    assert!(
        said.contains("tv.kroma.fixture.purposes calls out for purpose `artwork`"),
        "{said}"
    );
}
