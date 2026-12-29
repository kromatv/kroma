//! What is installed on disk: the manifests, their icons and the cached listing.

use std::path::{Path, PathBuf};
use std::sync::{Arc, RwLock};

use kroma_module_manifest::{ModuleManifest, Provides};

use super::{Supervisor, MODULE_COMPONENT};

impl Supervisor {
    /// Refuses a module whose `engines` this server does not provide: its
    /// version, its module interface, its core schema.
    pub(crate) fn engines_satisfied(
        &self,
        id: &str,
        manifest: &ModuleManifest,
    ) -> anyhow::Result<()> {
        let provides = Provides {
            server: &self.cfg.server_version,
            core: &self.cfg.core_schema,
        };
        kroma_module_manifest::engines_satisfied(
            &manifest.engines,
            manifest.storage.as_ref(),
            provides,
        )
        .map_err(|reason| anyhow::anyhow!("'{id}' {reason}"))
    }

    /// `id`'s manifest as it is on disk, which is what its component starts
    /// from: the storage grant, and the permissions.
    ///
    /// Read off disk rather than out of [`installed_manifests`](Self::installed_manifests),
    /// which is cached: a grant one version out of date is not a stale listing,
    /// it is a module that gets the wrong answer to every query. One small file,
    /// read once per start.
    pub(crate) fn manifest_on_disk(&self, id: &str) -> Option<ModuleManifest> {
        let text = std::fs::read_to_string(self.installed_dir(id).join("module.json")).ok()?;
        serde_json::from_str::<ModuleManifest>(&text).ok()
    }

    /// Whether this module ships a component at all. A library module (the
    /// scene parser, the download sub-engines) is code co-linked into another
    /// component, so it has none of its own: "not running" is its normal state,
    /// not a fault, and nothing should report it as one.
    pub fn has_component(&self, id: &str) -> bool {
        self.installed_dir(id).join(MODULE_COMPONENT).exists()
    }

    /// Every installed module's `module.json`, by id, cached until the next install
    /// or uninstall. One that does not parse is logged with its directory and left
    /// out, so a reader downstream never has to ask whether a field is there.
    pub fn installed_manifests(&self) -> Vec<ModuleManifest> {
        if let Some(cached) = self.manifests_cache.read().unwrap().clone() {
            return cached;
        }
        let mut cache = self.manifests_cache.write().unwrap();
        cache.get_or_insert_with(|| self.scan_manifests()).clone()
    }

    /// The names of the folders the modules are installed in, each one its
    /// module's id.
    pub(crate) fn folders_of_modules(&self) -> impl Iterator<Item = String> {
        let entries = std::fs::read_dir(self.installed_root()).into_iter().flatten();
        entries
            .filter_map(Result::ok)
            .filter(|e| e.file_type().is_ok_and(|kind| !kind.is_file()))
            .map(|e| e.file_name().to_string_lossy().into_owned())
            // An install unpacks beside the installed modules, and sets the
            // version it replaces aside there, so a listing taken mid-install
            // would otherwise report a second module with the same id.
            .filter(|name| !name.starts_with('.'))
    }

    fn scan_manifests(&self) -> Vec<ModuleManifest> {
        let folders: Vec<PathBuf> = self
            .folders_of_modules()
            .map(|id| self.installed_dir(&id))
            .collect();
        let mut scanned: Vec<ModuleManifest> = std::thread::scope(|threads| {
            let reads: Vec<_> = folders
                .iter()
                .map(|dir| threads.spawn(|| listed(dir)))
                .collect();
            reads
                .into_iter()
                .filter_map(|read| read.join().ok().flatten())
                .collect()
        });
        scanned.sort_by(|a, b| a.id.cmp(&b.id));
        scanned
    }

    /// What follows an install or an uninstall of `id`: the listings read its
    /// folder again, and no other.
    pub(crate) fn listing_changed(&self, id: &str) {
        self.shipped.forget(id);
        if let Some(listed) = self.manifests_cache.write().unwrap().as_mut() {
            listed.retain(|manifest| manifest.id != id);
            listed.extend(self.manifest_on_disk(id));
            listed.sort_by(|a, b| a.id.cmp(&b.id));
        }
        self.forget_declared();
    }

    #[cfg(any(test, feature = "testing"))]
    pub(crate) fn invalidate_manifests(&self) {
        *self.manifests_cache.write().unwrap() = None;
        self.shipped.forget_all();
        self.forget_declared();
    }

    fn forget_declared(&self) {
        *self.notifications_cache.write().unwrap() = None;
        *self.actions_cache.write().unwrap() = None;
    }

    /// The ids of every runtime-installed (`.kmod`) module — not the ones
    /// compiled into this server.
    pub fn installed_ids(&self) -> Vec<String> {
        self.installed_manifests()
            .into_iter()
            .map(|m| m.id)
            .collect()
    }
}

fn listed(dir: &Path) -> Option<ModuleManifest> {
    let text = std::fs::read_to_string(dir.join("module.json")).ok()?;
    serde_json::from_str(&text)
        .inspect_err(|error| {
            tracing::warn!(
                dir = %dir.display(),
                %error,
                "module.json is not a manifest; that module is ignored",
            );
        })
        .ok()
}

pub(super) fn packaged_icon(dir: &Path) -> Option<(&'static str, Vec<u8>)> {
    [("icon.svg", "image/svg+xml"), ("icon.png", "image/png")]
        .into_iter()
        .find_map(|(name, mime)| Some((mime, std::fs::read(dir.join(name)).ok()?)))
}

// Checked at install and at spawn: an installed module can predate the server, and a field that
// moved reads as absent, not as an error.
pub(super) fn check_manifest_schema(id: &str, manifest: &ModuleManifest) -> anyhow::Result<()> {
    let found = manifest.schema_version;
    anyhow::ensure!(
        found == kroma_module_manifest::MODULE_SCHEMA_VERSION,
        "'{id}' was built for manifest schema v{found}, and this server speaks v{}; rebuild it against \
         the current SDK",
        kroma_module_manifest::MODULE_SCHEMA_VERSION,
    );
    if let Some(problem) = manifest.permissions.as_ref().and_then(|p| p.problem()) {
        anyhow::bail!("'{id}' declares a permission this server cannot grant: {problem}");
    }
    if let Some(problem) = manifest.helpers_problem() {
        anyhow::bail!("'{id}' pins a helper this server cannot fetch: {problem}");
    }
    if let Some(problem) = manifest.notifications_problem() {
        anyhow::bail!("'{id}' declares a notification type this server cannot send: {problem}");
    }
    Ok(())
}

/// Refuses a component whose own imports name a version of the host interface
/// this server does not implement, whatever its manifest says.
pub(crate) fn check_interface(id: &str, wasm: &[u8]) -> anyhow::Result<()> {
    let built = kroma_wasm_host::imported_interfaces(wasm)
        .map_err(|error| anyhow::anyhow!("'{id}' has a component this server cannot read: {error}"))?;
    for version in &built {
        kroma_module_manifest::interface_satisfied(version)
            .map_err(|reason| anyhow::anyhow!("'{id}' {reason}"))?;
    }
    Ok(())
}

pub(crate) fn cached<T>(cache: &RwLock<Option<Arc<T>>>, build: impl FnOnce() -> T) -> Arc<T> {
    if let Some(kept) = cache.read().unwrap().clone() {
        return kept;
    }
    let built = Arc::new(build());
    *cache.write().unwrap() = Some(built.clone());
    built
}

#[cfg(test)]
mod tests;
