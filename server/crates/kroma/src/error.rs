use std::borrow::Cow;
use std::fmt;

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};

const INTERNAL: &str = "internal error";

/// What a route, a job or a hook fails with. A client reads it as the host's
/// JSON error, `{ "error": <key> }`: one made here goes out with its status and
/// key, and any other error a `?` lifts into it is logged and answered as a
/// `500` with `internal error`, so its text never reaches a client. It is one
/// pointer wide, so a `Result` carrying it stays small.
pub struct Error(Box<Repr>);

struct Repr {
    status: StatusCode,
    key: Cow<'static, str>,
    cause: Option<anyhow::Error>,
}

/// [`std::result::Result`], failing with [`Error`] unless told otherwise.
pub type Result<T = (), E = Error> = std::result::Result<T, E>;

impl Error {
    /// A failure the caller is told about: `status`, and a `key` the client
    /// localizes.
    pub fn new(status: StatusCode, key: impl Into<Cow<'static, str>>) -> Self {
        Self(Box::new(Repr {
            status,
            key: key.into(),
            cause: None,
        }))
    }

    pub fn bad_request(key: impl Into<Cow<'static, str>>) -> Self {
        Self::new(StatusCode::BAD_REQUEST, key)
    }

    pub fn not_found(key: impl Into<Cow<'static, str>>) -> Self {
        Self::new(StatusCode::NOT_FOUND, key)
    }

    /// The `403` the host answers a caller without the permission with.
    pub fn forbidden() -> Self {
        Self::new(StatusCode::FORBIDDEN, "forbidden")
    }

    pub fn status(&self) -> StatusCode {
        self.0.status
    }

    pub(crate) fn key(&self) -> &str {
        &self.0.key
    }

    pub(crate) fn into_anyhow(self) -> anyhow::Error {
        match self.0.cause {
            Some(cause) => cause,
            None => anyhow::anyhow!("{} {}", self.0.status, self.0.key),
        }
    }
}

impl<E: Into<anyhow::Error>> From<E> for Error {
    fn from(cause: E) -> Self {
        Self(Box::new(Repr {
            status: StatusCode::INTERNAL_SERVER_ERROR,
            key: Cow::Borrowed(INTERNAL),
            cause: Some(cause.into()),
        }))
    }
}

impl IntoResponse for Error {
    fn into_response(self) -> Response {
        if let Some(cause) = &self.0.cause {
            tracing::error!(error = %format!("{cause:#}"), "request failed");
        }
        kroma_module_host::json_error(self.0.status, &self.0.key)
    }
}

impl fmt::Display for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        match &self.0.cause {
            Some(cause) => write!(f, "{cause:#}"),
            None => write!(f, "{} {}", self.0.status, self.0.key),
        }
    }
}

impl fmt::Debug for Error {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Error")
            .field("status", &self.0.status)
            .field("key", &self.0.key)
            .field("cause", &self.0.cause)
            .finish()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    async fn body_of(error: Error) -> (StatusCode, serde_json::Value) {
        let response = error.into_response();
        let status = response.status();
        let bytes = axum::body::to_bytes(response.into_body(), 1 << 16)
            .await
            .unwrap();
        (status, serde_json::from_slice(&bytes).unwrap())
    }

    #[tokio::test]
    async fn an_error_made_here_answers_with_its_status_and_key() {
        let error = Error::not_found("note.missing");

        let answered = body_of(error).await;

        assert_eq!(
            answered,
            (
                StatusCode::NOT_FOUND,
                serde_json::json!({ "error": "note.missing" })
            )
        );
    }

    #[tokio::test]
    async fn any_other_error_answers_as_an_internal_error_without_its_text() {
        let error = Error::from(anyhow::anyhow!("disk at /secret/path is full"));

        let answered = body_of(error).await;

        assert_eq!(
            answered,
            (
                StatusCode::INTERNAL_SERVER_ERROR,
                serde_json::json!({ "error": "internal error" })
            )
        );
    }

    #[test]
    fn an_error_is_one_pointer_wide() {
        let size = std::mem::size_of::<Error>();

        assert_eq!(size, std::mem::size_of::<usize>());
    }

    #[test]
    fn a_job_failing_with_an_error_made_here_reports_its_status_and_key() {
        let error = Error::forbidden();

        let reported = error.into_anyhow().to_string();

        assert_eq!(reported, "403 Forbidden forbidden");
    }

    #[test]
    fn a_job_failing_with_any_other_error_reports_that_error() {
        let error = Error::from(anyhow::anyhow!("disk is full"));

        let reported = error.into_anyhow().to_string();

        assert_eq!(reported, "disk is full");
    }

    #[test]
    fn an_error_made_here_displays_as_its_status_and_key() {
        let error = Error::not_found("note.missing");

        let shown = error.to_string();

        assert_eq!(shown, "404 Not Found note.missing");
    }

    #[test]
    fn a_bad_request_debugs_as_its_status_and_key_with_no_cause() {
        let error = Error::bad_request("note.empty");

        let debugged = format!("{error:?}");

        assert_eq!(
            debugged,
            r#"Error { status: 400, key: "note.empty", cause: None }"#
        );
    }
}
