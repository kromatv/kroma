use std::path::{Path, PathBuf};
use std::sync::mpsc::{self, Receiver};

use notify::{ErrorKind, RecommendedWatcher, RecursiveMode, Watcher, WatcherKind};
use walkdir::WalkDir;

use crate::infra::or_warn::OrWarn as _;
use crate::services::scan::walk::is_pruned_dir;

pub(super) struct Watched {
    pub(super) rx: Receiver<()>,
    watcher: Option<RecommendedWatcher>,
    roots: Vec<PathBuf>,
    one_per_folder: bool,
    full: bool,
}

impl Watched {
    pub(super) fn start(roots: Vec<PathBuf>) -> Self {
        Self::start_on(RecommendedWatcher::kind(), roots)
    }

    pub(super) fn start_on(system: WatcherKind, roots: Vec<PathBuf>) -> Self {
        let (tx, rx) = mpsc::channel();
        let watcher = notify::recommended_watcher(move |res: notify::Result<notify::Event>| {
            if res.is_ok_and(|event| !event.kind.is_access()) {
                let _ = tx.send(());
            }
        })
        .or_warn("filesystem watcher unavailable (periodic re-scan only)");
        let mut watched = Self {
            rx,
            watcher,
            roots,
            one_per_folder: system == WatcherKind::Inotify,
            full: false,
        };
        watched.watch_roots();
        watched
    }

    pub(super) fn fs_events(&self) -> bool {
        self.watcher.is_some()
    }

    pub(super) fn refresh(&mut self) {
        let Some(watcher) = self.watcher.as_mut().filter(|_| self.one_per_folder) else {
            return;
        };
        let mut folders = self.roots.iter().flat_map(|root| folders_under(root));
        let held = folders
            .try_for_each(|dir| unless_full(watcher.watch(&dir, RecursiveMode::NonRecursive)));
        let left_out = "not every library folder is watched; the periodic re-scan covers the rest";
        self.full = self.full || held.or_warn(left_out).is_none();
    }

    fn watch_roots(&mut self) {
        let Some(watcher) = self.watcher.as_mut().filter(|_| !self.one_per_folder) else {
            return self.refresh();
        };
        for root in &self.roots {
            let watched = watcher.watch(root, RecursiveMode::Recursive);
            watched.or_warn(format_args!("could not watch {}", root.display()));
        }
    }
}

pub(super) fn unless_full(watched: notify::Result<()>) -> notify::Result<()> {
    match watched {
        Err(e) if matches!(e.kind, ErrorKind::MaxFilesWatch) => Err(e),
        _ => Ok(()),
    }
}

fn folders_under(root: &Path) -> impl Iterator<Item = PathBuf> {
    WalkDir::new(root)
        .follow_links(true)
        .into_iter()
        .filter_entry(|entry| entry.depth() == 0 || !is_pruned_dir(entry.file_name()))
        .filter_map(Result::ok)
        .filter(|entry| entry.file_type().is_dir())
        .map(walkdir::DirEntry::into_path)
}
