//! uTP, which the admin turns on in the module's settings. It only ever applies
//! to an engine that runs without a VPN, and takes a restart.

use kroma::host::config;
use serde::Deserialize;

use super::DownloadManager;

#[derive(Deserialize)]
struct Settings {
    #[serde(default)]
    utp: bool,
}

pub(super) fn wanted() -> Option<bool> {
    config::read::<Settings>().ok().map(|settings| settings.utp)
}

impl DownloadManager {
    pub(super) fn follow_the_utp_setting(&self, wanted: Option<bool>) {
        let (Some(engine), Some(wanted)) = (self.rqbit(), wanted) else {
            return;
        };
        if engine.dials_directly() != (wanted && !engine.is_sealed()) {
            tracing::info!(utp = wanted, "uTP was turned on or off; the engine restarts");
            engine.mark_outdated();
        }
    }
}

#[cfg(test)]
mod tests;
