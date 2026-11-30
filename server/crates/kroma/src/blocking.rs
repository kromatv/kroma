use crate::Result;

/// Runs `work` off the async runtime, the way a route reads a file, calls the
/// network or does CPU work. A panic in it fails as a `500`.
pub async fn blocking<T, F>(work: F) -> Result<T>
where
    F: FnOnce() -> Result<T> + Send + 'static,
    T: Send + 'static,
{
    kroma_module_host::run_blocking(work).await?
}

#[cfg(test)]
mod tests {
    use axum::http::StatusCode;

    use super::*;
    use crate::Error;

    #[tokio::test]
    async fn blocking_work_fails_with_the_error_it_returned() {
        let outcome = blocking(|| Err::<(), _>(Error::not_found("note.missing"))).await;

        assert_eq!(outcome.unwrap_err().status(), StatusCode::NOT_FOUND);
    }
}
