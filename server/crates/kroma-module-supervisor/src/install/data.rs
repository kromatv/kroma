//! The module's own database when an install goes back a version: put back to
//! what the earlier version reads, and to what it was when that install fails.

use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use kroma_module_manifest::{is_newer, ModuleManifest};
use kroma_sqlite::EarlierCopy;

use crate::component::Staged;
use crate::{DataTooNew, Source, Supervisor, MODULE_STORE};

/// A database past what the version being installed reads.
#[derive(Clone, Copy)]
pub(super) struct Behind {
    found: u32,
    readable: u32,
}

fn copied_at(copy: &EarlierCopy) -> Option<i64> {
    let since = copy.taken_at?.duration_since(UNIX_EPOCH).ok()?;
    i64::try_from(since.as_secs()).ok()
}

impl Supervisor {
    fn store_of(&self, id: &str) -> PathBuf {
        self.databases_dir(id).join(MODULE_STORE)
    }

    pub(super) fn data_version(&self, id: &str) -> Option<u32> {
        kroma_sqlite::version_of(&self.store_of(id)).ok().flatten()
    }

    /// How far the module's database is past what the version unpacked in
    /// `staging` reads, when that is an earlier one. Refused until the
    /// operator agreed to put it back.
    pub(super) fn data_behind(
        &self,
        staging: &Path,
        manifest: &ModuleManifest,
        origin: Source<'_>,
    ) -> anyhow::Result<Option<Behind>> {
        let id = &manifest.id;
        let earlier = self
            .manifest_on_disk(id)
            .is_some_and(|installed| is_newer(&installed.version, &manifest.version));
        let Some(found) = self.data_version(id).filter(|_| earlier) else {
            return Ok(None);
        };
        let staged = Staged {
            dir: staging,
            manifest,
            first_party: origin.official,
        };
        let Some(readable) = self
            .store_version(staged)?
            .filter(|readable| *readable < found)
        else {
            return Ok(None);
        };
        if origin.rewinds_data {
            Ok(Some(Behind { found, readable }))
        } else {
            Err(self.too_new(id, readable).into())
        }
    }

    fn too_new(&self, id: &str, readable: u32) -> DataTooNew {
        let copy = kroma_sqlite::earlier_copy(&self.store_of(id), readable);
        DataTooNew {
            id: id.to_string(),
            copied_at: copy.as_ref().and_then(copied_at),
        }
    }

    pub(super) fn put_data_behind(&self, id: &str, behind: Option<Behind>) -> anyhow::Result<()> {
        let Some(Behind { found, readable }) = behind else {
            return Ok(());
        };
        let store = self.store_of(id);
        let now = match kroma_sqlite::rewind(&store, readable)? {
            Some(version) => format!("went back from schema {found} to {version}"),
            None => {
                kroma_sqlite::start_over(&store)?;
                format!("starts empty: no copy from before schema {found} was kept")
            }
        };
        self.say(
            id,
            &format!("INFO its database {now}. What it held is kept as {MODULE_STORE}.at-v{found}"),
        );
        Ok(())
    }

    /// Puts the database back to `held`, the schema version the version
    /// coming back had left it at.
    pub(super) fn put_data_back(&self, id: &str, held: Option<u32>) -> anyhow::Result<()> {
        let store = self.store_of(id);
        let (Some(held), Some(now)) = (held, kroma_sqlite::version_of(&store)?) else {
            return Ok(());
        };
        if now == held {
            return Ok(());
        }
        if now < held {
            kroma_sqlite::bring_back(&store, held)?;
        } else {
            let copied = kroma_sqlite::earlier_copy(&store, held).map(|copy| copy.version);
            anyhow::ensure!(
                copied == Some(held),
                "its database moved from schema {held} to {now}, and no copy was kept"
            );
            kroma_sqlite::rewind(&store, held)?;
        }
        self.say(
            id,
            &format!("INFO its database went back from schema {now} to {held}"),
        );
        Ok(())
    }
}
