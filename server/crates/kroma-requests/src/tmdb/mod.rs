//! TMDB, as the request flow reads it: the one request every lookup makes, over
//! a kept connection when the process installed one and through
//! [`kroma_http::Fetch`] otherwise, and the detail and season shapes built on it.

pub mod certifications;
pub mod common;
pub mod discover;
mod seasons;
mod transport;

pub use seasons::{season_episodes_multi, EpisodeArt, SeasonData};
pub use transport::{keep_connections, Ask, Kept};

use std::sync::atomic::{AtomicBool, Ordering};

use kroma_http::Response;
use serde::de::DeserializeOwned;
use tracing::{debug, warn};

const REQUEST_MAX_TIME_SECS: u32 = 10;

const API: &str = "https://api.themoviedb.org/3";

/// The `net.connect` purpose every lookup here leaves under, which a module
/// running them declares for `api.themoviedb.org`.
pub const PURPOSE: &str = "metadata";

/// Where TMDB's images are served from.
pub const IMG: &str = "https://image.tmdb.org/t/p";

/// Who reads TMDB, and in which language it is answered.
#[derive(Debug, Clone, Copy)]
pub struct Reader<'a> {
    key: &'a str,
    language: &'a str,
}

impl<'a> Reader<'a> {
    pub fn new(key: &'a str, language: &'a str) -> Self {
        Self { key, language }
    }

    fn read<T: DeserializeOwned>(self, path: &str, asked: &[(&str, String)]) -> Result<T, ()> {
        let mut params = vec![("language", self.language.to_string())];
        params.extend_from_slice(asked);
        tmdb_json(PURPOSE, &format!("{}/{path}", api()), self.key, &params)
    }
}

/// The API base every lookup is built on.
pub fn api() -> String {
    #[cfg(any(test, feature = "testing"))]
    if let Some(base) = test_override::get() {
        return base;
    }
    API.to_string()
}

/// Test-only TMDB base override. Thread-local, so tests running in parallel
/// cannot see each other's fake server.
#[cfg(any(test, feature = "testing"))]
pub mod test_override {
    use std::cell::RefCell;

    thread_local! {
        static BASE: RefCell<Option<String>> = const { RefCell::new(None) };
    }

    static SHARED: std::sync::Mutex<Option<String>> = std::sync::Mutex::new(None);

    /// The base in force on this thread, its own before the shared one.
    pub fn get() -> Option<String> {
        BASE.with(|b| b.borrow().clone()).or_else(|| {
            SHARED
                .lock()
                .unwrap_or_else(std::sync::PoisonError::into_inner)
                .clone()
        })
    }

    /// Point every thread at `base`, or at nothing.
    pub fn set_shared(base: Option<&str>) {
        *SHARED
            .lock()
            .unwrap_or_else(std::sync::PoisonError::into_inner) = base.map(str::to_string);
    }

    /// Point this thread at `base`.
    pub fn set(base: &str) {
        BASE.with(|b| *b.borrow_mut() = Some(base.to_string()));
    }

    /// Forget this thread's base.
    pub fn clear() {
        BASE.with(|b| *b.borrow_mut() = None);
    }
}

// First TMDB failure logs at WARN (so a bad `KROMA_TMDB_API_KEY` or dead
// network is visible); later ones drop to DEBUG to avoid spamming a bulk
// enrichment pass.
static FAILURE_WARNED: AtomicBool = AtomicBool::new(false);

const NOT_FOUND: u16 = 404;

fn note_failure(warned: &AtomicBool, reason: &str, detail: &str) {
    let detail = detail.trim();
    if warned.swap(true, Ordering::Relaxed) {
        debug!(reason, detail, "TMDB request failed");
    } else {
        warn!(%reason, %detail, "TMDB enrichment request failed: check KROMA_TMDB_API_KEY and network connectivity; further failures are logged at debug level");
    }
}

/// GET `url` with `params` as the query, parsed as JSON `T`. `Err(())` on any
/// failure, so a transient one is never cached as a miss.
#[allow(clippy::result_unit_err)]
pub fn tmdb_json<T: DeserializeOwned>(
    purpose: &'static str,
    url: &str,
    api_key: &str,
    params: &[(&str, String)],
) -> Result<T, ()> {
    let (headers, query) = credentials(api_key, params);
    let ask = Ask {
        purpose,
        url,
        headers: &headers,
        query: &query,
        max_time_secs: REQUEST_MAX_TIME_SECS,
    };
    let response = transport::get(&ask)
        .map_err(|e| note_failure(&FAILURE_WARNED, "transport", &format!("{e:#}")))?;
    check_status(response, &FAILURE_WARNED)?
        .json()
        .map_err(|e| note_failure(&FAILURE_WARNED, "parse", &e.to_string()))
}

type Pairs<'a> = (Vec<(&'static str, String)>, Vec<(&'a str, String)>);

fn credentials<'a>(api_key: &str, params: &[(&'a str, String)]) -> Pairs<'a> {
    if is_bearer_token(api_key) {
        return (
            vec![("Authorization", format!("Bearer {api_key}"))],
            params.to_vec(),
        );
    }
    let mut query = vec![("api_key", api_key.to_string())];
    query.extend_from_slice(params);
    (Vec::new(), query)
}

fn check_status(response: Response, warned: &AtomicBool) -> Result<Response, ()> {
    if response.status == NOT_FOUND {
        debug!(detail = response.text().trim(), "TMDB has no such resource");
        return Err(());
    }
    response
        .ensure_ok()
        .map_err(|e| note_failure(warned, "http_status", &e.to_string()))
}

// A TMDB v4 read token is a JWT (`header.payload.signature`); v3 keys are
// 32-char hex with no dots.
fn is_bearer_token(key: &str) -> bool {
    key.split('.').count() == 3
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicBool, Ordering};

    use kroma_http::Response;

    use super::{check_status, credentials, tmdb_json};

    fn answer(status: u16, body: &str) -> Response {
        Response {
            status,
            headers: Vec::new(),
            body: body.as_bytes().to_vec(),
        }
    }

    #[test]
    fn a_missing_resource_leaves_the_warning_for_a_real_failure() {
        let warned = AtomicBool::new(false);

        let checked = check_status(answer(404, r#"{"status_code":34}"#), &warned);

        assert!(checked.is_err());
        assert!(!warned.load(Ordering::Relaxed));
    }

    #[test]
    fn a_refused_key_takes_the_warning() {
        let warned = AtomicBool::new(false);

        let checked = check_status(answer(401, r#"{"status_code":7}"#), &warned);

        assert!(checked.is_err());
        assert!(warned.load(Ordering::Relaxed));
    }

    #[test]
    fn a_tmdb_nobody_answers_for_is_a_failure() {
        let read = tmdb_json::<serde_json::Value>("test", "http://127.0.0.1:1", "0123abcd", &[]);

        assert_eq!(read, Err(()));
    }

    #[test]
    fn a_v3_key_leads_the_query() {
        let params = [("language", "fr-FR".to_string())];

        let (headers, query) = credentials("0123abcd", &params);

        assert!(headers.is_empty());
        assert_eq!(
            query,
            [
                ("api_key", "0123abcd".to_string()),
                ("language", "fr-FR".to_string())
            ]
        );
    }

    #[test]
    fn a_read_token_rides_the_authorization_header() {
        let token = ["head", "payload", "sig"].join(".");
        let params = [("language", "fr-FR".to_string())];

        let (headers, query) = credentials(&token, &params);

        assert_eq!(headers, [("Authorization", format!("Bearer {token}"))]);
        assert_eq!(query, params);
    }

    #[test]
    fn a_found_resource_passes_through() {
        let warned = AtomicBool::new(false);

        let checked = check_status(answer(200, "{}"), &warned);

        assert_eq!(checked.map(|r| r.status), Ok(200));
        assert!(!warned.load(Ordering::Relaxed));
    }
}
