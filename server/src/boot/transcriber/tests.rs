use std::cell::RefCell;
use std::path::Path;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use axum::http::{HeaderMap, StatusCode};
use axum::routing::post;
use axum::{Json, Router};
use kroma_db::testing::{TempPool, temp_pool};
use kroma_testing::TempDir;
use tokio::sync::Notify;

use super::*;

const TRANSCRIBE: &str = "/_port/transcriber/transcribe";

struct Heard {
    text: Option<String>,
    stages: Vec<String>,
    progress: Vec<(usize, usize)>,
}

fn client_of(module: Router, pool: &Pool) -> (TempDir, TranscriberClient) {
    let dir = kroma_testing::temp_dir("transcriber");
    let endpoint = kroma_module_supervisor::testing::serve_on(module, &dir.path().join("m.sock"));
    let base = kroma_http::loopback::unix_url(&endpoint.socket);
    let resolve: Resolver = Arc::new(move || Some((base.clone(), "module-token".into())));
    (dir, TranscriberClient::new(resolve, pool.clone()))
}

fn job_heard(client: &TranscriberClient, cancel: &AtomicBool, each_look: &dyn Fn()) -> Heard {
    let stages = RefCell::new(Vec::new());
    let progress = RefCell::new(Vec::new());
    let text = client.step()(TranscribeJob {
        data_dir: Path::new("/data"),
        model_spec: "someone/a-model",
        input: Path::new("/media/film.mkv"),
        track: 2,
        lang: Some("fr"),
        on_stage: &|stage| stages.borrow_mut().push(stage.to_string()),
        on_progress: &|done, total| {
            progress.borrow_mut().push((done, total));
            each_look();
        },
        cancel,
    });
    Heard {
        text,
        stages: stages.into_inner(),
        progress: progress.into_inner(),
    }
}

async fn heard_from(client: TranscriberClient) -> Heard {
    tokio::task::spawn_blocking(move || job_heard(&client, &AtomicBool::new(false), &|| {}))
        .await
        .unwrap()
}

fn rows_left(pool: &Pool) -> i64 {
    let conn = pool.get().unwrap();
    conn.query_row("SELECT COUNT(*) FROM whisper_jobs", [], |row| row.get(0))
        .unwrap()
}

fn is_cancelled(pool: &Pool) -> bool {
    let conn = pool.get().unwrap();
    conn.query_row("SELECT cancel FROM whisper_jobs", [], |row| row.get(0))
        .unwrap()
}

fn pool() -> TempPool {
    temp_pool("transcriber")
}

#[test]
fn with_no_transcriber_there_is_no_text_and_nothing_is_written() {
    let pool = pool();
    let nobody = TranscriberClient::new(Arc::new(|| None), pool.clone());

    let heard = job_heard(&nobody, &AtomicBool::new(false), &|| {});

    assert!(!nobody.available());
    assert_eq!(heard.text, None);
    assert_eq!(rows_left(&pool), 0);
}

#[tokio::test]
async fn the_module_is_told_the_track_to_transcribe_and_its_text_comes_back() {
    let pool = pool();
    let sent: Arc<Mutex<Vec<(HeaderMap, Value)>>> = Arc::default();
    let seen = sent.clone();
    let answers = post(
        move |headers: HeaderMap, Json(ask): Json<Value>| async move {
            seen.lock().unwrap().push((headers, ask));
            Json("WEBVTT")
        },
    );
    let (_dir, client) = client_of(Router::new().route(TRANSCRIBE, answers), &pool);

    let available = client.available();
    let heard = heard_from(client).await;

    assert!(available);
    assert_eq!(heard.text.as_deref(), Some("WEBVTT"));
    let (headers, ask) = sent.lock().unwrap().remove(0);
    assert_eq!(headers["authorization"], "Bearer module-token");
    assert_eq!(ask["data_dir"], "/data");
    assert_eq!(ask["model_spec"], "someone/a-model");
    assert_eq!(ask["input"], "/media/film.mkv");
    assert_eq!(ask["track"], 2);
    assert_eq!(ask["lang"], "fr");
    assert!(ask["job_id"].as_str().unwrap().starts_with("wj-"));
}

#[tokio::test]
async fn a_module_that_fails_gives_no_text_and_leaves_no_row_behind() {
    let pool = pool();
    let fails = post(|| async { StatusCode::INTERNAL_SERVER_ERROR });
    let (_dir, client) = client_of(Router::new().route(TRANSCRIBE, fails), &pool);

    let heard = heard_from(client).await;

    assert_eq!(heard.text, None);
    assert_eq!(rows_left(&pool), 0);
}

#[tokio::test]
async fn what_the_module_writes_as_it_works_reaches_the_job() {
    let pool = pool();
    let looked = Arc::new(Notify::new());
    let (rows, seen) = (pool.clone(), looked.clone());
    let works = post(move |Json(ask): Json<Value>| async move {
        let sql = "UPDATE whisper_jobs SET stage = 'decoding', done = 3, total = 10 WHERE id = ?1";
        let id = ask["job_id"].as_str().unwrap().to_string();
        rows.get().unwrap().execute(sql, [id]).unwrap();
        seen.notified().await;
        seen.notified().await;
        Json("WEBVTT")
    });
    let (_dir, client) = client_of(Router::new().route(TRANSCRIBE, works), &pool);

    let heard = tokio::task::spawn_blocking(move || {
        job_heard(&client, &AtomicBool::new(false), &|| looked.notify_one())
    })
    .await
    .unwrap();

    assert_eq!(heard.text.as_deref(), Some("WEBVTT"));
    assert_eq!(heard.stages, ["decoding"], "a stage is told once");
    assert!(heard.progress.len() > 1, "{:?}", heard.progress);
    assert!(heard.progress.iter().all(|seen| *seen == (3, 10)));
}

#[tokio::test]
async fn a_cancelled_job_is_passed_on_to_the_module() {
    let pool = pool();
    let rows = pool.clone();
    let waits = post(move || async move {
        while !is_cancelled(&rows) {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        Json(None::<String>)
    });
    let (_dir, client) = client_of(Router::new().route(TRANSCRIBE, waits), &pool);

    let heard =
        tokio::task::spawn_blocking(move || job_heard(&client, &AtomicBool::new(true), &|| {}))
            .await
            .unwrap();

    assert_eq!(heard.text, None);
    assert_eq!(rows_left(&pool), 0);
}
