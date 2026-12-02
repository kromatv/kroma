use std::sync::{Arc, Mutex};

use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use axum::{Json, Router};
use serde_json::{Value, json};

use crate::api::test_support::{
    TestApp, demo_item_id, demo_show_id, get, household_where_the_viewer_only_sees_films,
    installed_module, seed_session, send, test_app,
};
use crate::db;
use crate::model::Permission;

const SUBS: &str = "tv.kroma.subs";
const UI: &str = r#", "ui": {
    "title.actions": [
        {
            "id": "find-subtitles",
            "label": "actions.findSubtitles",
            "icon": "subtitles",
            "when": { "kind": ["movie", "episode"] },
            "requires": "settings.manage",
            "call": "/actions/find-subtitles"
        },
        { "id": "report", "label": "actions.report", "call": "/actions/report" }
    ],
    "requests.detail": [{ "id": "search" }]
}"#;
const EN: &str = r#"{
    "actions.findSubtitles": "Find subtitles",
    "actions.report": "Report a problem",
    "actions.found": "Found {count} subtitles"
}"#;
const FR: &str = r#"{ "actions.findSubtitles": "Chercher des sous-titres" }"#;

type Calls = Arc<Mutex<Vec<(String, Value)>>>;

fn module_answering(t: &TestApp, status: StatusCode, answer: Value) -> Calls {
    installed_module(t, SUBS, UI);
    let locales = t
        .state
        .config
        .data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR)
        .join(SUBS)
        .join("locales");
    std::fs::create_dir_all(&locales).unwrap();
    std::fs::write(locales.join("en.json"), EN).unwrap();
    std::fs::write(locales.join("fr.json"), FR).unwrap();
    let calls = Calls::default();
    t.supervisor
        .stand_in(SUBS, recording(calls.clone(), (status, answer)));
    calls
}

fn recording(calls: Calls, (status, answer): (StatusCode, Value)) -> Router {
    let answer_call = move |headers: HeaderMap, Json(body): Json<Value>| {
        let (calls, answer) = (calls.clone(), answer.clone());
        async move {
            let bearer = headers["authorization"].to_str().unwrap().to_string();
            calls.lock().unwrap().push((bearer, body));
            (status, Json(answer))
        }
    };
    Router::new()
        .route("/actions/find-subtitles", post(answer_call.clone()))
        .route("/actions/report", post(answer_call))
}

fn in_english(t: &TestApp) {
    db::set_user_language(&t.state.db, &t.user_id, Some("en")).unwrap();
}

fn call(kind: &str, id: &str) -> Value {
    json!({ "slot": "title.actions", "kind": kind, "id": id })
}

async fn run(t: &TestApp, (token, action): (&str, &str), body: Value) -> (StatusCode, Value) {
    let uri = format!("/api/ui/actions/{SUBS}/{action}");
    send(&t.app, "POST", &uri, Some(token), Some(body)).await
}

fn ids_of(listed: &Value) -> Vec<&str> {
    listed["actions"]
        .as_array()
        .unwrap()
        .iter()
        .map(|action| action["id"].as_str().unwrap())
        .collect()
}

#[tokio::test]
async fn the_list_holds_every_action_of_a_running_module_with_its_label_translated() {
    let t = test_app();
    in_english(&t);
    module_answering(&t, StatusCode::OK, json!({ "refresh": true }));

    let (status, body) = get(&t.app, "/api/ui/actions", Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({ "actions": [
            {
                "module": SUBS,
                "id": "find-subtitles",
                "slot": "title.actions",
                "label": "Find subtitles",
                "icon": "subtitles",
                "when": { "kind": ["movie", "episode"] },
            },
            { "module": SUBS, "id": "report", "slot": "title.actions", "label": "Report a problem" },
        ] })
    );
}

#[tokio::test]
async fn a_label_the_module_has_not_translated_reads_in_english() {
    let t = test_app();
    db::set_user_language(&t.state.db, &t.user_id, Some("fr")).unwrap();
    module_answering(&t, StatusCode::OK, json!({ "refresh": true }));

    let (_, body) = get(&t.app, "/api/ui/actions", Some(&t.token)).await;

    assert_eq!(body["actions"][0]["label"], "Chercher des sous-titres");
    assert_eq!(body["actions"][1]["label"], "Report a problem");
}

#[tokio::test]
async fn an_action_the_viewer_lacks_the_permission_for_is_left_out_of_the_list() {
    let t = test_app();
    let (_, viewer) = seed_session(&t.state, "v@test.dev", "viewer", &[Permission::Playback]);
    module_answering(&t, StatusCode::OK, json!({ "refresh": true }));

    let (_, body) = get(&t.app, "/api/ui/actions", Some(&viewer)).await;

    assert_eq!(ids_of(&body), ["report"]);
}

#[tokio::test]
async fn an_action_of_a_module_the_admin_hid_from_the_menu_is_left_out() {
    let t = test_app();
    module_answering(&t, StatusCode::OK, json!({ "refresh": true }));
    let hidden = json!({ "places": { "title.actions": { "order": [], "hidden": [SUBS] } } });
    send(&t.app, "PUT", "/api/admin/modules/places", Some(&t.token), Some(hidden)).await;

    let (_, body) = get(&t.app, "/api/ui/actions", Some(&t.token)).await;

    assert_eq!(body, json!({ "actions": [] }));
}

#[tokio::test]
async fn a_module_that_is_not_running_lists_no_action() {
    let t = test_app();
    installed_module(&t, SUBS, UI);

    let (status, body) = get(&t.app, "/api/ui/actions", Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "actions": [] }));
}

#[tokio::test]
async fn running_an_action_posts_the_call_with_the_viewer_bearer_and_renders_the_notice() {
    let t = test_app();
    in_english(&t);
    let answer = json!({ "notice": { "key": "actions.found", "params": { "count": 3 } } });
    let calls = module_answering(&t, StatusCode::OK, answer);
    let movie = call("movie", &demo_item_id("The Matrix"));

    let (status, body) = run(&t, (&t.token, "find-subtitles"), movie.clone()).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({ "kind": "notice", "text": "Found 3 subtitles" })
    );
    assert_eq!(
        *calls.lock().unwrap(),
        [(format!("Bearer {}", t.token), movie)]
    );
}

#[tokio::test]
async fn an_open_answer_tells_the_client_where_to_go() {
    let t = test_app();
    module_answering(&t, StatusCode::OK, json!({ "open": "/requests" }));
    let show = call("show", &demo_show_id("The Office"));

    let (status, body) = run(&t, (&t.token, "report"), show).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "kind": "open", "to": "/requests" }));
}

#[tokio::test]
async fn an_action_no_running_module_declares_in_that_slot_is_a_404() {
    let t = test_app();
    module_answering(&t, StatusCode::OK, json!({ "refresh": true }));
    let movie = call("movie", &demo_item_id("The Matrix"));
    let in_a_panel_slot =
        json!({ "slot": "requests.detail", "kind": "movie", "id": demo_item_id("The Matrix") });

    let (unknown, _) = run(&t, (&t.token, "search"), movie).await;
    let (elsewhere, _) = run(&t, (&t.token, "report"), in_a_panel_slot).await;

    assert_eq!(unknown, StatusCode::NOT_FOUND);
    assert_eq!(elsewhere, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_action_the_viewer_lacks_the_permission_for_is_a_403() {
    let t = test_app();
    let (_, viewer) = seed_session(&t.state, "v@test.dev", "viewer", &[Permission::Playback]);
    let calls = module_answering(&t, StatusCode::OK, json!({ "refresh": true }));

    let (status, _) = run(
        &t,
        (&viewer, "find-subtitles"),
        call("movie", &demo_item_id("The Matrix")),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(calls.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_title_the_viewer_may_not_see_is_a_404() {
    let h = household_where_the_viewer_only_sees_films();
    let calls = module_answering(&h.app, StatusCode::OK, json!({ "refresh": true }));

    let (episode, _) = run(&h.app, (&h.viewer, "report"), call("episode", &h.episode)).await;
    let (show, _) = run(
        &h.app,
        (&h.viewer, "report"),
        call("show", &demo_show_id("Planet Earth II")),
    )
    .await;

    assert_eq!(episode, StatusCode::NOT_FOUND);
    assert_eq!(show, StatusCode::NOT_FOUND);
    assert!(calls.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_title_that_does_not_exist_is_a_404() {
    let t = test_app();
    module_answering(&t, StatusCode::OK, json!({ "refresh": true }));

    let (item, _) = run(&t, (&t.token, "report"), call("movie", "no-such-item")).await;
    let (show, _) = run(&t, (&t.token, "report"), call("show", "no-such-show")).await;

    assert_eq!(item, StatusCode::NOT_FOUND);
    assert_eq!(show, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_kind_the_action_does_not_run_on_is_a_422() {
    let t = test_app();
    module_answering(&t, StatusCode::OK, json!({ "refresh": true }));

    let (status, _) = run(
        &t,
        (&t.token, "find-subtitles"),
        call("show", &demo_show_id("The Office")),
    )
    .await;

    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn a_kind_the_title_is_not_is_a_422() {
    let t = test_app();
    module_answering(&t, StatusCode::OK, json!({ "refresh": true }));

    let (status, _) = run(
        &t,
        (&t.token, "report"),
        call("episode", &demo_item_id("The Matrix")),
    )
    .await;

    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn a_module_that_fails_is_a_502_in_the_viewer_language() {
    let t = test_app();
    module_answering(
        &t,
        StatusCode::INTERNAL_SERVER_ERROR,
        json!({ "error": "boom" }),
    );

    let (status, body) = run(
        &t,
        (&t.token, "report"),
        call("movie", &demo_item_id("The Matrix")),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert_eq!(body["code"], "error.moduleFailed");
}

#[tokio::test]
async fn an_answer_that_is_not_an_action_result_is_a_502() {
    let t = test_app();
    module_answering(&t, StatusCode::OK, json!({ "done": true }));

    let (status, _) = run(
        &t,
        (&t.token, "report"),
        call("movie", &demo_item_id("The Matrix")),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_GATEWAY);
}
