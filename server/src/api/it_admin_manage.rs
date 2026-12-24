//! Integration tests for admin library + member management (`admin/libraries.rs`,
//! `admin/users.rs`), restricted to the mutations that never kick the background
//! `library.scan` job (metadata-only edits, validation + not-found + permission
//! branches) so the suite stays deterministic.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{seed_library, seed_library_kind, test_app};

#[tokio::test]
async fn library_browse_lists_directories_and_blocks_traversal() {
    let t = test_app();

    // No path -> the roots (dev fallback lists `/`). Always a `{ path, entries }`.
    let (status, body) = t.owner().get("/api/admin/libraries/browse").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["entries"].is_array());
    assert!(body.get("path").is_some());

    // A traversal segment is refused before any filesystem access.
    let (status, _) = t
        .owner()
        .get("/api/admin/libraries/browse?path=/etc/..")
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // Browsing needs library.manage.
    let m = t.member("browse-member").1;
    let (status, _) = t.signed_in(&m).get("/api/admin/libraries/browse").await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn library_create_rejects_a_blank_name() {
    let t = test_app();
    // Validation fails before the definition is added (so no rescan is spawned).
    let (status, _) = t
        .owner()
        .post("/api/admin/libraries", json!({ "name": "   " }))
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let m = t.member("libcreate-member").1;
    let (status, _) = t
        .signed_in(&m)
        .post("/api/admin/libraries", json!({ "name": "Nope" }))
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn library_cards_map_each_kind_to_its_label() {
    let t = test_app();
    // Seed one library per kind (settings-only, no scan) and check the card label.
    seed_library_kind(&t.state, "Musique", "music");
    seed_library_kind(&t.state, "Photos", "photo");
    seed_library_kind(&t.state, "Bizarre", "quux"); // unknown -> the "film" default.

    let (status, body) = t.owner().get("/api/admin/libraries").await;
    assert_eq!(status, StatusCode::OK);
    let by_name = |name: &str| -> String {
        body["libraries"]
            .as_array()
            .unwrap()
            .iter()
            .find(|l| l["name"] == json!(name))
            .unwrap_or_else(|| panic!("library {name} missing"))["kind"]
            .as_str()
            .unwrap()
            .to_string()
    };
    assert_eq!(by_name("Musique"), "music");
    assert_eq!(by_name("Photos"), "photo");
    assert_eq!(by_name("Bizarre"), "film");
}

#[tokio::test]
async fn library_browse_reads_a_real_directory_and_404s_a_missing_one() {
    let t = test_app();

    // Browsing an existing absolute path returns its sub-dirs + a parent link.
    let dir = t.state.config.data_dir.to_string_lossy().to_string();
    let (status, body) = t
        .owner()
        .get(&format!("/api/admin/libraries/browse?path={dir}"))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["entries"].is_array());
    assert!(body["path"].is_string());
    assert!(
        body["parent"].is_string(),
        "a non-root dir exposes its parent"
    );

    // A non-existent path fails canonicalisation -> a clean 404.
    let (status, _) = t
        .owner()
        .get("/api/admin/libraries/browse?path=/no/such/kroma/dir/xyz")
        .await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let (status, body) = t.owner().get("/api/admin/libraries/browse?path=/").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["path"], json!("/"));
    assert!(body["parent"].is_null());
}

#[tokio::test]
async fn library_rename_takes_the_no_scan_path() {
    let t = test_app();
    let id = seed_library(&t.state, "Ancien");
    // Renaming (no `folders` key) does not flag a rescan -> 204.
    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/libraries/{id}"),
            json!({ "name": "Nouveau", "kind": "shows" }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, body) = t.owner().get("/api/admin/libraries").await;
    let lib = &body["libraries"].as_array().unwrap()[0];
    assert_eq!(lib["name"], json!("Nouveau"));
    // "shows" maps to the "tv" card label.
    assert_eq!(lib["kind"], json!("tv"));
}

#[tokio::test]
async fn library_delete_and_scan_guard_branches() {
    let t = test_app();

    // Deleting an unknown library is a 404 (returned before any rescan spawn).
    let (status, _) = t.owner().delete("/api/admin/libraries/ghost").await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    // Both delete + scan are library.manage-gated (guard runs before scan spawn).
    let m = t.member("libmanage-member").1;
    let (status, _) = t
        .signed_in(&m)
        .delete("/api/admin/libraries/whatever")
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = t
        .signed_in(&m)
        .post("/api/admin/libraries/whatever/scan", None)
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn admin_user_permission_edit_and_last_owner_guard() {
    let t = test_app();
    let (member_id, _) = t.member("grant");

    // Promote the member to also manage libraries.
    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{member_id}"),
            json!({ "permissions": ["playback", "library.manage"] }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, body) = t.owner().get("/api/admin/users").await;
    let m = body["users"]
        .as_array()
        .unwrap()
        .iter()
        .find(|u| u["id"] == json!(member_id))
        .unwrap();
    assert!(m["permissions"]
        .as_array()
        .unwrap()
        .iter()
        .any(|p| p == "library.manage"));

    // Stripping the sole owner of users.manage is barred (would lock out admin).
    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{}", t.user_id),
            json!({ "permissions": ["playback"] }),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, _) = t
        .owner()
        .patch("/api/admin/users/nobody", json!({ "username": "x" }))
        .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_account_is_not_granted_more_libraries_than_a_grant_holds() {
    let t = test_app();
    let (member_id, _) = t.member("grant");
    let uri = format!("/api/admin/users/{member_id}");
    let libraries: Vec<String> = (0..257).map(|n| format!("library-{n}")).collect();

    let (status, body) = t
        .owner()
        .patch(&uri, json!({ "libraries": libraries }))
        .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], json!("admin.tooManyLibraries"));
}

#[tokio::test]
async fn admin_user_delete_removes_a_member_but_404s_the_unknown() {
    let t = test_app();
    let (member_id, _) = t.member("gone");

    let (status, _) = t
        .owner()
        .delete(&format!("/api/admin/users/{member_id}"))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, body) = t.owner().get("/api/admin/users").await;
    assert!(!body["users"]
        .as_array()
        .unwrap()
        .iter()
        .any(|u| u["id"] == json!(member_id)));

    let (status, _) = t.owner().delete("/api/admin/users/nobody").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn member_cannot_reach_user_management() {
    let t = test_app();
    let m = t.member("usermgmt-member").1;
    let (status, _) = t
        .signed_in(&m)
        .patch("/api/admin/users/x", json!({ "username": "y" }))
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = t.signed_in(&m).delete("/api/admin/users/x").await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn an_admin_rename_obeys_the_same_uniqueness_as_a_self_service_one() {
    let t = test_app();
    let (ana_id, _) = t.member("ana-adm");
    t.member("bo-adm");

    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{ana_id}"),
            json!({ "username": "bo-adm" }),
        )
        .await;
    assert_eq!(status, StatusCode::CONFLICT);

    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{ana_id}"),
            json!({ "username": "  ana-adm  " }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{ana_id}"),
            json!({ "username": "ana-renamed" }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, body) = t.owner().get("/api/admin/users").await;
    assert!(
        body["users"]
            .as_array()
            .unwrap()
            .iter()
            .any(|u| u["username"] == json!("ana-renamed")),
        "{body}"
    );
}

#[tokio::test]
async fn clearing_a_pin_relocks_the_account_s_remembered_devices() {
    let t = test_app();
    let (uid, member) = t.member("zoe");
    let (status, body) = t
        .signed_in(&member)
        .patch("/api/auth/me/pin", json!({ "pin": "4242" }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["hasPin"], json!(true));

    let (status, _) = t
        .owner()
        .delete(&format!("/api/admin/users/{uid}/pin"))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, body) = t.owner().get("/api/admin/users").await;
    let row = body["users"]
        .as_array()
        .expect("the member list")
        .iter()
        .find(|u| u["id"] == json!(uid))
        .expect("the member")
        .clone();
    assert_eq!(row["hasPin"], json!(false));
}
