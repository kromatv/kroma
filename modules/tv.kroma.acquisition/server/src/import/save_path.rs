//! The folder a download was saved in, when the module can reach it.

use std::path::Path;

use anyhow::{Result, anyhow, bail};

use crate::points::torrents::DownloadRow;

#[derive(Debug)]
pub(super) struct FilesGone(String);

impl std::fmt::Display for FilesGone {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        let Self(folder) = self;
        f.write_str("the downloaded files are gone, ")?;
        write!(f, "{folder} no longer exists")
    }
}

impl std::error::Error for FilesGone {}

pub(super) fn reachable_save_path(row: &DownloadRow) -> Result<&str> {
    let save_path = row
        .save_path
        .as_deref()
        .ok_or_else(|| anyhow!("download folder unknown (external client did not report it)"))?;
    if !is_held(Path::new(save_path)) {
        bail!(
            "{save_path} is in no folder the download modules may open: add it to Download folders under Admin > Acquisition, or mount its drive if it is listed there already. If this server knows it by another path, name both in its download client under Admin > Downloads"
        );
    }
    if is_gone(Path::new(save_path)) {
        return Err(FilesGone(save_path.to_string()).into());
    }
    Ok(save_path)
}

fn is_gone(save_path: &Path) -> bool {
    let absent = matches!(save_path.try_exists(), Ok(false));
    absent
        && save_path
            .parent()
            .is_some_and(|parent| matches!(parent.try_exists(), Ok(true)))
}

fn is_held(save_path: &Path) -> bool {
    held_by(save_path, |dir| matches!(dir.try_exists(), Ok(true)))
}

fn held_by(save_path: &Path, opens: impl Fn(&Path) -> bool) -> bool {
    save_path.ancestors().any(opens)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_download_folder_removed_from_a_folder_still_there_is_gone() {
        let downloads = kroma::testing::temp_dir("save-path-gone");

        let gone = is_gone(&downloads.path().join("68165ad60353d090"));

        assert!(gone);
    }

    #[test]
    fn a_download_folder_whose_whole_drive_is_missing_is_not_called_gone() {
        let downloads = kroma::testing::temp_dir("save-path-offline");

        let gone = is_gone(&downloads.path().join("unmounted/68165ad60353d090"));

        assert!(!gone);
    }

    #[test]
    fn an_empty_download_folder_is_not_gone() {
        let downloads = kroma::testing::temp_dir("save-path-empty");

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
}
