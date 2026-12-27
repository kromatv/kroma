//! Integration tests for the problem-report flow: users file reports
//! (`/api/reports`), admins triage them (`/api/admin/reports`). Driven through the
//! real router over the demo catalogue, so a report can target a real movie/show.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{demo_item_id, demo_show_id, test_app};

#[tokio::test]
async fn any_user_can_file_a_report_and_the_title_is_resolved() {
    let t = test_app();
    let m = t.member("reporter").1;
    let movie = demo_item_id("The Matrix");

    let (status, body) = t.signed_in(&m).post("/api/reports", json!({ "subjectKind": "movie", "subjectId": movie, "category": "audio", "message": "  no sound  " }))
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["subjectTitle"], json!("The Matrix"));
    assert_eq!(body["category"], json!("audio"));
    assert_eq!(body["status"], json!("open"));
    assert_eq!(body["message"], json!("no sound"));

    let (status, mine) = t.signed_in(&m).get("/api/reports/mine").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(mine.as_array().unwrap().len(), 1);
    assert_eq!(mine[0]["reportedByName"], json!("reporter"));
}

#[tokio::test]
async fn report_on_unknown_subject_is_404() {
    let t = test_app();
    let member = t.member("ghostreporter").1;
    let report =
        json!({ "subjectKind": "movie", "subjectId": "does-not-exist", "category": "video" });

    for viewer in [&member, &t.token] {
        let (status, _) = t.signed_in(viewer).post("/api/reports", report.clone()).await;

        assert_eq!(status, StatusCode::NOT_FOUND);
    }
}

#[tokio::test]
async fn a_show_report_resolves_the_show_title() {
    let t = test_app();
    let m = t.member("showreporter").1;
    let show = demo_show_id("The Office");
    let (status, body) = t
        .signed_in(&m)
        .post(
            "/api/reports",
            json!({ "subjectKind": "show", "subjectId": show, "category": "metadata" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["subjectTitle"], json!("The Office"));
    assert_eq!(body["message"], json!(null));
}

#[tokio::test]
async fn triage_queue_requires_reports_manage() {
    let t = test_app();
    let m = t.member("peon").1;
    let (status, _) = t.signed_in(&m).get("/api/admin/reports").await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = t
        .signed_in(&m)
        .post("/api/admin/reports/x/resolve", None)
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    let (status, body) = t.owner().get("/api/admin/reports").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["reports"].is_array());
    assert!(body["counts"].is_object());
}

#[tokio::test]
async fn resolve_dismiss_reopen_and_delete_transitions() {
    let t = test_app();
    let m = t.member("flag").1;
    let movie = demo_item_id("The Matrix");
    let (_, created) = t
        .signed_in(&m)
        .post(
            "/api/reports",
            json!({ "subjectKind": "movie", "subjectId": movie, "category": "video" }),
        )
        .await;
    let id = created["id"].as_str().unwrap().to_string();

    let (status, body) = t
        .owner()
        .post(&format!("/api/admin/reports/{id}/resolve"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], json!("resolved"));
    assert_eq!(body["resolvedBy"], json!(t.user_id));

    let (status, body) = t
        .owner()
        .post(&format!("/api/admin/reports/{id}/reopen"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], json!("open"));
    assert_eq!(body["resolvedBy"], json!(null));

    let (status, body) = t
        .owner()
        .post(&format!("/api/admin/reports/{id}/dismiss"), None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], json!("dismissed"));

    let (status, _) = t.owner().delete(&format!("/api/admin/reports/{id}")).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (status, _) = t.owner().delete(&format!("/api/admin/reports/{id}")).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn the_queue_is_filtered_by_status_category_and_kind() {
    let t = test_app();
    let m = t.member("filterer").1;
    let movie = demo_item_id("The Matrix");
    for category in ["audio", "video"] {
        t.signed_in(&m)
            .post(
                "/api/reports",
                json!({ "subjectKind": "movie", "subjectId": movie, "category": category }),
            )
            .await;
    }

    let (_, body) = t.owner().get("/api/admin/reports?category=audio").await;
    assert_eq!(body["counts"]["total"], json!(2));
    assert_eq!(body["counts"]["open"], json!(2));
    let list = body["reports"].as_array().unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0]["category"], json!("audio"));

    let shown = async |query: &str| {
        let uri = format!("/api/admin/reports?{query}");
        let (_, body) = t.owner().get(&uri).await;
        body["reports"].as_array().map(Vec::len)
    };
    assert_eq!(shown("status=open").await, Some(2));
    assert_eq!(shown("kind=movie").await, Some(2));
    assert_eq!(shown("kind=show").await, Some(0));
    assert_eq!(shown("status=resolved").await, Some(0));
}

#[tokio::test]
async fn a_report_somebody_settled_is_settled_in_every_moderators_inbox() {
    let t = test_app();
    let (_, reader) = t.member("reader");
    let report = json!({ "subjectKind": "movie", "subjectId": demo_item_id("The Matrix"), "category": "video" });
    let (_, filed) = t.signed_in(&reader).post("/api/reports", report).await;
    let news = async || t.owner().get("/api/notifications").await.1["notifications"][0].clone();
    let before = news().await;

    let resolve = format!(
        "/api/admin/reports/{}/resolve",
        filed["id"].as_str().unwrap()
    );
    t.owner().post(&resolve, None).await;

    assert_eq!(before["resolved"], json!(false));
    assert_eq!(news().await["resolved"], json!(true));
}

#[tokio::test]
async fn an_episode_report_names_the_show_the_season_and_the_episode() {
    let t = test_app();
    let m = t.member("epreporter").1;
    let episode = demo_item_id("Islands");

    let (status, body) = t
        .signed_in(&m)
        .post(
            "/api/reports",
            json!({ "subjectKind": "episode", "subjectId": episode, "category": "subtitles" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body["subjectTitle"],
        json!("Planet Earth II S01E01 - Islands")
    );
}

#[tokio::test]
async fn filing_a_report_needs_the_capability_to_watch_in_the_first_place() {
    let t = test_app();
    let (_id, nobody) = t.account("nobody-r", &[]);
    let movie = demo_item_id("The Matrix");

    let (status, _) = t
        .signed_in(&nobody)
        .post(
            "/api/reports",
            json!({ "subjectKind": "movie", "subjectId": movie, "category": "audio" }),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn the_queue_tallies_every_outcome_and_searches_title_and_reporter() {
    let t = test_app();
    let m = t.member("seeker").1;
    let movie = demo_item_id("The Matrix");
    let show = demo_show_id("The Office");

    let mut ids = Vec::new();
    for (kind, subject) in [
        ("movie", movie.as_str()),
        ("movie", movie.as_str()),
        ("show", show.as_str()),
    ] {
        let (_, created) = t
            .signed_in(&m)
            .post(
                "/api/reports",
                json!({ "subjectKind": kind, "subjectId": subject, "category": "other" }),
            )
            .await;
        ids.push(created["id"].as_str().unwrap().to_string());
    }
    t.owner()
        .post(&format!("/api/admin/reports/{}/resolve", ids[0]), None)
        .await;
    t.owner()
        .post(&format!("/api/admin/reports/{}/dismiss", ids[1]), None)
        .await;

    let (status, body) = t.owner().get("/api/admin/reports").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["counts"]["total"], json!(3));
    assert_eq!(body["counts"]["open"], json!(1));
    assert_eq!(body["counts"]["resolved"], json!(1));
    assert_eq!(body["counts"]["dismissed"], json!(1));

    let (_, body) = t.owner().get("/api/admin/reports?q=+the+office+").await;
    let list = body["reports"].as_array().unwrap();
    assert_eq!(list.len(), 1);
    assert_eq!(list[0]["subjectTitle"], json!("The Office"));
    let (_, body) = t
        .owner()
        .get(&format!("/api/admin/reports?q={movie}"))
        .await;
    assert_eq!(body["reports"].as_array().unwrap().len(), 2);
    let (_, body) = t.owner().get("/api/admin/reports?q=SEEKER").await;
    assert_eq!(body["reports"].as_array().unwrap().len(), 3);
    let (_, body) = t
        .owner()
        .get("/api/admin/reports?q=nobody-filed-this")
        .await;
    assert_eq!(body["reports"].as_array().unwrap().len(), 0);
    assert_eq!(body["counts"]["total"], json!(3));
}

#[tokio::test]
async fn a_transition_on_a_report_that_is_not_there_is_a_404() {
    let t = test_app();
    for action in ["resolve", "dismiss", "reopen"] {
        let (status, _) = t
            .owner()
            .post(&format!("/api/admin/reports/no-such-report/{action}"), None)
            .await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{action}");
    }
}

#[tokio::test]
async fn resolving_a_show_report_deep_links_the_reporter_to_the_show() {
    let t = test_app();
    let m = t.member("showflag").1;
    let show = demo_show_id("The Office");
    let (_, created) = t
        .signed_in(&m)
        .post(
            "/api/reports",
            json!({ "subjectKind": "show", "subjectId": show, "category": "metadata" }),
        )
        .await;
    let id = created["id"].as_str().unwrap().to_string();

    let (status, _) = t
        .owner()
        .post(&format!("/api/admin/reports/{id}/resolve"), None)
        .await;
    assert_eq!(status, StatusCode::OK);

    let (_, inbox) = t.signed_in(&m).get("/api/notifications").await;
    let row = &inbox["notifications"][0];
    assert_eq!(row["event"], json!("report.resolved"));
    assert_eq!(row["link"], json!(format!("/shows/{show}")));
    assert_eq!(row["subject"], json!({ "kind": "show", "id": show }));
    assert_eq!(row["actor"]["name"], json!("owner"));
}

#[tokio::test]
async fn dismissing_an_episode_report_is_about_that_episode() {
    let t = test_app();
    let m = t.member("episodeflag").1;
    let episode = demo_item_id("Islands");
    let (_, created) = t
        .signed_in(&m)
        .post(
            "/api/reports",
            json!({ "subjectKind": "episode", "subjectId": episode, "category": "video" }),
        )
        .await;
    let id = created["id"].as_str().unwrap().to_string();

    let (status, _) = t
        .owner()
        .post(&format!("/api/admin/reports/{id}/dismiss"), None)
        .await;

    assert_eq!(status, StatusCode::OK);
    let (_, inbox) = t.signed_in(&m).get("/api/notifications").await;
    let row = &inbox["notifications"][0];
    assert_eq!(row["event"], json!("report.dismissed"));
    assert_eq!(row["subject"], json!({ "kind": "episode", "id": episode }));
    assert_eq!(row["link"], json!(format!("/movies/{episode}")));
}

#[tokio::test]
async fn an_episode_with_no_numbering_is_named_by_its_own_title() {
    let t = test_app();
    let m = t.member("loosereporter").1;
    let episode = demo_item_id("Islands");
    t.state
        .db
        .get()
        .expect("a connection")
        .execute(
            "UPDATE items SET season = NULL, episode = NULL WHERE id = ?1",
            rusqlite::params![episode],
        )
        .expect("strip the numbering");

    let (status, body) = t
        .signed_in(&m)
        .post(
            "/api/reports",
            json!({ "subjectKind": "episode", "subjectId": episode, "category": "video" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["subjectTitle"], json!("Islands"));
}

#[tokio::test]
async fn a_report_that_cannot_be_written_refuses_rather_than_answering_empty() {
    let t = test_app();
    let m = t.member("unwritable").1;
    let movie = demo_item_id("The Matrix");
    t.sql(
        "CREATE TRIGGER no_reports BEFORE INSERT ON reports \
             BEGIN SELECT RAISE(ABORT,'sealed'); END",
    );

    let (status, _) = t
        .signed_in(&m)
        .post(
            "/api/reports",
            json!({ "subjectKind": "movie", "subjectId": movie, "category": "video" }),
        )
        .await;
    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}

#[tokio::test]
async fn resolving_a_report_filed_by_nobody_notifies_nobody() {
    let t = test_app();
    let movie = demo_item_id("The Matrix");
    crate::db::insert_report(
        &t.state.db,
        &crate::db::NewReport {
            id: "anon-report".into(),
            subject_kind: crate::model::ReportSubjectKind::Movie,
            subject_id: movie,
            subject_title: "The Matrix".into(),
            category: crate::model::ReportCategory::Video,
            message: None,
            reported_by: None,
        },
        crate::services::jobs::now_ms(),
    )
    .expect("seed an anonymous report");

    let (status, body) = t
        .owner()
        .post("/api/admin/reports/anon-report/resolve", None)
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], json!("resolved"));
    assert_eq!(body["reportedBy"], json!(null));
}
