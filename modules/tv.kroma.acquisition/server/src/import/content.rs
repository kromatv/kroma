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
            anyhow::bail!("the video files the download client named are not under {} yet", save_path.display());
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

    pub(super) fn no_video(&self, save_path: &str) -> anyhow::Error {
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

    pub(super) fn files(&self) -> &[PathBuf] {
        &self.files
    }

    pub(super) fn videos(&self) -> Vec<PathBuf> {
        self.files
            .iter()
            .filter(|path| is_video(path))
            .cloned()
            .collect()
    }
}

#[derive(Debug)]
pub(super) struct FilesGone(pub(super) String);

impl std::fmt::Display for FilesGone {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(
            f,
            "the downloaded files are gone, {} no longer exists",
            self.0
        )
    }
}

impl std::error::Error for FilesGone {}

#[derive(Debug)]
pub(super) struct NoVideo(String);

impl std::fmt::Display for NoVideo {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        write!(f, "the download holds no video file, only {}", self.0)
    }
}

impl std::error::Error for NoVideo {}

pub(super) fn is_gone(save_path: &Path) -> bool {
    let absent = matches!(save_path.try_exists(), Ok(false));
    absent
        && save_path
            .parent()
            .is_some_and(|parent| matches!(parent.try_exists(), Ok(true)))
}

pub(super) fn is_held(save_path: &Path) -> bool {
    held_by(save_path, |dir| matches!(dir.try_exists(), Ok(true)))
}

fn held_by(save_path: &Path, opens: impl Fn(&Path) -> bool) -> bool {
    save_path.ancestors().any(opens)
}

pub(super) fn largest(files: &[PathBuf]) -> Option<&Path> {
    files
        .iter()
        .max_by_key(|p| std::fs::metadata(p).map(|m| m.len()).unwrap_or(0))
        .map(PathBuf::as_path)
}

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
    kroma_module_sdk::primitives::video::has_video_extension(path) && !is_a_sample(path)
}

fn is_a_sample(path: &Path) -> bool {
    path.file_name()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or_default()
        .to_ascii_lowercase()
        .contains("sample")
}

#[cfg(test)]
mod tests {
    use super::*;

    fn write(path: &Path, body: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, body).unwrap();
    }

    fn shared_folder(tag: &str) -> kroma_module_sdk::testing::TempDir {
        let scratch = kroma_module_sdk::testing::temp_dir(&format!("content-{tag}"));
        write(
            &scratch.path().join("Other.Film.2160p/Other.Film.2160p.mkv"),
            "xxxxxxxxxxxxxxxxxxxx",
        );
        write(
            &scratch.path().join("Wanted.S01E01/Wanted.S01E01.mkv"),
            "xx",
        );
        scratch
    }

    #[test]
    fn a_torrent_that_names_its_files_imports_none_of_its_neighbours() {
        let shared = shared_folder("named");

        let content = Content::under(
            shared.path(),
            &["Wanted.S01E01/Wanted.S01E01.mkv".to_string()],
        )
        .unwrap();

        assert_eq!(
            largest(&content.videos()),
            Some(
                shared
                    .path()
                    .join("Wanted.S01E01/Wanted.S01E01.mkv")
                    .as_path()
            )
        );
    }

    #[test]
    fn a_torrent_whose_engine_named_no_file_falls_back_to_the_whole_folder() {
        let shared = shared_folder("unnamed");

        let content = Content::under(shared.path(), &[]).unwrap();

        assert_eq!(content.files().len(), 2);
        assert_eq!(
            largest(&content.videos()),
            Some(
                shared
                    .path()
                    .join("Other.Film.2160p/Other.Film.2160p.mkv")
                    .as_path()
            )
        );
    }

    #[test]
    fn a_file_the_engine_names_against_another_root_is_found_by_its_tail() {
        let shared = shared_folder("tail");

        let content = Content::under(shared.path(), &["Wanted.S01E01.mkv".to_string()]).unwrap();

        assert_eq!(content.files().len(), 1);
        assert!(content.files()[0].ends_with("Wanted.S01E01/Wanted.S01E01.mkv"));
    }

    #[test]
    fn a_named_file_that_is_nowhere_is_dropped_rather_than_imported() {
        let shared = shared_folder("missing");

        let content = Content::under(
            shared.path(),
            &[
                "Wanted.S01E01/Wanted.S01E01.mkv".to_string(),
                "Wanted.S01E02/Wanted.S01E02.mkv".to_string(),
            ],
        )
        .unwrap();

        assert_eq!(content.files().len(), 1);
    }

    #[test]
    fn named_files_missing_from_a_shared_folder_import_no_other_download() {
        let shared = shared_folder("named-missing");

        let err = Content::under(shared.path(), &["Gone.Film/Gone.Film.mkv".to_string()])
            .err()
            .unwrap()
            .to_string();

        assert!(err.contains("video files the download client named"), "{err}");
    }

    #[test]
    fn a_readme_arriving_before_the_video_does_not_fail_the_release() {
        let scratch = kroma_module_sdk::testing::temp_dir("content-late-video");
        write(&scratch.path().join("readme.txt"), "notes");
        let named = ["readme.txt".to_string(), "feature.mkv".to_string()];

        let err = Content::under(scratch.path(), &named).err().unwrap();
        assert!(!err.is::<NoVideo>());
        write(&scratch.path().join("feature.mkv"), "video");
        assert_eq!(Content::under(scratch.path(), &named).unwrap().videos().len(), 1);
    }

    #[test]
    fn a_download_of_no_video_says_which_files_it_holds() {
        let scratch = kroma_module_sdk::testing::temp_dir("content-exe");
        write(&scratch.path().join("Film.2024/Film.2024.exe"), "MZ");
        write(&scratch.path().join("Film.2024/readme.txt"), "run me");

        let content = Content::under(scratch.path(), &[]).unwrap();

        assert!(content.videos().is_empty());
        let said = content.no_video("/downloads");
        assert!(said.is::<NoVideo>());
        assert!(said.to_string().contains("Film.2024.exe"), "{said}");
    }

    #[test]
    fn an_empty_download_folder_is_not_called_a_release_without_video() {
        let scratch = kroma_module_sdk::testing::temp_dir("content-empty");

        let content = Content::under(scratch.path(), &[]).unwrap();

        let said = content.no_video("/downloads/x");
        assert!(!said.is::<NoVideo>());
        assert!(said.to_string().contains("no video file found"), "{said}");
    }

    #[test]
    fn a_sample_is_never_the_video_a_release_is_imported_from() {
        let scratch = kroma_module_sdk::testing::temp_dir("content-sample");
        write(&scratch.path().join("sample.mkv"), "xxxxxxxxxxxx");
        write(&scratch.path().join("feature.mkv"), "xx");

        let content = Content::under(scratch.path(), &[]).unwrap();

        assert_eq!(
            largest(&content.videos()),
            Some(scratch.path().join("feature.mkv").as_path())
        );
    }

    #[test]
    fn a_save_path_that_is_the_file_itself_is_that_one_file() {
        let scratch = kroma_module_sdk::testing::temp_dir("content-one-file");
        let file = scratch.path().join("Kroma.Test.2026.1080p.WEB-DL.x264-GRP.mkv");
        write(&file, "xx");

        let content = Content::under(&file, &[]).unwrap();

        assert_eq!(content.videos(), vec![file]);
    }

    #[test]
    fn a_download_folder_removed_from_a_folder_still_there_is_gone() {
        let downloads = kroma_module_sdk::testing::temp_dir("content-gone");

        let gone = is_gone(&downloads.path().join("68165ad60353d090"));

        assert!(gone);
    }

    #[test]
    fn a_download_folder_whose_whole_drive_is_missing_is_not_called_gone() {
        let downloads = kroma_module_sdk::testing::temp_dir("content-offline");

        let gone = is_gone(&downloads.path().join("unmounted/68165ad60353d090"));

        assert!(!gone);
    }

    #[test]
    fn an_empty_download_folder_is_not_gone() {
        let downloads = kroma_module_sdk::testing::temp_dir("content-empty");

        let gone = is_gone(downloads.path());

        assert!(!gone);
    }

    #[test]
    fn a_save_path_under_no_folder_the_module_holds_is_not_held() {
        let opens = |dir: &Path| dir.starts_with("/volume1/video");

        let held = (
            held_by(Path::new("/volume1/downloads/Film.2024"), opens),
            held_by(Path::new("/volume1/video/incoming/Film.2024"), opens),
        );

        assert_eq!(held, (false, true));
    }

    #[test]
    fn the_largest_of_no_video_file_is_nothing() {
        assert!(largest(&[]).is_none());
    }
}
