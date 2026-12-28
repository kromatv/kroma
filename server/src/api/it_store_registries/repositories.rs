use axum::http::StatusCode;
use base64::Engine as _;
use ring::rand::SystemRandom;
use ring::signature::{Ed25519KeyPair, KeyPair};
use kroma_module_store::preview::preview;
use serde_json::{json, Value};

use crate::api::test_support::{
    point_store_at, store_settings, stub_service, test_app, text, TestApp,
};

const NOTES: &str = "com.acme.notes";

struct Author(Ed25519KeyPair);

impl Author {
    fn new() -> Self {
        let pkcs8 = Ed25519KeyPair::generate_pkcs8(&SystemRandom::new()).unwrap();
        Self(Ed25519KeyPair::from_pkcs8(pkcs8.as_ref()).unwrap())
    }

    fn key(&self) -> String {
        format!("ed25519-{}", in_base64(self.0.public_key().as_ref()))
    }

    fn signed(&self, id: &str) -> Value {
        let message = format!("kroma-module-signature/1\n{id}\n1.0.0\n{}", "ab".repeat(32));
        let value = in_base64(self.0.sign(message.as_bytes()).as_ref());
        row(id, json!({ "publicKey": self.key(), "value": value }))
    }
}

fn in_base64(bytes: &[u8]) -> String {
    base64::engine::general_purpose::STANDARD.encode(bytes)
}

fn row(id: &str, signature: Value) -> Value {
    json!({
        "schemaVersion": 3, "id": id, "name": id, "version": "1.0.0",
        "artifacts": [{
            "target": null, "url": "https://127.0.0.1:1/notes.kmod", "size": 3,
            "sha256": "ab".repeat(32), "signature": signature,
        }],
    })
}

async fn hosted(branch: &str, index: Value) -> String {
    let serve = |body: Value| {
        axum::routing::get(move || {
            let body = body.clone();
            async move { axum::Json(body) }
        })
    };
    let ids: Vec<Value> = index
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["id"].clone())
        .collect();
    let descriptor =
        json!({ "apiVersion": 1, "name": "Tools", "url": "https://git.test", "modules": ids });
    let folder = format!("/acme/tools/raw/branch/{branch}");
    let app = axum::Router::new()
        .route(&format!("{folder}/registry.json"), serve(descriptor))
        .route(&format!("{folder}/index.json"), serve(index));
    format!("{}/acme/tools", stub_service(app).await)
}

async fn catalog(t: &TestApp) -> Value {
    t.owner().get("/api/admin/store/catalog").await.1
}

#[tokio::test]
async fn a_repository_lists_the_signed_modules_of_the_branch_its_author_publishes_on() {
    let t = test_app();
    let author = Author::new();
    for branch in ["kroma-registry", "gh-pages", "HEAD"] {
        let repository = hosted(branch, json!([author.signed(NOTES)])).await;
        point_store_at(&t, &format!("{repository}.git"));

        let body = catalog(&t).await;

        assert_eq!(body["registries"][0]["repository"], json!(true), "{branch}");
        assert_eq!(body["modules"][0]["id"], json!(NOTES), "{branch}: {body}");
        assert_eq!(body["modules"][0]["compatible"], json!(true), "{branch}");
        assert_eq!(
            body["modules"][0]["signer"],
            json!(author.key()),
            "{branch}"
        );
    }
}

#[tokio::test]
async fn a_repository_is_previewed_by_its_page_and_by_its_clone_address() {
    let t = test_app();
    let author = Author::new();
    let page = hosted("kroma-registry", json!([author.signed(NOTES)])).await;
    let clone = format!("{page}.git");

    for address in [&page, &clone] {
        let shown = preview(&t.supervisor, address).await;

        assert_eq!(shown["signer"], json!(author.key()), "{address}: {shown}");
        assert_eq!(shown["repository"], json!(true), "{address}");
    }
}

#[tokio::test]
async fn a_repository_that_describes_no_registry_is_previewed_with_the_reason() {
    let t = test_app();
    let empty = axum::Router::new().fallback(|| async { axum::Json(json!({})) });
    let clone = format!("{}/acme/tools.git", stub_service(empty).await);

    let shown = preview(&t.supervisor, &clone).await;

    let error = shown["error"].as_str().unwrap_or_default();
    assert_eq!(shown["ok"], json!(false));
    assert!(error.contains("publishes no module"), "{shown}");
}

#[tokio::test]
async fn an_unsigned_module_of_a_repository_is_listed_and_never_installed() {
    let t = test_app();
    let repository = hosted("kroma-registry", json!([row(NOTES, Value::Null)])).await;
    point_store_at(&t, &format!("{repository}.git"));

    let listed = catalog(&t).await["modules"][0].clone();
    let uri = "/api/admin/store/install-id";
    let asked = Some(json!({ "id": NOTES }));
    let (status, message) = text(&t.app, "POST", uri, Some(&t.token), asked).await;

    let unsigned = json!({ "kind": "signature", "problem": "unsigned" });
    assert_eq!(listed["compatible"], json!(false));
    assert_eq!(listed["refusal"], unsigned);
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(message.contains("is unsigned"), "{message}");
}

#[tokio::test]
async fn a_repository_with_no_registry_says_what_it_lacks() {
    let t = test_app();
    let repository = hosted("some-other-branch", json!([])).await;
    point_store_at(&t, &format!("{repository}.git"));

    let body = catalog(&t).await;

    let error = body["error"].as_str().unwrap_or_default();
    assert!(error.contains("publishes no module"), "{body}");
}

#[tokio::test]
async fn a_key_kept_with_a_registry_is_told_with_it() {
    let t = test_app();
    let repository = "https://127.0.0.1:1/acme/tools.git";
    let entry = json!({ "name": "Tools", "url": repository, "signer": "ed25519-key" });
    store_settings(&t, &[("moduleRegistries", json!([entry]))]);

    let body = catalog(&t).await;

    let added = &body["registries"][2];
    assert_eq!(added["signer"], json!("ed25519-key"));
    assert_eq!(added["repository"], json!(true));
}
