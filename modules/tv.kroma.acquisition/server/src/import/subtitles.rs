//! The subtitle files a release ships beside its video, imported with it.

use std::path::{Path, PathBuf};

use anyhow::Result;

use kroma::primitives::external_subtitles::beside;

use super::place::Placer;

impl Placer<'_> {
    /// Place `src` in the library, then every subtitle file beside it, renamed to
    /// the stem the video landed under so the catalogue matches the two again.
    /// Answers where the video landed.
    pub(super) fn place_with_subtitles(
        &self,
        src: &Path,
        around: &[PathBuf],
        dest: &Path,
    ) -> Result<PathBuf> {
        let at = self.place(src, dest)?;
        let placed = self.place_subtitles(src, around, &at);
        if placed > 0 {
            tracing::info!(video = %at.display(), placed, "subtitle files imported beside a video");
        }
        Ok(at)
    }

    fn place_subtitles(&self, src: &Path, around: &[PathBuf], at: &Path) -> usize {
        let Some(stem) = at.file_stem().and_then(std::ffi::OsStr::to_str) else {
            return 0;
        };
        beside(src, around)
            .iter()
            .filter(|found| {
                self.place_subtitle(&found.path, &at.with_file_name(found.named_after(stem)))
            })
            .count()
    }

    fn place_subtitle(&self, src: &Path, dest: &Path) -> bool {
        let placed = self.place(src, dest);
        if let Err(e) = &placed {
            tracing::warn!(file = %src.display(), error = %format!("{e:#}"), "a subtitle file would not import");
        }
        placed.is_ok()
    }
}

#[cfg(test)]
mod tests {
    use super::super::place::Placement;
    use super::*;
    use kroma::host::testing::StubHost;

    fn scratch(name: &str) -> kroma::testing::TempDir {
        kroma::testing::temp_dir(&format!("import-subs-{name}"))
    }

    fn write(path: &Path, body: &str) {
        std::fs::create_dir_all(path.parent().unwrap()).unwrap();
        std::fs::write(path, body).unwrap();
    }

    struct Release {
        _scratch: kroma::testing::TempDir,
        video: PathBuf,
        around: Vec<PathBuf>,
        dest: PathBuf,
    }

    impl Release {
        fn place(&self) -> Result<PathBuf> {
            let placer = Placer {
                host: &StubHost::new(),
                mode: Placement::Skip,
            };
            placer.place_with_subtitles(&self.video, &self.around, &self.dest)
        }
    }

    fn release(tag: &str, names: &[&str]) -> Release {
        let scratch = scratch(tag);
        let folder = scratch.path().join("downloads/Old.Release.1080p");
        let video = folder.join("Old.Release.1080p.mkv");
        write(&video, "bytes");
        let mut around = vec![video.clone()];
        for name in names {
            let file = folder.join(name);
            write(&file, "1\n00:00:01,000 --> 00:00:02,000\nhello\n");
            around.push(file);
        }
        let dest = scratch
            .path()
            .join("library/The Matrix (1999)/The Matrix (1999).mkv");
        Release {
            _scratch: scratch,
            video,
            around,
            dest,
        }
    }

    #[test]
    fn a_subtitle_file_follows_the_video_under_its_new_name() {
        let r = release("follows", &["Old.Release.1080p.fr.srt"]);

        let at = r.place().unwrap();

        assert_eq!(at, r.dest);
        assert!(
            r.dest.with_file_name("The Matrix (1999).fr.srt").exists(),
            "the subtitle did not land beside the video"
        );
    }

    #[test]
    fn a_subs_folder_is_flattened_beside_the_video() {
        let r = release("flattened", &["Subs/2_English.srt", "Subs/3_French.srt"]);

        r.place().unwrap();

        let folder = r.dest.parent().unwrap();
        assert!(folder.join("The Matrix (1999).en.srt").exists());
        assert!(folder.join("The Matrix (1999).fr.srt").exists());
    }

    #[test]
    fn a_picture_subtitle_is_left_where_it_was() {
        let r = release("picture", &["Old.Release.1080p.fr.sub"]);

        r.place().unwrap();

        let folder = r.dest.parent().unwrap();
        assert_eq!(std::fs::read_dir(folder).unwrap().count(), 1);
    }

    #[test]
    fn a_release_that_ships_no_subtitle_file_still_imports() {
        let r = release("none", &[]);

        let at = r.place().unwrap();

        assert!(at.exists());
    }

    #[test]
    fn a_subtitle_that_cannot_land_does_not_stop_its_video() {
        let r = release("missing", &["Old.Release.1080p.fr.srt"]);
        std::fs::remove_file(&r.around[1]).unwrap();

        let at = r.place().unwrap();

        assert_eq!(at, r.dest);
        assert_eq!(
            std::fs::read_dir(r.dest.parent().unwrap()).unwrap().count(),
            1
        );
    }
}
