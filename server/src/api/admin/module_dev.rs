//! `/api/admin/modules/{id}/dev-entry`: `kroma dev` asks that the caller's own
//! web client load a module's frontend from the author's dev server instead of
//! the installed bundle.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use axum::extract::{DefaultBodyLimit, FromRequestParts, Path, State};
use axum::http::request::Parts;
use axum::http::{StatusCode, Uri};
use axum::response::{IntoResponse, Response};
use axum::routing::put;
use axum::{Extension, Json, Router};
use serde::Deserialize;

use crate::api::error::json_error;
use crate::api::extract::AuthUser;
use crate::model::Permission;
use crate::state::SharedState;

const LEASE: Duration = Duration::from_secs(30);
const MAX_ENTRY_BYTES: usize = 2048;
const MAX_BODY_BYTES: usize = 4 * 1024;

type Leases = HashMap<(String, String), Lease>;

/// The frontend entries `kroma dev` registered, each keyed by `(user id, module
/// id)` and each lapsing 30 seconds after its last registration.
#[derive(Default)]
pub(crate) struct DevEntries(Mutex<Leases>);

struct Lease {
    entry: String,
    until: Instant,
}

impl DevEntries {
    pub(crate) fn register(&self, (user, module): (&str, &str), entry: String, now: Instant) {
        let mut leases = self.leases();
        leases.retain(|_, lease| lease.until > now);
        let until = now + LEASE;
        leases.insert(
            (user.to_string(), module.to_string()),
            Lease { entry, until },
        );
    }

    pub(crate) fn remove(&self, (user, module): (&str, &str)) {
        self.leases()
            .remove(&(user.to_string(), module.to_string()));
    }

    pub(crate) fn live(&self, (user, module): (&str, &str), now: Instant) -> Option<String> {
        let leases = self.leases();
        let lease = leases.get(&(user.to_string(), module.to_string()))?;
        (lease.until > now).then(|| lease.entry.clone())
    }

    fn leases(&self) -> MutexGuard<'_, Leases> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

pub(super) fn routes() -> Router<SharedState> {
    Router::new()
        .route("/modules/{id}/dev-entry", put(register).delete(remove))
        .layer(DefaultBodyLimit::max(MAX_BODY_BYTES))
}

struct DevCaller {
    user: String,
    module: String,
    entries: Arc<DevEntries>,
}

impl FromRequestParts<SharedState> for DevCaller {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let AuthUser(user) = AuthUser::from_request_parts(parts, state).await?;
        super::require(&user, Permission::SettingsManage)?;
        let Path(module) = Path::<String>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        let Extension(entries) = Extension::<Arc<DevEntries>>::from_request_parts(parts, state)
            .await
            .map_err(IntoResponse::into_response)?;
        Ok(Self {
            user: user.id,
            module,
            entries,
        })
    }
}

#[derive(Deserialize)]
struct DevEntryBody {
    entry: String,
}

async fn register(
    State(state): State<SharedState>,
    caller: DevCaller,
    Json(body): Json<DevEntryBody>,
) -> Result<StatusCode, Response> {
    let known = kroma_module_kernel::manifests(&state)
        .iter()
        .any(|m| m.id == caller.module);
    if !known {
        return Err(json_error(StatusCode::NOT_FOUND, "no such module"));
    }
    if !is_http_url(&body.entry) {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "entry must be an absolute http or https URL",
        ));
    }
    let key = (caller.user.as_str(), caller.module.as_str());
    caller.entries.register(key, body.entry, Instant::now());
    Ok(StatusCode::NO_CONTENT)
}

async fn remove(caller: DevCaller) -> StatusCode {
    caller
        .entries
        .remove((caller.user.as_str(), caller.module.as_str()));
    StatusCode::NO_CONTENT
}

fn is_http_url(entry: &str) -> bool {
    entry.len() <= MAX_ENTRY_BYTES
        && entry.parse::<Uri>().is_ok_and(|uri| {
            matches!(uri.scheme_str(), Some("http" | "https"))
                && uri.host().is_some_and(|host| !host.is_empty())
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    const ENTRY: &str = "http://192.168.1.20:5173/src/entry.ts";
    const NOTES: (&str, &str) = ("user-1", "tv.kroma.notes");

    #[test]
    fn an_entry_lapses_thirty_seconds_after_its_last_registration() {
        let entries = DevEntries::default();
        let start = Instant::now();

        entries.register(NOTES, ENTRY.into(), start);

        assert_eq!(
            entries.live(NOTES, start + Duration::from_secs(29)),
            Some(ENTRY.into())
        );
        assert_eq!(entries.live(NOTES, start + LEASE), None);
    }

    #[test]
    fn registering_again_keeps_an_entry_past_its_first_lapse() {
        let entries = DevEntries::default();
        let start = Instant::now();
        entries.register(NOTES, ENTRY.into(), start);

        entries.register(NOTES, ENTRY.into(), start + Duration::from_secs(20));

        assert_eq!(
            entries.live(NOTES, start + Duration::from_secs(45)),
            Some(ENTRY.into())
        );
    }

    #[test]
    fn one_user_never_reads_another_users_entry() {
        let entries = DevEntries::default();
        let now = Instant::now();

        entries.register(NOTES, ENTRY.into(), now);

        assert_eq!(entries.live(("user-2", "tv.kroma.notes"), now), None);
        assert_eq!(entries.live(("user-1", "tv.kroma.other"), now), None);
    }

    #[test]
    fn removing_an_entry_twice_leaves_nothing_behind() {
        let entries = DevEntries::default();
        let now = Instant::now();
        entries.register(NOTES, ENTRY.into(), now);

        entries.remove(NOTES);
        entries.remove(NOTES);

        assert_eq!(entries.live(NOTES, now), None);
    }

    #[test]
    fn a_registration_drops_every_entry_that_lapsed() {
        let entries = DevEntries::default();
        let start = Instant::now();
        entries.register(("user-2", "tv.kroma.other"), ENTRY.into(), start);

        entries.register(NOTES, ENTRY.into(), start + LEASE);

        assert_eq!(entries.leases().len(), 1);
    }

    #[test]
    fn only_an_absolute_http_or_https_url_is_an_entry() {
        let long = format!("https://dev.test/{}", "a".repeat(MAX_ENTRY_BYTES));

        assert!(is_http_url(ENTRY));
        assert!(is_http_url("https://dev.test/@id/entry.ts"));
        assert!(!is_http_url("/modules/tv.kroma.notes/remoteEntry.js"));
        assert!(!is_http_url("file:///etc/passwd"));
        assert!(!is_http_url("javascript:alert(1)"));
        assert!(!is_http_url("http://"));
        assert!(!is_http_url(&long));
    }
}
