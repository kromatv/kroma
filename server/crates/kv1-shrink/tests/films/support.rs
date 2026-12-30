//! Films made to be made smaller, and what a decoder makes of them.

use std::io::Write;
use std::process::{Command, Stdio};

use kv1_shrink::{Room, Shrinker};

/// Something that moves over something that is still, with grain on both.
pub const MOVING: &str = "testsrc2=size=208x144:rate=24:duration=1,noise=alls=6:allf=t";
const SAMPLES: usize = 208 * 144;
const BEGINS: [u8; 4] = [0, 0, 0, 1];
const SETS: [u8; 3] = [32, 33, 34];
const WIDTH: usize = 4;

/// A film as a file holds it: its record, and each of its pictures.
pub struct Film {
    pub record: Vec<u8>,
    pub pictures: Vec<Vec<u8>>,
}

fn ffmpeg(args: &[&str], given: &[u8]) -> Vec<u8> {
    let mut child = Command::new("ffmpeg")
        .args(["-v", "error"])
        .args(args)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .spawn()
        .expect("run ffmpeg");
    let mut input = child.stdin.take().expect("its input");
    let made = std::thread::scope(|scope| {
        scope.spawn(move || input.write_all(given));
        child.wait_with_output().expect("wait for ffmpeg")
    });
    let said = String::from_utf8_lossy(&made.stderr);
    assert!(
        made.status.success() && said.is_empty(),
        "ffmpeg said {said}"
    );
    made.stdout
}

/// `picture` in `format`, coded by x265 as `told`.
pub fn film(picture: &str, format: &str, told: &str) -> Film {
    let told = format!("log-level=none:aud=1:repeat-headers=1:{told}");
    let shown = ["-f", "lavfi", "-i", picture, "-pix_fmt", format];
    let coded = ["-c:v", "libx265", "-x265-params", &told, "-f", "hevc", "-"];
    Film::of(&ffmpeg(&[&shown[..], &coded].concat(), &[]))
}

pub fn kind(unit: &[u8]) -> u8 {
    unit[0] >> 1 & 0x3F
}

fn units(stream: &[u8]) -> Vec<&[u8]> {
    let marks = stream.windows(3).enumerate();
    let marks = marks.filter(|(_, bytes)| **bytes == BEGINS[1..]);
    let marks: Vec<usize> = marks.map(|(at, _)| at).collect();
    let ends = marks.iter().skip(1).copied().chain([stream.len()]);
    let units = marks
        .iter()
        .zip(ends)
        .map(|(from, to)| &stream[from + 3..to]);
    let ends = |unit: &[u8]| {
        unit.iter()
            .rposition(|byte| *byte != 0)
            .map_or(0, |at| at + 1)
    };
    units.map(|unit| &unit[..ends(unit)]).collect()
}

/// The record of a file whose pictures are decoded by the sets of `units`.
pub fn record(units: &[&[u8]]) -> Vec<u8> {
    let mut record = vec![0; 21];
    record.extend([WIDTH as u8 - 1, SETS.len() as u8]);
    for wanted in SETS {
        let mut sets: Vec<&[u8]> = Vec::new();
        for unit in units.iter().filter(|unit| kind(unit) == wanted) {
            if !sets.contains(unit) {
                sets.push(unit);
            }
        }
        record.push(0x80 | wanted);
        record.extend((sets.len() as u16).to_be_bytes());
        for set in sets {
            record.extend((set.len() as u16).to_be_bytes());
            record.extend(set);
        }
    }
    record
}

/// The units a picture holds.
pub fn units_of(mut picture: &[u8]) -> Vec<&[u8]> {
    let mut units = Vec::new();
    while let Some((len, after)) = picture.split_first_chunk() {
        let (unit, after) = after.split_at(u32::from_be_bytes(*len) as usize);
        units.push(unit);
        picture = after;
    }
    units
}

fn sets_of(record: &[u8]) -> Vec<&[u8]> {
    let mut sets = Vec::new();
    let mut rest = &record[23..];
    while let Some(([_, count @ ..], mut after)) = rest.split_first_chunk::<3>() {
        for _ in 0..u16::from_be_bytes(*count) {
            let (len, set) = after.split_first_chunk().expect("a set");
            let (set, following) = set.split_at(u16::from_be_bytes(*len).into());
            sets.push(set);
            after = following;
        }
        rest = after;
    }
    sets
}

impl Film {
    fn of(stream: &[u8]) -> Self {
        const BEGINS_ONE: u8 = 35;
        let units = units(stream);
        let mut pictures: Vec<Vec<u8>> = Vec::new();
        for unit in &units {
            if kind(unit) == BEGINS_ONE {
                pictures.push(Vec::new());
            }
            let picture = pictures.last_mut().expect("a picture begun");
            picture.extend((unit.len() as u32).to_be_bytes());
            picture.extend_from_slice(unit);
        }
        Self {
            record: record(&units),
            pictures,
        }
    }

    pub fn shrinker(&self) -> Option<Shrinker> {
        Shrinker::new(&self.record)
    }

    pub fn pictures(&self) -> Vec<&[u8]> {
        self.pictures.iter().map(Vec::as_slice).collect()
    }

    /// The film made smaller, or `None` where it is to be left as it is.
    pub fn smaller(&self) -> Option<Self> {
        let shrinker = self.shrinker()?;
        let pictures = shrinker.shrink(&mut Room::default(), &self.pictures())?;
        Some(Self {
            record: shrinker.record().to_vec(),
            pictures,
        })
    }

    pub fn bytes(&self) -> usize {
        self.pictures.iter().map(Vec::len).sum()
    }

    fn shown_in(&self, format: &str) -> Vec<u8> {
        let mut stream = Vec::new();
        let pictures = self.pictures.iter().flat_map(|picture| units_of(picture));
        for unit in sets_of(&self.record).into_iter().chain(pictures) {
            stream.extend(BEGINS);
            stream.extend_from_slice(unit);
        }
        let args = ["-f", "hevc", "-i", "-", "-fps_mode", "passthrough"];
        let raw = ["-pix_fmt", format, "-f", "rawvideo", "-"];
        ffmpeg(&[&args[..], &raw].concat(), &stream)
    }

    /// The luma of each picture as it is shown, of eight bits.
    pub fn shown(&self) -> Vec<Vec<u8>> {
        let shown = self.shown_in("gray");
        shown.chunks(SAMPLES).map(<[u8]>::to_vec).collect()
    }

    /// How far the mean of each color of the last picture is from that of `other`.
    pub fn colors_apart(&self, other: &Self) -> [f64; 2] {
        let [last, others] = [self, other].map(|film| {
            let shown = film.shown_in("yuv420p");
            let colors = shown[shown.len() - SAMPLES / 2..].chunks(SAMPLES / 4);
            let sums = colors.map(|color| color.iter().map(|it| f64::from(*it)).sum::<f64>());
            sums.collect::<Vec<f64>>()
        });
        [0, 1].map(|color| (others[color] - last[color]) / (SAMPLES / 4) as f64)
    }

    /// How close each picture shown is to that of `other`, in decibels.
    pub fn closeness(&self, other: &Self) -> Vec<f64> {
        let (all, others) = (self.shown(), other.shown());
        assert_eq!(all.len(), others.len(), "as many pictures are shown");
        all.iter()
            .zip(&others)
            .map(|(one, other)| decibels(one, other))
            .collect()
    }
}

fn decibels(one: &[u8], other: &[u8]) -> f64 {
    let apart = one
        .iter()
        .zip(other)
        .map(|(a, b)| f64::from(a.abs_diff(*b)).powi(2));
    let mean = apart.sum::<f64>() / one.len() as f64;
    10.0 * (255.0f64.powi(2) / mean.max(1e-3)).log10()
}
