use std::sync::Arc;

use axum::response::{IntoResponse, Response};
use axum::{Extension, Json};
use kroma_module_supervisor::{ModuleMemory, Supervisor};
use serde::Serialize;

use crate::api::extract::AuthUser;

const PROCESS_STATUS: &str = "/proc/self/status";
const KIB: u64 = 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
struct Report {
    process: Option<Process>,
    allocator: Option<Held>,
    sqlite: Held,
    modules: Vec<ModuleMemory>,
}

#[derive(Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
struct Process {
    resident_bytes: u64,
    swapped_bytes: u64,
    peak_resident_bytes: u64,
    threads: u64,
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
        process: status.as_deref().and_then(process_of),
        allocator: allocator(),
        sqlite: sqlite(),
        modules: supervisor.memory(),
    })
    .into_response())
}

fn process_of(status: &str) -> Option<Process> {
    let field = |name: &str| {
        status.lines().find_map(|line| {
            line.strip_prefix(name)?
                .split_whitespace()
                .next()?
                .parse::<u64>()
                .ok()
        })
    };
    Some(Process {
        resident_bytes: field("VmRSS:")? * KIB,
        swapped_bytes: field("VmSwap:").unwrap_or(0) * KIB,
        peak_resident_bytes: field("VmHWM:")? * KIB,
        threads: field("Threads:")?,
    })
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
    // SAFETY: both read SQLite's own counters and take no pointer.
    let (used, peak) = unsafe {
        (
            rusqlite::ffi::sqlite3_memory_used(),
            rusqlite::ffi::sqlite3_memory_highwater(0),
        )
    };
    Held {
        bytes: u64::try_from(used).unwrap_or(0),
        peak_bytes: u64::try_from(peak).unwrap_or(0),
    }
}

#[cfg(test)]
mod tests;
