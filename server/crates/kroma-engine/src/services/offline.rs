//! The titles a phone takes away: the remuxes streamed as they are made, and
//! the files made ahead that a transfer resumes into.

pub mod small;

use std::path::Path;
use std::sync::Arc;

use kroma_media::offline::Prepared;
use tokio::sync::Semaphore;

use super::settings::Settings;

/// Both roads a download takes out of the server.
pub struct Downloads {
    /// Remuxes streamed as they are made. A full gate answers `503` rather than
    /// queueing, since a permit is held for the whole transfer.
    pub streamed: Arc<Semaphore>,
    /// Files made once under `<data>/offline`, served with ranges.
    pub prepared: Prepared,
}

impl Downloads {
    pub fn new(data_dir: &Path, settings: &Settings) -> Self {
        Self {
            streamed: Arc::new(Semaphore::new(super::settings::max_transcodes(settings))),
            prepared: Prepared::open(data_dir.join("offline")),
        }
    }
}
