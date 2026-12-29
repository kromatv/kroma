use std::path::Path;
use std::process::Command;

use kroma_testing::{TempDir, temp_dir};

use super::*;
use crate::input;

const LINES: &str = "1\n00:00:01,000 --> 00:00:02,500\nBonjour\n\n\
                     2\n00:01:03,000 --> 00:01:04,000\n<i>Au revoir</i>\n";

struct Shown {
    film: PathBuf,
    dir: TempDir,
}

impl Shown {
    /// A film of 70 seconds with the lines in two tracks.
    fn new(name: &str) -> Self {
        Self::saying(name, LINES)
    }

    fn saying(name: &str, lines: &str) -> Self {
        let dir = temp_dir(name);
        let (srt, film) = (dir.path().join("lines.srt"), dir.path().join("film.mkv"));
        std::fs::write(&srt, lines).expect("the lines");
        let ran = Command::new("ffmpeg")
            .args(["-v", "error", "-nostdin", "-y"])
            .args(input::generated("testsrc=size=64x48:rate=5:duration=70"))
            .args(input::file(&srt))
            .args(["-map", "0", "-map", "1", "-map", "1", "-c:v", "libx264", "-c:s", "srt"])
            .arg(&film)
            .status()
            .expect("run ffmpeg");
        assert!(ran.success());
        Self { film, dir }
    }

    fn with_its_index_first(self) -> Self {
        let film = self.dir.path().join("index-first.mkv");
        let ran = Command::new("ffmpeg")
            .args(["-v", "error", "-nostdin"])
            .args(input::file(&self.film))
            .args(["-map", "0", "-c", "copy", "-cues_to_front", "1"])
            .arg(&film)
            .status()
            .expect("run ffmpeg");
        assert!(ran.success());
        Self { film, ..self }
    }

    fn read_by(&self, engine: VideoEngine, folder: &str) -> Result<Vec<String>, String> {
        let out = |nth: usize| self.dir.path().join(folder).join(format!("{nth}.vtt"));
        let tracks = [(0, out(0)), (1, out(1))];
        let reading = Reading { engine, cancel: &|| false };
        let landed = reading.write(&self.film.to_string_lossy(), &tracks)?;
        let read = tracks.iter().filter_map(|(_, path)| std::fs::read_to_string(path).ok());
        let read: Vec<String> = read.collect();
        assert_eq!(landed, read.len());
        Ok(read)
    }
}

fn cut(film: &Path, kept: u64) {
    let file = std::fs::File::options().write(true).open(film).expect("the film");
    file.set_len(kept).expect("cut it");
}

#[test]
fn both_engines_write_the_same_lines() {
    let shown = Shown::new("subtitles-both-engines");

    let ours = shown.read_by(VideoEngine::Kv1, "ours").unwrap();
    let theirs = shown.read_by(VideoEngine::Ffmpeg, "theirs").unwrap();

    assert_eq!(ours.len(), 2);
    assert_eq!(ours, theirs);
}

#[test]
fn a_damaged_film_gives_the_lines_ffmpeg_finds_in_it() {
    let shown = Shown::new("subtitles-damaged");
    let whole = std::fs::metadata(&shown.film).unwrap().len();
    cut(&shown.film, whole / 2);

    let ours = shown.read_by(VideoEngine::Kv1, "ours");
    let theirs = shown.read_by(VideoEngine::Ffmpeg, "theirs");

    assert_eq!(ours, theirs);
    assert!(!ours.unwrap().is_empty());
}

#[test]
fn a_film_that_ends_in_the_middle_of_a_line_gives_the_lines_ffmpeg_finds_in_it() {
    let shown = Shown::new("subtitles-cut-in-a-line").with_its_index_first();
    let bytes = std::fs::read(&shown.film).unwrap();
    let last = bytes.windows(9).rposition(|said| said == b"Au revoir").expect("the last line");
    cut(&shown.film, last as u64 + 2);

    let ours = shown.read_by(VideoEngine::Kv1, "ours");
    let theirs = shown.read_by(VideoEngine::Ffmpeg, "theirs");

    assert_eq!(ours, theirs);
    assert!(!ours.unwrap().is_empty());
}

#[test]
fn a_track_that_says_nothing_is_written_nowhere() {
    let shown = Shown::saying("subtitles-silent", "1\n00:00:01,000 --> 00:00:02,500\n<i></i>\n\n");
    let out = shown.dir.path().join("0.vtt");
    let reading = Reading { engine: VideoEngine::Kv1, cancel: &|| false };

    let ran = reading.write(&shown.film.to_string_lossy(), &[(0, out.clone())]);

    assert_eq!(ran, Ok(0));
    assert!(!out.exists());
}

#[test]
fn a_reading_that_is_cancelled_writes_nothing() {
    let shown = Shown::new("subtitles-cancelled");
    let out = shown.dir.path().join("0.vtt");
    let reading = Reading { engine: VideoEngine::Kv1, cancel: &|| true };

    let ran = reading.write(&shown.film.to_string_lossy(), &[(0, out.clone())]);

    assert!(ran.is_err());
    assert!(!out.exists());
}

#[test]
fn lines_with_nowhere_to_go_are_an_error() {
    let shown = Shown::new("subtitles-nowhere");
    let taken = shown.dir.path().join("0.vtt");
    std::fs::create_dir_all(taken.join("a-folder-is-here")).expect("a folder in the way");
    let reading = Reading { engine: VideoEngine::Kv1, cancel: &|| false };

    let ran = reading.write(&shown.film.to_string_lossy(), &[(0, taken.clone())]);

    assert_eq!(ran, Err("the subtitles could not be put in place".to_owned()));
    assert!(taken.is_dir());
}
