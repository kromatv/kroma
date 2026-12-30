//! Copies of the small pictures, side by side in one file. A picture in a file of
//! its own is four waits for a busy disk, for its folder entry, its inode, its
//! checksum and its bytes; in here it is one.

use std::collections::{HashMap, HashSet};
use std::fs::{File, OpenOptions};
use std::io::{self, Read, Write};
#[cfg(unix)]
use std::os::unix::fs::FileExt;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock, Mutex, MutexGuard, PoisonError};

use super::images_dir;
use super::sized::is_cut;
use crate::infra::folder_usage::FolderUsage;
use crate::infra::read_through::read_through;
use crate::infra::workers::share_out;

mod batches;

pub use batches::{batches_within, Batch};

const FOLDER: &str = "side-by-side";
const PICTURES: &str = "pictures";
const PLACES: &str = "places";
const LARGEST_CUT: usize = 128 * 1024;
const LARGEST_ORIGINAL: usize = 64 * 1024;
const LARGEST_PACK: u64 = 4 * 1024 * 1024 * 1024;
const GAP: u64 = 64 * 1024;
const CHUNK: usize = 128 * 1024;

static PACKS: LazyLock<Mutex<HashMap<PathBuf, Option<Arc<Pack>>>>> = LazyLock::new(Mutex::default);

#[derive(Clone, Copy)]
struct Place {
    at: u64,
    len: usize,
}

struct Pack {
    pictures: File,
    places: Mutex<HashMap<String, Place>>,
    tail: Mutex<Tail>,
}

struct Tail {
    list: File,
    end: u64,
}

/// The bytes of the cached picture at `path`, from the one file that holds the
/// small ones side by side when it is in there, else from its own. Blocking.
pub fn read_picture(data_dir: &Path, path: &Path) -> io::Result<Vec<u8>> {
    let copy = pack_of(data_dir).and_then(|pack| pack.read(path));
    copy.map_or_else(|| std::fs::read(path), Ok)
}

/// Opens that one file and reads where each picture lies in it, so that the
/// first one asked for does not wait for that. Blocking.
pub(super) fn open_pack(data_dir: &Path) {
    pack_of(data_dir);
}

/// Reads the pictures at `files` for the kernel to keep, `at_once` at a time:
/// those that lie next to each other in the one file as one read. Gives how
/// many bytes that was.
pub(super) fn read_together(data_dir: &Path, files: &[PathBuf], at_once: usize) -> u64 {
    let Some(pack) = pack_of(data_dir) else {
        return read_through(files, at_once);
    };
    let (mut copies, mut alone) = (Vec::new(), Vec::new());
    for path in files {
        match pack.copy_of(path) {
            Some(copy) => copies.push(copy),
            None => alone.push(path.clone()),
        }
    }
    copies.sort_unstable_by_key(|copy| copy.at);
    let read = share_out(&near_each_other(&copies), at_once, |run| pack.read_run(run));
    read.into_iter().flatten().sum::<u64>() + read_through(&alone, at_once)
}

/// Those of `files` that were never put beside the others, each once.
pub fn left_alone(data_dir: &Path, mut files: Vec<PathBuf>) -> Vec<PathBuf> {
    let Some(pack) = pack_of(data_dir) else {
        return Vec::new();
    };
    let mut seen = HashSet::new();
    files.retain(|path| pack.place_of(path).is_none() && seen.insert(path.clone()));
    files
}

/// Puts a copy of the picture at `path` beside the others, once. One too large
/// to gain from it is remembered as such and stays in its own file. Blocking.
pub fn put_beside_others(data_dir: &Path, path: &Path) {
    let (Some(pack), Some(name)) = (pack_of(data_dir), name_of(path)) else {
        return;
    };
    let _ = std::fs::read(path).and_then(|picture| pack.add(name, &picture));
}

/// Deletes the copies, and gives how many bytes they took. The next one starts
/// a new file.
pub fn drop_copies(data_dir: &Path) -> u64 {
    let folder = folder_of(data_dir);
    let taken = FolderUsage::of(&folder).bytes;
    let _ = std::fs::remove_dir_all(&folder);
    locked(&PACKS).remove(&folder);
    taken
}

fn folder_of(data_dir: &Path) -> PathBuf {
    images_dir(data_dir).join(FOLDER)
}

fn largest(name: &str) -> usize {
    if is_cut(name) {
        LARGEST_CUT
    } else {
        LARGEST_ORIGINAL
    }
}

fn name_of(path: &Path) -> Option<&str> {
    path.file_name()?.to_str()
}

fn pack_of(data_dir: &Path) -> Option<Arc<Pack>> {
    let folder = folder_of(data_dir);
    let mut packs = locked(&PACKS);
    if let Some(pack) = packs.get(&folder) {
        return pack.clone();
    }
    let pack = Pack::open(&folder).ok().map(Arc::new);
    packs.insert(folder, pack.clone());
    pack
}

impl Pack {
    fn open(folder: &Path) -> io::Result<Self> {
        std::fs::create_dir_all(folder)?;
        let mut options = OpenOptions::new();
        options.read(true).create(true);
        let pictures = options.write(true).open(folder.join(PICTURES))?;
        pictures.try_lock()?;
        let mut list = options.append(true).open(folder.join(PLACES))?;
        let mut lines = String::new();
        list.read_to_string(&mut lines)?;
        let mut places: HashMap<String, Place> = lines.lines().filter_map(placed).collect();
        let mut end = places.values().map(Place::end).max().unwrap_or_default();
        if end > pictures.metadata()?.len() {
            list.set_len(0)?;
            (places, end) = (HashMap::new(), 0);
        }
        Ok(Self {
            pictures,
            places: Mutex::new(places),
            tail: Mutex::new(Tail { list, end }),
        })
    }

    fn place_of(&self, path: &Path) -> Option<Place> {
        locked(&self.places).get(name_of(path)?).copied()
    }

    fn copy_of(&self, path: &Path) -> Option<Place> {
        self.place_of(path).filter(|place| place.len > 0)
    }

    fn read(&self, path: &Path) -> Option<Vec<u8>> {
        let copy = self.copy_of(path)?;
        let mut picture = vec![0; copy.len];
        self.pictures.read_exact_at(&mut picture, copy.at).ok()?;
        Some(picture)
    }

    fn read_run(&self, run: &[Place]) -> io::Result<u64> {
        let (from, to) = ends_of(run);
        let mut chunk = vec![0; CHUNK];
        for at in (from..to).step_by(CHUNK) {
            let left = usize::try_from(to - at).unwrap_or(CHUNK);
            self.pictures
                .read_exact_at(&mut chunk[..left.min(CHUNK)], at)?;
        }
        Ok(to - from)
    }

    fn add(&self, name: &str, picture: &[u8]) -> io::Result<()> {
        let mut tail = locked(&self.tail);
        if tail.end >= LARGEST_PACK || locked(&self.places).contains_key(name) {
            return Ok(());
        }
        let copy = if picture.len() > largest(name) {
            &[]
        } else {
            picture
        };
        let place = Place {
            at: tail.end,
            len: copy.len(),
        };
        self.pictures.write_all_at(copy, place.at)?;
        let line = format!("\n{} {} {name}", place.at, place.len);
        tail.list.write_all(line.as_bytes())?;
        locked(&self.places).insert(name.to_string(), place);
        tail.end = place.end();
        Ok(())
    }
}

#[cfg(not(unix))]
trait FileExt {
    fn read_exact_at(&self, _: &mut [u8], _: u64) -> io::Result<()> {
        Err(io::ErrorKind::Unsupported.into())
    }

    fn write_all_at(&self, _: &[u8], _: u64) -> io::Result<()> {
        Err(io::ErrorKind::Unsupported.into())
    }
}

#[cfg(not(unix))]
impl FileExt for File {}

impl Place {
    fn end(&self) -> u64 {
        self.at + self.len as u64
    }
}

fn near_each_other(copies: &[Place]) -> Vec<&[Place]> {
    copies.chunk_by(|a, b| b.at <= a.end() + GAP).collect()
}

fn ends_of(run: &[Place]) -> (u64, u64) {
    let from = run.first().map_or(0, |first| first.at);
    (from, run.last().map_or(0, Place::end))
}

fn placed(line: &str) -> Option<(String, Place)> {
    let mut words = line.split(' ');
    let at = words.next()?.parse().ok()?;
    let len = words
        .next()?
        .parse()
        .ok()
        .filter(|len| *len <= LARGEST_CUT)?;
    Some((words.next()?.to_string(), Place { at, len }))
}

fn locked<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;
