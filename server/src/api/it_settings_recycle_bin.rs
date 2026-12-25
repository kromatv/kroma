//! `PUT /api/admin/settings` and the recycle bin: a folder a library reads
//! would bring back what was removed from it, so it is refused as the bin.

use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{store_settings, test_app, TestApp};

const BIN: &str = "acqRecycleBin";

fn a_server_with_films() -> TestApp {
    let t = test_app();
    let films = json!([{ "id": "lib-films", "name": "Films", "folders": ["/media/films"] }]);
    store_settings(&t, &[("libraries", films)]);
    t
}

async fn choose(t: &TestApp, bin: &str) -> (StatusCode, Value) {
    t.owner()
        .put(
            "/api/admin/settings",
            json!({ BIN: bin, "serverName": "Renamed" }),
        )
        .await
}

#[tokio::test]
async fn a_folder_that_overlaps_a_library_is_refused_as_the_bin_and_writes_no_key() {
    let t = a_server_with_films();

    for bin in [
        "/media/films",
        "/media/films/bin",
        "/media",
        " /media/films/ ",
    ] {
        let (status, answer) = choose(&t, bin).await;

        assert_eq!(status, StatusCode::CONFLICT, "{bin}");
        assert_eq!(answer["code"], "error.recycleBinInLibrary");
        assert!(answer["error"]
            .as_str()
            .is_some_and(|e| e.contains("Films")));
    }
    assert_eq!(t.state.settings.get(BIN), json!(""));
    assert_eq!(t.state.settings.get("serverName"), json!("KROMA"));
}

#[tokio::test]
async fn a_folder_apart_from_every_library_is_a_bin_and_so_is_none() {
    let t = a_server_with_films();

    let (apart, _) = choose(&t, "/media/films-bin").await;
    let chosen = t.state.settings.get(BIN);
    let (none, _) = choose(&t, "").await;

    assert_eq!((apart, none), (StatusCode::OK, StatusCode::OK));
    assert_eq!(chosen, json!("/media/films-bin"));
    assert_eq!(t.state.settings.get(BIN), json!(""));
}

#[tokio::test]
async fn a_bin_already_inside_a_library_does_not_hold_back_the_other_settings() {
    let t = a_server_with_films();
    store_settings(&t, &[(BIN, json!("/media/films/bin"))]);

    let (status, _) = choose(&t, "/media/films/bin").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(t.state.settings.get("serverName"), json!("Renamed"));
}
