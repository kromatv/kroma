use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, test_app};
use crate::model::{
    ActionSpec, ActionVerb, Audience, NotificationEvent, NotificationSpec, NotificationSubject,
};

fn offer(t: &TestApp, user_id: &str, button: ActionSpec) {
    let spec = NotificationSpec::new(
        NotificationEvent::RequestAvailable,
        "notifications.request.available.title",
        "notifications.request.available.body",
    )
    .param("title", "Dune")
    .subject(NotificationSubject::request("r1"))
    .action(button);
    crate::services::notify::emit(&t.state, &Audience::user(user_id), &spec);
}

async fn first_row(t: &TestApp, token: &str) -> Value {
    let (_, inbox) = t.signed_in(token).get("/api/notifications").await;
    inbox["notifications"][0].clone()
}

async fn press(t: &TestApp, token: &str, (id, button): (&str, &str)) -> (StatusCode, Value) {
    let uri = format!("/api/notifications/{id}/actions/{button}");
    t.signed_in(token).post(&uri, None).await
}

#[tokio::test]
async fn a_link_button_answers_where_to_go_and_counts_as_read() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    offer(
        &t,
        &ana_id,
        ActionSpec::says(ActionVerb::Watch, "/watch/ab12"),
    );
    let id = first_row(&t, &ana).await["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (status, answer) = press(&t, &ana, (&id, "watch")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        answer,
        json!({ "href": "/watch/ab12", "unread": 0, "unseen": 1 })
    );
    let row = first_row(&t, &ana).await;
    assert_eq!(row["read"], json!(true));
    assert_eq!(row["resolved"], json!(false));
    assert!(
        !row["actions"][0]["label"]
            .as_str()
            .unwrap()
            .starts_with("notifications.")
    );
}

#[tokio::test]
async fn an_api_button_runs_its_route_with_the_pressers_session_and_settles_the_row() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    offer(
        &t,
        &ana_id,
        ActionSpec::api("seen", "/api/notifications/seen"),
    );
    let id = first_row(&t, &ana).await["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (status, answer) = press(&t, &ana, (&id, "seen")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer, json!({ "href": null, "unread": 0, "unseen": 0 }));
    let row = first_row(&t, &ana).await;
    assert_eq!(row["resolved"], json!(true));
    assert_eq!(row["actions"], json!([]));
}

#[tokio::test]
async fn a_route_that_refuses_the_presser_answers_its_refusal_and_leaves_the_row_open() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    offer(
        &t,
        &ana_id,
        ActionSpec::api("approve", "/api/requests/r1/approve"),
    );
    let id = first_row(&t, &ana).await["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (status, _) = press(&t, &ana, (&id, "approve")).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    let row = first_row(&t, &ana).await;
    assert_eq!(row["resolved"], json!(false));
    assert_eq!(row["read"], json!(false));
}

#[tokio::test]
async fn a_settled_row_and_an_expired_one_refuse_a_press() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    offer(&t, &ana_id, ActionSpec::link("watch", "/watch/ab12"));
    let id = first_row(&t, &ana).await["id"]
        .as_str()
        .unwrap()
        .to_string();
    let conn = t.state.db.get().unwrap();

    conn.execute("UPDATE notifications SET expires_at = 1", [])
        .unwrap();
    let (expired, _) = press(&t, &ana, (&id, "watch")).await;
    crate::services::notify::resolve(
        &t.state,
        &NotificationSubject::request("r1"),
        NotificationEvent::RequestAvailable,
        None,
    );
    conn.execute("UPDATE notifications SET expires_at = NULL", [])
        .unwrap();
    let (settled, _) = press(&t, &ana, (&id, "watch")).await;

    assert_eq!(expired, StatusCode::CONFLICT);
    assert_eq!(settled, StatusCode::CONFLICT);
}

#[tokio::test]
async fn a_press_reaches_neither_another_readers_row_nor_a_button_the_row_lacks() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    let (_, bob) = t.member("bob");
    offer(&t, &ana_id, ActionSpec::link("watch", "/watch/ab12"));
    let id = first_row(&t, &ana).await["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (theirs, _) = press(&t, &bob, (&id, "watch")).await;
    let (unknown, _) = press(&t, &ana, (&id, "delete")).await;
    let (anonymous, _) = t
        .signed_out()
        .post(&format!("/api/notifications/{id}/actions/watch"), None)
        .await;

    assert_eq!(theirs, StatusCode::NOT_FOUND);
    assert_eq!(unknown, StatusCode::NOT_FOUND);
    assert_eq!(anonymous, StatusCode::UNAUTHORIZED);
    assert_eq!(first_row(&t, &ana).await["read"], json!(false));
}

#[tokio::test]
async fn a_button_outside_the_api_has_no_route_to_run() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    offer(
        &t,
        &ana_id,
        ActionSpec::api("away", "https://example.com/hook"),
    );
    let id = first_row(&t, &ana).await["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (status, _) = press(&t, &ana, (&id, "away")).await;

    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(first_row(&t, &ana).await["resolved"], json!(false));
}

#[tokio::test]
async fn a_banner_button_presses_by_its_verb() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    let join = ActionSpec {
        id: "open-room".into(),
        ..ActionSpec::says(ActionVerb::Join, "/together/r1")
    };
    offer(&t, &ana_id, join);
    let id = first_row(&t, &ana).await["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (status, answer) = press(&t, &ana, (&id, "join")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer["href"], json!("/together/r1"));
}
