use std::fs::{self, DirEntry, File};
use std::io::{Read, Seek, SeekFrom};
use std::path::{Path, PathBuf};
use std::time::Duration;

use anyhow::{bail, Context, Result};

use super::VideoId;

pub(super) const TRAILER_FILE: &str = "trailer.mp4";

const MAX_READ: u64 = 8 * 1024 * 1024;
pub(super) const STALE_AFTER: Duration = Duration::from_secs(60 * 60);

pub(super) struct Work {
    root: PathBuf,
    stale_after: Duration,
}

impl Work {
    pub(super) fn new(root: PathBuf, stale_after: Duration) -> Self {
        Self { root, stale_after }
    }

    pub(super) fn prepare(&self, video: &VideoId) -> Result<PathBuf> {
        let folder = self.folder(video);
        self.sweep(&folder);
        fs::create_dir_all(&folder).context("create the working folder")?;
        Ok(folder)
    }

    pub(super) fn read(&self, video: &VideoId, offset: u64, length: u64) -> Result<Vec<u8>> {
        let mut file = File::open(self.folder(video).join(TRAILER_FILE))
            .with_context(|| format!("{video} has not been fetched"))?;
        let size = file.metadata()?.len();
        if offset > size {
            bail!("{offset} is past the end of {video}");
        }
        let length = length.min(MAX_READ).min(size - offset);
        file.seek(SeekFrom::Start(offset))?;
        let mut out = vec![0u8; length as usize];
        file.read_exact(&mut out)?;
        Ok(out)
    }

    pub(super) fn forget(&self, video: &VideoId) -> Result<()> {
        let folder = self.folder(video);
        if folder.exists() {
            fs::remove_dir_all(&folder)?;
        }
        Ok(())
    }

    fn folder(&self, video: &VideoId) -> PathBuf {
        self.root.join(video.as_str())
    }

    fn sweep(&self, keep: &Path) {
        let Ok(entries) = fs::read_dir(&self.root) else {
            return;
        };
        for entry in entries.flatten() {
            let stale = age(&entry).is_some_and(|age| age > self.stale_after);
            if stale && entry.path() != keep {
                let _ = fs::remove_dir_all(entry.path());
            }
        }
    }
}

fn age(entry: &DirEntry) -> Option<Duration> {
    entry.metadata().ok()?.modified().ok()?.elapsed().ok()
}

#[cfg(test)]
mod tests {
    use super::*;

    use kroma::testing::{temp_dir, TempDir};

    fn id(raw: &str) -> VideoId {
        VideoId::parse(raw).unwrap()
    }

    fn holding(bytes: &[u8]) -> (TempDir, Work, VideoId) {
        let dir = temp_dir("trailers-work");
        let work = Work::new(dir.path().to_path_buf(), STALE_AFTER);
        let video = id("qu5n7RALVpE");
        let folder = work.prepare(&video).unwrap();
        fs::write(folder.join(TRAILER_FILE), bytes).unwrap();
        (dir, work, video)
    }

    fn folders(dir: &TempDir) -> Vec<String> {
        let mut names: Vec<String> = fs::read_dir(dir.path())
            .unwrap()
            .map(|entry| entry.unwrap().file_name().into_string().unwrap())
            .collect();
        names.sort();
        names
    }

    #[test]
    fn a_read_stops_at_the_end_of_the_trailer() {
        let (_dir, work, video) = holding(b"trailer");

        let slices = [(0, 4), (4, 100), (7, 1)]
            .map(|(offset, length)| work.read(&video, offset, length).unwrap());

        assert_eq!(slices, [b"trai".to_vec(), b"ler".to_vec(), Vec::new()]);
    }

    #[test]
    fn a_read_past_the_end_of_the_trailer_is_refused() {
        let (_dir, work, video) = holding(b"trailer");

        let refused = work.read(&video, 8, 1).unwrap_err();

        assert_eq!(refused.to_string(), "8 is past the end of qu5n7RALVpE");
    }

    #[test]
    fn a_read_never_hands_back_more_than_eight_megabytes() {
        let (_dir, work, video) = holding(&vec![7; 8 * 1024 * 1024 + 1]);

        let slice = work.read(&video, 0, u64::MAX).unwrap();

        assert_eq!(slice.len(), 8 * 1024 * 1024);
    }

    #[test]
    fn a_forgotten_trailer_can_no_longer_be_read() {
        let (dir, work, video) = holding(b"trailer");

        work.forget(&video).unwrap();

        let refused = work.read(&video, 0, 1).unwrap_err();
        assert_eq!(refused.to_string(), "qu5n7RALVpE has not been fetched");
        assert_eq!(folders(&dir), Vec::<String>::new());
    }

    #[test]
    fn the_first_fetch_makes_the_folder_it_works_in() {
        let dir = temp_dir("trailers-work");
        let work = Work::new(dir.path().join("modules").join("work"), STALE_AFTER);

        let folder = work.prepare(&id("qu5n7RALVpE")).unwrap();

        assert!(folder.is_dir());
    }

    #[test]
    fn a_folder_left_by_a_recent_fetch_stays() {
        let (dir, work, _) = holding(b"trailer");

        work.prepare(&id("another-one")).unwrap();

        assert_eq!(folders(&dir), ["another-one", "qu5n7RALVpE"]);
    }

    #[test]
    fn an_old_folder_is_swept_unless_it_is_the_one_asked_for() {
        let (dir, mut work, video) = holding(b"trailer");
        work.prepare(&id("another-one")).unwrap();
        work.stale_after = Duration::ZERO;

        work.prepare(&video).unwrap();

        assert_eq!(folders(&dir), ["qu5n7RALVpE"]);
        assert_eq!(work.read(&video, 0, 7).unwrap(), b"trailer");
    }
}
