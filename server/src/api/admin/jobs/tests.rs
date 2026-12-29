use std::sync::{mpsc, Arc, Mutex};

use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{test_app, TestApp};
use crate::model::Category;
use crate::services::jobs::JobContext;

const JOB: &str = "/api/admin/jobs/pipeline.metadata";

async fn change(t: &TestApp, uri: &str, body: Value) -> (StatusCode, Value) {
    t.owner().patch(uri, body).await
}

async fn planned(t: &TestApp) -> (Value, Value) {
    let (_, detail) = t.owner().get(JOB).await;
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

// A job that says a line, then waits until its sender is dropped.
fn slow_job(t: &TestApp) -> mpsc::Sender<()> {
    let (release, held) = mpsc::channel();
    let held = Mutex::new(held);
    let run = Arc::new(move |job: &JobContext| {
        job.info("sweeping");
        let _ = held.lock().unwrap().recv();
        Ok(())
    });
    t.state
        .jobs
        .register_remote("one.sweep", Category::Maintenance, None, run);
    release
}

#[tokio::test]
async fn a_job_runs_when_an_admin_asks_once_at_a_time_and_its_lines_can_be_read() {
    let t = test_app();
    let release = slow_job(&t);
    let uri = "/api/admin/jobs/one.sweep";
    let run = format!("{uri}/run");

    let (started, run_id) = t.owner().post(&run, None).await;
    let again = t.owner().post(&run, None).await;
    drop(release);
    let logs = format!(
        "/api/admin/job-runs/{}/logs",
        run_id["runId"].as_str().unwrap()
    );
    let mut said = Value::Null;
    while said["logs"][0].is_null() {
        said = t.owner().get(&logs).await.1;
    }

    assert_eq!(started, StatusCode::OK);
    let busy = json!({ "error": "job already running" });
    assert_eq!(again, (StatusCode::CONFLICT, busy));
    assert_eq!(said["logs"][0]["message"], "sweeping", "{said}");
}

#[tokio::test]
async fn every_job_is_listed_and_one_nobody_has_is_neither_shown_nor_run() {
    let t = test_app();
    let _held = slow_job(&t);

    let (_, listed) = t.owner().get("/api/admin/jobs").await;
    let shown = t.owner().get("/api/admin/jobs/nobody").await;
    let run = t.owner().post("/api/admin/jobs/nobody/run", None).await;

    let jobs = listed["jobs"].as_array().unwrap();
    assert!(jobs.iter().any(|job| job["key"] == "one.sweep"), "{listed}");
    let unknown = (StatusCode::NOT_FOUND, json!({ "error": "job not found" }));
    assert_eq!([shown, run], [unknown.clone(), unknown]);
}
