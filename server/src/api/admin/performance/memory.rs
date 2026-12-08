use std::sync::Arc;

use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use kroma_module_supervisor::{ModuleMemory, Supervisor};
use kroma_perf::ProcessMemory;
use serde::Serialize;

use crate::api::extract::AuthUser;

const PROCESS_STATUS: &str = "/proc/self/status";

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Report {
    process: Option<ProcessMemory>,
    allocator: Option<Held>,
    sqlite: Held,
    modules: Vec<ModuleMemory>,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Held {
    bytes: u64,
    peak_bytes: u64,
}

pub(super) async fn report(
    Extension(supervisor): Extension<Arc<Supervisor>>,
    AuthUser(user): AuthUser,
) -> Result<Response, Response> {
    super::super::require_any_admin(&user)?;
    let status = tokio::fs::read_to_string(PROCESS_STATUS).await.ok();
    Ok(Json(Report {
        process: status.as_deref().and_then(ProcessMemory::of_status),
        allocator: allocator(),
        sqlite: sqlite(),
        modules: supervisor.memory(),
    })
    .into_response())
}

#[cfg(target_os = "linux")]
fn allocator() -> Option<Held> {
    let (bytes, peak_bytes) = crate::boot::allocator::committed();
    Some(Held {
        bytes: u64::try_from(bytes).unwrap_or(u64::MAX),
        peak_bytes: u64::try_from(peak_bytes).unwrap_or(u64::MAX),
    })
}

#[cfg(not(target_os = "linux"))]
fn allocator() -> Option<Held> {
    None
}

fn sqlite() -> Held {
    let (bytes, peak_bytes) = kroma_perf::sqlite_held();
    Held { bytes, peak_bytes }
}
