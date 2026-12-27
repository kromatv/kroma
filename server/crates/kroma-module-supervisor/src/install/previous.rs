//! The version an install replaces: set aside while the new one starts, and put
//! back, with the database it reads, when it does not.

use std::path::{Path, PathBuf};
#[cfg(unix)]
use std::time::Duration;

use super::remove_if_present;
use crate::{Supervisor, PREVIOUS_PREFIX, STAGING_PREFIX};

#[cfg(unix)]
const START_WAIT: Duration = Duration::from_secs(60);

pub(super) struct Previous {
    dir: PathBuf,
    version: String,
    #[cfg(unix)]
    schema: Option<u32>,
}

impl Previous {
    pub(super) fn forget(self) {
        let _ = std::fs::remove_dir_all(self.dir);
    }
}

impl Supervisor {
    pub(super) fn set_aside(&self, id: &str) -> anyhow::Result<Option<Previous>> {
        let Some(manifest) = self.manifest_on_disk(id) else {
            return Ok(None);
        };
        let dir = self.previous_dir(id);
        remove_if_present(&dir)?;
        std::fs::rename(self.installed_dir(id), &dir)?;
        Ok(Some(Previous {
            dir,
            version: manifest.version,
            #[cfg(unix)]
            schema: kroma_sqlite::version_of(&self.store_of(id)).ok().flatten(),
        }))
    }

    /// Puts `previous` back in place of the version that `failed`, and answers
    /// what came of the install.
    pub(super) fn put_back(
        &self,
        id: &str,
        previous: &Previous,
        failed: &anyhow::Error,
    ) -> anyhow::Error {
        self.stop(id);
        let version = &previous.version;
        match self.restored(id, previous) {
            Ok(()) => {
                self.say(id, &format!("WARN {version} is back: {failed:#}"));
                anyhow::anyhow!("{failed:#}. Version {version} is back")
            }
            Err(error) => {
                self.say(id, &format!("ERROR {version} could not be put back: {error:#}"));
                anyhow::anyhow!("{failed:#}. Version {version} could not be put back: {error:#}")
            }
        }
    }

    fn restored(&self, id: &str, previous: &Previous) -> anyhow::Result<()> {
        let installed = self.installed_dir(id);
        remove_if_present(&installed)?;
        std::fs::rename(&previous.dir, &installed)?;
        self.installed_again(id);
        #[cfg(unix)]
        self.put_database_back(id, previous.schema)?;
        self.start_after_install(id)
    }

    #[cfg(unix)]
    fn put_database_back(&self, id: &str, held: Option<u32>) -> anyhow::Result<()> {
        let store = self.store_of(id);
        let (Some(held), Some(now)) = (held, kroma_sqlite::version_of(&store)?) else {
            return Ok(());
        };
        if now <= held {
            return Ok(());
        }
        let copied = kroma_sqlite::earlier_copy(&store, held).map(|copy| copy.version);
        anyhow::ensure!(
            copied == Some(held),
            "its database moved from schema {held} to {now}, and no copy was kept"
        );
        kroma_sqlite::rewind(&store, held)?;
        self.say(id, &format!("INFO its database went back from schema {now} to {held}"));
        Ok(())
    }

    #[cfg(unix)]
    fn store_of(&self, id: &str) -> PathBuf {
        self.databases_dir(id).join(crate::MODULE_STORE)
    }

    #[cfg(unix)]
    pub(super) fn first_start(&self, id: &str) -> anyhow::Result<()> {
        let component = self
            .procs
            .read()
            .unwrap()
            .get(id)
            .map(|running| running.component.clone());
        let Some(component) = component else {
            return Ok(());
        };
        component
            .first_start
            .wait(START_WAIT)
            .map_err(|reason| anyhow::anyhow!("'{id}' did not start: {reason}"))
    }

    #[cfg(not(unix))]
    pub(super) fn first_start(&self, _id: &str) -> anyhow::Result<()> {
        Ok(())
    }

    fn previous_dir(&self, id: &str) -> PathBuf {
        self.installed_root().join(format!("{PREVIOUS_PREFIX}{id}"))
    }

    /// Clears what an install left when the server stopped in the middle of it,
    /// and puts back a module whose folder it had not replaced yet.
    pub(crate) fn finish_interrupted_installs(&self) {
        let Ok(entries) = std::fs::read_dir(self.installed_root()) else {
            return;
        };
        for entry in entries.flatten() {
            let name = entry.file_name().to_string_lossy().into_owned();
            if let Some(id) = name.strip_prefix(PREVIOUS_PREFIX) {
                self.settle(id, &entry.path());
            } else if name.starts_with(STAGING_PREFIX) {
                let _ = std::fs::remove_dir_all(entry.path());
            }
        }
    }

    fn settle(&self, id: &str, previous: &Path) {
        let installed = self.installed_dir(id);
        if installed.exists() {
            let _ = std::fs::remove_dir_all(previous);
            return;
        }
        match std::fs::rename(previous, &installed) {
            Ok(()) => tracing::info!(module = %id, "put back the version an interrupted install had set aside"),
            Err(error) => tracing::error!(module = %id, %error, "the version an interrupted install had set aside could not be put back"),
        }
    }
}
