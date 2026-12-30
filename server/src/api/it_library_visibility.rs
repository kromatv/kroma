use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{
    demo_item_id, demo_library_ids, demo_show_id, grant_libraries, test_app,
};
use crate::db;
use crate::model::Permission;

struct Household {
    app: crate::api::test_support::TestApp,
    viewer: String,
    movie: String,
    episode: String,
    show: String,
}

fn household_where_the_viewer_only_sees_films() -> Household {
    let app = test_app();
    let (viewer_id, viewer) = app.member("viewer");
    let (movies_lib, _shows_lib) = demo_library_ids();
    grant_libraries(&app.state, &viewer_id, &[movies_lib]);

    Household {
        app,
        viewer,
        movie: demo_item_id("Blade Runner 2049"),
        episode: demo_item_id("Islands"),
        show: demo_show_id("Planet Earth II"),
    }
}

#[tokio::test]
async fn an_account_with_no_grant_on_record_still_sees_the_whole_catalogue() {
    let t = test_app();
    let (_id, plain) = t.member("plain");

    let (status, libs) = t.signed_in(&plain).get("/api/libraries").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(libs.as_array().map(Vec::len), Some(2));

    let (status, shows) = t.signed_in(&plain).get("/api/shows").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(shows.as_array().map(Vec::len), Some(2));

    let (status, _) = t
        .signed_in(&plain)
        .get(&format!("/api/items/{}", demo_item_id("Islands")))
        .await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn an_account_held_to_nothing_gets_its_watch_list_back_without_a_title_read() {
    let t = test_app();
    let (id, plain) = t.member("open");
    let film = demo_item_id("Islands");
    db::mark_watched(&t.state.db, &id, &film).unwrap();
    db::mark_watched(&t.state.db, &id, "removed-since").unwrap();

    let (status, watched) = t.signed_in(&plain).get("/api/watched").await;

    assert_eq!(status, StatusCode::OK);
    let mut ids: Vec<&str> = watched
        .as_array()
        .unwrap()
        .iter()
        .filter_map(|id| id.as_str())
        .collect();
    ids.sort_unstable();
    let mut stored = vec![film.as_str(), "removed-since"];
    stored.sort_unstable();
    assert_eq!(ids, stored);
}

#[tokio::test]
async fn a_granted_account_browses_only_the_libraries_it_was_given() {
    let h = household_where_the_viewer_only_sees_films();

    let (status, libs) = h.app.signed_in(&h.viewer).get("/api/libraries").await;
    assert_eq!(status, StatusCode::OK);
    let libs = libs.as_array().expect("libraries array");
    assert_eq!(libs.len(), 1);
    assert_eq!(libs[0]["kind"], json!("movies"));

    let (status, shows) = h.app.signed_in(&h.viewer).get("/api/shows").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(shows.as_array().map(Vec::len), Some(0));

    let (status, movies) = h.app.signed_in(&h.viewer).get("/api/movies").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(movies.as_array().map(Vec::len), Some(6));

    let (status, items) = h.app.signed_in(&h.viewer).get("/api/items").await;
    assert_eq!(status, StatusCode::OK);
    let items = items.as_array().expect("items array");
    assert!(items.iter().all(|i| i["showId"].is_null()), "{items:?}");
}

#[tokio::test]
async fn naming_an_ungranted_library_outright_lists_nothing_rather_than_everything() {
    let h = household_where_the_viewer_only_sees_films();
    let (_movies_lib, shows_lib) = demo_library_ids();

    let (status, items) = h
        .app
        .signed_in(&h.viewer)
        .get(&format!("/api/items?library={shows_lib}"))
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(items.as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn a_title_outside_the_grant_is_not_reachable_by_its_id() {
    let h = household_where_the_viewer_only_sees_films();

    for uri in [
        format!("/api/items/{}", h.episode),
        format!("/api/shows/{}", h.show),
        format!("/api/items/{}/metadata", h.episode),
        format!("/api/shows/{}/metadata", h.show),
        format!("/api/items/{}/download", h.episode),
        format!("/api/items/{}/similar", h.episode),
    ] {
        let (status, _) = h.app.signed_in(&h.viewer).get(&uri).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{uri} should refuse");
    }

    let (status, _) = h
        .app
        .signed_in(&h.viewer)
        .get(&format!("/api/items/{}", h.movie))
        .await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn the_byte_routes_refuse_a_session_without_the_grant() {
    let h = household_where_the_viewer_only_sees_films();

    for uri in [
        format!("/api/items/{}/stream", h.episode),
        format!("/api/items/{}/hls/copy/0/0/index.m3u8", h.episode),
        format!("/api/items/{}/hls/copy/0/0/init.mp4", h.episode),
        format!("/api/items/{}/storyboard", h.episode),
        format!("/api/items/{}/storyboard.img", h.episode),
        format!("/api/items/{}/preview", h.episode),
        format!("/api/shows/{}/preview", h.show),
        format!("/api/items/{}/preview/live.m3u8", h.episode),
        format!("/api/shows/{}/preview/live.m3u8", h.show),
        format!("/api/items/{}/preview/live/0/init.mp4", h.episode),
        format!("/api/items/{}/subtitles/0", h.episode),
    ] {
        let (status, _) = h.app.signed_in(&h.viewer).get(&uri).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{uri} should refuse");
    }
}

#[tokio::test]
async fn the_playback_endpoints_refuse_a_title_outside_the_grant() {
    let h = household_where_the_viewer_only_sees_films();

    let refusals: Vec<(&str, String, Option<serde_json::Value>)> = vec![
        ("GET", format!("/api/progress/{}", h.episode), None),
        (
            "PUT",
            format!("/api/progress/{}", h.episode),
            Some(json!({ "positionMs": 1000, "durationMs": 9000 })),
        ),
        ("DELETE", format!("/api/progress/{}", h.episode), None),
        ("PUT", format!("/api/watched/{}", h.episode), None),
        ("DELETE", format!("/api/watched/{}", h.episode), None),
        ("PUT", format!("/api/my-list/{}", h.episode), None),
        ("DELETE", format!("/api/my-list/{}", h.episode), None),
        ("GET", format!("/api/items/{}/next", h.episode), None),
        ("GET", format!("/api/items/{}/following", h.episode), None),
        ("GET", format!("/api/shows/{}/up-next", h.show), None),
        (
            "POST",
            "/api/playback/ping".to_string(),
            Some(json!({
                "sessionId": "s1",
                "itemId": h.episode,
                "positionMs": 0,
            })),
        ),
    ];

    for (method, uri, body) in refusals {
        let (status, _) = h.app.signed_in(&h.viewer).send(method, &uri, body).await;
        assert_eq!(
            status,
            StatusCode::NOT_FOUND,
            "{method} {uri} should refuse"
        );
    }
}

#[tokio::test]
async fn search_does_not_find_a_title_outside_the_grant() {
    let h = household_where_the_viewer_only_sees_films();

    let (status, hidden) = h.app.signed_in(&h.viewer).get("/api/search?q=Planet").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(hidden["results"].as_array().map(Vec::len), Some(0));

    let (status, found) = h.app.signed_in(&h.viewer).get("/api/search?q=Blade").await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        found["results"].as_array().is_some_and(|r| !r.is_empty()),
        "{found}"
    );
}

#[tokio::test]
async fn no_home_row_carries_a_title_outside_the_grant() {
    let h = household_where_the_viewer_only_sees_films();
    let (_movies_lib, shows_lib) = demo_library_ids();

    let (status, sections) = h.app.signed_in(&h.viewer).get("/api/home").await;

    assert_eq!(status, StatusCode::OK);
    let sections = sections.as_array().expect("sections array");
    for section in sections {
        let items = section["items"].as_array().expect("section items");
        assert!(!items.is_empty(), "an emptied rail must be dropped");
        for entry in items {
            let library = entry["item"]["library"]
                .as_str()
                .or_else(|| entry["show"]["library"].as_str())
                .expect("entry library");
            assert_ne!(library, shows_lib, "{section}");
        }
    }
}

#[tokio::test]
async fn another_accounts_watch_state_does_not_leak_a_hidden_title() {
    let h = household_where_the_viewer_only_sees_films();

    for (method, uri, body, answer) in [
        (
            "PUT",
            format!("/api/progress/{}", h.episode),
            Some(json!({ "positionMs": 5000, "durationMs": 60000 })),
            StatusCode::OK,
        ),
        (
            "PUT",
            format!("/api/watched/{}", h.movie),
            None,
            StatusCode::NO_CONTENT,
        ),
        (
            "PUT",
            format!("/api/my-list/{}", h.episode),
            None,
            StatusCode::NO_CONTENT,
        ),
    ] {
        let (status, _) = h.app.owner().send(method, &uri, body).await;
        assert_eq!(status, answer, "{uri}");
    }
    h.app.state.progress.flush().unwrap();

    let (_status, owner_progress) = h.app.owner().get("/api/progress").await;
    assert_eq!(owner_progress.as_array().map(Vec::len), Some(1));

    for uri in [
        "/api/progress",
        "/api/watched",
        "/api/my-list",
        "/api/continue",
    ] {
        let (status, body) = h.app.signed_in(&h.viewer).get(uri).await;
        assert_eq!(status, StatusCode::OK);
        assert_eq!(
            body.as_array().map(Vec::len),
            Some(0),
            "{uri} leaked {body}"
        );
    }
}

#[tokio::test]
async fn a_viewers_own_watch_state_survives_the_filter_for_a_granted_title() {
    let h = household_where_the_viewer_only_sees_films();

    let (status, _) = h
        .app
        .signed_in(&h.viewer)
        .put(&format!("/api/my-list/{}", h.movie), None)
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, list) = h.app.signed_in(&h.viewer).get("/api/my-list").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(list, json!([h.movie]));
}

#[tokio::test]
async fn an_admin_narrows_a_grant_and_lifts_it_again_through_the_members_api() {
    let t = test_app();
    let (viewer_id, viewer) = t.member("viewer");
    let (movies_lib, _shows_lib) = demo_library_ids();

    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{viewer_id}"),
            json!({ "libraries": [movies_lib] }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_status, shows) = t.signed_in(&viewer).get("/api/shows").await;
    assert_eq!(shows.as_array().map(Vec::len), Some(0));

    let (_status, members) = t.owner().get("/api/admin/users").await;
    let listed = members["users"]
        .as_array()
        .expect("members")
        .iter()
        .find(|u| u["id"] == json!(viewer_id))
        .expect("the viewer's row");
    assert_eq!(listed["libraries"], json!([movies_lib]));

    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{viewer_id}"),
            json!({ "libraries": null }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_status, shows) = t.signed_in(&viewer).get("/api/shows").await;
    assert_eq!(shows.as_array().map(Vec::len), Some(2));
}

#[tokio::test]
async fn a_grant_left_out_of_the_patch_is_not_disturbed_by_a_rename() {
    let t = test_app();
    let (viewer_id, viewer) = t.member("viewer");
    let (movies_lib, _shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &viewer_id, &[movies_lib]);

    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{viewer_id}"),
            json!({ "username": "renamed" }),
        )
        .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_status, shows) = t.signed_in(&viewer).get("/api/shows").await;
    assert_eq!(shows.as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn an_account_that_runs_the_server_is_not_held_to_its_own_grant() {
    let t = test_app();
    let (_movies_lib, _shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &t.user_id, &[]);

    let (status, shows) = t.owner().get("/api/shows").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(shows.as_array().map(Vec::len), Some(2));
}

#[tokio::test]
async fn a_gap_in_a_library_outside_the_grant_is_absent_from_the_missing_feed() {
    let t = test_app();
    let (narrow_id, narrow) = t.account(
        "narrow",
        &[Permission::Playback, Permission::RequestsCreate],
    );
    let (_wide_id, wide) = t.account("wide", &[Permission::Playback, Permission::RequestsCreate]);
    let (movies_lib, _shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &narrow_id, &[movies_lib]);
    let show = demo_show_id("Planet Earth II");
    let gaps = db::ShowGaps {
        show_id: &show,
        tmdb_id: 7,
        title: "Planet Earth II",
        poster_url: None,
        episodes: &[(1, 9, Some("2020-01-01".to_string()))],
    };
    db::replace_show_gaps(&t.state.db, &gaps, 1).unwrap();

    let (_, hidden) = t
        .signed_in(&narrow)
        .get("/api/requests/missing?mine=true")
        .await;
    let (_, shown) = t
        .signed_in(&wide)
        .get("/api/requests/missing?mine=true")
        .await;

    assert_eq!(hidden, json!([]));
    assert_eq!(shown[0]["tmdbId"], json!(7));
}
