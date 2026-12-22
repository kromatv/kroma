//! Uniform JSON error responses.

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;

/// Build a JSON error response: `{ "error": "<message>" }` with the given status.
pub use kroma_engine::json_error;

/// Localised JSON error: resolves message `key` in `locale` against the shared
/// catalogs, and carries the key itself as `code`.
pub fn lerr(locale: &str, status: StatusCode, key: &str) -> Response {
    lerr_with(locale, status, key, &[])
}

/// [`lerr`] in `user`'s own language.
pub fn lerr_for(user: &crate::model::User, status: StatusCode, key: &str) -> Response {
    lerr(crate::i18n::user_locale(user), status, key)
}

/// [`lerr`] for a message with placeholders, which `vars` fill.
pub fn lerr_with(locale: &str, status: StatusCode, key: &str, vars: &[(&str, &str)]) -> Response {
    let message = crate::i18n::t(locale, key, vars);
    (
        status,
        Json(serde_json::json!({ "error": message, "code": key })),
    )
        .into_response()
}

/// `429` with the localised message `key` and the seconds left to wait.
pub fn cooldown(locale: &str, key: &str, secs: i64) -> Response {
    let message = crate::i18n::t(locale, key, &[]);
    let body = serde_json::json!({ "error": message, "retryAfter": secs });
    (StatusCode::TOO_MANY_REQUESTS, Json(body)).into_response()
}
