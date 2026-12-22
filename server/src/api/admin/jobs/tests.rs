use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{get, send, test_app, TestApp};

const JOB: &str = "/api/admin/jobs/pipeline.metadata";

async fn change(t: &TestApp, uri: &str, body: Value) -> (StatusCode, Value) {
    send(&t.app, "PATCH", uri, Some(&t.token), Some(body)).await
}

async fn planned(t: &TestApp) -> (Value, Value) {
    let (_, detail) = get(&t.app, JOB, Some(&t.token)).await;
    let info = &detail["info"];
    (info["schedule"].clone(), info["enabled"].clone())
}

#[tokio::test]
async fn a_schedule_is_kept_until_it_is_named_and_cleared_by_a_null() {
    let t = test_app();

    let (status, changed) = change(&t, JOB, json!({ "schedule": "0 5 * * *" })).await;
    change(&t, JOB, json!({ "enabled": false })).await;
    let unnamed = planned(&t).await;
    change(&t, JOB, json!({ "schedule": null })).await;
    let cleared = planned(&t).await;

    assert_eq!((status, changed), (StatusCode::OK, json!({ "ok": true })));
    assert_eq!(unnamed, (json!("0 5 * * *"), json!(false)));
    assert_eq!(cleared, (Value::Null, json!(false)));
}

#[tokio::test]
async fn a_schedule_that_is_not_a_cron_or_a_job_nobody_has_is_refused() {
    let t = test_app();

    let broken = change(&t, JOB, json!({ "schedule": "every day" })).await;
    let unknown = change(&t, "/api/admin/jobs/nobody", json!({ "enabled": true })).await;

    let refused = |status, message: &str| (status, json!({ "error": message }));
    assert_eq!(
        broken,
        refused(StatusCode::BAD_REQUEST, "invalid cron expression")
    );
    assert_eq!(unknown, refused(StatusCode::NOT_FOUND, "job not found"));
}
