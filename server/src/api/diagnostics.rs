//! `/api/diagnostics/crash`: opt-in crash reporting ingestion. A client whose
//! user enabled crash reporting posts an uncaught crash here; the report lands
//! in the bounded [`CRASH_BUFFER`] ring and is readable by admins at
//! `/api/admin/diagnostics/crashes`, and its start in the server's log. Public (a crashing client may have no live
//! session) but body-size and rate limited, and it stores no caller identity.

use axum::extract::DefaultBodyLimit;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Json, Router};
use serde_json::json;

use crate::api::error::json_error;
use crate::infra::crashbuf::CRASH_BUFFER;
use crate::model::{CrashRecord, CrashReportBody};
use crate::state::SharedState;

const MAX_CRASH_BYTES: usize = 64 * 1024;
const LOGGED_CHARS: usize = 1000;

pub fn routes() -> Router<SharedState> {
    Router::new().route(
        "/diagnostics/crash",
        post(ingest).layer(DefaultBodyLimit::max(MAX_CRASH_BYTES)),
    )
}

async fn ingest(Json(body): Json<CrashReportBody>) -> Result<Response, Response> {
    if body.message.trim().is_empty() {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "crash message is required",
        ));
    }
    let kept = CRASH_BUFFER
        .record(body)
        .ok_or_else(|| json_error(StatusCode::TOO_MANY_REQUESTS, "too many crash reports"))?;
    tracing::warn!("{}", told(&kept));
    Ok((StatusCode::ACCEPTED, Json(json!({ "ok": true }))).into_response())
}

fn told(crash: &CrashRecord) -> String {
    let start = |text: &str| text.chars().take(LOGGED_CHARS).collect::<String>();
    let (message, stack) = (start(&crash.message), start(&crash.stack));
    let CrashRecord {
        platform,
        build,
        device,
        ..
    } = crash;
    format!("a client crashed: {message:?}, {platform:?}, {build:?}, {device:?}, {stack:?}")
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::{CrashBuild, CrashDevice};

    fn crash(message: &str, stack: &str) -> CrashRecord {
        CrashRecord {
            seq: 1,
            received_at: 0,
            message: message.into(),
            stack: stack.into(),
            platform: "ios".into(),
            captured_at: 0,
            build: CrashBuild {
                version: "0.1.41".into(),
                commit: None,
            },
            device: Some(CrashDevice {
                model: "iPhone15,3".into(),
                os: "iOS 27.3".into(),
            }),
        }
    }

    #[test]
    fn a_crash_takes_one_line_of_the_log_whatever_it_holds() {
        let line = told(&crash("x is undefined", "at Home\nat Tabs"));

        assert!(!line.contains('\n'), "{line}");
        for part in ["x is undefined", "ios", "0.1.41", "iPhone15,3", "at Home\\nat Tabs"] {
            assert!(line.contains(part), "{part} is missing from {line}");
        }
    }

    #[test]
    fn a_long_crash_is_cut_in_the_log() {
        let line = told(&crash(&"é".repeat(3000), &"à".repeat(3000)));

        assert_eq!(line.matches('é').count(), LOGGED_CHARS);
        assert_eq!(line.matches('à').count(), LOGGED_CHARS);
    }
}
