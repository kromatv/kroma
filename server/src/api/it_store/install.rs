use axum::http::StatusCode;
use kroma_module_supervisor::testing::bundle;
use kroma_module_supervisor::INSTALLED_DIR;
use kroma_testing::TlsDevice;
use ring::digest::{digest, SHA256};
use ring::rand::{SecureRandom, SystemRandom};
use serde_json::{json, Value};

use crate::api::test_support::{point_store_at, registry_serving, test_app, TestApp};

const NOTES: &str = "tv.kroma.notes";
const OK: StatusCode = StatusCode::OK;
const BAD: StatusCode = StatusCode::BAD_REQUEST;

fn notes(version: &str) -> Vec<u8> {
    let schema = kroma_module_manifest::MODULE_SCHEMA_VERSION;
    let manifest = json!({
        "schemaVersion": schema, "id": NOTES, "name": "Notes", "version": version, "library": true,
    });
    let mut noise = vec![0; 300_000];
    SystemRandom::new().fill(&mut noise).unwrap();
    bundle(&[
        ("module.json", manifest.to_string().as_bytes()),
        ("noise", &noise),
    ])
}

fn installed(t: &TestApp) -> Vec<String> {
    let all = t.supervisor.installed_manifests();
    all.into_iter()
        .map(|m| format!("{} {}", m.id, m.version))
        .collect()
}

async fn offered(t: &TestApp, version: &str, downloads: usize) {
    offered_as(t, (NOTES, version), downloads).await;
}

async fn offered_as(t: &TestApp, (id, version): (&str, &str), downloads: usize) {
    let bytes = notes(version);
    let sum = hex::encode(digest(&SHA256, &bytes));
    let author = TlsDevice::sending(&bytes, downloads);
    t.supervisor.trust(&author.certificate);
    let index = json!([{
        "schemaVersion": 3, "id": id, "name": "Notes", "version": version,
        "artifacts": [{ "target": null, "url": author.url, "size": bytes.len(), "sha256": sum }],
    }]);
    point_store_at(t, &registry_serving(index, &[]).await);
}

async fn asked(t: &TestApp, uri: &str, body: Value) -> (StatusCode, Value) {
    let (status, answer) = t.owner().text("POST", uri, body).await;
    (
        status,
        serde_json::from_str(&answer).unwrap_or(Value::String(answer)),
    )
}

#[tokio::test]
async fn a_bundle_is_read_before_it_is_installed_and_then_installed() {
    let t = test_app();
    let inspect = async |version: &str| {
        let uri = "/api/admin/store/inspect";
        let (_, shown) = t.owner().upload(uri, notes(version)).await;
        let shown: Value = serde_json::from_str(&shown).expect("what the bundle says");
        (shown["version"].clone(), shown["installedVersion"].clone())
    };

    let first = inspect("1.0.0").await;
    let before = installed(&t);
    let uri = "/api/admin/store/install";
    let (status, row) = t.owner().upload(uri, notes("1.0.0")).await;
    let next = inspect("1.1.0").await;

    assert_eq!(first, (json!("1.0.0"), Value::Null));
    assert_eq!((status, before.is_empty()), (OK, true), "{row}");
    assert_eq!(installed(&t), ["tv.kroma.notes 1.0.0"]);
    assert_eq!(next, (json!("1.1.0"), json!("1.0.0")));
}

#[tokio::test]
async fn an_upload_that_is_no_bundle_is_refused_in_words() {
    let t = test_app();

    for (what, uri) in [("inspect", "inspect"), ("install", "install?dev=true")] {
        for upload in [Vec::new(), b"not a bundle".to_vec()] {
            let uri = format!("/api/admin/store/{uri}");
            let (status, why) = t.owner().upload(&uri, upload).await;

            assert_eq!(status, BAD, "{what}");
            assert!(why.starts_with(&format!("{what} failed: ")), "{why}");
        }
    }
}

#[tokio::test]
async fn a_bundle_is_installed_from_its_address_once_its_checksum_matches() {
    let t = test_app();
    let author = TlsDevice::sending(&notes("1.0.0"), 2);
    t.supervisor.trust(&author.certificate);
    let uri = "/api/admin/store/install-url";

    let (wrong, why) = asked(&t, uri, json!({ "url": author.url, "sha256": "00" })).await;
    let before = installed(&t);
    let (status, row) = asked(&t, uri, json!({ "url": author.url })).await;

    assert_eq!((wrong, status), (BAD, OK), "{why} {row}");
    assert!(before.is_empty());
    assert_eq!(installed(&t), ["tv.kroma.notes 1.0.0"]);
    assert_eq!(t.supervisor.origin(NOTES).url, Some(author.url));
}

#[tokio::test]
async fn a_module_of_the_catalog_is_installed_by_its_id_and_every_step_is_told() {
    let t = test_app();
    offered(&t, "1.2.0", 1).await;
    let mut heard = t.state.events.subscribe();

    let (status, report) = asked(&t, "/api/admin/store/install-id", json!({ "id": NOTES })).await;

    assert_eq!(status, OK, "{report}");
    assert_eq!(report["installed"][0]["version"], "1.2.0");
    assert_eq!(installed(&t), ["tv.kroma.notes 1.2.0"]);
    let mut told = Vec::new();
    while let Ok(event) = heard.try_recv() {
        let event: Value = serde_json::from_str(event.payload_unrouted()).unwrap();
        told.push(event["type"].as_str().unwrap().to_owned());
    }
    assert_eq!(told.first().unwrap(), "module.op.started", "{told:?}");
    assert_eq!(told.last().unwrap(), "module.op.finished", "{told:?}");
    let steps = told
        .iter()
        .filter(|kind| *kind == "module.op.progress")
        .count();
    assert!((3..9).contains(&steps), "{told:?}");
}

#[tokio::test]
async fn a_bundle_that_is_another_module_than_its_catalog_says_is_not_installed() {
    let t = test_app();
    offered_as(&t, ("tv.kroma.other", "1.0.0"), 1).await;
    let uri = "/api/admin/store/install-id";

    let (status, why) = asked(&t, uri, json!({ "id": "tv.kroma.other" })).await;

    assert_eq!(status, BAD);
    assert!(
        why.as_str()
            .unwrap()
            .contains("installing 'tv.kroma.other' failed"),
        "{why}"
    );
    assert!(installed(&t).is_empty());
}

#[tokio::test]
async fn a_module_no_catalog_lists_any_more_is_not_fetched_again() {
    let t = test_app();
    offered(&t, "1.0.0", 1).await;
    asked(&t, "/api/admin/store/install-id", json!({ "id": NOTES })).await;
    point_store_at(&t, &registry_serving(json!([]), &[]).await);

    let uri = "/api/admin/modules/tv.kroma.notes/reinstall";
    let (status, why) = asked(&t, uri, Value::Null).await;

    assert_eq!(status, BAD);
    assert!(
        why.as_str()
            .unwrap()
            .contains("is not in any configured registry"),
        "{why}"
    );
    assert_eq!(installed(&t), ["tv.kroma.notes 1.0.0"]);
}

#[tokio::test]
async fn a_module_is_fetched_again_from_the_catalog_it_came_from() {
    let t = test_app();
    offered(&t, "1.0.0", 2).await;
    asked(&t, "/api/admin/store/install-id", json!({ "id": NOTES })).await;
    let files = t.state.config.data_dir.join(INSTALLED_DIR).join(NOTES);
    std::fs::write(files.join("stray"), "").unwrap();

    let uri = "/api/admin/modules/tv.kroma.notes/reinstall";
    let (status, again) = asked(&t, uri, Value::Null).await;

    assert_eq!(status, OK, "{again}");
    assert_eq!(again["reinstalled"], true);
    assert_eq!(again["module"]["version"], "1.0.0");
    assert!(!files.join("stray").exists());
}
