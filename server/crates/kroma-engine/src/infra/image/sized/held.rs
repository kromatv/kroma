use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex};

use tokio::task::JoinHandle;

use super::super::pack::open_pack;
use super::{images_dir, listed, locked, on_disk, Key, SizedRendition, WIDTHS};

const HELD_MAX: usize = 50_000;

pub(super) static HELD: LazyLock<Mutex<HashMap<Key, SizedRendition>>> = LazyLock::new(Mutex::default);
static ALL_HELD: LazyLock<Mutex<HashSet<PathBuf>>> = LazyLock::new(Mutex::default);

/// What [`super::sized_rendition`] holds in memory for `name` at `width`, without
/// looking at the disk: a rendition known to be cut, or the master known to
/// answer the width. `None` when nothing is held yet.
pub fn held_sized_rendition(data_dir: &Path, name: &str, width: u32) -> Option<SizedRendition> {
    let key = (images_dir(data_dir).join(name), width);
    locked(&HELD).get(&key).cloned()
}

/// The files that answer for `name` at the widths held for it, its master
/// among them when it answers one itself, or the master alone when nothing is
/// held.
pub fn held_files(data_dir: &Path, name: &str) -> Vec<PathBuf> {
    let master = images_dir(data_dir).join(name);
    let mut files: Vec<PathBuf> = WIDTHS
        .iter()
        .filter_map(|width| held_sized_rendition(data_dir, name, *width))
        .map(|sized| match sized {
            SizedRendition::Made(path, _) => path,
            _ => master.clone(),
        })
        .collect();
    files.dedup();
    if files.is_empty() {
        files.push(master);
    }
    files
}

/// Every rendition held, in no order.
pub fn cut_files(data_dir: &Path) -> Vec<PathBuf> {
    let images = images_dir(data_dir);
    let held = locked(&HELD);
    let here = held.iter().filter(|((src, _), _)| src.starts_with(&images));
    here.filter_map(|(_, sized)| match sized {
        SizedRendition::Made(path, _) => Some(path.clone()),
        _ => None,
    })
    .collect()
}

pub(super) fn every_one(images: &Path) -> bool {
    locked(&HELD).len() < HELD_MAX && locked(&ALL_HELD).contains(images)
}

/// Holds, on the blocking pool (job `image.renditions`), every rendition cut
/// and every width a master answers itself before this start, so the first ask
/// for one after a start does not look for it on the disk. They are read from
/// the list kept beside the images folder; the folder itself is read only
/// when there is no list yet, and the list is written from what it holds. The
/// file that holds the small ones side by side is opened too.
pub fn hold_cut_renditions(data_dir: PathBuf) -> JoinHandle<()> {
    tokio::task::spawn_blocking(move || {
        kroma_perf::job("image.renditions", || {
            hold_kept(&data_dir);
            open_pack(&data_dir);
        });
    })
}

pub(super) fn hold(key: Key, sized: SizedRendition) {
    let mut held = locked(&HELD);
    if held.len() < HELD_MAX || held.contains_key(&key) {
        held.insert(key, sized);
    }
}

pub(super) fn forget(key: &Key) {
    locked(&HELD).remove(key);
}

fn hold_kept(data_dir: &Path) {
    let made = listed::read(data_dir)
        .or_else(|| on_disk(data_dir).map(|made| listed::write(data_dir, made)))
        .unwrap_or_default();
    let mut held = locked(&HELD);
    for (key, sized) in made {
        if held.len() >= HELD_MAX {
            break;
        }
        held.entry(key).or_insert(sized);
    }
    drop(held);
    locked(&ALL_HELD).insert(images_dir(data_dir));
}
