//! The folders a component holds, each at the path it has on the host.

mod downloads;
mod server_files;

use std::path::{Path, PathBuf};
use std::sync::Arc;

use anyhow::Context;
use kroma_module_manifest::{FsRoot, ModuleManifest};
use kroma_wasm_host::Preopen;

use self::server_files::ServerFiles;
use super::start::Start;
use crate::private_folder::private_folder;
use crate::program_env::handed_to_module;

/// A list of folders, asked again each time a module starts.
pub type Folders = Arc<dyn Fn() -> Vec<PathBuf> + Send + Sync>;

/// Where the named roots are on this machine, as the core answers them: the
/// library folders behind `media`, the folders the operator named for downloads
/// (a recycle bin included) behind `downloads`, and the folders holding the
/// server's own files besides its data directory. No module holds one of those,
/// nor a download folder above one, and a library folder above one is read-only.
#[derive(Clone)]
pub struct FolderRoots {
    pub media: Folders,
    pub downloads: Folders,
    pub server_dirs: Vec<PathBuf>,
}

impl FolderRoots {
    /// No library, no download folder, and nothing of the server's outside its
    /// data directory.
    pub fn none() -> Self {
        Self {
            media: Arc::new(Vec::new),
            downloads: Arc::new(Vec::new),
            server_dirs: Vec::new(),
        }
    }
}

const TMP: &str = "/tmp";
const RESERVED_DATA_DIRS: [&str; 7] = [
    "modules",
    "installed",
    kroma_sqlite::MODULE_DATABASES_DIR,
    "run",
    "logs",
    "backups",
    "helpers",
];

fn is_data_dir_name(name: &str) -> bool {
    !name.is_empty()
        && name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '_')
        && !RESERVED_DATA_DIRS.contains(&name)
}

fn holds(outer: &Path, inner: &Path) -> bool {
    let canonical = |path: &Path| path.canonicalize().unwrap_or_else(|_| path.to_path_buf());
    canonical(inner).starts_with(canonical(outer))
}

pub(super) fn declares(manifest: &ModuleManifest, root: FsRoot) -> bool {
    manifest
        .permissions
        .as_ref()
        .is_some_and(|p| p.fs.read.contains(&root) || p.fs.write.contains(&root))
}

fn held(dir: impl Into<PathBuf>, writable: bool) -> Preopen {
    let dir = dir.into();
    let guest = dir.to_string_lossy().into_owned();
    Preopen {
        host: dir.canonicalize().unwrap_or(dir),
        guest,
        writable,
    }
}

impl Start<'_> {
    pub(super) fn roots(&self, downloads: &[PathBuf]) -> anyhow::Result<Vec<Preopen>> {
        let files = self.supervisor.server_files(self.wiring.folders());
        let writable = self.writes(FsRoot::Downloads);
        let mut roots = vec![self.tmp()?];
        roots.extend(self.own_folders()?);
        roots.extend(downloads.iter().map(|dir| held(dir, writable)));
        roots.extend(self.libraries(&files));
        roots.extend(self.named_by_the_environment(&files));
        Ok(roots)
    }

    fn writes(&self, root: FsRoot) -> bool {
        let permissions = self.manifest.permissions.as_ref();
        permissions.is_some_and(|p| p.fs.write.contains(&root))
    }

    fn tmp(&self) -> anyhow::Result<Preopen> {
        let socket = self.supervisor.run.prepare_module_dir(self.id)?;
        let run_dir = socket
            .parent()
            .with_context(|| format!("'{}' has no run directory", self.id))?;
        let tmp = run_dir.join("tmp");
        let _ = std::fs::remove_dir_all(&tmp);
        private_folder(&tmp)?;
        Ok(Preopen {
            host: tmp,
            guest: TMP.to_string(),
            writable: true,
        })
    }

    fn own_folders(&self) -> anyhow::Result<Vec<Preopen>> {
        let writable = self.writes(FsRoot::Module) || self.manifest.storage.is_some();
        let mut own = vec![held(self.supervisor.own_dir(self.id), writable)];
        if self.first_party {
            for name in self
                .manifest
                .data_dirs
                .iter()
                .filter(|name| is_data_dir_name(name))
            {
                let dir = self.supervisor.cfg.data_dir.join(name);
                private_folder(&dir)?;
                own.push(held(dir, writable));
            }
        }
        Ok(own)
    }

    fn libraries(&self, files: &ServerFiles) -> Vec<Preopen> {
        if !declares(&self.manifest, FsRoot::Media) {
            return Vec::new();
        }
        let writable = self.writes(FsRoot::Media);
        (self.wiring.folders().media)()
            .into_iter()
            .filter(|root| root.is_dir() && !files.inside_reserved(root))
            .map(|root| {
                let writable = writable && !files.above(&root);
                held(root, writable)
            })
            .collect()
    }

    fn named_by_the_environment(&self, files: &ServerFiles) -> Vec<Preopen> {
        self.manifest
            .permissions
            .iter()
            .flat_map(|permissions| &permissions.env)
            .filter_map(|name| handed_to_module(name).map(PathBuf::from))
            .filter(|path| path.is_absolute() && path.is_dir())
            .filter(|path| !files.above(path) && !files.inside_reserved(path))
            .map(|path| held(path, false))
            .collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_data_dir_is_a_bare_name_outside_the_cores_own() {
        assert!(is_data_dir_name("qbittorrent"));
        assert!(is_data_dir_name("indexer-defs"));
        assert!(!is_data_dir_name(""));
        assert!(!is_data_dir_name(".."));
        assert!(!is_data_dir_name("a/b"));
        assert!(!is_data_dir_name("modules"));
        assert!(!is_data_dir_name("databases"));
        assert!(!is_data_dir_name("run"));
    }

    #[test]
    fn a_folder_holds_the_folders_beneath_it_and_itself() {
        let root = kroma_testing::temp_dir("roots");
        let data = root.path().join("kroma");
        std::fs::create_dir_all(&data).unwrap();

        let held = (
            holds(root.path(), &data),
            holds(&data, &data),
            holds(&data, root.path()),
        );

        assert_eq!(held, (true, true, false));
    }

    #[test]
    fn a_folder_is_opened_where_it_really_is_and_seen_where_it_was_named() {
        let root = kroma_testing::temp_dir("roots-link");
        let real = root.path().join("volume");
        std::fs::create_dir_all(&real).unwrap();
        let link = root.path().join("var");
        std::os::unix::fs::symlink(&real, &link).unwrap();

        let preopen = held(&link, true);

        assert_eq!(preopen.host, real.canonicalize().unwrap());
        assert_eq!(preopen.guest, link.to_string_lossy());
    }
}
