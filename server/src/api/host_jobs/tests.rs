use axum::http::HeaderMap;
use serde_json::{json, Value};

use super::*;
use crate::api::test_support::{installed_module, test_app, TestApp};

const ONE: &str = "tv.kroma.one";
const TWO: &str = "tv.kroma.two";
const SWEEP: &str = "/api/admin/jobs/one.sweep";

fn pool() -> KeyPool {
    Mutex::new(HashMap::new())
}

async fn register(t: &TestApp, token: &str, job: Value) -> StatusCode {
    let caller = t.module(token);
    caller.post("/api/_host/register-job", job).await.0
}

async fn registers_one_sweep(t: &TestApp, token: &str, module: &str) -> StatusCode {
    let job = json!({ "moduleId": module, "key": "one.sweep", "category": "maintenance" });
    register(t, token, job).await
}

async fn swept(t: &TestApp) -> (Value, Value) {
    let run = format!("{SWEEP}/run");
    t.settled(t.owner().post(&run, None)).await;
    let (_, job) = t.owner().get(SWEEP).await;
    let last = &job["info"]["lastRun"];
    (last["status"].clone(), last["error"].clone())
}

#[test]
fn a_key_seen_twice_is_leaked_once() {
    let pool = pool();

    let first = leak_key_in(&pool, "acquisition.import");
    let second = leak_key_in(&pool, "acquisition.import");

    assert_eq!(first, Some("acquisition.import"));
    assert_eq!(first.map(str::as_ptr), second.map(str::as_ptr));
}

#[test]
fn a_key_no_job_could_be_named_is_refused_before_anything_is_leaked() {
    let pool = pool();
    let too_long = "a".repeat(MAX_KEY_LEN + 1);

    for key in ["", "../../../etc/passwd", "acquisition import", &too_long] {
        assert_eq!(leak_key_in(&pool, key), None, "{key}");
    }

    assert!(pool.lock().unwrap().is_empty());
    assert!(leak_key_in(&pool, &too_long[1..]).is_some());
}

#[test]
fn a_module_sending_endless_new_keys_stops_being_leaked_to() {
    let pool = pool();

    for n in 0..MAX_KEYS {
        assert!(leak_key_in(&pool, &format!("flood.{n}")).is_some(), "{n}");
    }

    assert_eq!(leak_key_in(&pool, "flood.past-the-ceiling"), None);
    assert_eq!(pool.lock().unwrap().len(), MAX_KEYS);
}

#[tokio::test]
async fn a_registration_the_core_will_not_leak_for_registers_no_job() {
    let t = test_app();
    let job = json!({ "moduleId": ONE, "key": "not a job key", "category": "maintenance" });

    let status = register(&t, "test-host-token", job).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(t.state.jobs.resolve("not a job key"), None);
}

#[tokio::test]
async fn a_module_registers_no_job_in_the_name_of_another() {
    let t = test_app();
    let two = installed_module(&t, TWO, "");

    let status = registers_one_sweep(&t, &two, ONE).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert_eq!(t.state.jobs.resolve("one.sweep"), None);
}

#[tokio::test]
async fn a_module_cannot_register_a_job_key_another_module_holds() {
    let t = test_app();
    let one = installed_module(&t, ONE, "");
    let two = installed_module(&t, TWO, "");

    let first = registers_one_sweep(&t, &one, ONE).await;
    let taken = registers_one_sweep(&t, &two, TWO).await;
    let again = registers_one_sweep(&t, &one, ONE).await;

    assert_eq!(first, StatusCode::NO_CONTENT);
    assert_eq!(taken, StatusCode::CONFLICT);
    assert_eq!(again, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn an_uninstalled_module_leaves_its_job_key_to_another() {
    let t = test_app();
    let one = installed_module(&t, ONE, "");
    let two = installed_module(&t, TWO, "");
    registers_one_sweep(&t, &one, ONE).await;

    let (removed, _) = t.owner().delete("/api/admin/store/tv.kroma.one").await;

    let taken = registers_one_sweep(&t, &two, TWO).await;
    assert_eq!(removed, StatusCode::OK);
    assert_eq!(taken, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn a_schedule_and_a_category_nobody_knows_leave_a_job_an_admin_runs_by_hand() {
    let t = test_app();
    let job = json!({
        "moduleId": ONE, "key": "one.sweep", "category": "gardening", "schedule": "whenever",
    });

    let status = register(&t, "test-host-token", job).await;

    let listed = t.state.jobs.list(&t.state);
    let job = listed
        .iter()
        .find(|j| j.key == "one.sweep")
        .expect("job registered");
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(
        (&job.schedule, job.category),
        (&None, Category::Acquisition)
    );
}

#[tokio::test]
async fn a_module_job_registered_after_boot_takes_the_schedule_an_admin_saved() {
    let t = test_app();
    crate::db::upsert_job_schedule(&t.state.db, "one.sweep", Some("0 3 * * *"), false).unwrap();
    let job = json!({
        "moduleId": ONE, "key": "one.sweep", "category": "maintenance", "schedule": "0 4 * * *",
    });

    let status = register(&t, "test-host-token", job).await;

    let listed = t.state.jobs.list(&t.state);
    let job = listed.iter().find(|j| j.key == "one.sweep").unwrap();
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(job.schedule.as_deref(), Some("0 3 * * *"));
    assert!(!job.enabled);
}

fn answers_its_host_with(status: StatusCode, token: String) -> Router {
    let bearer = format!("Bearer {token}");
    let sweep = move |headers: HeaderMap| async move {
        assert_eq!(headers["authorization"], bearer.as_str());
        (status, "no room left")
    };
    Router::new().route("/_job/run/one.sweep", post(sweep))
}

#[tokio::test]
async fn a_job_runs_in_its_module_and_fails_when_the_module_says_so() {
    let t = test_app();
    let one = installed_module(&t, ONE, "");
    registers_one_sweep(&t, &one, ONE).await;
    let with_a_module_that_answers = async |status| {
        let app = answers_its_host_with(status, t.supervisor.port_token(ONE));
        t.supervisor.stand_in(ONE, app);
        swept(&t).await
    };

    let not_running = swept(&t).await;
    let done = with_a_module_that_answers(StatusCode::NO_CONTENT).await;
    let failed = with_a_module_that_answers(StatusCode::CONFLICT).await;

    assert_eq!(not_running, (json!("success"), Value::Null));
    assert_eq!(done, (json!("success"), Value::Null));
    let why = "the module answered HTTP 409: no room left";
    assert_eq!(failed, (json!("failed"), json!(why)));
}
