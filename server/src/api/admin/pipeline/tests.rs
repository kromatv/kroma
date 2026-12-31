use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{demo_item_id, demo_show_id, test_app, TestApp};
use crate::db;
use crate::db::pipeline::{self, TaskResult};
use crate::model::Permission;

fn idle_stages() -> TestApp {
    let t = test_app();
    t.state.jobs.interrupt_all();
    t
}

fn queued(t: &TestApp, stage: &str, (kind, id): (&str, &str)) {
    pipeline::enqueue(&t.state.db, stage, kind, id, 0, 1).expect("queue a task");
}

fn failed(t: &TestApp, stage: &str, subject: (&str, &str)) {
    queued(t, stage, subject);
    let result = TaskResult {
        id: subject.1.to_string(),
        error: Some("boom".to_string()),
        duration_ms: 1,
    };
    pipeline::finish_batch(&t.state.db, stage, &[result], 2).expect("fail the task");
}

async fn post(t: &TestApp, path: &str, body: Value) -> (StatusCode, Value) {
    let uri = format!("/api/admin/pipeline/{path}");
    t.owner().post(&uri, body).await
}

async fn read(t: &TestApp, path: &str) -> (StatusCode, Value) {
    t.owner().get(&format!("/api/admin/pipeline/{path}")).await
}

fn statuses(processing: &Value) -> Vec<(String, String)> {
    let word = |treatment: &Value, field: &str| treatment[field].as_str().unwrap().to_string();
    processing["treatments"]
        .as_array()
        .expect("treatments")
        .iter()
        .map(|treatment| (word(treatment, "key"), word(treatment, "status")))
        .collect()
}

fn pairs(expected: &[(&str, &str)]) -> Vec<(String, String)> {
    expected
        .iter()
        .map(|(key, status)| (key.to_string(), status.to_string()))
        .collect()
}

#[tokio::test]
async fn a_film_shows_the_treatments_a_film_gets() {
    let t = idle_stages();
    let film = demo_item_id("The Matrix");
    failed(&t, "metadata", ("item", &film));
    queued(&t, "storyboard", ("item", &film));

    let (status, body) = read(&t, &format!("item/{film}")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        statuses(&body),
        pairs(&[
            ("probe", "done"),
            ("metadata", "failed"),
            ("storyboard", "pending"),
            ("subtitles", "done"),
            ("embed", "pending"),
        ])
    );
}

#[tokio::test]
async fn an_episode_shows_its_own_treatments_and_the_markers_of_its_season() {
    let t = idle_stages();
    let episode = demo_item_id("Islands");
    let season = format!("{}#1", demo_show_id("Planet Earth II"));
    failed(&t, "markers", ("season", &season));

    let (status, body) = read(&t, &format!("item/{episode}")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        statuses(&body),
        pairs(&[
            ("probe", "done"),
            ("storyboard", "done"),
            ("subtitles", "done"),
            ("markers", "failed"),
        ])
    );
}

#[tokio::test]
async fn an_episode_with_no_season_task_yet_reads_its_markers_as_done() {
    let t = idle_stages();
    let episode = demo_item_id("Islands");

    let (_, body) = read(&t, &format!("item/{episode}")).await;

    assert_eq!(
        statuses(&body).last(),
        Some(&("markers".to_string(), "done".to_string()))
    );
}

#[tokio::test]
async fn a_series_shows_the_worst_of_its_episodes() {
    let t = idle_stages();
    let show = demo_show_id("Planet Earth II");
    failed(&t, "storyboard", ("item", &demo_item_id("Mountains")));
    failed(&t, "markers", ("season", &format!("{show}#1")));

    let (status, body) = read(&t, &format!("show/{show}")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        statuses(&body),
        pairs(&[
            ("probe", "done"),
            ("metadata", "pending"),
            ("storyboard", "failed"),
            ("subtitles", "done"),
            ("markers", "failed"),
            ("embed", "pending"),
        ])
    );
}

async fn probe_of_a_series(change: impl Fn(&TestApp, &str)) -> String {
    let t = idle_stages();
    change(&t, &demo_item_id("Mountains"));
    let show = demo_show_id("Planet Earth II");

    let (_, body) = read(&t, &format!("show/{show}")).await;

    let (key, status) = statuses(&body).remove(0);
    assert_eq!(key, "probe");
    status
}

#[tokio::test]
async fn a_series_is_read_only_once_every_file_of_every_episode_is() {
    let unread = probe_of_a_series(|t, episode| {
        db::unprobe_item_files(&t.state.db, episode).expect("ask for the file again");
    });
    let without_a_file = probe_of_a_series(|t, episode| {
        let gone = "DELETE FROM files WHERE item_id = ?1";
        t.state.db.write(gone, [episode]).expect("drop the file");
    });

    assert_eq!(
        (unread.await, without_a_file.await),
        ("pending".into(), "pending".into())
    );
}

#[tokio::test]
async fn a_series_shows_that_one_of_its_files_could_not_be_read() {
    let probe = probe_of_a_series(|t, episode| {
        let files = db::file_ids_for_item(&t.state.db, episode).expect("the files");
        failed(t, "probe", ("file", &files[0]));
    });

    assert_eq!(probe.await, "failed");
}

#[tokio::test]
async fn a_clip_is_listed_for_the_titles_that_were_asked_for_one() {
    let t = idle_stages();
    let (film, episode) = (demo_item_id("The Matrix"), demo_item_id("Islands"));
    let show = demo_show_id("Planet Earth II");
    queued(&t, "preview", ("item", &film));
    failed(&t, "preview", ("item", &episode));

    let (_, film) = read(&t, &format!("item/{film}")).await;
    let (_, episode) = read(&t, &format!("item/{episode}")).await;
    let (_, show) = read(&t, &format!("show/{show}")).await;

    let last = |body: &Value| statuses(body).pop().unwrap();
    assert_eq!(last(&film), ("preview".into(), "pending".into()));
    assert_eq!(last(&episode), ("preview".into(), "failed".into()));
    assert_eq!(last(&show), ("preview".into(), "failed".into()));
}

#[tokio::test]
async fn the_treatments_of_a_title_nobody_scanned_are_not_found() {
    let t = idle_stages();

    let (item, item_body) = read(&t, "item/nobody").await;
    let (show, show_body) = read(&t, "show/nobody").await;

    assert_eq!((item, show), (StatusCode::NOT_FOUND, StatusCode::NOT_FOUND));
    assert_eq!(item_body, json!({ "error": "item not found" }));
    assert_eq!(show_body, json!({ "error": "show not found" }));
}

#[tokio::test]
async fn a_failed_task_is_named_after_the_title_it_is_about() {
    let t = idle_stages();
    let film = demo_item_id("The Matrix");
    let show = demo_show_id("Planet Earth II");
    let season = format!("{show}#1");
    for subject in [
        ("item", film.as_str()),
        ("item", show.as_str()),
        ("season", season.as_str()),
        ("season", "gone#2"),
        ("season", "no-number"),
        ("item", "gone"),
    ] {
        failed(&t, "metadata", subject);
    }

    let (status, body) = read(&t, "metadata/failed").await;

    let title_of = |id: &str| {
        let tasks = body["tasks"].as_array().unwrap();
        let task = tasks.iter().find(|task| task["subjectId"] == id).unwrap();
        task["title"].as_str().unwrap().to_string()
    };
    assert_eq!(status, StatusCode::OK);
    assert_eq!(title_of(&film), "The Matrix");
    assert_eq!(title_of(&show), "Planet Earth II");
    assert_eq!(title_of(&season), "Planet Earth II S1");
    assert_eq!(title_of("gone#2"), "gone#2");
    assert_eq!(title_of("no-number"), "no-number");
    assert_eq!(title_of("gone"), "gone");
}

#[tokio::test]
async fn the_elements_list_starts_with_what_needs_attention() {
    let t = idle_stages();
    failed(&t, "metadata", ("item", &demo_item_id("The Matrix")));

    let (status, body) = read(&t, "elements?status=failed").await;
    let (_, by_default) = read(&t, "elements").await;
    let (_, asked) = read(&t, "elements?status=attention&kind=all&page=0&limit=30").await;

    assert_eq!(status, StatusCode::OK);
    assert!(body.to_string().contains("The Matrix"), "{body}");
    assert_eq!(by_default, asked);
}

#[tokio::test]
async fn retrying_a_stage_requeues_its_failures_alone() {
    let t = idle_stages();
    failed(&t, "embed", ("item", "one"));
    failed(&t, "embed", ("item", "two"));
    queued(&t, "embed", ("item", "three"));

    let answer = post(&t, "embed/retry", json!({})).await;

    assert_eq!(answer, (StatusCode::OK, json!({ "requeued": 2 })));
}

#[tokio::test]
async fn retrying_a_task_requeues_the_one_it_names() {
    let t = idle_stages();
    failed(&t, "embed", ("item", "one"));
    failed(&t, "embed", ("item", "two"));

    let answer = post(&t, "embed/task/retry", json!({ "subjectId": "two" })).await;

    assert_eq!(answer, (StatusCode::OK, json!({ "requeued": 1 })));
}

#[tokio::test]
async fn reprocessing_a_stage_requeues_every_task_it_has() {
    let t = idle_stages();
    failed(&t, "embed", ("item", "one"));
    queued(&t, "embed", ("item", "two"));

    let answer = post(&t, "embed/reprocess", json!({})).await;

    assert_eq!(answer, (StatusCode::OK, json!({ "requeued": 2 })));
}

#[tokio::test]
async fn retrying_starts_the_stage_at_once() {
    let t = idle_stages();
    let mut events = t.state.events.subscribe();
    failed(&t, "embed", ("item", "one"));

    post(&t, "embed/retry", json!({})).await;

    let started = std::iter::from_fn(|| events.try_recv().ok())
        .any(|event| format!("{event:?}").contains("pipeline.embed"));
    assert!(started);
}

#[tokio::test]
async fn a_running_stage_is_not_started_twice_and_can_be_cancelled() {
    let t = test_app();
    t.state.jobs.set_pipeline_paused(true);

    let (idle, not_running) = post(&t, "metadata/cancel", json!({})).await;
    let (started, run) = post(&t, "metadata/run", json!({})).await;
    let (again, refused) = post(&t, "metadata/run", json!({})).await;
    let (stopped, cancelled) = post(&t, "metadata/cancel", json!({})).await;

    assert_eq!(
        (idle, not_running),
        (StatusCode::OK, json!({ "cancelled": false }))
    );
    assert_eq!(started, StatusCode::OK);
    assert!(run["runId"].is_string());
    assert_eq!(again, StatusCode::CONFLICT);
    assert_eq!(refused, json!({ "error": "stage already running" }));
    assert_eq!(
        (stopped, cancelled),
        (StatusCode::OK, json!({ "cancelled": true }))
    );
}

#[tokio::test]
async fn a_hold_on_the_pipeline_is_kept_in_the_settings_until_it_is_released() {
    let t = idle_stages();
    let kept = || t.state.settings.get_bool("pipelinePaused");

    let held = post(&t, "pause", json!({ "paused": true })).await;
    let while_held = (t.state.jobs.pipeline_paused(), kept());
    let released = post(&t, "pause", json!({ "paused": false })).await;

    assert_eq!(held, (StatusCode::OK, json!({ "paused": true })));
    assert_eq!(while_held, (true, true));
    assert_eq!(released, (StatusCode::OK, json!({ "paused": false })));
    assert_eq!((t.state.jobs.pipeline_paused(), kept()), (false, false));
}

#[tokio::test]
async fn one_title_goes_through_one_stage_or_all_of_them_again() {
    let t = idle_stages();
    let film = demo_item_id("The Matrix");

    let one = post(
        &t,
        "element/retry",
        json!({ "kind": "item", "id": film, "stage": "metadata" }),
    )
    .await;
    let (status, all) = post(
        &t,
        "subject/reprocess",
        json!({ "kind": "item", "id": film }),
    )
    .await;

    assert_eq!(one, (StatusCode::OK, json!({ "ok": true })));
    assert_eq!(status, StatusCode::OK);
    assert!(all["subjects"].as_u64().is_some_and(|queued| queued > 0));
    assert!(all["stages"].as_array().is_some_and(|ran| !ran.is_empty()));
}

#[tokio::test]
async fn a_stage_that_does_not_exist_is_not_found() {
    let t = idle_stages();

    for path in ["run", "cancel", "retry", "reprocess"] {
        let (status, body) = post(&t, &format!("nothing/{path}"), json!({})).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
        assert_eq!(body, json!({ "error": "unknown pipeline stage" }), "{path}");
    }
    let (task, _) = post(&t, "nothing/task/retry", json!({ "subjectId": "one" })).await;
    let (failures, _) = read(&t, "nothing/failed").await;
    assert_eq!(
        (task, failures),
        (StatusCode::NOT_FOUND, StatusCode::NOT_FOUND)
    );
}

#[tokio::test]
async fn only_whoever_manages_the_settings_moves_the_pipeline() {
    let t = idle_stages();
    let (_, member) = t.account("m", &[Permission::LibraryManage]);
    let subject = json!({
        "subjectId": "one", "paused": true, "kind": "item", "id": "one", "stage": "embed",
    });

    for path in [
        "pause",
        "embed/run",
        "embed/cancel",
        "embed/retry",
        "embed/reprocess",
        "embed/task/retry",
        "subject/reprocess",
        "element/retry",
    ] {
        let uri = format!("/api/admin/pipeline/{path}");
        let (status, _) = t.signed_in(&member).post(&uri, subject.clone()).await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{path}");
    }
    let (read, _) = t
        .signed_in(&member)
        .get("/api/admin/pipeline/elements")
        .await;
    assert_eq!(read, StatusCode::OK);
}
