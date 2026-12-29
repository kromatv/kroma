use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

use crate::api::util::{blocking, Answer};

/// The refusal of a module route, in plain words.
pub(crate) fn bad(why: &str) -> Response {
    (StatusCode::BAD_REQUEST, why.to_owned()).into_response()
}

/// Runs `work` on the modules off the async runtime. One that fails is refused with `what` failed,
/// and why.
pub(crate) async fn attempt<T, F>(what: &str, work: F) -> Answer<T>
where
    F: FnOnce() -> anyhow::Result<T> + Send + 'static,
    T: Send + 'static,
{
    let done = blocking(move || Ok(work())).await?;
    done.map_err(|why| bad(&format!("{what} failed: {why:#}")))
}
