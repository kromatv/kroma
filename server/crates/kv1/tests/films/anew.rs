//! An H.265 film some of whose parts another program draws anew, in H.264.

use std::ops::Range;
use std::path::Path;
use std::process::Command;
use std::sync::Arc;

use crate::support::{Made, long_film_in_h265};
use kv1::{Effort, Film, Part, Redrawn, Room, Seam, Wanted, Whole};

const LASTING: usize = 48;

/// A run of samples of the picture as the file tells them: which way they are coded in,
/// and when each is decoded and shown, in seconds.
struct Run {
    number: usize,
    way: u32,
    at: Range<usize>,
    samples: Vec<(f64, f64)>,
}

/// The film from `from` to `until`, a picture a decoder can begin with at each of `keys`.
fn drawn(made: &Made, (from, until): (f64, Option<f64>), keys: &[f64]) -> Vec<u8> {
    const A_LITTLE: f64 = 0.0005;
    let ends = until.map(|until| format!(":end={}", until - A_LITTLE));
    let filter = format!(
        "trim=start={}{},scale=96:-2",
        from - A_LITTLE,
        ends.unwrap_or_default()
    );
    let keys: Vec<String> = keys
        .iter()
        .map(|key| (key - A_LITTLE).to_string())
        .collect();
    let until = until.unwrap_or(LASTING as f64) + 1.0;
    let drawn = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-copyts", "-seek_timestamp", "1"])
        .args(["-ss", &from.to_string(), "-to", &until.to_string(), "-i"])
        .arg(&made.at)
        .args(["-map", "0:v", "-fps_mode", "passthrough", "-vf", &filter])
        .args(["-c:v", "libx264", "-pix_fmt", "yuv420p", "-bf", "0"])
        .args(["-force_key_frames", &keys.join(","), "-f", "mp4"])
        .args([
            "-movflags",
            "frag_keyframe+default_base_moof+delay_moov",
            "-",
        ])
        .output()
        .expect("run ffmpeg");
    assert!(
        drawn.status.success(),
        "{}",
        String::from_utf8_lossy(&drawn.stderr)
    );
    drawn.stdout
}

fn opened(made: &Made) -> Arc<Whole> {
    let film = Film::open(&made.at, &[(0, Wanted::Kept)]).expect("a film read here");
    let first = Redrawn::read(drawn(made, (0.0, Some(0.5)), &[1.0])).expect("pictures drawn anew");
    let whole =
        Whole::smaller_or_redrawn(film, Vec::new(), &first).expect("a film made smaller here");
    assert!(whole.takes_redrawn());
    whole
}

fn parts(whole: &Arc<Whole>) -> Vec<Part> {
    let (mut parts, _) = whole.from(0).expect("the parts");
    std::iter::from_fn(move || parts.read().expect("read")).collect()
}

/// The file with those parts drawn anew that `is_anew` answers for. `broken` is what is
/// made of what was drawn.
fn written(
    made: &Made,
    is_anew: impl Fn(usize) -> bool,
    broken: impl Fn(Vec<u8>) -> Vec<u8>,
) -> Vec<u8> {
    let whole = opened(made);
    let mut seam = Seam::new(&whole);
    let (mut bytes, mut room) = (Vec::new(), Room::default());
    let mut runs: Option<Redrawn> = None;
    let every = parts(&whole);
    let times: Vec<_> = every.iter().map(Part::times).collect();
    for (nth, mut part) in every.into_iter().enumerate() {
        let is_after = nth > 0 && is_anew(nth - 1);
        if is_anew(nth) {
            if !is_after {
                let last = (nth..times.len()).take_while(|nth| is_anew(*nth)).last();
                let keys: Vec<f64> = times[nth..=last.unwrap()]
                    .iter()
                    .map(|times| times.0)
                    .collect();
                let until = times[last.unwrap()].1;
                runs = Redrawn::read(broken(drawn(made, (keys[0], until), &keys)));
            }
            bytes.extend(seam.redrawn(part.set_aside(), runs.as_mut()).expect("read"));
            continue;
        }
        let own = if nth % 2 == 0 {
            part.shrink(&mut room, Effort::More);
            part.ready()
        } else {
            part.set_aside().ready().expect("read")
        };
        bytes.extend(if is_after {
            seam.own(own)
        } else {
            seam.made(own.made())
        });
    }
    bytes.extend(whole.end().expect("the end"));
    bytes
}

fn number(bytes: &[u8], at: usize) -> usize {
    u32::from_be_bytes(bytes[at..at + 4].try_into().unwrap()) as usize
}

fn found(bytes: &[u8], within: Range<usize>, name: &[u8; 4]) -> Option<usize> {
    let at = bytes[within.clone()]
        .windows(4)
        .position(|four| four == name)?;
    Some(within.start + at + 4)
}

fn runs(film: &[u8], scale: f64) -> Vec<Run> {
    let mut runs = Vec::new();
    let mut at = 0;
    while at < film.len() {
        let ends = at + number(film, at);
        if &film[at + 4..at + 8] == b"moof" {
            let header = found(film, at..ends, b"tfhd").unwrap();
            let clock = found(film, at..ends, b"tfdt").unwrap();
            let run = found(film, at..ends, b"trun").unwrap();
            let mut decoded = (number(film, clock + 4) << 32) + number(film, clock + 8);
            let sample = |nth: usize| {
                let at = run + 12 + 16 * nth;
                let shown = decoded + number(film, at + 12);
                let sample = (decoded as f64 / scale, shown as f64 / scale);
                decoded += number(film, at);
                sample
            };
            runs.push(Run {
                number: number(film, at + 20),
                way: if number(film, header) & 2 == 0 {
                    1
                } else {
                    number(film, header + 8) as u32
                },
                at: at..ends + number(film, ends),
                samples: (0..number(film, run + 4)).map(sample).collect(),
            });
        }
        at = ends;
    }
    runs
}

fn every_time(runs: &[Run]) -> Vec<(f64, f64)> {
    runs.iter()
        .flat_map(|run| run.samples.iter().copied())
        .collect()
}

/// How many pictures a decoder shows of the runs that are coded as the film is, and what
/// it says against them.
fn shown(film: &[u8], runs: &[Run], at: &Path) -> (usize, String) {
    let mut bytes = film[..runs[0].at.start].to_vec();
    let entries = found(&bytes, 0..bytes.len(), b"stsd").unwrap() + 4;
    bytes[entries..entries + 4].copy_from_slice(&1u32.to_be_bytes());
    for run in runs.iter().filter(|run| run.way == 1) {
        bytes.extend(&film[run.at.clone()]);
    }
    std::fs::write(at, bytes).expect("write it");
    let decoded = Command::new("ffmpeg")
        .args(["-v", "error", "-i"])
        .arg(at)
        .args([
            "-map",
            "0:v",
            "-fps_mode",
            "passthrough",
            "-f",
            "framemd5",
            "-",
        ])
        .output()
        .expect("run ffmpeg");
    let pictures = String::from_utf8_lossy(&decoded.stdout);
    let count = pictures
        .lines()
        .filter(|line| !line.starts_with('#'))
        .count();
    (count, String::from_utf8_lossy(&decoded.stderr).into_owned())
}

const OPEN: &str = "open-gop=1:bframes=4:b-adapt=0:scenecut=0:min-keyint=48";
const CLOSED: &str = "open-gop=0:bframes=4:b-adapt=0:scenecut=0:min-keyint=48";

/// Every picture of the film is in it once at its time, but for `twice` that others lean
/// on, and a decoder reads those coded as the film is.
fn assert_whole((made, film, scale): (&Made, &[u8], f64), twice: usize) -> Vec<u32> {
    let runs = runs(film, scale);
    assert!(runs.iter().map(|run| run.number).eq(1..=runs.len()));
    let samples = every_time(&runs);
    assert!(samples.is_sorted_by(|one, next| one.0 < next.0));
    assert!(samples.iter().all(|(decoded, shown)| decoded <= shown));
    let mut times: Vec<f64> = samples.iter().map(|(_, shown)| *shown).collect();
    times.sort_by(f64::total_cmp);
    assert_eq!(times.len(), LASTING * 25 + twice);
    assert!(
        times
            .windows(2)
            .all(|two| (0.018..0.042).contains(&(two[1] - two[0])))
    );
    let own = runs
        .iter()
        .filter(|run| run.way == 1)
        .map(|run| run.samples.len())
        .sum();
    let at = made.dir.path().join("own.mp4");
    assert_eq!(shown(film, &runs, &at), (own, String::new()));
    runs.iter().map(|run| run.way).collect()
}

#[test]
fn every_picture_is_shown_at_its_time_whichever_way_it_is_coded_in() {
    for (name, scale, told) in [
        ("film.mkv", 1000.0, OPEN),
        ("film.mp4", 12800.0, OPEN),
        ("film.mp4", 12800.0, CLOSED),
    ] {
        let made = long_film_in_h265(name, (LASTING, told));

        let film = written(&made, |nth| [2, 3, 5].contains(&nth), |drawn| drawn);

        let (twice, expected): (_, &[u32]) = if told == OPEN {
            (2, &[1, 1, 2, 2, 1, 1, 2])
        } else {
            (0, &[1, 2, 2, 1, 2])
        };
        assert_eq!(
            assert_whole((&made, &film, scale), twice),
            expected,
            "{name} {told}"
        );
    }
}

/// The same pictures, said to be coded in a slightly different way.
fn in_another_way(mut drawn: Vec<u8>) -> Vec<u8> {
    const WHICH_LEVEL: usize = 3;
    let record = found(&drawn, 0..drawn.len(), b"avcC").expect("the record");
    drawn[record + WHICH_LEVEL] += 1;
    drawn
}

#[test]
fn a_part_whose_pictures_were_not_drawn_stays_as_the_film_has_it() {
    let not_drawn = |_| Vec::new();
    for (told, broken) in [
        (OPEN, not_drawn as fn(Vec<u8>) -> Vec<u8>),
        (CLOSED, not_drawn),
        (OPEN, in_another_way),
    ] {
        let made = long_film_in_h265("film.mp4", (LASTING, told));

        let film = written(&made, |nth| [2, 3, 5].contains(&nth), broken);

        let ways = assert_whole((&made, &film, 12800.0), 0);
        assert!(ways.iter().all(|way| *way == 1), "{told} {ways:?}");
    }
}
