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
        Ok(StatusCode::NO_CONTENT)
    });
    tracing::info!(module = %body.module_id, key, "registered remote job");
    overlaid.await.into_response()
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
        tracing::warn!(category = %body.category, key, "unknown job category, filed under acquisition");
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
            .max_time(LONGEST_RUN_SECS)
            .post_json(&url, &serde_json::Value::Null)?;
        let done = (200..300).contains(&resp.status);
        anyhow::ensure!(
            done,
            "the module answered HTTP {}: {}",
            resp.status,
            resp.text()
        );
        Ok(())
    })
}

// Imports move whole files across disks.
const LONGEST_RUN_SECS: u32 = 30 * 60;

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
mod tests;
