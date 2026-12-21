use std::collections::{HashMap, HashSet};
use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};

use kroma_media::tmp_file::unique_tmp;
use tokio::sync::Semaphore;
use tokio::task::JoinHandle;

use super::encode::probe_width;
use super::images_dir;
use super::rendition::ffmpeg_rendition;
use super::scratch::finalize;

mod listed;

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

const HELD_MAX: usize = 50_000;
const CUT_AT_ONCE: usize = 2;
const WAITING_MAX: usize = 512;

const CUT_FORMATS: [(&str, &str); 2] = [("webp", "image/webp"), ("jpg", "image/jpeg")];

type Key = (PathBuf, u32);

static HELD: LazyLock<Mutex<HashMap<Key, SizedRendition>>> = LazyLock::new(Mutex::default);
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

/// What [`sized_rendition`] holds in memory for `name` at `width`, without
/// looking at the disk: a rendition known to be cut, or the master known to
/// answer the width. `None` when nothing is held yet.
pub fn held_sized_rendition(data_dir: &Path, name: &str, width: u32) -> Option<SizedRendition> {
    let key = (images_dir(data_dir).join(name), width);
    locked(&HELD).get(&key).cloned()
}

/// Holds, on the blocking pool (job `image.renditions`), every rendition cut
/// and every width a master answers itself before this start, so the first ask
/// for one after a start does not look for it on the disk. They are read from
/// the list kept beside the images folder; the folder itself is read only
/// when there is no list yet, and the list is written from what it holds.
pub fn hold_cut_renditions(data_dir: PathBuf) -> JoinHandle<()> {
    tokio::task::spawn_blocking(move || {
        kroma_perf::job("image.renditions", || hold_kept(&data_dir));
    })
}

/// Cuts the rendition of `name` at `width` on the blocking pool, encoded by
/// `cwebp -resize` when available, else ffmpeg to JPEG (many ffmpeg builds lack
/// a WebP encoder but all have mjpeg). Two are cut at once across the server,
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
    locked(&HELD).remove(&key);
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

fn hold(key: Key, sized: SizedRendition) {
    let mut held = locked(&HELD);
    if held.len() < HELD_MAX || held.contains_key(&key) {
        held.insert(key, sized);
    }
}

fn keep(data_dir: &Path, key: Key, sized: SizedRendition) {
    listed::append(data_dir, &key, Some(&sized));
    hold(key, sized);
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

    // `cwebp -resize` has no shrink-only mode, so a master already narrower than
    // the ask would come back UPSCALED: more bytes than the original, for fewer
    // pixels of detail. Posters arrive from TMDB at w500 and the widest bucket is
    // wider than that. A failed probe falls through and resizes as before.
    if probe_width(src).is_some_and(|w| w <= width) {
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
        None => hold(key, SizedRendition::Master),
    }
}

fn sized_path(src: &Path, width: u32, extension: &str) -> PathBuf {
    let mut path = src.as_os_str().to_owned();
    path.push(format!(".w{width}.{extension}"));
    PathBuf::from(path)
}

fn encode(src: &Path, width: u32) -> Option<SizedRendition> {
    let webp_out = sized_path(src, width, "webp");
    let tmp = unique_tmp(&webp_out);
    let cwebp = Command::new("cwebp")
        .args(["-quiet", "-q", "82", "-resize", &width.to_string(), "0"])
        .arg(src)
        .arg("-o")
        .arg(&tmp)
        .status();
    if matches!(cwebp, Ok(s) if s.success()) && tmp.exists() {
        if let Some(p) = finalize(&tmp, &webp_out) {
            return Some(SizedRendition::Made(p, "image/webp"));
        }
    }
    let _ = std::fs::remove_file(&tmp);

    ffmpeg_rendition(
        src,
        &sized_path(src, width, "jpg"),
        &format!("scale='min(iw,{width})':-2:flags=lanczos"),
        &["-q:v", "4"],
    )
    .map(|p| SizedRendition::Made(p, "image/jpeg"))
}

#[cfg(test)]
mod tests;
