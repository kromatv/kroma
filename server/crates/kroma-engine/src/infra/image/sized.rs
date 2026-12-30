use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};

use kroma_media::tmp_file::publish;
use tokio::sync::Semaphore;
use tokio::task::JoinHandle;

use super::encode::{cwebp, shrink_to, width_of, Picture, Webp};
use super::images_dir;
use super::pack::{put_beside_others, read_picture};
use super::rendition::rendition;
use super::webp_header::{is_see_through, width_in};

mod held;
mod listed;

pub use held::{cut_files, held_files, held_sized_rendition, hold_cut_renditions};

/// The widths a cached image is cut at. A fixed set bounds the cache on disk.
/// 1280 is the widest because a backdrop master is TMDB's w1280, served as
/// stored.
pub const WIDTHS: [u32; 7] = [160, 240, 320, 480, 780, 960, 1280];

/// What a cached image has on hand for the `?w=` query on
/// `GET /api/images/:name`.
#[derive(Clone, Debug, PartialEq, Eq)]
pub enum SizedRendition {
    /// A rendition cut earlier, and its content type.
    Made(PathBuf, &'static str),
    /// The master answers this width: it is no wider, or nothing could cut it.
    Master,
    /// Nothing cut yet: [`make_sized_rendition_behind`] cuts it.
    Unmade,
}

impl SizedRendition {
    fn file(&self) -> Option<&PathBuf> {
        match self {
            Self::Made(path, _) => Some(path),
            _ => None,
        }
    }
}

const CUT_AT_ONCE: usize = 2;
const WAITING_MAX: usize = 512;

const CUT: Webp = Webp {
    quality: "82",
    effort: "4",
    width: None,
};
const CUT_FORMATS: [(&str, &str); 2] = [("webp", "image/webp"), ("jpg", "image/jpeg")];

type Key = (PathBuf, u32);

static CUTTING: LazyLock<Mutex<HashSet<Key>>> = LazyLock::new(Mutex::default);
static CUTTERS: Semaphore = Semaphore::const_new(CUT_AT_ONCE);

/// What a cached image has on hand at `width`, from memory or from the files
/// beside it. It never encodes. `None` when the master itself is missing.
#[tracing::instrument(level = "trace", skip_all)]
pub fn sized_rendition(data_dir: &Path, name: &str, width: u32) -> Option<SizedRendition> {
    if let Some(held) = held_sized_rendition(data_dir, name, width) {
        return Some(held);
    }
    let key = (images_dir(data_dir).join(name), width);
    let found = found(&key.0, width)?;
    if found != SizedRendition::Unmade {
        keep(data_dir, key, found.clone());
    }
    Some(found)
}

/// The cached image `name` whole and what it answers at `width`, told from the
/// one file it reads: itself when it is no wider, and [`SizedRendition::Unmade`]
/// otherwise. `None` when that cannot be told: the master is missing or is no
/// WebP, or a rendition may be on the disk that [`held_sized_rendition`] does
/// not know of, before [`hold_cut_renditions`] is done or past what it holds.
/// Call it inside the runtime: that a master answers a width is written down
/// behind the answer.
#[tracing::instrument(level = "trace", skip_all)]
pub fn master_at(data_dir: &Path, name: &str, width: u32) -> Option<(Vec<u8>, SizedRendition)> {
    let images = images_dir(data_dir);
    if !held::every_one(&images) {
        return None;
    }
    let src = images.join(name);
    let master = read_picture(data_dir, &src).ok()?;
    if width_in(&master)? > width {
        return Some((master, SizedRendition::Unmade));
    }
    keep_master_behind(data_dir, (src, width));
    Some((master, SizedRendition::Master))
}

/// Cuts the rendition of `name` at `width` on the blocking pool, encoded by
/// `cwebp -resize` when available, else ffmpeg to JPEG (many ffmpeg builds lack
/// a WebP encoder but all have mjpeg). JPEG has no transparency, so a picture
/// that has some then answers with its master. Two are cut at once across the server,
/// and one name at one width once. `None` when it is already being cut or too
/// many wait.
pub fn make_sized_rendition_behind(
    data_dir: &Path,
    name: &str,
    width: u32,
) -> Option<JoinHandle<()>> {
    let claim = Claim::take((images_dir(data_dir).join(name), width))?;
    let data_dir = data_dir.to_path_buf();
    Some(tokio::spawn(async move {
        let _turn = CUTTERS.acquire().await;
        let key = claim.0.clone();
        let done = tokio::task::spawn_blocking(move || {
            kroma_perf::job("image.rendition", || cut(&data_dir, key));
        });
        let _ = done.await;
        drop(claim);
    }))
}

/// Drop what [`sized_rendition`] holds for `name` at `width`, once the file it
/// answered with is gone, so the next ask looks again, and strike it from the
/// list on the blocking pool so the next start does not hold it either. Call it
/// inside the runtime.
pub fn forget_sized_rendition(data_dir: &Path, name: &str, width: u32) -> JoinHandle<()> {
    let key = (images_dir(data_dir).join(name), width);
    held::forget(&key);
    let data_dir = data_dir.to_path_buf();
    tokio::task::spawn_blocking(move || listed::append(&data_dir, &key, None))
}

struct Claim(Key);

impl Claim {
    fn take(key: Key) -> Option<Self> {
        let mut cutting = locked(&CUTTING);
        if cutting.len() >= WAITING_MAX || !cutting.insert(key.clone()) {
            return None;
        }
        drop(cutting);
        Some(Self(key))
    }
}

impl Drop for Claim {
    fn drop(&mut self) {
        locked(&CUTTING).remove(&self.0);
    }
}

fn locked<T>(mutex: &'static Mutex<T>) -> MutexGuard<'static, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

fn keep(data_dir: &Path, key: Key, sized: SizedRendition) {
    if let Some(path) = sized.file() {
        put_beside_others(data_dir, path);
    }
    listed::append(data_dir, &key, Some(&sized));
    held::hold(key, sized);
}

fn keep_master_behind(data_dir: &Path, key: Key) -> JoinHandle<()> {
    held::hold(key.clone(), SizedRendition::Master);
    let data_dir = data_dir.to_path_buf();
    tokio::task::spawn_blocking(move || {
        listed::append(&data_dir, &key, Some(&SizedRendition::Master));
    })
}

fn on_disk(data_dir: &Path) -> Option<HashMap<Key, SizedRendition>> {
    let cut = cut_on_disk(&images_dir(data_dir))?;
    Some(cut.into_iter().map(made_as).collect())
}

fn made_as(((src, width), format): (Key, usize)) -> (Key, SizedRendition) {
    let (extension, content_type) = CUT_FORMATS[format];
    let path = sized_path(&src, width, extension);
    ((src, width), SizedRendition::Made(path, content_type))
}

fn cut_format(extension: &str) -> Option<usize> {
    CUT_FORMATS.iter().position(|(cut, _)| *cut == extension)
}

fn cut_on_disk(dir: &Path) -> Option<HashMap<Key, usize>> {
    let mut cut = HashMap::new();
    let entries = std::fs::read_dir(dir).ok()?;
    for name in entries.filter_map(|entry| entry.ok()?.file_name().into_string().ok()) {
        if let Some((key, format)) = rendition_named(dir, &name) {
            let kept = cut.entry(key).or_insert(format);
            *kept = (*kept).min(format);
        }
    }
    Some(cut)
}

pub(super) fn is_cut(name: &str) -> bool {
    rendition_named(Path::new(""), name).is_some()
}

fn rendition_named(dir: &Path, name: &str) -> Option<(Key, usize)> {
    let (stem, extension) = name.rsplit_once('.')?;
    let format = cut_format(extension)?;
    let (master, width) = stem.rsplit_once(".w")?;
    let width = width.parse().ok()?;
    let src = Some(master).filter(|m| !m.is_empty())?;
    Some(((dir.join(src), width), format))
}

fn found(src: &Path, width: u32) -> Option<SizedRendition> {
    if !src.exists() {
        return None;
    }
    if let Some(made) = made(src, width) {
        return Some(made);
    }

    // `cwebp -resize` would blow a narrower master up: more bytes, no more detail. A failed probe
    // resizes anyway.
    if width_of(Picture::at(src)).is_some_and(|w| w <= width) {
        return Some(SizedRendition::Master);
    }
    Some(SizedRendition::Unmade)
}

fn made(src: &Path, width: u32) -> Option<SizedRendition> {
    CUT_FORMATS
        .into_iter()
        .map(|(extension, content_type)| (sized_path(src, width, extension), content_type))
        .find(|(path, _)| path.exists())
        .map(|(path, content_type)| SizedRendition::Made(path, content_type))
}

fn cut(data_dir: &Path, key: Key) {
    match found(&key.0, key.1) {
        Some(SizedRendition::Unmade) => cut_unmade(data_dir, key),
        Some(on_hand) => keep(data_dir, key, on_hand),
        None => {}
    }
}

fn cut_unmade(data_dir: &Path, key: Key) {
    match encode(&key.0, key.1) {
        Some(made) => keep(data_dir, key, made),
        None => held::hold(key, SizedRendition::Master),
    }
}

fn sized_path(src: &Path, width: u32, extension: &str) -> PathBuf {
    let mut path = src.as_os_str().to_owned();
    path.push(format!(".w{width}.{extension}"));
    PathBuf::from(path)
}

fn encode(src: &Path, width: u32) -> Option<SizedRendition> {
    let webp = sized_path(src, width, "webp");
    let resized = Webp {
        width: Some(width),
        ..CUT
    };
    if publish(&webp, |tmp| cwebp(src, tmp, resized)) {
        return Some(SizedRendition::Made(webp, "image/webp"));
    }
    if is_see_through(src) {
        return None;
    }
    let jpeg = sized_path(src, width, "jpg");
    rendition(src, jpeg, &["-vf", &shrink_to(width), "-q:v", "4"])
        .map(|path| SizedRendition::Made(path, "image/jpeg"))
}

#[cfg(test)]
mod tests;
