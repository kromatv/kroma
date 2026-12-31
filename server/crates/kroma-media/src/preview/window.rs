use std::path::Path;
use std::process::Command;
use std::time::Duration;

use kv1::sound::Pauses;

use super::cuts::{LATEST, LONGEST_SCENE};
use super::Desk;
use crate::ffmpeg_gate::{self, Footprint};
use crate::ffmpeg_run::{run_aside, Broken, Terms};
use crate::{input, page_cache};

/// How many times a second the film is looked at and listened to.
pub(super) const RATE: usize = 12;
pub(super) const WIDTH: usize = 96;
pub(super) const HEIGHT: usize = 54;
pub(super) const PIXELS: usize = WIDTH * HEIGHT;
/// How many samples of sound go with one picture of a window.
pub(super) const SAMPLES_A_SLOT: usize = 640;
const LASTS: usize = LATEST + LONGEST_SCENE;
const LONGEST: Duration = Duration::from_secs(120);

/// Some seconds of the film, small and grey, and how loud each moment of them is.
pub(super) struct Window {
    pub pictures: Vec<u8>,
    pub pauses: Pauses,
}

impl Window {
    /// The film from `from` on. One whose sound cannot be read is only looked at.
    pub fn read(from: f64, desk: &Desk) -> Result<Self, Broken> {
        match read(from, desk.film.sound, desk) {
            Err(Broken::Failed(_)) if desk.film.sound.is_some() => read(from, None, desk),
            read => read,
        }
    }
}

fn read(from: f64, sound: Option<u32>, desk: &Desk) -> Result<Window, Broken> {
    let (seen, heard) = (desk.scratch.join("window.gray"), desk.scratch.join("window.pcm"));
    let mut cmd = Command::new("ffmpeg");
    cmd.args(["-y", "-v", "error", "-nostdin", "-skip_frame:v", "noref"])
        .args(["-ss", &format!("{from:.3}")])
        .args(["-t", &(LASTS / RATE).to_string()])
        .args(input::file(&desk.film.input))
        .args(["-map", "0:v:0", "-vf"])
        .arg(format!("fps={RATE},scale={WIDTH}:{HEIGHT}"))
        .args(["-pix_fmt", "gray", "-f", "rawvideo"])
        .arg(&seen);
    if let Some(track) = sound {
        cmd.args(["-map", &format!("0:a:{track}"), "-ac", "1", "-ar"])
            .arg((SAMPLES_A_SLOT * RATE).to_string())
            .args(["-f", "s16le"])
            .arg(&heard);
    }
    ffmpeg_gate::behind_playback(&mut cmd);
    let _read = page_cache::release_while_reading(&desk.film.input);
    let terms = Terms {
        within: LONGEST,
        need: Footprint::decoding(desk.film.video.as_ref()),
        stop: desk.stop,
    };
    run_aside(cmd, &terms)?;
    Ok(Window {
        pictures: taken(&seen)?,
        pauses: pauses(&sound.map_or(Ok(Vec::new()), |_| taken(&heard))?),
    })
}

// Of one channel of 16 bits.
fn pauses(sound: &[u8]) -> Pauses {
    let samples = sound.as_chunks::<2>().0.iter();
    let samples = samples.map(|two| f32::from(i16::from_le_bytes(*two)) / 32768.0);
    Pauses::of(&samples.collect::<Vec<f32>>(), SAMPLES_A_SLOT)
}

fn taken(file: &Path) -> std::io::Result<Vec<u8>> {
    let bytes = std::fs::read(file)?;
    let _ = std::fs::remove_file(file);
    Ok(bytes)
}
