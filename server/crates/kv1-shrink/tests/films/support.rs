//! Films made to be made smaller, and what a decoder makes of them.

use std::io::Write;
use std::process::{Command, Stdio};

use kv1_shrink::{Effort, Room, Shrinker};

pub use codec::Codec;
use codec::sets_of;

mod codec;

/// Something that moves over something that is still, with grain on both.
pub const MOVING: &str = "testsrc2=size=208x144:rate=24:duration=1,noise=alls=6:allf=t";
const SAMPLES: usize = 208 * 144;
const BEGINS: [u8; 4] = [0, 0, 0, 1];
const WIDTH: usize = 4;

/// A film as a file holds it: its record, and each of its pictures.
pub struct Film {
    pub codec: Codec,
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
    Film::of(Codec::H265, &ffmpeg(&[&shown[..], &coded].concat(), &[]))
}

/// `picture` in `format`, coded by x264 as `told`.
pub fn film_of_h264(picture: &str, format: &str, told: &str) -> Film {
    let told = format!("aud=1:repeat-headers=1:{told}");
    let shown = ["-f", "lavfi", "-i", picture, "-pix_fmt", format];
    let coded = ["-c:v", "libx264", "-x264-params", &told, "-f", "h264", "-"];
    Film::of(Codec::H264, &ffmpeg(&[&shown[..], &coded].concat(), &[]))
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

impl Film {
    fn of(codec: Codec, stream: &[u8]) -> Self {
        let units = units(stream);
        let mut pictures: Vec<Vec<u8>> = Vec::new();
        for unit in &units {
            if codec.begins_one(unit) {
                pictures.push(Vec::new());
            }
            let picture = pictures.last_mut().expect("a picture begun");
            picture.extend((unit.len() as u32).to_be_bytes());
            picture.extend_from_slice(unit);
        }
        Self {
            codec,
            record: codec.record(&units),
            pictures,
        }
    }

    pub fn shrinker(&self) -> Option<Shrinker> {
        self.codec.shrinker(&self.record)
    }

    pub fn pictures(&self) -> Vec<&[u8]> {
        self.pictures.iter().map(Vec::as_slice).collect()
    }

    /// The film made as small as it becomes, or `None` where it is to be left as it is.
    pub fn smaller(&self) -> Option<Self> {
        self.smaller_with(Effort::More)
    }

    pub fn smaller_with(&self, effort: Effort) -> Option<Self> {
        let shrinker = self.shrinker()?;
        let pictures = shrinker.shrink((&mut Room::default(), effort), &self.pictures())?;
        Some(Self {
            codec: self.codec,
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
        for unit in sets_of(self.codec, &self.record)
            .into_iter()
            .chain(pictures)
        {
            stream.extend(BEGINS);
            stream.extend_from_slice(unit);
        }
        let args = [
            "-f",
            self.codec.name(),
            "-i",
            "-",
            "-fps_mode",
            "passthrough",
        ];
        let raw = ["-pix_fmt", format, "-f", "rawvideo", "-"];
        ffmpeg(&[&args[..], &raw].concat(), &stream)
    }

    /// The luma of each picture as it is shown, of eight bits.
    pub fn shown(&self) -> Vec<Vec<u8>> {
        let shown = self.shown_in("gray");
        shown.chunks(SAMPLES).map(<[u8]>::to_vec).collect()
    }

    /// The colors of each picture as it is shown, of eight bits.
    fn colors(&self) -> Vec<Vec<u8>> {
        let shown = self.shown_in("yuv420p");
        let pictures = shown.chunks(SAMPLES * 3 / 2);
        pictures
            .map(|picture| picture[SAMPLES..].to_vec())
            .collect()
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

    /// Makes the film smaller: every picture is still shown, and none strays from it.
    pub fn stays_close(&self, told: &str) {
        for effort in [Effort::Less, Effort::More] {
            let smaller = self.smaller_with(effort).expect("a film known here");
            self.is_close_to(&smaller, &format!("{told}, {effort:?}"));
        }
    }

    fn is_close_to(&self, smaller: &Self, told: &str) {
        const LOST: f64 = 2.0;
        const FARTHEST_OF_COLORS: f64 = 31.0;
        let share = smaller.bytes() as f64 / self.bytes() as f64;
        assert!(share < 0.82, "{told}: {share:.2} of it is left");
        let close = self.closeness(smaller);
        let farthest = least(&close);
        assert!(farthest > self.codec.farthest(), "{told}: {farthest:.1} dB");
        assert!(close[0] - farthest < LOST, "{told}: {close:.1?}");
        let colors = least(&closeness(&self.colors(), &smaller.colors()));
        assert!(colors > FARTHEST_OF_COLORS, "{told}: {colors:.1} dB");
    }

    /// How close the luma of each picture shown is to that of `other`, in decibels.
    pub fn closeness(&self, other: &Self) -> Vec<f64> {
        closeness(&self.shown(), &other.shown())
    }
}

fn least(of: &[f64]) -> f64 {
    of.iter().copied().fold(f64::MAX, f64::min)
}

fn closeness(all: &[Vec<u8>], others: &[Vec<u8>]) -> Vec<f64> {
    assert_eq!(all.len(), others.len(), "as many pictures are shown");
    let both = all.iter().zip(others);
    both.map(|(one, other)| decibels(one, other)).collect()
}

fn decibels(one: &[u8], other: &[u8]) -> f64 {
    let apart = one
        .iter()
        .zip(other)
        .map(|(a, b)| f64::from(a.abs_diff(*b)).powi(2));
    let mean = apart.sum::<f64>() / one.len() as f64;
    10.0 * (255.0f64.powi(2) / mean.max(1e-3)).log10()
}
