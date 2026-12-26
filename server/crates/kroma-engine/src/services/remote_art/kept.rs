use std::collections::HashMap;
use std::ffi::OsStr;
use std::path::{Path, PathBuf};
use std::sync::{Arc, LazyLock, Mutex, PoisonError, Weak};

use kroma_media::tmp_file::{finalize, unique_tmp};

use super::{download, Art, FOLDER};
use crate::infra::image::{images_dir, put_beside_others, read_picture};

type Turn = tokio::sync::Mutex<()>;

static UNDER_WAY: LazyLock<Mutex<HashMap<PathBuf, Weak<Turn>>>> = LazyLock::new(Mutex::default);

/// The bytes of the image, read from the disk, and downloaded there from
/// `provider` the first time it is asked for. `None` when the provider could
/// not be reached or does not have it.
pub async fn picture(data_dir: &Path, provider: &str, art: Art<'_>) -> Option<Vec<u8>> {
    let kept = read(data_dir, place_of(data_dir, art)).await;
    if kept.is_some() {
        return kept;
    }
    let path = fetch(data_dir, provider, art).await?;
    read(data_dir, path).await
}

/// The image on disk, downloaded like [`picture`] does. Two callers for the
/// same one share a download.
pub async fn fetch(data_dir: &Path, provider: &str, art: Art<'_>) -> Option<PathBuf> {
    let kept = place_of(data_dir, art);
    let turn = turn_at(&kept);
    let _first = turn.lock().await;
    if kept.exists() {
        return Some(kept);
    }
    tokio::fs::create_dir_all(folder(data_dir)).await.ok()?;
    let tmp = unique_tmp(&kept);
    let url = format!("{provider}{}/{}", art.size, art.file);
    if !download::save(&url, &tmp).await {
        let _ = tokio::fs::remove_file(&tmp).await;
        return None;
    }
    let data_dir = data_dir.to_path_buf();
    let keep = move || {
        finalize(&tmp, &kept).then(|| {
            put_beside_others(&data_dir, &kept);
            kept
        })
    };
    tokio::task::spawn_blocking(keep).await.ok()?
}

/// Every image downloaded before, in no order. Blocking.
pub fn kept_files(data_dir: &Path) -> Vec<PathBuf> {
    let files = std::fs::read_dir(folder(data_dir)).into_iter().flatten();
    let paths = files.flatten().map(|file| file.path());
    paths.filter(|path| names_art(path)).collect()
}

fn names_art(path: &Path) -> bool {
    let name = path.file_name().and_then(OsStr::to_str);
    let parts = name.and_then(|name| name.split_once('-'));
    parts.is_some_and(|(size, file)| Art::parse(size, file).is_some())
}

fn folder(data_dir: &Path) -> PathBuf {
    images_dir(data_dir).join(FOLDER)
}

fn place_of(data_dir: &Path, art: Art<'_>) -> PathBuf {
    folder(data_dir).join(format!("{}-{}", art.size, art.file))
}

fn turn_at(kept: &Path) -> Arc<Turn> {
    let mut under_way = UNDER_WAY.lock().unwrap_or_else(PoisonError::into_inner);
    under_way.retain(|_, turn| turn.strong_count() > 0);
    let begun = under_way.get(kept).and_then(Weak::upgrade);
    begun.unwrap_or_else(|| {
        let turn = Arc::default();
        under_way.insert(kept.to_path_buf(), Arc::downgrade(&turn));
        turn
    })
}

async fn read(data_dir: &Path, path: PathBuf) -> Option<Vec<u8>> {
    let data_dir = data_dir.to_path_buf();
    let read = kroma_perf::carry(move || read_picture(&data_dir, &path));
    tokio::task::spawn_blocking(read).await.ok()?.ok()
}
