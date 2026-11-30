use std::collections::HashMap;
use std::sync::Arc;

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use kroma_module_host::host_token::{require_host_token, HostToken};
use kroma_module_host::{BlockingFailed, ModuleJob, ServerModule};
use kroma_module_wire::JobSpec;

use crate::remote_host::RemoteHost;

type Modules = Arc<Vec<Box<dyn ServerModule<RemoteHost>>>>;

pub(crate) fn job_specs(modules: &[Box<dyn ServerModule<RemoteHost>>]) -> Vec<JobSpec> {
    modules
        .iter()
        .flat_map(|module| module.jobs())
        .map(|job| JobSpec {
            key: job.key.to_string(),
            category: job.category.to_string(),
            schedule: job.schedule.map(str::to_string),
        })
        .collect()
}

pub(crate) struct JobTable {
    modules: Modules,
    by_key: HashMap<&'static str, (usize, ModuleJob<RemoteHost>)>,
}

impl JobTable {
    pub(crate) fn of(modules: &Modules) -> Self {
        let mut by_key = HashMap::new();
        for (index, module) in modules.iter().enumerate() {
            for job in module.jobs() {
                by_key.insert(job.key, (index, job));
            }
        }
        Self {
            modules: modules.clone(),
            by_key,
        }
    }

    pub(crate) fn is_empty(&self) -> bool {
        self.by_key.is_empty()
    }
}

pub(crate) fn job_router(table: JobTable, token: String) -> axum::Router<RemoteHost> {
    axum::Router::new()
        .route("/_job/run/{key}", axum::routing::post(run_job))
        .route_layer(axum::middleware::from_fn_with_state(
            HostToken(token),
            require_host_token,
        ))
        .layer(axum::Extension(Arc::new(table)))
}

async fn run_job(
    axum::extract::State(host): axum::extract::State<RemoteHost>,
    axum::Extension(table): axum::Extension<Arc<JobTable>>,
    axum::extract::Path(key): axum::extract::Path<String>,
) -> Response {
    let Some((index, job)) = table.by_key.get(key.as_str()) else {
        tracing::warn!(job = %key, "run requested for a job this process does not have");
        return (StatusCode::NOT_FOUND, format!("unknown job {key}")).into_response();
    };
    tracing::info!(job = %key, "job starting");
    let started = std::time::Instant::now();
    let outcome = table.modules[*index].run_job(host, job).await;
    job_response(&key, started.elapsed().as_millis(), outcome)
}

fn job_response(
    key: &str,
    elapsed_ms: u128,
    outcome: Result<anyhow::Result<()>, BlockingFailed>,
) -> Response {
    match outcome {
        Ok(Ok(())) => {
            tracing::info!(job = %key, elapsed_ms, "job done");
            StatusCode::OK.into_response()
        }
        Ok(Err(e)) => {
            tracing::error!(job = %key, elapsed_ms, error = %format!("{e:#}"), "job failed");
            (StatusCode::INTERNAL_SERVER_ERROR, format!("{e:#}")).into_response()
        }
        Err(e) => {
            tracing::error!(job = %key, elapsed_ms, error = %e, "job panicked");
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                format!("job panicked: {e}"),
            )
                .into_response()
        }
    }
}

pub(crate) fn register_jobs(url: &str, module_id: &str, host_token: &str, specs: &[JobSpec]) {
    for spec in specs {
        let body = serde_json::json!({
            "moduleId": module_id,
            "key": spec.key,
            "category": spec.category,
            "schedule": spec.schedule,
        });
        match kroma_http::Loopback::new()
            .header("authorization", format!("Bearer {host_token}"))
            .post_json(url, &body)
        {
            Ok(resp) if (200..300).contains(&resp.status) => {
                tracing::info!(job = %spec.key, "registered job with core scheduler");
            }
            Ok(resp) => tracing::warn!(
                job = %spec.key,
                status = resp.status,
                "core rejected job registration: {}",
                resp.text()
            ),
            Err(e) => {
                tracing::warn!(job = %spec.key, error = %format!("{e:#}"), "job registration failed")
            }
        }
    }
}
