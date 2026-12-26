//! The first start of a build an update installed. One that fails before it has
//! served gives its place back to the build it replaced.

use std::future::Future;

use anyhow::{anyhow, Result};
use kroma_engine::services::updates::OnTrial;
use tracing::error;

/// How a server that returned no error ended.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Ended {
    Served,
    /// The process starts again, and the build before this one takes over.
    GoesBack,
}

/// Runs `server`, unless an earlier start of a build on `trial` failed: the build
/// before it is then the one to start. A build on trial that fails or panics
/// starts again, to do just that.
pub async fn watched(
    trial: Option<OnTrial>,
    server: impl Future<Output = Result<()>> + Send + 'static,
) -> Result<Ended> {
    let Some(trial) = trial else {
        return server.await.map(|()| Ended::Served);
    };
    if trial.gives_its_place_back() {
        return Ok(Ended::GoesBack);
    }
    let ended = tokio::spawn(server)
        .await
        .unwrap_or_else(|crash| Err(anyhow!(crash)));
    match ended {
        Ok(()) => {
            trial.passed();
            Ok(Ended::Served)
        }
        Err(failure) if trial.failed(&failure) => {
            error!("this build could not start, trying the one before it: {failure:#}");
            Ok(Ended::GoesBack)
        }
        Err(failure) => Err(failure),
    }
}

#[cfg(test)]
mod tests;
