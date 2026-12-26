//! The install pipeline: staging a `.kmod` beside the module it replaces,
//! validating what the archive carries, and swapping it in.

use std::path::Path;

use kroma_module_manifest::{Declared, ModuleManifest};

use super::core_ceiling::{leaves_the_address_alone, within_third_party_ceiling};
use super::lifecycle::native_build;
use super::manifests::{check_interface, packaged_icon};
use super::{
    check_manifest_schema, Accept, AsksForMore, Enabled, Supervisor, COMPILED_COPY_FILES, MODULE_COMPONENT, NATIVE_BINARY,
    STAGING_PREFIX,
};

mod bundle;
mod row;

use bundle::{decompressed_tar, unpack_validated};
use row::says_what_its_row_showed;

/// What a `.kmod` says of itself, read without installing it.
#[derive(Debug)]
pub struct Inspected {
    pub manifest: ModuleManifest,
    /// The picture it carries, with its content type.
    pub icon: Option<(&'static str, Vec<u8>)>,
}

impl Supervisor {
    fn staged_manifest(
        &self,
        staging: &Path,
        expected_id: Option<&str>,
    ) -> anyhow::Result<(String, ModuleManifest)> {
        let manifest: ModuleManifest =
            serde_json::from_str(&std::fs::read_to_string(staging.join("module.json"))?)?;
        let id = manifest.id.clone();
        check_id(&id, expected_id)?;
        // After the id checks, which are the security ones: a bundle shipped
        // under someone else's id must be reported as that, whatever contract it
        // was built against.
        if staging.join(NATIVE_BINARY).exists() {
            return Err(native_build(&id));
        }
        check_manifest_schema(&id, &manifest)?;
        self.engines_satisfied(&id, &manifest)?;
        let component = staging.join(MODULE_COMPONENT);
        if component.exists() {
            check_interface(&id, &std::fs::read(&component)?)?;
        }
        Ok((id, manifest))
    }

    /// Unpack a `.kmod` bundle under `<data>/installed/<id>/` and spawn it unless
    /// its operator turned it off, returning the module's manifest JSON. The
    /// module's own data in `<modules_dir>/<id>/` is left as it is.
    ///
    /// `expected_id` must be set whenever the bundle was chosen through a
    /// catalog: the id inside the bundle decides which directory is REPLACED,
    /// so without this a registry could advertise one id and ship a bundle that
    /// overwrites another, including a module the official registry owns.
    ///
    /// `origin` is `(kind, url)` where kind is `registry` / `upload` / `url`,
    /// recorded beside the module so the admin page can show where it came from.
    pub fn install(
        &self,
        bytes: &[u8],
        expected_id: Option<&str>,
        origin: crate::Source<'_>,
    ) -> anyhow::Result<ModuleManifest> {
        let tar_bytes = decompressed_tar(bytes)?;

        let staging = self.staging_dir();
        std::fs::create_dir_all(&staging)?;
        let result = (|| {
            unpack_validated(&tar_bytes, &staging)?;
            let (id, manifest) = self.staged_manifest(&staging, expected_id)?;
            self.check_accepted(&id, &manifest, origin)?;
            self.stop(&id);
            // Before `spawn` below, which reads the manifest again to build the
            // module's storage grant: from the cache it would build the grant
            // the PREVIOUS version declared.
            self.swap_in(&staging, &id)?;
            self.write_origin(&id, origin)?;
            self.shipped.forget(&id);
            self.start_after_install(&id)?;
            self.read_listings_ahead();
            Ok::<ModuleManifest, anyhow::Error>(manifest)
        })();
        let _ = std::fs::remove_dir_all(&staging);
        result
    }

    fn swap_in(&self, staging: &Path, id: &str) -> std::io::Result<()> {
        let swapped = replace_installed(staging, &self.installed_dir(id));
        self.listing_changed(id);
        self.forget_frontend(id);
        swapped
    }

    /// Ask `enabled` before starting a module an install has just unpacked, so
    /// an update leaves a module its operator turned off stopped. Set once: a
    /// supervisor never told this starts every module it installs.
    pub fn start_installs_when(&self, enabled: Enabled) {
        let _ = self.enabled.set(enabled);
    }

    fn start_after_install(&self, id: &str) -> anyhow::Result<()> {
        if !self.has_component(id) {
            // A library module is a leaf crate co-linked into the components
            // that need it, so it has none of its own to start.
            tracing::info!(module = %id, "library module installed (no component to start)");
            return Ok(());
        }
        if self.enabled.get().is_some_and(|enabled| !enabled(id)) {
            tracing::info!(module = %id, "module installed and left stopped: it is turned off");
            return Ok(());
        }
        self.spawn(id).map(drop)
    }

    /// What a `.kmod` declares, without installing it. Refused for the same
    /// reasons an install would be.
    pub fn inspect(&self, bytes: &[u8]) -> anyhow::Result<Inspected> {
        let tar_bytes = decompressed_tar(bytes)?;
        let staging = self.staging_dir();
        std::fs::create_dir_all(&staging)?;
        let read = unpack_validated(&tar_bytes, &staging)
            .and_then(|()| self.staged_manifest(&staging, None))
            .map(|(_, manifest)| Inspected {
                icon: packaged_icon(&staging),
                manifest,
            });
        let _ = std::fs::remove_dir_all(&staging);
        read
    }

    fn check_accepted(
        &self,
        id: &str,
        manifest: &ModuleManifest,
        origin: crate::Source<'_>,
    ) -> anyhow::Result<()> {
        if !origin.official {
            within_third_party_ceiling(id, manifest)?;
        }
        if !origin.official && !origin.dev {
            leaves_the_address_alone(id, manifest)?;
        }
        match origin.accept {
            Accept::Anything => Ok(()),
            Accept::Exactly(declared) => says_what_its_row_showed(id, manifest, declared),
            Accept::NoWider(declared) => self.asks_no_more(id, manifest, declared),
        }
    }

    fn asks_no_more(
        &self,
        id: &str,
        manifest: &ModuleManifest,
        shown: Option<Declared<'_>>,
    ) -> anyhow::Result<()> {
        if let Some(shown) = shown {
            says_what_its_row_showed(id, manifest, shown)?;
        }
        let installed = self.installed_manifests().into_iter().find(|m| m.id == id);
        match installed {
            Some(installed) if !manifest.asks_more_than(&installed) => Ok(()),
            _ => Err(AsksForMore { id: id.to_string() }.into()),
        }
    }

    /// Stop `id` and delete it: its own data first, then what the host installed.
    pub fn uninstall(&self, id: &str) -> anyhow::Result<()> {
        validate_id(id)?;
        self.stop(id);
        self.run.forget_module(id);
        remove_if_present(&self.own_dir(id))?;
        #[cfg(unix)]
        remove_if_present(&self.databases_dir(id))?;
        let removed = std::fs::remove_dir_all(self.installed_dir(id));
        self.listing_changed(id);
        self.forget_frontend(id);
        self.read_listings_ahead();
        Ok(removed?)
    }

    fn staging_dir(&self) -> std::path::PathBuf {
        self.installed_root()
            .join(format!("{STAGING_PREFIX}{}", rand::random::<u32>()))
    }
}

fn check_id(id: &str, expected: Option<&str>) -> anyhow::Result<()> {
    validate_id(id)?;
    if let Some(expected) = expected {
        anyhow::ensure!(
            expected == id,
            "bundle declares id '{id}' but it was offered as '{expected}'; refusing to install"
        );
    }
    Ok(())
}

fn replace_installed(staging: &Path, dest: &Path) -> std::io::Result<()> {
    for name in COMPILED_COPY_FILES {
        let _ = std::fs::rename(dest.join(name), staging.join(name));
    }
    let _ = std::fs::remove_dir_all(dest);
    std::fs::rename(staging, dest)
}

fn remove_if_present(dir: &std::path::Path) -> std::io::Result<()> {
    match std::fs::remove_dir_all(dir) {
        Err(error) if error.kind() != std::io::ErrorKind::NotFound => Err(error),
        _ => Ok(()),
    }
}

// A module id must be a safe directory name: it becomes `<modules>/<id>/`, and a
// name with a dot in front is one the host keeps for itself.
pub(crate) fn validate_id(id: &str) -> anyhow::Result<()> {
    let ok = (1..=128).contains(&id.len())
        && !id.starts_with('.')
        && id
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || matches!(c, '.' | '-' | '_'));
    anyhow::ensure!(ok, "invalid module id {id:?}");
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn an_id_is_one_plain_folder_name_that_none_of_the_hosts_own_folders_has() {
        let longest = "m".repeat(128);
        let past = "m".repeat(129);

        let taken = ["tv.kroma.x-ray_2", "a", &longest].map(|id| validate_id(id).is_ok());
        let refused = ["", ".", "..", ".staging-1", "a/b", "a\\b", "é", "a b", &past].map(|id| validate_id(id).is_err());

        assert_eq!(taken, [true; 3]);
        assert_eq!(refused, [true; 9]);
    }
}
