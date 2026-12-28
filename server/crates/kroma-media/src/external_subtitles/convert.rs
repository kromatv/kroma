use std::path::{Path, PathBuf};

use crate::subtitles::{extract_vtt_as, make_its_folder, timeout_for, Demux};
use crate::tmp_file::unique_tmp;

use super::decode::text_of;

// A text subtitle of a feature film runs a few hundred kilobytes. Past this the
// file is something else, and reading it would be the point of the exercise.
const MOST_BYTES: u64 = 32 * 1024 * 1024;

/// Convert one text subtitle file to WebVTT at `out`.
///
/// The bytes are decoded before ffmpeg sees them, so a Windows-1252 `.srt`
/// keeps its accents instead of arriving as replacement characters. ASS and SSA
/// keep their text and lose their styling. The file is read as the format its
/// extension names and nothing else. Blocking; run it on a blocking thread.
pub fn to_vtt(file: &Path, out: &Path, cancel: &dyn Fn() -> bool) -> Result<(), String> {
    let Some(format) = format_of(file) else {
        return Err(format!("{} is not a text subtitle", file.display()));
    };
    let staged = staged_copy(file, out)?;
    let input = staged.to_string_lossy();
    let demux = Demux {
        input: &input,
        format: Some(format),
        tracks: &[(0, out.to_path_buf())],
    };
    let landed = extract_vtt_as(&demux, timeout_for(&input), cancel);
    let _ = std::fs::remove_file(&staged);
    match landed? {
        0 => Err(format!("{} held no cues", file.display())),
        _ => Ok(()),
    }
}

fn staged_copy(file: &Path, out: &Path) -> Result<PathBuf, String> {
    let weight = std::fs::metadata(file)
        .map_err(|e| format!("could not read {}: {e}", file.display()))?
        .len();
    if weight > MOST_BYTES {
        return Err(format!("{} is too large to be a subtitle", file.display()));
    }
    let bytes =
        std::fs::read(file).map_err(|e| format!("could not read {}: {e}", file.display()))?;
    let staged = staging_beside(out, file);
    make_its_folder(&staged)?;
    let written = std::fs::write(&staged, text_of(&bytes));
    written.map_err(|e| format!("could not stage {}: {e}", file.display())).map(|()| staged)
}

fn format_of(file: &Path) -> Option<&'static str> {
    let extension = file.extension()?.to_str()?.to_ascii_lowercase();
    match extension.as_str() {
        "srt" => Some("srt"),
        "ass" | "ssa" => Some("ass"),
        "vtt" | "webvtt" => Some("webvtt"),
        _ => None,
    }
}

// ffmpeg reads the format off the extension, so the decoded copy keeps the
// source's, and it is written beside the output rather than in the media folder.
fn staging_beside(out: &Path, file: &Path) -> PathBuf {
    let ext = file
        .extension()
        .and_then(std::ffi::OsStr::to_str)
        .unwrap_or("srt");
    unique_tmp(&out.with_extension(ext))
}

#[cfg(test)]
mod tests {
    use super::*;

    fn scratch(name: &str) -> kroma_testing::TempDir {
        kroma_testing::temp_dir(&format!("subtitle-files-{name}"))
    }

    #[test]
    fn a_staged_copy_keeps_the_extension_ffmpeg_reads_the_format_from() {
        let staged = staging_beside(Path::new("/subs/abc.vtt"), Path::new("/films/Film.en.ASS"));

        assert_eq!(staged.extension().unwrap(), "ASS");
        assert_eq!(staged.parent().unwrap(), Path::new("/subs"));
    }

    #[test]
    fn each_text_subtitle_extension_names_its_demuxer() {
        let formats = [
            "Film.en.srt",
            "Film.en.ASS",
            "Film.ssa",
            "Film.vtt",
            "Film.webvtt",
            "Film.sub",
        ]
        .map(|name| format_of(Path::new(name)));

        assert_eq!(
            formats,
            [
                Some("srt"),
                Some("ass"),
                Some("ass"),
                Some("webvtt"),
                Some("webvtt"),
                None
            ]
        );
    }

    #[test]
    fn a_subtitle_file_that_is_a_script_is_read_as_its_own_format() {
        let dir = scratch("script");
        std::fs::write(
            dir.path().join("other.vtt"),
            "WEBVTT\n\n00:00:01.000 --> 00:00:02.000\nhidden\n",
        )
        .unwrap();
        let file = dir.path().join("Film.en.srt");
        std::fs::write(&file, "ffconcat version 1.0\nfile other.vtt\n").unwrap();
        let out = dir.path().join("out.vtt");

        let _ = to_vtt(&file, &out, &|| false);

        let read = std::fs::read_to_string(&out).unwrap_or_default();
        assert!(!read.contains("hidden"), "{read}");
    }

    #[test]
    fn a_subtitle_with_nowhere_to_land_says_so() {
        let dir = scratch("nowhere");
        let file = dir.path().join("Film.en.srt");
        std::fs::write(&file, "1\n00:00:01,000 --> 00:00:02,000\nHello\n").unwrap();

        let refused = to_vtt(&file, &file.join("out.vtt"), &|| false).unwrap_err();

        assert!(refused.contains("could not create the subtitle output dir"), "{refused}");
    }

    #[test]
    fn a_subtitle_file_converts_to_webvtt() {
        let dir = scratch("srt");
        let file = dir.path().join("Film.en.srt");
        std::fs::write(&file, "1\n00:00:01,000 --> 00:00:02,000\nHello\n").unwrap();
        let out = dir.path().join("out.vtt");

        to_vtt(&file, &out, &|| false).unwrap();

        assert!(std::fs::read_to_string(&out).unwrap().contains("Hello"));
    }

    #[test]
    fn a_file_far_too_big_to_be_a_subtitle_is_refused_unread() {
        let dir = scratch("too-big");
        let (file, out) = (dir.path().join("Film.en.srt"), dir.path().join("out.vtt"));
        let weighing = |bytes| std::fs::File::create(&file)?.set_len(bytes);
        weighing(MOST_BYTES).unwrap();
        assert!(staged_copy(&file, &out).is_ok());
        weighing(MOST_BYTES + 1).unwrap();

        let refused = to_vtt(&file, &out, &|| false).unwrap_err();

        assert!(refused.contains("too large"), "{refused}");
    }

    #[test]
    fn what_gives_no_subtitle_is_refused_with_the_reason() {
        let dir = scratch("refused");
        std::fs::write(dir.path().join("empty.srt"), "").unwrap();
        std::fs::create_dir(dir.path().join("taken.vtt")).unwrap();

        for (name, out, reason) in [
            ("gone.srt", "out.vtt", "could not read"),
            ("poster.jpg", "out.vtt", "is not a text subtitle"),
            ("empty.srt", "taken.vtt", "held no cues"),
        ] {
            let (file, out) = (dir.path().join(name), dir.path().join(out));

            let refused = to_vtt(&file, &out, &|| false).unwrap_err();

            assert!(refused.contains(reason), "{name}: {refused}");
        }
    }
}
