//! The `/_host/register-job` callback a module POSTs to so its scheduled
//! jobs join the core `JobManager` (admin Tâches, cron, run-now, history) like an
//! in-core job. On each trigger, the registered closure resolves the module's
//! current endpoint and blocking-POSTs `/_job/run/{key}`. Mounted on `/api`
//! next to `host_router`, guarded by the same shared host token.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, OnceLock};

use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Extension, Json, Router};
use kroma_module_supervisor::Supervisor;

use crate::api::util::blocking;
use crate::model::Category;
use crate::services::jobs::{Cron, JobContext, RemoteRun};
use crate::state::SharedState;

/// The `/_host/register-job` route; a module registers its own jobs only. Merge
/// into the `/api` router before the `Extension(supervisor)` layer, which this
/// handler reads.
pub fn routes() -> Router<SharedState> {
    Router::new().route("/_host/register-job", post(register_job))
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct RegisterJobBody {
    module_id: String,
    key: String,
    category: String,
    schedule: Option<String>,
}

async fn register_job(
    State(state): State<SharedState>,
    Extension(supervisor): Extension<Arc<Supervisor>>,
    headers: axum::http::HeaderMap,
    Json(body): Json<RegisterJobBody>,
) -> Response {
    if !supervisor.request_speaks_for(&body.module_id, &headers) {
        return (StatusCode::UNAUTHORIZED, "bad host token").into_response();
    }
    let key = match claimed_key(&state, &body) {
        Ok(key) => key,
        Err(refused) => return refused,
    };
    let run = remote_run(supervisor.clone(), body.module_id.clone(), key.to_string());
    let (category, schedule) = (category_of(&body, key), schedule_of(&body, key));
    state.jobs.register_remote(key, category, schedule, run);
    let overlaid = blocking(move || {
        state.jobs.load_schedules(&state.db);
        Ok(())
    });
    if let Err(failed) = overlaid.await {
        return failed;
    }
    tracing::info!(module = %body.module_id, key, "registered remote job");
    StatusCode::NO_CONTENT.into_response()
}

fn claimed_key(state: &SharedState, body: &RegisterJobBody) -> Result<&'static str, Response> {
    let Some(key) = leak_key(&body.key) else {
        tracing::warn!(module = %body.module_id, key = %body.key, "refusing job key");
        return Err((StatusCode::BAD_REQUEST, "unusable job key").into_response());
    };
    if !state.jobs.claim_remote(key, &body.module_id) {
        tracing::warn!(module = %body.module_id, key, "refusing a job key another module holds");
        return Err((StatusCode::CONFLICT, "another module holds this job key").into_response());
    }
    Ok(key)
}

fn schedule_of(body: &RegisterJobBody, key: &str) -> Option<String> {
    match &body.schedule {
        Some(expr) if !Cron::is_valid(expr) => {
            tracing::warn!(module = %body.module_id, key, "job is manual-only: bad cron");
            None
        }
        given => given.clone(),
    }
}

fn category_of(body: &RegisterJobBody, key: &str) -> Category {
    body.category.parse::<Category>().unwrap_or_else(|()| {
        tracing::warn!(
            category = %body.category,
            key,
            "unknown job category from module; defaulting to acquisition"
        );
        Category::Acquisition
    })
}

fn remote_run(supervisor: Arc<Supervisor>, module_id: String, key: String) -> RemoteRun {
    let host_token = supervisor.port_token(&module_id);
    Arc::new(move |_ctx: &JobContext| -> anyhow::Result<()> {
        // Module not running (disabled, or mid-respawn): a scheduled fire is a
        // no-op, not a failure. Returning Ok keeps the job history clean instead
        // of recording an error every tick while the module is down.
        let Some(endpoint) = supervisor.endpoint_of(&module_id) else {
            tracing::debug!(module = %module_id, "remote job skipped: module not running");
            return Ok(());
        };
        let url = endpoint.url(&format!("/_job/run/{key}"));
        let resp = kroma_http::Loopback::new()
            .header("authorization", format!("Bearer {host_token}"))
            // Imports move whole files across disks; allow up to 30 minutes.
            .max_time(30 * 60)
            .post_json(&url, &serde_json::Value::Null)?;
        if (200..300).contains(&resp.status) {
            Ok(())
        } else {
            anyhow::bail!("the module answered HTTP {}: {}", resp.status, resp.text());
        }
    })
}

type KeyPool = Mutex<HashMap<String, &'static str>>;

// Leaked to reach the `&'static str` `register_remote` keeps: bounded in count
// and length so a module respawning with generated keys cannot grow the core one
// callback at a time, and in charset so it stays one segment of `/_job/run/{key}`.
const MAX_KEY_LEN: usize = 64;
const MAX_KEYS: usize = 512;

fn leak_key_in(pool: &KeyPool, key: &str) -> Option<&'static str> {
    if key.is_empty() || key.len() > MAX_KEY_LEN || !key.bytes().all(is_key_byte) {
        return None;
    }
    let mut pool = pool.lock().unwrap();
    if let Some(&leaked) = pool.get(key) {
        return Some(leaked);
    }
    if pool.len() >= MAX_KEYS {
        return None;
    }
    let leaked: &'static str = Box::leak(key.to_string().into_boxed_str());
    pool.insert(key.to_string(), leaked);
    Some(leaked)
}

fn is_key_byte(b: u8) -> bool {
    b.is_ascii_alphanumeric() || matches!(b, b'.' | b'_' | b'-')
}

fn leak_key(key: &str) -> Option<&'static str> {
    static CACHE: OnceLock<KeyPool> = OnceLock::new();
    leak_key_in(CACHE.get_or_init(|| Mutex::new(HashMap::new())), key)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::api::test_support::{TestApp, installed_module, send, test_app};

    fn pool() -> KeyPool {
        Mutex::new(HashMap::new())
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

        assert_eq!(leak_key_in(&pool, ""), None);
        assert_eq!(leak_key_in(&pool, "../../../etc/passwd"), None);
        assert_eq!(leak_key_in(&pool, "acquisition import"), None);
        assert_eq!(leak_key_in(&pool, &"k".repeat(MAX_KEY_LEN + 1)), None);

        assert!(pool.lock().unwrap().is_empty());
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
        let body = serde_json::json!({
            "moduleId": "tv.kroma.flood",
            "key": "not a job key",
            "category": "maintenance",
        });

        let (status, _) = send(
            &t.seam,
            "POST",
            "/api/_host/register-job",
            Some("test-host-token"),
            Some(body),
        )
        .await;

        assert_eq!(status, StatusCode::BAD_REQUEST);
        assert_eq!(t.state.jobs.resolve("not a job key"), None);
    }

    async fn registers_one_sweep(t: &TestApp, token: &str, module: &str) -> StatusCode {
        let body = serde_json::json!({
            "moduleId": module,
            "key": "one.sweep",
            "category": "maintenance",
        });
        let uri = "/api/_host/register-job";
        send(&t.seam, "POST", uri, Some(token), Some(body)).await.0
    }

    #[tokio::test]
    async fn a_module_cannot_register_a_job_key_another_module_holds() {
        let t = test_app();
        let one = installed_module(&t, "tv.kroma.one", "");
        let two = installed_module(&t, "tv.kroma.two", "");

        let first = registers_one_sweep(&t, &one, "tv.kroma.one").await;
        let taken = registers_one_sweep(&t, &two, "tv.kroma.two").await;
        let again = registers_one_sweep(&t, &one, "tv.kroma.one").await;

        assert_eq!(first, StatusCode::NO_CONTENT);
        assert_eq!(taken, StatusCode::CONFLICT);
        assert_eq!(again, StatusCode::NO_CONTENT);
    }

    #[tokio::test]
    async fn an_uninstalled_module_leaves_its_job_key_to_another() {
        let t = test_app();
        let one = installed_module(&t, "tv.kroma.one", "");
        let two = installed_module(&t, "tv.kroma.two", "");
        registers_one_sweep(&t, &one, "tv.kroma.one").await;
        let uri = "/api/admin/store/tv.kroma.one";

        let (removed, _) = send(&t.app, "DELETE", uri, Some(&t.token), None).await;

        let taken = registers_one_sweep(&t, &two, "tv.kroma.two").await;
        assert_eq!(removed, StatusCode::OK);
        assert_eq!(taken, StatusCode::NO_CONTENT);
    }

    #[tokio::test]
    async fn a_schedule_no_scheduler_could_read_leaves_the_job_manual_only() {
        let t = test_app();
        let body = serde_json::json!({
            "moduleId": "tv.kroma.flood",
            "key": "flood.hourly",
            "category": "maintenance",
            "schedule": "whenever you like",
        });

        let (status, _) = send(
            &t.seam,
            "POST",
            "/api/_host/register-job",
            Some("test-host-token"),
            Some(body),
        )
        .await;

        assert_eq!(status, StatusCode::NO_CONTENT);
        let listed = t.state.jobs.list(&t.state);
        let job = listed
            .iter()
            .find(|j| j.key == "flood.hourly")
            .expect("job registered");
        assert_eq!(job.schedule, None);
    }

    #[tokio::test]
    async fn a_module_job_registered_after_boot_takes_the_schedule_an_admin_saved() {
        let t = test_app();
        crate::db::upsert_job_schedule(&t.state.db, "flood.saved", Some("0 3 * * *"), false)
            .unwrap();
        let body = serde_json::json!({
            "moduleId": "tv.kroma.flood",
            "key": "flood.saved",
            "category": "maintenance",
            "schedule": "0 4 * * *",
        });

        let (status, _) = send(
            &t.seam,
            "POST",
            "/api/_host/register-job",
            Some("test-host-token"),
            Some(body),
        )
        .await;

        assert_eq!(status, StatusCode::NO_CONTENT);
        let listed = t.state.jobs.list(&t.state);
        let job = listed.iter().find(|j| j.key == "flood.saved").unwrap();
        assert_eq!(job.schedule.as_deref(), Some("0 3 * * *"));
        assert!(!job.enabled);
    }
}
