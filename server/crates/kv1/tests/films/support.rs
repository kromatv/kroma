//! Films made to be read, and what ffmpeg finds in them.

use std::path::{Path, PathBuf};
use std::process::Command;

use kroma_testing::{TempDir, temp_dir};
use kv1::{Film, Showing, Wanted};

pub const PICTURE: &str = "v:0";
pub const SOUND: &str = "a:0";
// Sound that begins a little before the film is moved to begin with it.
const AS_GOOD_AS_TOGETHER: f64 = 0.0071;

/// One sample as ffmpeg reads it: when it is shown or heard, and what it is.
pub type Packet = (f64, String);

pub struct Made {
    pub dir: TempDir,
    pub at: PathBuf,
}

fn ffmpeg(args: &[&str], at: &Path) {
    let status = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(args)
        .arg(at)
        .status()
        .expect("run ffmpeg");
    assert!(status.success(), "ffmpeg could not write {}", at.display());
}

/// Twelve seconds of a test card with a tone, its sound coded as `sound` says.
pub fn film(name: &str, sound: &[&str]) -> Made {
    const CODED: [&str; 8] = [
        "-c:v", "libx264", "-g", "60", "-bf", "3", "-pix_fmt", "yuv420p",
    ];
    card(name, (12, &[&CODED[..], sound].concat()))
}

/// The same in Dolby sound, with none of it between two of its seconds.
pub fn film_with_a_hole(name: &str, (from, until): (u32, u32)) -> Made {
    let whole = film("whole.mkv", &["-c:a", "ac3"]);
    let hole = format!("noise=drop='between(pts*tb,{from},{until})'");
    let whole_at = whole.at.to_str().expect("a path");
    let at = whole.dir.path().join(name);
    ffmpeg(&["-i", whole_at, "-c", "copy", "-bsf:a", &hole], &at);
    Made { at, ..whole }
}

const TONES: &[u8] = include_bytes!("he-aac.aac");

/// The same with HE-AAC that says so only in its samples.
pub fn film_in_he_aac(name: &str) -> Made {
    film_of_tones(name, &TONES.repeat(13))
}

/// The same where it takes more than a second to say so.
pub fn film_in_late_he_aac(name: &str) -> Made {
    const UNTOLD: [usize; 13] = [2, 3, 5, 7, 9, 11, 13, 14, 15, 17, 18, 19, 21];
    let samples = samples(TONES);
    let untold: Vec<_> = UNTOLD.iter().flat_map(|at| samples[*at]).copied().collect();
    film_of_tones(name, &[untold.repeat(3), TONES.repeat(12)].concat())
}

fn samples(mut tones: &[u8]) -> Vec<&[u8]> {
    let mut samples = Vec::new();
    while let [_, _, _, high, middle, low, ..] = tones {
        let high = usize::from(high & 3) << 11;
        let len = high | usize::from(*middle) << 3 | usize::from(low >> 5);
        let (sample, rest) = tones.split_at(len);
        samples.push(sample);
        tones = rest;
    }
    samples
}

fn film_of_tones(name: &str, tones: &[u8]) -> Made {
    const TAKEN: [&str; 8] = ["-map", "0:v", "-map", "2:a", "-c:a", "copy", "-t", "12"];
    const CODED: [&str; 4] = ["-c:v", "libx264", "-g", "60"];
    let dir = temp_dir("tones");
    let at = dir.path().join("tones.aac");
    std::fs::write(&at, tones).expect("write the tones");
    let tones = ["-i", at.to_str().expect("a path")];
    card(name, (12, &[&tones[..], &TAKEN, &CODED].concat()))
}

/// The same in H.265, made for ten bits, with Dolby sound.
pub fn film_in_h265(name: &str, told: &str) -> Made {
    long_film_in_h265(name, (12, told))
}

/// One of so many seconds.
pub fn long_film_in_h265(name: &str, (lasting, told): (usize, &str)) -> Made {
    let told = format!("log-level=none:keyint=48:{told}");
    let coded = [
        "-c:v",
        "libx265",
        "-x265-params",
        &told,
        "-pix_fmt",
        "yuv420p10le",
    ];
    let coded = [&coded[..], &["-tag:v", "hvc1", "-c:a", "ac3"]].concat();
    card(name, (lasting, &coded))
}

fn card(name: &str, (lasting, coded): (usize, &[&str])) -> Made {
    let pictures = format!("testsrc=size=128x72:rate=25:duration={lasting}");
    let tone = format!("sine=frequency=440:duration={lasting}:sample_rate=48000");
    let shown = ["-f", "lavfi", "-i", &pictures, "-f", "lavfi", "-i", &tone];
    let dir = temp_dir("faithful");
    let at = dir.path().join(name);
    ffmpeg(&[&shown[..], coded].concat(), &at);
    Made { dir, at }
}

/// Three seconds of a small one, in which something is said and written.
pub fn spoken(name: &str) -> Made {
    const PICTURES: [&str; 4] = ["-f", "lavfi", "-i", "testsrc=size=64x36:rate=25:duration=3"];
    const TONE: [&str; 4] = [
        "-f",
        "lavfi",
        "-i",
        "sine=frequency=440:duration=3:sample_rate=48000",
    ];
    const LINES: &str =
        "1\n00:00:00,500 --> 00:00:01,000\nOne.\n\n2\n00:00:02,000 --> 00:00:02,500\nTwo.\n";
    let dir = temp_dir("spoken");
    let (at, lines) = (dir.path().join(name), dir.path().join("lines.srt"));
    std::fs::write(&lines, LINES).expect("write the lines");
    let coded = [
        "-i",
        lines.to_str().expect("a path"),
        "-c:v",
        "libx264",
        "-g",
        "25",
        "-c:a",
        "ac3",
    ];
    let written = [
        "-c:s",
        if name.ends_with("mp4") {
            "mov_text"
        } else {
            "srt"
        },
    ];
    ffmpeg(&[&PICTURES[..], &TONE, &coded, &written].concat(), &at);
    Made { dir, at }
}

/// The sound as ffmpeg plays it for two speakers.
pub fn heard_by_ffmpeg(at: &Path) -> Vec<i16> {
    let ran = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-i"])
        .arg(at)
        .args(["-vn", "-ac", "2", "-f", "s16le", "-"])
        .output()
        .expect("run ffmpeg");
    let (samples, _) = ran.stdout.as_chunks();
    samples.iter().copied().map(i16::from_le_bytes).collect()
}

/// The same on one speaker, at `rate` samples a second.
pub fn heard_on_one(at: &Path, rate: u32) -> Vec<f32> {
    let ran = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-i"])
        .arg(at)
        .args([
            "-vn",
            "-ac",
            "1",
            "-ar",
            &rate.to_string(),
            "-f",
            "f32le",
            "-",
        ])
        .output()
        .expect("run ffmpeg");
    let (samples, _) = ran.stdout.as_chunks();
    samples.iter().copied().map(f32::from_le_bytes).collect()
}

pub fn packets(at: &Path, stream: &str) -> Vec<Packet> {
    let told = Command::new("ffprobe")
        .args([
            "-v",
            "error",
            "-select_streams",
            stream,
            "-show_data_hash",
            "md5",
        ])
        .args([
            "-show_entries",
            "packet=pts_time,data_hash",
            "-of",
            "csv=p=0",
        ])
        .arg(at)
        .output()
        .expect("run ffprobe");
    let told = String::from_utf8(told.stdout).expect("text");
    let packet = |line: &str| {
        let (time, hash) = line.split_once(',')?;
        Some((time.parse().ok()?, hash.trim_end_matches(',').to_owned()))
    };
    told.lines().filter_map(packet).collect()
}

pub fn showing(made: &Made, (wanted, secs): (Wanted, f64)) -> Showing {
    let film = Film::open(&made.at, &[(0, wanted)]).expect("a film read here");
    film.from(secs).expect("a showing of it")
}

/// All a player is given of `showing`, in one file.
pub fn written(made: &Made, showing: &Showing) -> PathBuf {
    let at = made.dir.path().join("given.mp4");
    let pieces =
        (0..showing.len()).map(|index| showing.piece(index).expect("read").expect("a piece"));
    let all: Vec<u8> = std::iter::once(showing.init())
        .chain(pieces)
        .flatten()
        .collect();
    std::fs::write(&at, all).expect("write the pieces");
    at
}

/// What `stream` is coded as, its rate and its channels.
pub fn coded_as(at: &Path, stream: &str) -> String {
    let told = Command::new("ffprobe")
        .args(["-v", "error", "-select_streams", stream])
        .args(["-show_entries", "stream=codec_name,sample_rate,channels"])
        .args(["-of", "csv=p=0"])
        .arg(at)
        .output()
        .expect("run ffprobe");
    String::from_utf8_lossy(&told.stdout)
        .trim()
        .trim_end_matches(',')
        .to_owned()
}

pub fn is_the_same(given: &[Packet], film: &[Packet]) {
    assert!(!given.is_empty());
    assert_eq!(given.len(), film.len());
    for ((given_at, given), (at, held)) in given.iter().zip(film) {
        assert_eq!(given, held, "at {at}");
        assert!(
            (given_at - at).abs() <= AS_GOOD_AS_TOGETHER,
            "{given_at} for {at}"
        );
    }
}
