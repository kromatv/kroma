//! Which files on disk one download is. An external client saves every torrent
//! into one shared folder, so the engine's own file list decides, and walking
//! the save path is the fallback for a row recorded before engines reported it.

use std::path::{Path, PathBuf};

// How far under a download folder a release may bury its files before the
// import stops looking.
const DEEPEST_RELEASE: usize = 6;

pub(super) struct Content {
    files: Vec<PathBuf>,
}

impl Content {
    pub(super) fn under(save_path: &Path, named: &[String]) -> anyhow::Result<Self> {
        if named.is_empty() {
            return Ok(Self {
                files: files_under(save_path),
            });
        }
        let files = resolve(save_path, named);
        if named.iter().map(Path::new).any(is_video) && !files.iter().any(|path| is_video(path)) {
            anyhow::bail!(
                "the video files the download client named are not under {} yet",
                save_path.display()
            );
        }
        if files.is_empty() {
            anyhow::bail!(
                "none of the {} file(s) the download client named is under {} yet",
                named.len(),
                save_path.display()
            );
        }
        Ok(Self { files })
    }

    pub(super) fn files(&self) -> &[PathBuf] {
        &self.files
    }

    pub(super) fn videos(&self) -> Vec<&Path> {
        self.files
            .iter()
            .map(PathBuf::as_path)
            .filter(|path| is_video(path))
            .collect()
    }

    pub(super) fn main_video(&self, save_path: &str) -> anyhow::Result<&Path> {
        self.largest_video().ok_or_else(|| self.no_video(save_path))
    }

    fn largest_video(&self) -> Option<&Path> {
        self.videos()
            .into_iter()
            .max_by_key(|path| std::fs::metadata(path).map(|m| m.len()).unwrap_or(0))
    }

    fn no_video(&self, save_path: &str) -> anyhow::Error {
        if self.files.is_empty() {
            return anyhow::anyhow!("no video file found under {save_path}");
        }
        let names: Vec<String> = self
            .files
            .iter()
            .take(5)
            .filter_map(|path| path.file_name())
            .map(|name| name.to_string_lossy().into_owned())
            .collect();
        NoVideo(names.join(", ")).into()
    }
}

#[derive(Debug)]
pub(super) struct NoVideo(String);

impl std::fmt::Display for NoVideo {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "the download holds no video file, only {}", self.0)
    }
}

impl std::error::Error for NoVideo {}

fn resolve(save_path: &Path, named: &[String]) -> Vec<PathBuf> {
    let under = files_under(save_path);
    named
        .iter()
        .filter_map(|name| at(save_path, name).or_else(|| by_tail(&under, name)))
        .collect()
}

fn at(save_path: &Path, name: &str) -> Option<PathBuf> {
    let path = save_path.join(name);
    path.is_file().then_some(path)
}

// An engine reports a path relative to its own output folder, which is the save
// path for one and the torrent's folder under it for another.
fn by_tail(under: &[PathBuf], name: &str) -> Option<PathBuf> {
    let tail = Path::new(name);
    under.iter().find(|path| path.ends_with(tail)).cloned()
}

fn files_under(root: &Path) -> Vec<PathBuf> {
    walkdir::WalkDir::new(root)
        .max_depth(DEEPEST_RELEASE)
        .into_iter()
        .flatten()
        .filter(|entry| entry.file_type().is_file())
        .map(walkdir::DirEntry::into_path)
        .collect()
}

fn is_video(path: &Path) -> bool {
    kroma::primitives::video::has_video_extension(path) && !is_a_sample(path)
}

fn is_a_sample(path: &Path) -> bool {
    path.file_name()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or_default()
        .to_ascii_lowercase()
        .contains("sample")
}

#[cfg(test)]
mod tests;
